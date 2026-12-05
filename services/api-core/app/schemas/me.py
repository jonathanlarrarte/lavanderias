import uuid

from pydantic import BaseModel

from app.models.enums import CompanyAmbiente, CompanyRubro


class MeCompanyOut(BaseModel):
    """Lo que ve una empresa de sí misma en su propio portal (app/api/v1/
    me.py) — nunca expone nada de otra empresa, todo sale de una sesión ya
    scopeada por RLS vía el JWT, nunca de un id en la URL."""

    id: uuid.UUID
    nombre: str
    nit: str
    ambiente: CompanyAmbiente
    # El front usa esto para mostrar la UI propia del rubro (lavadoras/
    # secadoras animadas, ver DeviceVisualCard) y para restringir el
    # selector de Tipo al dar de alta un dispositivo — ver RUBRO_DEVICE_TIPOS.
    rubro: CompanyRubro
    plan_nombre: str | None
    max_devices: int
    device_count: int
