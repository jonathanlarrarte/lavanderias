import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

from app.models.enums import PricingModalidad


class PricingPlanCreate(BaseModel):
    device_id: uuid.UUID | None = None  # None = aplica a cualquier device de la empresa
    nombre: str
    modalidad: PricingModalidad = PricingModalidad.tiempo
    valor: int  # minutos del ciclo (el relé queda activo todo ese tiempo)
    precio_centavos: int
    descripcion: str | None = Field(default=None, max_length=60)  # "Fría", "40°"


class PricingPlanUpdate(BaseModel):
    """PATCH — todos opcionales a propósito, mismo criterio que
    CompanyEfipayUpdate: un campo ausente del body deja el valor ya
    guardado intacto. `device_id` no es editable acá (cambiar a qué
    device aplica un plan es un cambio distinto, no una corrección de
    nombre/precio/tiempo — se borra y se crea de nuevo si hace falta)."""

    nombre: str | None = None
    modalidad: PricingModalidad | None = None
    valor: int | None = None
    precio_centavos: int | None = None
    descripcion: str | None = Field(default=None, max_length=60)


class PricingPlanOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    device_id: uuid.UUID | None
    nombre: str
    modalidad: PricingModalidad
    valor: int
    precio_centavos: int
    descripcion: str | None
    created_at: datetime
