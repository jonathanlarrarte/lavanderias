from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app import efipay
from app.config import get_settings
from app.db import get_admin_db
from app.models import Company
from app.models.enums import SessionStatus
from app.payment_sessions import (
    expire_if_needed,
    load_session_by_qr_token,
    mark_session_paid,
    to_checkout_out,
)
from app.schemas.checkout import CheckoutOut, CheckoutPayOut

router = APIRouter(prefix="/checkout", tags=["checkout"])


@router.get("/{qr_token}", response_model=CheckoutOut)
async def get_checkout(qr_token: str, db: AsyncSession = Depends(get_admin_db)) -> CheckoutOut:
    session = await load_session_by_qr_token(qr_token, db)
    await expire_if_needed(session, db)

    # Respaldo del webhook: sin dominio/TLS todavía, Efí Pay no siempre
    # puede llamar a un webhook http plano (confirmado en la práctica).
    # checkout-web hace poll acá cada 5s (ver checkout-web/app/[token]/
    # page.tsx) — cada poll, mientras siga pendiente y ya haya un pago de
    # Efí Pay iniciado, se consulta el estado real en vez de esperar solo
    # al webhook.
    if session.estado == SessionStatus.pendiente and session.efipay_payment_id:
        company = await db.get(Company, session.empresa_id)
        assert company is not None
        estado_efipay = await efipay.check_transaction_status(session.efipay_payment_id, company)
        if estado_efipay == "Aprobada":
            await mark_session_paid(
                session,
                db,
                referencia_externa=session.efipay_payment_id,
                webhook_payload={"via": "polling_transaction_status", "status": estado_efipay},
            )
            checkout = await to_checkout_out(session, db)
            await db.commit()
            return checkout

    return await to_checkout_out(session, db)


@router.post("/{qr_token}/pay", response_model=CheckoutPayOut)
async def pay_checkout(qr_token: str, db: AsyncSession = Depends(get_admin_db)) -> CheckoutPayOut:
    """Con Efí Pay configurado (ver app/efipay.py): genera un checkout
    hosteado por Efí y devuelve `redirect_url` — la sesión queda
    `pendiente` hasta que llegue el webhook real
    (app/api/v1/webhooks.py) y la marque pagada.

    Sin Efí Pay configurado: fallback mock explícito, confirma el pago acá
    mismo sin pasar por ninguna pasarela — mismo criterio de fallback que
    display.py/actuators.py en device-agent cuando no hay hardware real."""
    session = await load_session_by_qr_token(qr_token, db)
    await expire_if_needed(session, db)

    if session.estado != SessionStatus.pendiente:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Esta sesión ya no está pendiente (estado: {session.estado.value})",
        )

    company = await db.get(Company, session.empresa_id)
    assert company is not None

    if efipay.is_configured(company):
        checkout = await to_checkout_out(session, db)
        checkout_page_url = f"{get_settings().checkout_web_base_url}/{qr_token}"
        redirect_payment = await efipay.create_redirect_payment(
            company=company,
            description=f"{checkout.plan_nombre} — QR Pagos",
            precio_centavos=checkout.precio_centavos,
            reference=qr_token,
            approved_url=checkout_page_url,
            rejected_url=checkout_page_url,
            pending_url=checkout_page_url,
            webhook_url=f"{get_settings().api_public_base_url}/api/v1/webhooks/efipay",
        )
        session.efipay_payment_id = redirect_payment.payment_id
        await db.commit()
        return CheckoutPayOut(**checkout.model_dump(), redirect_url=redirect_payment.url)

    await mark_session_paid(session, db)
    # Armar la respuesta ANTES del commit — ver README, "Lecciones", sobre
    # por qué acceder a atributos después de commit() rompió acá mismo.
    checkout = await to_checkout_out(session, db)
    await db.commit()
    return CheckoutPayOut(**checkout.model_dump(), redirect_url=None)
