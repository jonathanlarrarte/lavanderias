"""Endpoints cross-tenant de super-admin (JWT). Separados de app/api/v1/devices.py
a propósito: ese router es la API de integración por empresa (X-API-Key,
lo que usa el dispositivo/firmware); este es para el panel admin, que ve
todas las empresas a la vez."""

import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import require_super_admin
from app.db import get_admin_db
from app.models import Company, Device, PricingPlan
from app.payment_sessions import create_payment_session
from app.schemas.device import DeviceWithCompanyOut
from app.schemas.pricing_plan import PricingPlanOut

router = APIRouter(prefix="/admin", tags=["admin"])


@router.get(
    "/devices",
    response_model=list[DeviceWithCompanyOut],
    dependencies=[Depends(require_super_admin)],
)
async def list_all_devices(db: AsyncSession = Depends(get_admin_db)) -> list[DeviceWithCompanyOut]:
    result = await db.execute(
        select(Device, Company.nombre)
        .join(Company, Company.id == Device.empresa_id)
        .order_by(Device.created_at.desc())
    )
    return [
        DeviceWithCompanyOut(
            id=device.id,
            codigo=device.codigo,
            tipo=device.tipo,
            ubicacion=device.ubicacion,
            estado=device.estado,
            ultimo_heartbeat_at=device.ultimo_heartbeat_at,
            created_at=device.created_at,
            pulso_ms=device.pulso_ms,
            pulso_gap_ms=device.pulso_gap_ms,
            empresa_id=device.empresa_id,
            empresa_nombre=empresa_nombre,
        )
        for device, empresa_nombre in result.all()
    ]


@router.get(
    "/devices/{device_id}/pricing-plans",
    response_model=list[PricingPlanOut],
    dependencies=[Depends(require_super_admin)],
)
async def list_device_pricing_plans_for_lab(
    device_id: str, db: AsyncSession = Depends(get_admin_db)
) -> list[PricingPlan]:
    """Para el módulo Lab (app/api/v1/admin.py) — plantea la misma pregunta
    que cualquier checkout real: qué planes puede usar este device
    (propios + los de la empresa marcados device_id=null)."""
    device = await db.get(Device, device_id)
    if device is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Dispositivo no encontrado"
        )

    result = await db.execute(
        select(PricingPlan).where(
            PricingPlan.empresa_id == device.empresa_id,
            (PricingPlan.device_id == device_id) | (PricingPlan.device_id.is_(None)),
        )
    )
    return list(result.scalars().all())


class LabTestSessionCreate(BaseModel):
    pricing_plan_id: uuid.UUID


class LabTestSessionOut(BaseModel):
    checkout_url: str
    qr_token: str


@router.post(
    "/devices/{device_id}/test-session",
    response_model=LabTestSessionOut,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_super_admin)],
)
async def create_lab_test_session(
    device_id: str, payload: LabTestSessionCreate, db: AsyncSession = Depends(get_admin_db)
) -> LabTestSessionOut:
    """Dispara una sesión de cobro real (QR real en la pantalla del device,
    checkout-web real, Efí Pay real si está configurado) contra CUALQUIER
    device — pensado para el dispositivo de laboratorio (hoy: el de
    unyrealsoft), para poder probar el flujo completo sin necesitar una
    API key ni un cliente de verdad. No es un mock: es el mismo camino que
    POST /sessions (con API key), solo que autenticado como super-admin."""
    device = await db.get(Device, device_id)
    if device is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Dispositivo no encontrado"
        )

    plan = await db.get(PricingPlan, payload.pricing_plan_id)
    if plan is None or str(plan.empresa_id) != str(device.empresa_id):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Plan de precio no válido para este dispositivo",
        )
    if plan.device_id is not None and str(plan.device_id) != device_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail="Ese plan no aplica a este dispositivo"
        )

    session = await create_payment_session(
        db, empresa_id=device.empresa_id, device=device, plan=plan
    )
    result = LabTestSessionOut(checkout_url=session.checkout_url, qr_token=session.qr_token)
    await db.commit()
    return result
