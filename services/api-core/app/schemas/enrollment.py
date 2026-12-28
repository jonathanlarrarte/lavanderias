import uuid
from datetime import datetime

from pydantic import BaseModel, Field, ConfigDict

from app.models.enums import DeviceType, EnrollmentStatus


class EnrollmentCreate(BaseModel):
    device_serial: str
    csr_pem: str


class EnrollmentCreated(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    codigo: str
    expira_at: datetime


class EnrollmentStatusOut(BaseModel):
    id: uuid.UUID
    estado: EnrollmentStatus
    cert_pem: str | None = None
    ca_cert_pem: str | None = None
    # Sin esto el device no tiene forma de armar sus topics MQTT
    # (empresas/{empresa_id}/dispositivos/{device_id}/...) después de enrolar.
    empresa_id: uuid.UUID | None = None
    device_id: uuid.UUID | None = None
    # Para que la pantalla del dispositivo dibuje el ícono y el nombre
    # correctos (lavadora/secadora) sin otra llamada autenticada.
    tipo: DeviceType | None = None
    codigo: str | None = None
    nombre: str | None = None
    # Máquinas de esta Pi por canal (1 = este device, 2 = la segunda si
    # ya se agregó con el "+" del panel). Ver app/maquinas.py.
    maquinas: list[dict] | None = None


class EnrollmentLink(BaseModel):
    codigo: str
    tipo: DeviceType
    ubicacion: str | None = None
    sede: str | None = Field(default=None, max_length=80)
