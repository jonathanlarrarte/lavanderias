"""Vacía email_outbox: arma cada correo, lo manda por Resend y reintenta
con espera creciente. También encola los avisos de ciclo terminado."""

from __future__ import annotations

from datetime import timedelta
from typing import Any

import httpx
import structlog
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncConnection

from app.config import settings
from app.correo.plantillas import CONSTRUCTORES
from app.correo.render import render
from app.db import admin_connection

logger = structlog.get_logger()

RESEND_URL = "https://api.resend.com/emails"
MAX_INTENTOS = 8
LOTE = 25


class ErrorPermanente(Exception):
    """Resend rechazó el correo (dirección inválida, etc.): no reintentar."""


async def enviar_resend(
    client: httpx.AsyncClient,
    *,
    id_: str,
    para: str,
    asunto: str,
    html: str,
    texto: str,
    plantilla: str,
) -> str:
    if not settings.resend_api_key:
        raise RuntimeError("RESEND_API_KEY no configurada")
    r = await client.post(
        RESEND_URL,
        headers={
            "Authorization": f"Bearer {settings.resend_api_key}",
            # Si un reintento llega después de un envío que sí salió (timeout
            # en la respuesta), Resend no lo manda dos veces.
            "Idempotency-Key": id_,
        },
        json={
            "from": settings.email_from,
            "to": [para],
            "subject": asunto,
            "html": html,
            "text": texto,
            "tags": [{"name": "plantilla", "value": plantilla}],
        },
        timeout=20,
    )
    if r.status_code in (200, 201):
        return str(r.json().get("id", ""))
    if r.status_code in (400, 403, 422):
        raise ErrorPermanente(f"{r.status_code} {r.text[:300]}")
    raise RuntimeError(f"{r.status_code} {r.text[:300]}")


async def encolar_ciclos_terminados(conn: AsyncConnection) -> int:
    """Ciclos pagados con wallet cuyo tiempo ya se cumplió (últimos 30 min).
    El dedupe por sesión hace que cada uno se avise una sola vez."""
    res = await conn.execute(
        text(
            """
            INSERT INTO email_outbox
                (id, empresa_id, plantilla, destinatario, end_user_id, ref_id, dedupe_key)
            SELECT gen_random_uuid(), s.empresa_id, 'ciclo_terminado', u.email, u.id, s.id,
                   'ciclo:' || s.id::text
            FROM sessions s
            JOIN pricing_plans p ON p.id = s.pricing_plan_id
            JOIN end_users u ON u.id = s.end_user_id
            WHERE s.end_user_id IS NOT NULL
              AND s.creado_at > now() - interval '1 day'
              AND s.estado IN ('pagado', 'activo', 'completado')
              AND s.creado_at + make_interval(mins => p.valor) <= now()
              AND s.creado_at + make_interval(mins => p.valor) > now() - interval '30 minutes'
              AND u.avisar_fin_ciclo AND u.eliminado_at IS NULL
            ON CONFLICT (dedupe_key) DO NOTHING
            """
        )
    )
    return res.rowcount or 0


async def _procesar_uno(conn: AsyncConnection, client: httpx.AsyncClient, fila: Any) -> str:
    constructor = CONSTRUCTORES.get(fila.plantilla)
    if constructor is None:
        await _cerrar(conn, fila.id, "fallido", error=f"plantilla desconocida: {fila.plantilla}")
        return "fallido"
    correo = await constructor(conn, fila)
    if correo is None:
        await _cerrar(conn, fila.id, "omitido")
        return "omitido"
    html, texto = render(correo)
    try:
        resend_id = await enviar_resend(
            client,
            id_=str(fila.id),
            para=fila.destinatario,
            asunto=correo.asunto,
            html=html,
            texto=texto,
            plantilla=fila.plantilla,
        )
    except ErrorPermanente as exc:
        await _cerrar(conn, fila.id, "fallido", error=str(exc))
        logger.warning(
            "correo_rechazado", id=str(fila.id), plantilla=fila.plantilla, error=str(exc)
        )
        return "fallido"
    except Exception as exc:  # noqa: BLE001 — red, 429, 5xx, sin API key: reintentar
        intentos = fila.intentos + 1
        if intentos >= MAX_INTENTOS:
            await _cerrar(conn, fila.id, "fallido", error=str(exc)[:500])
            return "fallido"
        espera = min(timedelta(seconds=30 * 2**intentos), timedelta(hours=1))
        await conn.execute(
            text(
                "UPDATE email_outbox SET intentos = :n, error = :e, "
                "proximo_intento_at = now() + make_interval(secs => :s) WHERE id = :id"
            ),
            {"n": intentos, "e": str(exc)[:500], "s": espera.total_seconds(), "id": fila.id},
        )
        logger.warning("correo_reintento", id=str(fila.id), intentos=intentos, error=str(exc)[:200])
        return "reintento"
    await _cerrar(conn, fila.id, "enviado", resend_id=resend_id)
    logger.info("correo_enviado", id=str(fila.id), plantilla=fila.plantilla, resend_id=resend_id)
    return "enviado"


async def _cerrar(
    conn: AsyncConnection,
    id_: Any,
    estado: str,
    *,
    error: str | None = None,
    resend_id: str | None = None,
) -> None:
    # El enlace con token no queda guardado después de usarlo para el correo.
    await conn.execute(
        text(
            """
            UPDATE email_outbox
            SET estado = :estado, error = :error, resend_id = :rid,
                enviado_at = CASE WHEN :enviado THEN now() END,
                datos = datos - 'enlace'
            WHERE id = :id
            """
        ),
        {
            "estado": estado,
            "enviado": estado == "enviado",
            "error": error,
            "rid": resend_id,
            "id": id_,
        },
    )


async def procesar_outbox() -> dict[str, int]:
    stats: dict[str, int] = {"encolados_fin_ciclo": 0}
    async with admin_connection() as conn:
        stats["encolados_fin_ciclo"] = await encolar_ciclos_terminados(conn)
        ids = (
            (
                await conn.execute(
                    text(
                        "SELECT id FROM email_outbox WHERE estado = 'pendiente' "
                        "AND proximo_intento_at <= now() ORDER BY created_at LIMIT :n"
                    ),
                    {"n": LOTE},
                )
            )
            .scalars()
            .all()
        )
    async with httpx.AsyncClient() as client:
        for id_ in ids:
            # Una transacción por correo: si uno falla, los demás siguen.
            async with admin_connection() as conn:
                fila = (
                    await conn.execute(
                        text(
                            "SELECT * FROM email_outbox WHERE id = :id AND estado = 'pendiente' "
                            "FOR UPDATE SKIP LOCKED"
                        ),
                        {"id": id_},
                    )
                ).first()
                if fila is None:
                    continue
                try:
                    resultado = await _procesar_uno(conn, client, fila)
                except Exception as exc:
                    logger.exception("correo_error", id=str(id_))
                    await conn.rollback()
                    async with admin_connection() as c2:
                        await _cerrar(c2, id_, "fallido", error=f"render: {exc}"[:500])
                    resultado = "fallido"
            stats[resultado] = stats.get(resultado, 0) + 1
    if ids or stats["encolados_fin_ciclo"]:
        logger.info("outbox_procesado", **stats)
    return stats


__all__ = ["encolar_ciclos_terminados", "procesar_outbox"]
