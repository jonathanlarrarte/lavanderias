"""Parsing/armado de topics — ver docs/arquitectura-plataforma-pagos-qr.md §2.2.

empresas/{empresa_id}/dispositivos/{device_id}/heartbeat      device -> backend
empresas/{empresa_id}/dispositivos/{device_id}/status         device -> backend
empresas/{empresa_id}/dispositivos/{device_id}/telemetry      device -> backend
empresas/{empresa_id}/dispositivos/{device_id}/commands       backend -> device
empresas/{empresa_id}/dispositivos/{device_id}/sessions/{id}  backend -> device
empresas/{empresa_id}/dispositivos/{device_id}/license        backend -> device
"""

from dataclasses import dataclass

DEVICE_TO_BACKEND_FILTERS = [
    "empresas/+/dispositivos/+/heartbeat",
    "empresas/+/dispositivos/+/status",
    "empresas/+/dispositivos/+/telemetry",
]


@dataclass(frozen=True)
class ParsedTopic:
    empresa_id: str
    device_id: str
    suffix: str  # "heartbeat" | "status" | "telemetry" | resto del path


def parse(topic: str) -> ParsedTopic | None:
    parts = topic.split("/")
    if len(parts) < 5 or parts[0] != "empresas" or parts[2] != "dispositivos":
        return None
    empresa_id, device_id = parts[1], parts[3]
    suffix = "/".join(parts[4:])
    return ParsedTopic(empresa_id=empresa_id, device_id=device_id, suffix=suffix)


def build(*, empresa_id: str, device_id: str, suffix: str) -> str:
    return f"empresas/{empresa_id}/dispositivos/{device_id}/{suffix}"
