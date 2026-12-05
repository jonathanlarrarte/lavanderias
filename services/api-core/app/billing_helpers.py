"""Helpers compartidos entre el alta de devices por super-admin
(app/api/v1/companies.py) y por API key (app/api/v1/devices.py) — ambos
caminos tienen que crear la misma licencia."""

import uuid

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import CompanySubscription, DeviceLicense
from app.models.enums import LicenseStatus, SubscriptionStatus


async def ensure_device_license(
    db: AsyncSession, empresa_id: uuid.UUID, device_id: uuid.UUID
) -> None:
    """Si la empresa tiene una suscripción activa, crea el device_license
    correspondiente (§6 del doc: "Al enrolar, el backend también crea
    automáticamente el registro en device_licenses"). Si todavía no tiene
    ninguna suscripción, no crea nada — el device queda sin license, lo
    cual es sencillamente "sin restricción" para POST /sessions (ver ahí)
    hasta que la empresa se suscriba."""
    result = await db.execute(
        select(CompanySubscription)
        .where(
            CompanySubscription.empresa_id == empresa_id,
            CompanySubscription.estado == SubscriptionStatus.activa,
        )
        .order_by(CompanySubscription.fecha_inicio.desc())
        .limit(1)
    )
    subscription = result.scalar_one_or_none()
    if subscription is None:
        return

    db.add(
        DeviceLicense(
            device_id=device_id,
            company_subscription_id=subscription.id,
            estado=LicenseStatus.activo,
        )
    )
    await db.flush()
