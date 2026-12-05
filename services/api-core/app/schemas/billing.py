import uuid
from datetime import date, datetime

from pydantic import BaseModel, ConfigDict

from app.models.enums import InvoiceStatus, SubscriptionStatus


class SubscriptionPlanCreate(BaseModel):
    nombre: str
    precio_mensual_centavos: int
    incluye_soporte: bool = False
    max_devices: int = 5


class SubscriptionPlanOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    nombre: str
    precio_mensual_centavos: int
    incluye_soporte: bool
    max_devices: int


class CompanySubscriptionCreate(BaseModel):
    plan_id: uuid.UUID


class CompanySubscriptionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    plan_id: uuid.UUID
    estado: SubscriptionStatus
    fecha_inicio: date
    proximo_cobro_at: datetime


class PlatformInvoiceOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    periodo: str
    monto_centavos: int
    estado: InvoiceStatus
    metodo_cobro: str | None
    referencia_pago: str | None
    creado_at: datetime
