"""Puente entre el broker EMQX y el backend — única conexión persistente al
broker (ver docs/arquitectura-plataforma-pagos-qr.md §2 y §3.2).

- device -> backend: heartbeat/status/telemetry actualizan `devices` en
  Postgres (app/handlers.py).
- backend -> device: escucha el canal Redis "mqtt:outbound" y republica en
  el topic MQTT correspondiente (app/outbound.py) — lo usarán
  payments-worker/billing-worker cuando estén implementados.
- offline por timeout: barrido periódico que marca `offline` cualquier
  device sin heartbeat reciente, más allá del LWT (app/offline_sweep.py).
"""

import asyncio

import structlog

from app.config import settings
from app.mqtt import build_client
from app.offline_sweep import run_offline_sweep_loop
from app.outbound import run_outbound_listener

structlog.configure(
    processors=[structlog.processors.format_exc_info, structlog.processors.JSONRenderer()]
)
logger = structlog.get_logger()


async def main() -> None:
    client = build_client()
    await client.connect(settings.mqtt_host, settings.mqtt_port)

    try:
        await asyncio.gather(run_outbound_listener(client), run_offline_sweep_loop())
    finally:
        await client.disconnect()


if __name__ == "__main__":
    asyncio.run(main())
