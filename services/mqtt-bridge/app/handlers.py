import json

import structlog
from sqlalchemy import text

from app.db import tenant_connection
from app.topics import ParsedTopic

logger = structlog.get_logger()

VALID_ESTADOS = {"idle", "active", "offline", "maintenance", "suspendido"}


async def handle_heartbeat(parsed: ParsedTopic, payload: bytes) -> None:
    async with tenant_connection(parsed.empresa_id) as conn:
        result = await conn.execute(
            text(
                """
                UPDATE devices
                SET ultimo_heartbeat_at = now(),
                    estado = CASE WHEN estado = 'offline' THEN 'idle' ELSE estado END
                WHERE id = :device_id
                """
            ),
            {"device_id": parsed.device_id},
        )
    if result.rowcount == 0:
        logger.warning("heartbeat_device_desconocido", device_id=parsed.device_id)


async def handle_status(parsed: ParsedTopic, payload: bytes) -> None:
    # El LWT del broker y device-agent publican {"estado": "..."} en JSON
    # (mismo formato que sessions/commands/license) — no un string plano.
    try:
        estado = json.loads(payload).get("estado", "")
    except (json.JSONDecodeError, AttributeError):
        logger.warning("status_payload_invalido", device_id=parsed.device_id)
        return

    if estado not in VALID_ESTADOS:
        logger.warning("status_invalido", device_id=parsed.device_id, estado=estado)
        return

    async with tenant_connection(parsed.empresa_id) as conn:
        result = await conn.execute(
            text("UPDATE devices SET estado = :estado WHERE id = :device_id"),
            {"estado": estado, "device_id": parsed.device_id},
        )
    if result.rowcount == 0:
        logger.warning("status_device_desconocido", device_id=parsed.device_id)
    else:
        logger.info("status_actualizado", device_id=parsed.device_id, estado=estado)


async def handle_telemetry(parsed: ParsedTopic, payload: bytes) -> None:
    # TODO: persistir en usage_events cuando exista POST /sessions y el
    # payload traiga session_id — hoy el dispositivo no tiene con qué
    # sesión asociar el evento. Por ahora solo se loguea.
    logger.info(
        "telemetry_recibida",
        empresa_id=parsed.empresa_id,
        device_id=parsed.device_id,
        payload=payload.decode("utf-8", errors="replace"),
    )
