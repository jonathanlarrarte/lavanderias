"""Ciclo de facturación de la PLATAFORMA hacia las empresas (§5 del doc).
Completamente independiente de payments-worker: no comparte tokens, tablas
ni webhooks con el dinero de las máquinas.

Cada corrida (cron diario, 03:00 — ver celery_app.py):
  1. Genera platform_invoices para las company_subscriptions activas que ya
     llegaron a su proximo_cobro_at, y adelanta ese proximo_cobro_at 30 días.
  2. Pasa a "vencida" cualquier factura "pendiente" con más de GRACE_DAYS
     desde que se generó (sin Preapproval real todavía — bloqueado por la
     cuenta de MP — así que nunca se cobra sola, solo se marca).
  3. Suspende device_licenses de toda empresa con al menos una factura
     vencida, y avisa por MQTT (license: suspendido).
  4. Reactiva licencias de empresas que ya no tienen ninguna factura vencida
     (red de seguridad diaria — POST .../invoices/{id}/pay en api-core ya
     reactiva al toque, esto cubre el caso de que se haya pagado por fuera).

Nota de diseño: los publish a Redis pasan DENTRO de la misma transacción
que los UPDATE, antes del commit final. Si el commit fallara después de
publicar, un dispositivo podría recibir un mensaje que luego no queda
reflejado en la DB — aceptable para un cron diario de un sistema interno,
no para un pipeline de pagos crítico.
"""

import asyncio
import uuid
from datetime import UTC, datetime

import structlog
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncConnection

from app.celery_app import celery_app
from app.db import admin_connection
from app.outbound import publish_outbound

structlog.configure(
    processors=[structlog.processors.format_exc_info, structlog.processors.JSONRenderer()]
)
logger = structlog.get_logger()

GRACE_DAYS_BEFORE_VENCIDA = 3
SUBSCRIPTION_PERIOD_DAYS = 30


async def _generar_facturas(conn: AsyncConnection) -> int:
    due = (
        await conn.execute(
            text(
                """
                SELECT cs.id, cs.empresa_id, cs.proximo_cobro_at, sp.precio_mensual_centavos
                FROM company_subscriptions cs
                JOIN subscription_plans sp ON sp.id = cs.plan_id
                WHERE cs.estado = 'activa' AND cs.proximo_cobro_at <= now()
                """
            )
        )
    ).all()

    generadas = 0
    for sub_id, empresa_id, proximo_cobro_at, precio_mensual_centavos in due:
        periodo = proximo_cobro_at.strftime("%Y-%m")

        # ON CONFLICT DO NOTHING en vez de "SELECT existe? -> INSERT": ese
        # patrón no es atómico entre procesos — dos corridas concurrentes
        # (ej. un beat superpuesto con un trigger manual) pueden pasar el
        # SELECT las dos antes de que ninguna haga el INSERT, duplicando la
        # factura. Pasó en pruebas reales; el constraint único de la
        # migración 0004 es lo que hace que esto sea seguro de verdad.
        result = await conn.execute(
            text(
                """
                INSERT INTO platform_invoices
                    (id, empresa_id, periodo, monto_centavos, estado, creado_at)
                VALUES (:id, :empresa_id, :periodo, :monto, 'pendiente', now())
                ON CONFLICT (empresa_id, periodo) DO NOTHING
                RETURNING id
                """
            ),
            {
                "id": str(uuid.uuid4()),
                "empresa_id": empresa_id,
                "periodo": periodo,
                "monto": precio_mensual_centavos,
            },
        )
        if result.first() is not None:
            generadas += 1

        await conn.execute(
            text(
                "UPDATE company_subscriptions SET proximo_cobro_at = "
                "proximo_cobro_at + make_interval(days => :dias) WHERE id = :id"
            ),
            {"dias": SUBSCRIPTION_PERIOD_DAYS, "id": sub_id},
        )

    return generadas


