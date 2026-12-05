import uuid
from datetime import UTC, datetime

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_empresa_id, get_db_for_current_empresa
from app.models import Device, DeviceLicense, PaymentSession, PricingPlan
from app.models.enums import LicenseStatus, SessionStatus
from app.mqtt_outbound import publish_outbound
from app.payment_sessions import create_payment_session
from app.schemas.session import SessionCreate, SessionOut

router = APIRouter(prefix="/sessions", tags=["sessions"])


@router.post("", response_model=SessionOut, status_code=status.HTTP_201_CREATED)
async def create_session(
    payload: SessionCreate,
    empresa_id: uuid.UUID = Depends(get_current_empresa_id),
    db: AsyncSession = Depends(get_db_for_current_empresa),
) -> PaymentSession:
    """Lo llama el dispositivo (X-API-Key) para iniciar un cobro (§3.4 del
    doc). checkout_url es un mock explícito — OAuth Connect de Mercado Pago
    todavía no existe (bloqueado por la cuenta developer, ver README). El
    resto del flujo (QR -> pago -> activación) ya es real de punta a punta."""
    device = await db.get(Device, payload.device_id)
    if device is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Dispositivo no encontrado"
        )

    # device_licenses no tiene RLS (no cuelga de empresa_id) — pero como ya
    # sabemos que `device` es de esta empresa (recién pasó la búsqueda de
    # arriba, con RLS activo), filtrar por device_id alcanza y es seguro.
    license_result = await db.execute(
        select(DeviceLicense.estado).where(DeviceLicense.device_id == device.id)
    )
    license_estado = license_result.scalar_one_or_none()
    if license_estado == LicenseStatus.suspendido:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Servicio suspendido — la empresa tiene facturación vencida con la plataforma",
        )

    plan = await db.get(PricingPlan, payload.pricing_plan_id)
    if plan is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Plan de precio no encontrado"
        )
    if plan.device_id is not None and plan.device_id != device.id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Ese plan de precio no aplica a este dispositivo",
        )

    session = await create_payment_session(db, empresa_id=empresa_id, device=device, plan=plan)
    await db.refresh(session)
    return session


@router.get("/{session_id}", response_model=SessionOut)
async def get_session(
    session_id: uuid.UUID,
    empresa_id: uuid.UUID = Depends(get_current_empresa_id),
    db: AsyncSession = Depends(get_db_for_current_empresa),
) -> PaymentSession:
    """Polling de respaldo si el dispositivo se pierde el push de MQTT
    (§3.4). Expira perezosamente: si ya pasó expira_at y seguía pendiente,
    la marca expirada acá mismo y avisa al device por MQTT."""
    session = await db.get(PaymentSession, session_id)
    if session is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Sesión no encontrada")

    if session.estado == SessionStatus.pendiente and datetime.now(UTC) >= session.expira_at:
        session.estado = SessionStatus.expirado
        await db.flush()
        await db.refresh(session)
        await publish_outbound(
            empresa_id=str(empresa_id),
            device_id=str(session.device_id),
            topic_suffix=f"sessions/{session.id}",
            payload={"estado": "expirado"},
        )

    return session
