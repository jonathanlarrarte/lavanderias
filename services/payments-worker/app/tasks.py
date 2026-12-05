"""Reconciliación de pagos de Efí Pay DEL CLIENTE FINAL (dinero de las
máquinas) — reemplaza el stub viejo de Mercado Pago, nunca implementado,
que quedó de antes del pivot a Efí Pay (ver README).

Por qué existe: el webhook de Efí Pay (POST /webhooks/efipay en api-core)
nunca llegó a dispararse ni una sola vez en toda la vida del proyecto
(confirmado real: `select count(*) from webhooks_log` en cero). El único
respaldo que existía era el polling que hace GET /checkout/{qr_token}
mientras el cliente final tiene la página de pago abierta en el celular —
si cierra la pestaña apenas termina de pagar (comportamiento normal de
cualquier persona), la sesión se queda `pendiente` para siempre, aunque el
pago haya sido aprobado de verdad del lado de Efí Pay. Encontrado real:
dos sesiones de prueba con pago aprobado confirmado contra la API de Efí,
nunca marcadas `pagado` acá, el dispositivo nunca recibió la orden de
pulsar el relé.

Esta tarea corre cada 30s (ver celery_app.py) y chequea directo contra
Efí Pay el estado de cualquier sesión con un pago iniciado que todavía no
se confirmó — sin depender de que nadie tenga una pestaña abierta."""

import asyncio
import uuid
from datetime import UTC, datetime

import structlog
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncConnection

from app.celery_app import celery_app
from app.db import admin_connection
from app.efipay import check_transaction_status
from app.outbound import publish_outbound

structlog.configure(
    processors=[structlog.processors.format_exc_info, structlog.processors.JSONRenderer()]
)
logger = structlog.get_logger()

# Ventana razonable: cubre con margen una confirmación de PSE que tarda más
# de lo normal (el banco puede demorar el redirect), sin re-consultar para
# siempre sesiones viejas abandonadas. Las dos sesiones reales encontradas
# en esta sesión de trabajo se resolvieron a mano — de acá en más, cualquier
# sesión nueva queda cubierta dentro de esta ventana.
VENTANA_HORAS = 24


async def _reconciliar_sesiones_pendientes(conn: AsyncConnection) -> dict[str, int]:
    pendientes = (
        await conn.execute(
            text(
                """
                SELECT
                    s.id, s.empresa_id, s.device_id, s.efipay_payment_id,
                    p.modalidad, p.valor, p.precio_centavos,
                    d.pulso_ms, d.pulso_gap_ms,
                    c.efipay_client_id, c.efipay_client_secret_encrypted
                FROM sessions s
                JOIN pricing_plans p ON p.id = s.pricing_plan_id
                JOIN devices d ON d.id = s.device_id
                JOIN companies c ON c.id = s.empresa_id
                WHERE s.estado IN ('pendiente', 'expirado')
                  AND s.efipay_payment_id IS NOT NULL
                  AND s.creado_at > now() - make_interval(hours => :ventana)
                """
            ),
            {"ventana": VENTANA_HORAS},
        )
    ).all()

    revisadas = 0
    confirmadas = 0
    for row in pendientes:
        if not row.efipay_client_id or not row.efipay_client_secret_encrypted:
            # La empresa perdió sus credenciales de Efí Pay entre que se
            # creó la sesión y ahora (ej. las borraron) — no hay con qué
            # consultar, no es un error de esta tarea.
            continue

        revisadas += 1
        try:
            estado_efipay = await check_transaction_status(
                row.efipay_payment_id,
                efipay_client_id=row.efipay_client_id,
                efipay_client_secret_encrypted=row.efipay_client_secret_encrypted,
            )
        except ValueError:
            logger.warning("no_se_pudo_descifrar_credencial", session_id=str(row.id))
            continue

        if estado_efipay != "Aprobada":
            continue

        # WHERE estado IN (...) de nuevo acá, no solo en el SELECT de
        # arriba — entre el SELECT y este UPDATE pudo haber pasado otra
        # cosa (ej. el webhook, si algún día empieza a andar, o otra
        # corrida de esta misma tarea superpuesta). RETURNING vacío =
        # alguien más ya la marcó pagada, se salta sin duplicar nada.
        updated = (
            await conn.execute(
                text(
                    """
                    UPDATE sessions SET estado = 'pagado'
                    WHERE id = :id AND estado IN ('pendiente', 'expirado')
                    RETURNING id
                    """
                ),
                {"id": row.id},
            )
        ).first()
        if updated is None:
            continue

        await conn.execute(
            text(
                """
                INSERT INTO transactions
                    (id, empresa_id, session_id, monto_centavos, estado,
                     referencia_externa, webhook_payload, creado_at)
                VALUES (:id, :empresa_id, :session_id, :monto, 'aprobado',
                        :referencia, :payload, now())
                ON CONFLICT (referencia_externa) DO NOTHING
                """
            ),
            {
                "id": str(uuid.uuid4()),
                "empresa_id": row.empresa_id,
                "session_id": row.id,
                "monto": row.precio_centavos,
                "referencia": row.efipay_payment_id,
                "payload": '{"via": "reconciliacion_payments_worker"}',
            },
        )

        await publish_outbound(
            empresa_id=str(row.empresa_id),
            device_id=str(row.device_id),
            topic_suffix=f"sessions/{row.id}",
            payload={
                "estado": "pagado",
                "modalidad": row.modalidad,
                "valor": row.valor,
                "pulso_ms": row.pulso_ms,
                "pulso_gap_ms": row.pulso_gap_ms,
            },
        )
        confirmadas += 1
        logger.info(
            "sesion_confirmada_por_reconciliacion",
            session_id=str(row.id),
            device_id=str(row.device_id),
        )

    return {"revisadas": revisadas, "confirmadas": confirmadas}


async def _reconciliar_async() -> dict[str, int]:
    async with admin_connection() as conn:
        stats = await _reconciliar_sesiones_pendientes(conn)
    logger.info("reconciliacion_completa", **stats, corrido_at=datetime.now(UTC).isoformat())
    return stats


@celery_app.task(name="app.tasks.reconcile_pending_efipay_sessions")
def reconcile_pending_efipay_sessions() -> dict[str, int]:
    return asyncio.run(_reconciliar_async())
