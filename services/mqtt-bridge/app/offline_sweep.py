"""Corrige devices que quedaron marcados "online" (`idle`/`active`) aunque
dejaron de mandar heartbeat. El LWT del broker (`handle_status`, ver
handlers.py) cubre una desconexión TCP abrupta, pero no un proceso colgado
con el socket todavía vivo, ni un keepalive largo — sin esto, ese device
queda "online" para siempre en el panel aunque no mande nada hace horas.

Corre en un loop separado dentro de mqtt-bridge (el único servicio con una
conexión persistente al broker, dueño del estado de conectividad de
devices), en paralelo al listener de Redis en main.py.
"""

import asyncio

import structlog
from sqlalchemy import text

from app.config import settings
from app.db import admin_connection

logger = structlog.get_logger()

# Además de los que mandaron heartbeat y dejaron de hacerlo, también atrapa
# devices que nunca mandaron ninguno (ultimo_heartbeat_at IS NULL) pero ya
# pasó el umbral desde que se crearon — si no, un device jamás conectado
# queda "idle" (como si estuviera disponible) para siempre.
_SWEEP_SQL = text(
    """
    UPDATE devices
    SET estado = 'offline'
    WHERE estado IN ('idle', 'active')
      AND (
        ultimo_heartbeat_at < now() - make_interval(secs => :threshold_seg)
        OR (ultimo_heartbeat_at IS NULL AND created_at < now() - make_interval(secs => :threshold_seg))
      )
    RETURNING id
    """
)


async def _sweep_once() -> None:
    async with admin_connection() as conn:
        result = await conn.execute(_SWEEP_SQL, {"threshold_seg": settings.offline_threshold_seg})
        marked = result.scalars().all()
    if marked:
        logger.info(
            "devices_offline_por_timeout",
            count=len(marked),
            device_ids=[str(device_id) for device_id in marked],
        )


async def run_offline_sweep_loop() -> None:
    while True:
        try:
            await _sweep_once()
        except Exception:
            logger.exception("error_en_offline_sweep")
        await asyncio.sleep(settings.offline_sweep_interval_seg)
