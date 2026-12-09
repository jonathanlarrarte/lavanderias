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
                WHERE id = :device_id OR principal_id = :device_id
                """
            ),
            {"device_id": parsed.device_id},
        )
    if result.rowcount == 0:
        logger.warning("heartbeat_device_desconocido", device_id=parsed.device_id)


def _filtro_canal(canal: object) -> str:
    """Qué filas toca un status publicado por la Pi (alembic 0017): canal 2
    = la segunda máquina; canal 1 = la Pi; sin canal (LWT "offline" del
    broker, agente viejo) = las dos, porque comparten conexión."""
    if canal == 2:
        return "principal_id = :device_id"
    if canal == 1:
        return "id = :device_id"
    return "(id = :device_id OR principal_id = :device_id)"


async def handle_status(parsed: ParsedTopic, payload: bytes) -> None:
    """Formatos: {"estado": "..."} (LWT del broker, agente de 1 máquina) o
    {"estados": {"1": "...", "2": "..."}} (agente SpinPay: un estado por
    canal, el 2 es la segunda máquina, ver alembic 0017)."""
    try:
        data = json.loads(payload)
        if "estados" in data:
            cambios = [(int(c), e) for c, e in dict(data["estados"]).items()]
        else:
            cambios = [(data.get("canal"), data.get("estado", ""))]
    except (json.JSONDecodeError, AttributeError, TypeError, ValueError):
        logger.warning("status_payload_invalido", device_id=parsed.device_id)
        return

    for canal, estado in cambios:
        if estado not in VALID_ESTADOS:
            logger.warning("status_invalido", device_id=parsed.device_id, estado=estado)
            continue
        async with tenant_connection(parsed.empresa_id) as conn:
            result = await conn.execute(
                text(f"UPDATE devices SET estado = :estado WHERE {_filtro_canal(canal)}"),
                {"estado": estado, "device_id": parsed.device_id},
            )
        if result.rowcount == 0:
            logger.warning("status_device_desconocido", device_id=parsed.device_id, canal=canal)
        else:
            logger.info(
                "status_actualizado", device_id=parsed.device_id, canal=canal, estado=estado
            )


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
