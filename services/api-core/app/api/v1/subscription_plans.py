from fastapi import APIRouter, Depends, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import require_super_admin
from app.db import get_admin_db
from app.models import SubscriptionPlan
from app.schemas.billing import SubscriptionPlanCreate, SubscriptionPlanOut

router = APIRouter(prefix="/subscription-plans", tags=["billing"])


@router.get(
    "", response_model=list[SubscriptionPlanOut], dependencies=[Depends(require_super_admin)]
)
async def list_subscription_plans(
    db: AsyncSession = Depends(get_admin_db),
) -> list[SubscriptionPlan]:
    result = await db.execute(select(SubscriptionPlan))
    return list(result.scalars().all())


@router.post(
    "",
    response_model=SubscriptionPlanOut,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_super_admin)],
)
async def create_subscription_plan(
    payload: SubscriptionPlanCreate, db: AsyncSession = Depends(get_admin_db)
) -> SubscriptionPlan:
    plan = SubscriptionPlan(
        nombre=payload.nombre,
        precio_mensual_centavos=payload.precio_mensual_centavos,
        incluye_soporte=payload.incluye_soporte,
        max_devices=payload.max_devices,
    )
    db.add(plan)
    await db.flush()
    await db.commit()
    return plan
