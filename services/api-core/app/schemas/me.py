import uuid

from pydantic import BaseModel

from app.models.enums import CompanyAmbiente


class MeCompanyOut(BaseModel):
    """Lo que ve una empresa de sí misma en su propio portal (app/api/v1/
    me.py) — nunca expone nada de otra empresa, todo sale de una sesión ya
    scopeada por RLS vía el JWT, nunca de un id en la URL."""

    id: uuid.UUID
    nombre: str
    nit: str
    ambiente: CompanyAmbiente
    registro_abierto: bool
    inicio_qr: bool
    inicio_app: bool
    plan_nombre: str | None
    max_devices: int
    device_count: int
