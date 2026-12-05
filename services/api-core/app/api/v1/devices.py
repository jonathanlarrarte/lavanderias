import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_empresa_id, get_db_for_current_empresa
from app.billing_helpers import ensure_device_license
from app.db import get_admin_db
from app.models import Company, Device, DeviceLicense, PricingPlan
from app.models.enums import LicenseStatus
from app.payment_sessions import create_payment_session
from app.schemas.device import DeviceCreate, DeviceOut
from app.schemas.storefront import (
    DeviceCheckoutCreate,
    DeviceCheckoutOut,
    StorefrontOut,
    StorefrontPlan,
)

router = APIRouter(prefix="/devices", tags=["devices"])


@router.get("", response_model=list[DeviceOut])
async def list_devices(
    db: AsyncSession = Depends(get_db_for_current_empresa),
) -> list[Device]:
    result = await db.execute(select(Device))
    return list(result.scalars().all())


@router.post("", response_model=DeviceOut, status_code=status.HTTP_201_CREATED)
async def create_device(
    payload: DeviceCreate,
    empresa_id: uuid.UUID = Depends(get_current_empresa_id),
    db: AsyncSession = Depends(get_db_for_current_empresa),
) -> Device:
    device = Device(empresa_id=empresa_id, tipo=payload.tipo, ubicacion=payload.ubicacion)
    db.add(device)
    await db.flush()
    await ensure_device_license(db, empresa_id, device.id)
    await db.refresh(device)
    return device


@router.get("/{device_id}", response_model=DeviceOut)
async def get_device(
    device_id: uuid.UUID,
    db: AsyncSession = Depends(get_db_for_current_empresa),
) -> Device:
    device = await db.get(Device, device_id)
    if device is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Dispositivo no encontrado"
        )
    return device


@router.get("/{device_id}/storefront", response_model=StorefrontOut)
async def get_device_storefront(
    device_id: uuid.UUID, db: AsyncSession = Depends(get_admin_db)
) -> StorefrontOut:
    """Sin auth — es lo que muestra checkout-web en /d/{device_id}, la
    página fija que el device tiene siempre codificada en su pantalla (ver
    device-agent/app/display.py). Bypass de RLS necesario acá: device_id es
    público, pero todavía no se sabe la empresa hasta buscarlo — mismo
    patrón que get_current_empresa_id en app/api/deps.py."""
    device = await db.get(Device, device_id)
    if device is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Dispositivo no encontrado"
        )
    company = await db.get(Company, device.empresa_id)
    assert company is not None

    # device_id = null en pricing_plans significa "aplica a cualquier
    # device de la empresa" (ver services/api-core/app/schemas/pricing_plan.py)
    # — la vidriera tiene que mostrar los dos tipos de plan juntos.
    result = await db.execute(
        select(PricingPlan).where(
            PricingPlan.empresa_id == device.empresa_id,
            or_(PricingPlan.device_id == device_id, PricingPlan.device_id.is_(None)),
        )
    )
    planes = result.scalars().all()

    return StorefrontOut(
        empresa_nombre=company.nombre,
        device_tipo=device.tipo,
        device_ubicacion=device.ubicacion,
        device_estado=device.estado,
        planes=[
            StorefrontPlan(
                id=p.id,
                nombre=p.nombre,
                modalidad=p.modalidad,
                valor=p.valor,
                precio_centavos=p.precio_centavos,
            )
            for p in planes
        ],
    )


@router.post(
    "/{device_id}/checkout", response_model=DeviceCheckoutOut, status_code=status.HTTP_201_CREATED
)
async def start_device_checkout(
    device_id: uuid.UUID,
    payload: DeviceCheckoutCreate,
    db: AsyncSession = Depends(get_admin_db),
) -> DeviceCheckoutOut:
    """Sin auth — lo llama checkout-web cuando el cliente elige un plan en
    la vidriera del device y toca "Continuar". Mismo motivo de bypass de
    RLS que get_device_storefront. A diferencia de POST /sessions (que
    confía en que el caller ya validó todo con su API key), acá se
    revalida todo desde cero: nada impide que alguien arme esta request a
    mano con cualquier plan/device."""
    device = await db.get(Device, device_id)
    if device is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Dispositivo no encontrado"
        )

    license_result = await db.execute(
        select(DeviceLicense.estado).where(DeviceLicense.device_id == device.id)
    )
    if license_result.scalar_one_or_none() == LicenseStatus.suspendido:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Servicio suspendido — la empresa tiene facturación vencida con la plataforma",
        )

    plan = await db.get(PricingPlan, payload.pricing_plan_id)
    if (
        plan is None
        or plan.empresa_id != device.empresa_id
        or (plan.device_id is not None and plan.device_id != device.id)
    ):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Plan de precio no encontrado"
        )

    session = await create_payment_session(
        db, empresa_id=device.empresa_id, device=device, plan=plan
    )
    checkout_url = session.checkout_url
    qr_token = session.qr_token
    await db.commit()
    return DeviceCheckoutOut(qr_token=qr_token, checkout_url=checkout_url)