async def _vencer_facturas(conn: AsyncConnection) -> int:
    result = await conn.execute(
        text(
            """
            UPDATE platform_invoices
            SET estado = 'vencida'
            WHERE estado = 'pendiente'
              AND creado_at <= now() - make_interval(days => :grace_days)
            RETURNING id
            """
        ),
        {"grace_days": GRACE_DAYS_BEFORE_VENCIDA},
    )
    return len(result.all())


async def _suspender_empresas_con_vencidas(conn: AsyncConnection) -> int:
    empresas = (
        (
            await conn.execute(
                text("SELECT DISTINCT empresa_id FROM platform_invoices WHERE estado = 'vencida'")
            )
        )
        .scalars()
        .all()
    )

    suspendidas = 0
    for empresa_id in empresas:
        device_ids = (
            (
                await conn.execute(
                    text(
                        """
                        UPDATE device_licenses dl
                        SET estado = 'suspendido', fecha_baja = current_date
                        FROM company_subscriptions cs
                        WHERE dl.company_subscription_id = cs.id
                          AND cs.empresa_id = :empresa_id
                          AND dl.estado = 'activo'
                        RETURNING dl.device_id
                        """
                    ),
                    {"empresa_id": empresa_id},
                )
            )
            .scalars()
            .all()
        )
        if device_ids:
            suspendidas += 1
            for device_id in device_ids:
                await publish_outbound(
                    empresa_id=str(empresa_id),
                    device_id=str(device_id),
                    topic_suffix="license",
                    payload={"estado": "suspendido"},
                )
            logger.info("empresa_suspendida", empresa_id=str(empresa_id), devices=len(device_ids))

    return suspendidas


async def _reactivar_empresas_sin_vencidas(conn: AsyncConnection) -> int:
    empresas = (
        (
            await conn.execute(
                text(
                    """
                    SELECT DISTINCT cs.empresa_id
                    FROM device_licenses dl
                    JOIN company_subscriptions cs ON cs.id = dl.company_subscription_id
                    WHERE dl.estado = 'suspendido'
                      AND cs.empresa_id NOT IN (
                          SELECT empresa_id FROM platform_invoices WHERE estado = 'vencida'
                      )
                    """
                )
            )
        )
        .scalars()
        .all()
    )

    reactivadas = 0
    for empresa_id in empresas:
        device_ids = (
            (
                await conn.execute(
                    text(
                        """
                        UPDATE device_licenses dl
                        SET estado = 'activo', fecha_baja = NULL
                        FROM company_subscriptions cs
                        WHERE dl.company_subscription_id = cs.id
                          AND cs.empresa_id = :empresa_id
                          AND dl.estado = 'suspendido'
                        RETURNING dl.device_id
                        """
                    ),
                    {"empresa_id": empresa_id},
                )
            )
            .scalars()
            .all()
        )
        if device_ids:
            reactivadas += 1
            for device_id in device_ids:
                await publish_outbound(
                    empresa_id=str(empresa_id),
                    device_id=str(device_id),
                    topic_suffix="license",
                    payload={"estado": "activo"},
                )
            logger.info("empresa_reactivada", empresa_id=str(empresa_id), devices=len(device_ids))

    return reactivadas


async def _run_billing_cycle_async() -> dict[str, int]:
    async with admin_connection() as conn:
        facturas_generadas = await _generar_facturas(conn)
        facturas_vencidas = await _vencer_facturas(conn)
        empresas_suspendidas = await _suspender_empresas_con_vencidas(conn)
        empresas_reactivadas = await _reactivar_empresas_sin_vencidas(conn)

    stats = {
        "facturas_generadas": facturas_generadas,
        "facturas_vencidas": facturas_vencidas,
        "empresas_suspendidas": empresas_suspendidas,
        "empresas_reactivadas": empresas_reactivadas,
    }
    logger.info("billing_cycle_completo", **stats, corrido_at=datetime.now(UTC).isoformat())
    return stats


@celery_app.task(name="app.tasks.run_billing_cycle")
def run_billing_cycle() -> dict[str, int]:
    logger.info("billing_cycle_start")
    return asyncio.run(_run_billing_cycle_async())
