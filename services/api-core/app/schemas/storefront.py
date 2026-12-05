import uuid

from pydantic import BaseModel

from app.models.enums import DeviceStatus, DeviceType, PricingModalidad


class StorefrontPlan(BaseModel):
    id: uuid.UUID
    nombre: str
    modalidad: PricingModalidad
    valor: int
    precio_centavos: int


class StorefrontOut(BaseModel):
    """Lo que ve checkout-web en /d/{device_id} — la "vidriera" fija que el
    device muestra siempre en pantalla (ver device-agent/app/display.py).
    Sin auth: device_id no es un secreto, es un identificador público (como
    el nombre de un local) — lo sensible (mover plata) pasa recién en
    POST /devices/{id}/checkout, y ESE endpoint sí valida todo de nuevo."""

    empresa_nombre: str
    device_tipo: DeviceType
    device_ubicacion: str | None
    device_estado: DeviceStatus
    planes: list[StorefrontPlan]


class DeviceCheckoutCreate(BaseModel):
    pricing_plan_id: uuid.UUID


class DeviceCheckoutOut(BaseModel):
    qr_token: str
    checkout_url: str
