import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

from app.models.enums import DeviceStatus, DeviceType


class DeviceCreate(BaseModel):
    tipo: DeviceType
    ubicacion: str | None = None


class DeviceOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    tipo: DeviceType
    ubicacion: str | None
    estado: DeviceStatus
    ultimo_heartbeat_at: datetime | None
    created_at: datetime
    pulso_ms: int | None
    pulso_gap_ms: int | None


class DevicePulseUpdate(BaseModel):
    """`None` en `pulso_ms`/`pulso_gap_ms` = volver al default local del
    device (ver Device.pulso_ms en el modelo). Rango acotado a algo que
    tenga sentido físico — ni tan rápido que la placa de la máquina
    fusione pulsos, ni tan lento que cargar varios créditos tarde de más
    (ver README, sección de actuadores, para el detalle de por qué).

    `tipo` es aparte: no tiene nada que ver con el pulso, pero no existía
    ningún otro PATCH de dispositivo donde colgarlo — reclasificar un
    device ya dado de alta (ej. de alta a mano con el tipo equivocado, o
    un rubro que cambió) sin tener que borrarlo y perder su certificado/
    historial. `None` = no tocarlo. Se valida contra el rubro de la
    empresa igual que en el alta (ver ensure_tipo_matches_rubro) — no se
    puede dejar un device con un tipo que su empresa no admite."""

    pulso_ms: int | None = Field(default=None, ge=10, le=2000)
    pulso_gap_ms: int | None = Field(default=None, ge=10, le=2000)
    tipo: DeviceType | None = None


class DeviceWithCompanyOut(DeviceOut):
    """Para la vista global de super-admin (todas las empresas a la vez)."""

    empresa_id: uuid.UUID
    empresa_nombre: str
