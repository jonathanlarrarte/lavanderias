import structlog
from gmqtt import Client as MQTTClient

from app.config import settings
from app.handlers import handle_heartbeat, handle_status, handle_telemetry
from app.topics import DEVICE_TO_BACKEND_FILTERS, parse

logger = structlog.get_logger()

_HANDLERS = {
    "heartbeat": handle_heartbeat,
    "status": handle_status,
    "telemetry": handle_telemetry,
}


def build_client() -> MQTTClient:
    client = MQTTClient(settings.mqtt_client_id)

    def on_connect(client: MQTTClient, flags: int, rc: int, properties: dict) -> None:
        # gmqtt llama on_connect de forma síncrona (no lo hace `await`) — si
        # es una coroutine, gmqtt solo crea el objeto y nunca lo ejecuta.
        logger.info("mqtt_conectado", host=settings.mqtt_host, port=settings.mqtt_port)
        for topic_filter in DEVICE_TO_BACKEND_FILTERS:
            client.subscribe(topic_filter, qos=1)
            logger.info("suscrito", topic=topic_filter)

    async def on_message(
        client: MQTTClient, topic: str, payload: bytes, qos: int, properties: dict
    ) -> int:
        parsed = parse(topic)
        if parsed is None:
            logger.warning("topic_no_reconocido", topic=topic)
            return 0

        handler = _HANDLERS.get(parsed.suffix)
        if handler is None:
            logger.warning("suffix_sin_handler", topic=topic, suffix=parsed.suffix)
            return 0

        try:
            await handler(parsed, payload)
        except Exception:
            logger.exception("error_procesando_mensaje", topic=topic)
        return 0

    def on_disconnect(client: MQTTClient, packet: object, exc: object = None) -> None:
        logger.warning("mqtt_desconectado")

    client.on_connect = on_connect
    client.on_message = on_message
    client.on_disconnect = on_disconnect
    return client
