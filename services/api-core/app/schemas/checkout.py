from datetime import datetime

from pydantic import BaseModel

from app.models.enums import DeviceType, PricingModalidad, SessionStatus


class CheckoutOut(BaseModel):
    """Lo que ve el cliente final en su celular al escanear el QR — todo
    lo que necesita para mostrar precio/duración y nada más (sin IDs
    internos: qr_token en la URL ya es el único dato que necesita)."""

    estado: SessionStatus
    empresa_nombre: str
    device_tipo: DeviceType
    device_ubicacion: str | None
    plan_nombre: str
    modalidad: PricingModalidad
    valor: int
    precio_centavos: int
    expira_at: datetime


class CheckoutPayOut(CheckoutOut):
    """Respuesta de POST /checkout/{qr_token}/pay. Si `redirect_url` viene
    seteado, el frontend tiene que mandar al cliente ahí (checkout hosteado
    de Efí Pay) — la sesión sigue `pendiente` hasta que llegue el webhook.
    Si viene `null`, ya se resolvió acá mismo (fallback mock, sin Efí Pay
    configurado) y `estado` ya refleja el resultado final."""

    redirect_url: str | None = None
