"""Mismo canal Redis que app/mqtt_outbound.py de api-core y
app/outbound.py de mqtt-bridge/billing-worker — publica acá, mqtt-bridge
reenvía por MQTT. No se repite código entre servicios a propósito (cada
uno es desplegable por separado, sin paquete compartido)."""

import json
from typing import Any

from redis.asyncio import Redis

from app.config import settings

CHANNEL = "mqtt:outbound"


async def publish_outbound(
    *, empresa_id: str, device_id: str, topic_suffix: str, payload: dict[str, Any]
) -> None:
    redis = Redis.from_url(settings.redis_url)
    try:
        await redis.publish(
            CHANNEL,
            json.dumps(
                {
                    "empresa_id": empresa_id,
                    "device_id": device_id,
                    "topic_suffix": topic_suffix,
                    "payload": payload,
                }
            ),
        )
    finally:
        await redis.aclose()
