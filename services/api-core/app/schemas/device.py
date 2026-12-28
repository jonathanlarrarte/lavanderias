import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

from app.models.enums import DeviceStatus, DeviceType


class DeviceCreate(BaseModel):
    tipo: DeviceType
    ubicacion: str | None = None
    sede: str | None = Field(default=None, max_length=80)


class DeviceOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    codigo: str
    tipo: DeviceType
    ubicacion: str | None
    sede: str | None = None
    estado: DeviceStatus
    ultimo_heartbeat_at: datetime | None
    created_at: datetime
    pulso_ms: int | None
    pulso_gap_ms: int | None
    principal_id: uuid.UUID | None = None
    canal: int = 1


class SedeUpdate(BaseModel):
    """Sede de la Pi y de su segunda máquina. Vacío o null = sin sede."""

    sede: str | None = Field(default=None, max_length=80)


class SegundaMaquinaIn(BaseModel):
    """Agrega la máquina del canal 2 a una Pi ya enrolada."""

    tipo: DeviceType
    ubicacion: str | None = Field(default=None, max_length=255)


class DevicePulseUpdate(BaseModel):
    """`None` en `pulso_ms`/`pulso_gap_ms` = volver al default local del
    device (ver Device.pulso_ms en el modelo). Rango acotado a algo que
    tenga sentido físico — ni tan rápido que la placa de la máquina
    fusione pulsos, ni tan lento que cargar varios créditos tarde de más
    (ver README, sección de actuadores, para el detalle de por qué).

    `tipo` es aparte: no tiene nada que ver con el pulso, pero no existía
    ningún otro PATCH de dispositivo donde colgarlo — reclasificar un
    device ya dado de alta (ej. de alta a mano con el tipo equivocado, o
    una máquina reemplazada por otra de distinto tipo) sin tener que
    borrarlo y perder su certificado/historial. `None` = no tocarlo."""

    pulso_ms: int | None = Field(default=None, ge=10, le=2000)
    pulso_gap_ms: int | None = Field(default=None, ge=10, le=2000)
    tipo: DeviceType | None = None


class DeviceWithCompanyOut(DeviceOut):
    """Para la vista global de super-admin (todas las empresas a la vez)."""

    empresa_id: uuid.UUID
    empresa_nombre: str
