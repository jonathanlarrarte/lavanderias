"""Canal backend -> dispositivo (mismo canal Redis que consume mqtt-bridge,
ver services/mqtt-bridge/app/outbound.py). api-core publica acá en vez de
hablar MQTT directo — mqtt-bridge es la única conexión persistente al broker
(§3.2 del doc).
"""

import json
from functools import lru_cache
from typing import Any

from redis.asyncio import Redis

from app.config import get_settings

CHANNEL = "mqtt:outbound"


@lru_cache
def _get_redis() -> Redis:
    return Redis.from_url(get_settings().redis_url)


async def publish_outbound(
    *, empresa_id: str, device_id: str, topic_suffix: str, payload: dict[str, Any]
) -> None:
    redis = _get_redis()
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
