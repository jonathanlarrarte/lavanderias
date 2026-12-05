import uuid

from pydantic import BaseModel

from app.models.enums import DeviceType


class DeviceSessionStats(BaseModel):
    device_id: uuid.UUID
    tipo: DeviceType
    ubicacion: str | None
    online: bool
    total_sesiones: int
    sesiones_por_estado: dict[str, int]
    # Dinero real — de Transaction, nunca inventado. ingresos_centavos solo
    # suma transacciones estado="aprobado" (lo que de verdad entró).
    # transacciones_no_aprobadas depende de que el webhook de Efí Pay haya
    # llegado (ver app/api/v1/webhooks.py) — puede estar subcontado si no
    # llegó ninguno, nunca sobrecontado.
    ingresos_centavos: int
    transacciones_exitosas: int
    transacciones_no_aprobadas: int


class CompanyStatsOut(BaseModel):
    devices_online: int
    devices_total: int
    sesiones_total: int
    sesiones_por_estado: dict[str, int]
    ingresos_centavos: int
    transacciones_exitosas: int
    transacciones_no_aprobadas: int
    por_dispositivo: list[DeviceSessionStats]
