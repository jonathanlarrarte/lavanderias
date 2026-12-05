"""Lógica compartida sobre PaymentSession entre los distintos lugares que la
crean o la resuelven: app/api/v1/sessions.py (POST /sessions autenticado
con API key, para integraciones externas), app/api/v1/devices.py (POST
/devices/{id}/checkout, público — lo que usa checkout-web cuando el
cliente elige un plan en la vidriera del device), app/api/v1/checkout.py
(lo que llama el cliente final desde el celular para pagar) y
app/api/v1/webhooks.py (lo que llama Efí Pay de forma asíncrona)."""

import secrets
import uuid
from datetime import UTC, datetime, timedelta

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.models import Company, Device, PaymentSession, PricingPlan, Transaction
from app.models.enums import SessionStatus
from app.mqtt_outbound import publish_outbound
from app.schemas.checkout import CheckoutOut

SESSION_TTL_MINUTES = 5


async def load_session_by_qr_token(qr_token: str, db: AsyncSession) -> PaymentSession:
    """Sin auth — el qr_token (192 bits de entropía, secrets.token_urlsafe(24)
    en POST /sessions) es la autorización en sí. Mismo bypass de RLS que
    get_current_empresa_id en app/api/deps.py: todavía no se sabe la
    empresa hasta encontrarlo por este valor único."""
    result = await db.execute(select(PaymentSession).where(PaymentSession.qr_token == qr_token))
    session = result.scalar_one_or_none()
    if session is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Sesión no encontrada")
    return session


async def load_session_by_reference(reference: str, db: AsyncSession) -> PaymentSession | None:
    """El webhook de Efí Pay devuelve `reference` intacto — ver
    checkout.advanced_option.references[0] en el payload — es lo que
    mandamos como qr_token en `advanced_options.references` al crear el
    pago (app/efipay.py), así que el lookup es el mismo que por qr_token."""
    result = await db.execute(select(PaymentSession).where(PaymentSession.qr_token == reference))
    return result.scalar_one_or_none()


async def expire_if_needed(session: PaymentSession, db: AsyncSession) -> None:
    """Mismo patrón perezoso que GET /sessions/{id} (app/api/v1/sessions.py)
    — hace falta acá también porque el cliente puede dejar la página
    abierta mientras el código ya venció."""
    if session.estado == SessionStatus.pendiente and datetime.now(UTC) >= session.expira_at:
        session.estado = SessionStatus.expirado
        await db.flush()
        await publish_outbound(
            empresa_id=str(session.empresa_id),
            device_id=str(session.device_id),
            topic_suffix=f"sessions/{session.id}",
            payload={"estado": "expirado"},
        )
        await db.commit()


async def to_checkout_out(session: PaymentSession, db: AsyncSession) -> CheckoutOut:
    plan = await db.get(PricingPlan, session.pricing_plan_id)
    device = await db.get(Device, session.device_id)
    company = await db.get(Company, session.empresa_id)
    assert plan is not None
    assert device is not None
    assert company is not None

    return CheckoutOut(
        estado=session.estado,
        empresa_nombre=company.nombre,
        device_tipo=device.tipo,
        device_ubicacion=device.ubicacion,
        plan_nombre=plan.nombre,
        modalidad=plan.modalidad,
        valor=plan.valor,
        precio_centavos=plan.precio_centavos,
        expira_at=session.expira_at,
    )


async def create_payment_session(
    db: AsyncSession, *, empresa_id: uuid.UUID, device: Device, plan: PricingPlan
) -> PaymentSession:
    """Arma la sesión (qr_token, checkout_url, expira_at) y avisa al device
    por MQTT — usado tanto por POST /sessions (API key) como por POST
    /devices/{id}/checkout (público). NO valida que `plan` pertenezca a
    `device`/`empresa_id` ni que la licencia esté activa — eso es
    responsabilidad del caller, antes de llegar acá, porque cada entrada
    tiene una forma distinta de resolver esas dos cosas. NO hace commit."""
    qr_token = secrets.token_urlsafe(24)
    # checkout-web (servicio propio, ver docker-compose.yml) es la página
    # real que ve el cliente final al escanear el QR — GET/POST
    # /api/v1/checkout/{qr_token} le da todo lo que necesita. El pago en sí
    # todavía es un mock explícito ahí adentro si Efí Pay no está
    # configurado (ver app/efipay.py).
    checkout_url = f"{get_settings().checkout_web_base_url}/{qr_token}"
    expira_at = datetime.now(UTC) + timedelta(minutes=SESSION_TTL_MINUTES)

    session = PaymentSession(
        empresa_id=empresa_id,
        device_id=device.id,
        pricing_plan_id=plan.id,
        qr_token=qr_token,
        checkout_url=checkout_url,
        estado=SessionStatus.pendiente,
        expira_at=expira_at,
    )
    db.add(session)
    await db.flush()

    await publish_outbound(
        empresa_id=str(empresa_id),
        device_id=str(device.id),
        topic_suffix=f"sessions/{session.id}",
        payload={"estado": "pendiente", "checkout_url": checkout_url},
    )
    return session


async def mark_session_paid(
    session: PaymentSession,
    db: AsyncSession,
    *,
    referencia_externa: str | None = None,
    webhook_payload: dict | None = None,
) -> None:
    """Marca la sesión pagada, registra la Transaction, y avisa al device
    por MQTT — el mismo efecto sin importar si lo dispara el mock (sin Efí
    Pay configurado) o el webhook real. NO hace commit — el caller decide
    cuándo (ver la lección sobre acceder a atributos después de commit()
    en README, "Lecciones")."""
    plan = await db.get(PricingPlan, session.pricing_plan_id)
    device = await db.get(Device, session.device_id)
    assert plan is not None
    assert device is not None

    session.estado = SessionStatus.pagado
    db.add(
        Transaction(
            empresa_id=session.empresa_id,
            session_id=session.id,
            monto_centavos=plan.precio_centavos,
            estado="aprobado",
            referencia_externa=referencia_externa or f"mock-{uuid.uuid4()}",
            webhook_payload=webhook_payload or {"mock": True, "pasarela": "pendiente_efipay"},
        )
    )
    await db.flush()
    await publish_outbound(
        empresa_id=str(session.empresa_id),
        device_id=str(session.device_id),
        topic_suffix=f"sessions/{session.id}",
        payload={
            "estado": "pagado",
            "modalidad": plan.modalidad.value,
            "valor": plan.valor,
            # None si el device no tiene timing propio configurado —
            # device-agent cae a su default local (ver actuators.py).
            "pulso_ms": device.pulso_ms,
            "pulso_gap_ms": device.pulso_gap_ms,
        },
    )
