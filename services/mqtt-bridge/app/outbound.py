"""Canal backend -> dispositivo.

payments-worker y billing-worker (hoy stubs, ver sus TODOs) van a publicar acá
cuando confirmen un pago o suspendan una licencia, en vez de hablar MQTT
directo — mqtt-bridge es la única conexión persistente al broker (§3.2).

Formato del mensaje en el canal Redis "mqtt:outbound" (JSON):
    {"empresa_id": "...", "device_id": "...", "topic_suffix": "sessions/<id>" | "commands" | "license",
     "payload": {...}}

Mientras esos workers no estén implementados, se puede probar el bridge
publicando a mano:
    redis-cli PUBLISH mqtt:outbound '{"empresa_id":"...","device_id":"...","topic_suffix":"license","payload":{"estado":"activo"}}'
"""

import json

import structlog
from gmqtt import Client as MQTTClient
from redis.asyncio import Redis
from sqlalchemy import text

from app.config import settings
from app.db import tenant_connection
from app.topics import build

logger = structlog.get_logger()

CHANNEL = "mqtt:outbound"


async def _enrutar(empresa_id: str, device_id: str, payload: dict) -> tuple[str, dict]:
    """La segunda máquina de una Pi (devices.principal_id, alembic 0017) no
    tiene conexión MQTT propia: sus mensajes van por el topic de la Pi con
    `canal: 2`, para que el agente encienda el relé correcto."""
    async with tenant_connection(empresa_id) as conn:
        fila = (
            await conn.execute(
                text("SELECT principal_id, canal FROM devices WHERE id = :id"), {"id": device_id}
            )
        ).first()
    if fila is None or fila.principal_id is None:
        return device_id, payload
    return str(fila.principal_id), {**payload, "canal": fila.canal}


async def run_outbound_listener(mqtt_client: MQTTClient) -> None:
    redis = Redis.from_url(settings.redis_url)
    pubsub = redis.pubsub()
    await pubsub.subscribe(CHANNEL)
    logger.info("redis_outbound_escuchando", channel=CHANNEL)

    async for message in pubsub.listen():
        if message["type"] != "message":
            continue
        try:
            data = json.loads(message["data"])
            device_id, payload_dict = await _enrutar(
                data["empresa_id"], data["device_id"], data["payload"]
            )
            topic = build(
                empresa_id=data["empresa_id"],
                device_id=device_id,
                suffix=data["topic_suffix"],
            )
            payload = json.dumps(payload_dict).encode("utf-8")
            mqtt_client.publish(topic, payload, qos=1)
            logger.info("outbound_publicado", topic=topic)
        except Exception:
            logger.exception("error_procesando_outbound", raw=message.get("data"))
