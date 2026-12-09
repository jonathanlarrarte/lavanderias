import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_empresa_id, get_db_for_current_empresa
from app.models import Device, PricingPlan
from app.schemas.pricing_plan import PricingPlanCreate, PricingPlanOut

router = APIRouter(prefix="/pricing-plans", tags=["pricing-plans"])


@router.get("", response_model=list[PricingPlanOut])
async def list_pricing_plans(
    db: AsyncSession = Depends(get_db_for_current_empresa),
) -> list[PricingPlan]:
    result = await db.execute(select(PricingPlan))
    return list(result.scalars().all())


@router.post("", response_model=PricingPlanOut, status_code=status.HTTP_201_CREATED)
async def create_pricing_plan(
    payload: PricingPlanCreate,
    empresa_id: uuid.UUID = Depends(get_current_empresa_id),
    db: AsyncSession = Depends(get_db_for_current_empresa),
) -> PricingPlan:
    if payload.device_id is not None:
        device = await db.get(Device, payload.device_id)
        if device is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail="Dispositivo no encontrado"
            )

    plan = PricingPlan(
        empresa_id=empresa_id,
        device_id=payload.device_id,
        nombre=payload.nombre,
        modalidad=payload.modalidad,
        valor=payload.valor,
        precio_centavos=payload.precio_centavos,
        descripcion=payload.descripcion,
    )
    db.add(plan)
    await db.flush()
    await db.refresh(plan)
    return plan
