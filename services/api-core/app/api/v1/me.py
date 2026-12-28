"""Portal self-service de una empresa — todo lo que antes solo podía
configurar un super-admin (dar de alta dispositivos, planes de precio) para
CADA empresa (app/api/v1/companies.py), acá lo hace la empresa misma sobre
SU PROPIA cuenta. Ningún endpoint acá recibe un empresa_id por parámetro:
sale del JWT (ver require_empresa_user en app/api/deps.py) y de ahí en más
Row-Level Security hace el resto — ni siquiera hace falta filtrar a mano,
`select(Device)` ya solo devuelve los de esta empresa."""

import uuid
from datetime import UTC, datetime

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_db_for_empresa_user, require_empresa_admin, require_empresa_user
from app.billing_helpers import ensure_device_license
from app.ca import sign_device_csr
from app.maquinas import agregar_segunda, avisar_config, limpiar_sede, poner_sede
from app.models import (
    Company,
    CompanySubscription,
    Device,
    DeviceEnrollment,
    PricingPlan,
    SubscriptionPlan,
)
from app.models.enums import EnrollmentStatus, SubscriptionStatus
from app.schemas.device import (
    DeviceCreate,
    DeviceOut,
    DevicePulseUpdate,
    SedeUpdate,
    SegundaMaquinaIn,
)
from app.schemas.company import InicioCicloUpdate
from app.schemas.enrollment import EnrollmentLink
from app.schemas.me import MeCompanyOut
from app.schemas.pricing_plan import PricingPlanCreate, PricingPlanOut, PricingPlanUpdate
from app.schemas.stats import CompanyStatsOut
from app.stats import company_stats

router = APIRouter(prefix="/me", tags=["me"])


async def _active_plan(empresa_id: uuid.UUID, db: AsyncSession) -> SubscriptionPlan | None:
    result = await db.execute(
        select(SubscriptionPlan)
        .join(CompanySubscription, CompanySubscription.plan_id == SubscriptionPlan.id)
        .where(
            CompanySubscription.empresa_id == empresa_id,
            CompanySubscription.estado == SubscriptionStatus.activa,
        )
        .order_by(CompanySubscription.fecha_inicio.desc())
        .limit(1)
    )
    return result.scalar_one_or_none()


async def _check_device_limit(empresa_id: uuid.UUID, db: AsyncSession) -> None:
    """Compartido entre POST /devices (alta manual) y POST /enrollments/link
    (alta con certificado real) — las dos formas de sumar un device cuentan
    para el mismo tope del plan."""
    plan = await _active_plan(empresa_id, db)
    if plan is None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Todavía no tenés un plan activo — contactá a la plataforma para suscribirte.",
        )

    current_count = (await db.execute(select(func.count()).select_from(Device))).scalar_one()
    if current_count >= plan.max_devices:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=(
                f"Tu plan ({plan.nombre}) permite hasta {plan.max_devices} dispositivos — "
                f"ya tenés {current_count}. Hablá con la plataforma para ampliarlo."
            ),
        )


@router.get("/company", response_model=MeCompanyOut)
async def get_my_company(
    empresa_id: uuid.UUID = Depends(require_empresa_user),
    db: AsyncSession = Depends(get_db_for_empresa_user),
) -> MeCompanyOut:
    company = await db.get(Company, empresa_id)
    assert company is not None  # RLS ya garantiza que existe y es la propia

    plan = await _active_plan(empresa_id, db)
    device_count = (await db.execute(select(func.count()).select_from(Device))).scalar_one()

    return MeCompanyOut(
        id=company.id,
        nombre=company.nombre,
        nit=company.nit,
        ambiente=company.ambiente,
        registro_abierto=company.registro_abierto,
        inicio_qr=company.inicio_qr,
        inicio_app=company.inicio_app,
        plan_nombre=plan.nombre if plan else None,
        max_devices=plan.max_devices if plan else 0,
        device_count=device_count,
    )


@router.get("/devices", response_model=list[DeviceOut])
async def list_my_devices(db: AsyncSession = Depends(get_db_for_empresa_user)) -> list[Device]:
    result = await db.execute(select(Device).order_by(Device.created_at.desc()))
    return list(result.scalars().all())


@router.post("/devices", response_model=DeviceOut, status_code=status.HTTP_201_CREATED)
async def create_my_device(
    payload: DeviceCreate,
    empresa_id: uuid.UUID = Depends(require_empresa_user),
    db: AsyncSession = Depends(get_db_for_empresa_user),
) -> Device:
    """A diferencia del alta por super-admin (POST /companies/{id}/devices,
    sin tope), acá SÍ se valida contra max_devices del plan activo — es el
    punto central de todo este cambio: la empresa da de alta sus propios
    dispositivos, pero solo hasta lo que le permite lo que paga. Es el
    atajo "sin certificado" (no va a poder conectarse por mTLS real) — para
    hardware de verdad, ver POST /me/enrollments/link."""
    await _check_device_limit(empresa_id, db)

    device = Device(empresa_id=empresa_id, tipo=payload.tipo, ubicacion=payload.ubicacion, 
        sede=limpiar_sede(payload.sede),
    )
    db.add(device)
    await db.flush()
    await ensure_device_license(db, empresa_id, device.id)
    await db.refresh(device)
    return device


@router.post("/enrollments/link", response_model=DeviceOut, status_code=status.HTTP_201_CREATED)
async def link_my_enrollment(
    payload: EnrollmentLink,
    empresa_id: uuid.UUID = Depends(require_empresa_user),
    db: AsyncSession = Depends(get_db_for_empresa_user),
) -> Device:
    """Equivalente self-service de POST /companies/{id}/enrollments/link —
    la empresa ingresa el código de 6 dígitos que lee de la pantalla de SU
    propio dispositivo (§6 del doc) y lo vincula sola, sin depender de que
    un super-admin lo haga por ella. `device_enrollments` no tiene RLS a
    propósito (ver app/models/enrollment.py) — la única autorización real
    acá es conocer el código que aparece en la pantalla física del
    dispositivo, igual que en la versión de super-admin."""
    await _check_device_limit(empresa_id, db)

    result = await db.execute(
        select(DeviceEnrollment).where(DeviceEnrollment.codigo == payload.codigo)
    )
    enrollment = result.scalar_one_or_none()
    if enrollment is None or enrollment.estado != EnrollmentStatus.pendiente:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail="Código inválido o ya usado"
        )
    if datetime.now(UTC) >= enrollment.expira_at:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="El código expiró — el dispositivo tiene que generar uno nuevo",
        )

    device = Device(empresa_id=empresa_id, tipo=payload.tipo, ubicacion=payload.ubicacion, 
        sede=limpiar_sede(payload.sede),
    )
    db.add(device)
    await db.flush()
    await ensure_device_license(db, empresa_id, device.id)

    try:
        cert_pem = sign_device_csr(enrollment.csr_pem, device_id=str(device.id))
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail=f"CSR inválido: {exc}"
        ) from exc

    enrollment.empresa_id = empresa_id
    enrollment.device_id = device.id
    enrollment.cert_pem = cert_pem
    enrollment.estado = EnrollmentStatus.emitido
    await db.flush()
    await db.refresh(device)
    return device


@router.patch("/devices/{device_id}", response_model=DeviceOut)
async def update_my_device_pulse(
    device_id: str,
    payload: DevicePulseUpdate,
    empresa_id: uuid.UUID = Depends(require_empresa_user),
    db: AsyncSession = Depends(get_db_for_empresa_user),
) -> Device:
    """Timing del pulso de coin-in para ESTE dispositivo — cada máquina
    física puede tolerar un timing distinto (ver README, sección
    actuadores). `null` en cualquiera de los dos campos vuelve al default
    local del device-agent (PULSE_SEG/PULSE_GAP_SEG en su .env). También
    reclasifica el `tipo` si viene en el payload (ver DevicePulseUpdate.tipo).
    RLS ya garantiza que este device es de la empresa logueada — un 404
    acá significa que no existe o no es suyo, nunca se distingue cuál."""
    device = await db.get(Device, device_id)
    if device is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Dispositivo no encontrado"
        )

    if payload.tipo is not None:
        device.tipo = payload.tipo

    device.pulso_ms = payload.pulso_ms
    device.pulso_gap_ms = payload.pulso_gap_ms
    await db.flush()
    await db.refresh(device)
    if payload.tipo is not None:
        await avisar_config(db, device)
    return device


@router.delete("/devices/{device_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_my_device(
    device_id: str, confirm_id: str, db: AsyncSession = Depends(get_db_for_empresa_user)
) -> None:
    """Irreversible — borra el device y, en cascada, sus planes de precio
    propios, sesiones, licencia y eventos de uso. `confirm_id` tiene que
    ser el UUID completo del device (mismo criterio que el equivalente de
    super-admin en app/api/v1/companies.py — `ubicacion` puede estar vacía
    o repetida, el id es lo único siempre único). RLS ya garantiza que
    este device es de la empresa logueada."""
    device = await db.get(Device, device_id)
    if device is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Dispositivo no encontrado"
        )
    if confirm_id != str(device.id):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="El ID no coincide con el del dispositivo — no se borró nada.",
        )
    if device.principal_id is not None:
        # Era la segunda máquina: la Pi vuelve a mostrar una sola.
        await avisar_config(db, device, sin=device.id)
    await db.delete(device)
    await db.flush()


@router.post(
    "/devices/{device_id}/segunda-maquina",
    response_model=DeviceOut,
    status_code=status.HTTP_201_CREATED,
)
async def add_my_second_machine(
    device_id: str,
    payload: SegundaMaquinaIn,
    empresa_id: uuid.UUID = Depends(require_empresa_user),
    db: AsyncSession = Depends(get_db_for_empresa_user),
) -> Device:
    """El "+" de la ficha del dispositivo (self-service): cuenta para el
    tope de dispositivos del plan, igual que un alta normal."""
    await _check_device_limit(empresa_id, db)
    segunda = await agregar_segunda(db, device_id, payload.tipo, payload.ubicacion)
    principal = await db.get(Device, segunda.principal_id)
    assert principal is not None
    await avisar_config(db, principal)
    return segunda


@router.get("/pricing-plans", response_model=list[PricingPlanOut])
async def list_my_pricing_plans(
    db: AsyncSession = Depends(get_db_for_empresa_user),
) -> list[PricingPlan]:
    result = await db.execute(select(PricingPlan))
    return list(result.scalars().all())


@router.post("/pricing-plans", response_model=PricingPlanOut, status_code=status.HTTP_201_CREATED)
async def create_my_pricing_plan(
    payload: PricingPlanCreate,
    empresa_id: uuid.UUID = Depends(require_empresa_user),
    db: AsyncSession = Depends(get_db_for_empresa_user),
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


@router.patch("/pricing-plans/{plan_id}", response_model=PricingPlanOut)
async def update_my_pricing_plan(
    plan_id: str, payload: PricingPlanUpdate, db: AsyncSession = Depends(get_db_for_empresa_user)
) -> PricingPlan:
    """RLS ya garantiza que este plan es de la empresa logueada — un 404
    acá significa que no existe o no es suyo, mismo criterio que
    PATCH /devices/{id}."""
    plan = await db.get(PricingPlan, plan_id)
    if plan is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Plan no encontrado")

    if payload.nombre is not None:
        plan.nombre = payload.nombre
    if payload.modalidad is not None:
        plan.modalidad = payload.modalidad
    if payload.valor is not None:
        plan.valor = payload.valor
    if payload.precio_centavos is not None:
        plan.precio_centavos = payload.precio_centavos
    if "descripcion" in payload.model_fields_set:
        plan.descripcion = payload.descripcion
    await db.flush()
    await db.refresh(plan)
    return plan


@router.delete("/pricing-plans/{plan_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_my_pricing_plan(
    plan_id: str, db: AsyncSession = Depends(get_db_for_empresa_user)
) -> None:
    plan = await db.get(PricingPlan, plan_id)
    if plan is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Plan no encontrado")
    await db.delete(plan)


@router.get("/stats", response_model=CompanyStatsOut)
async def get_my_stats(
    empresa_id: uuid.UUID = Depends(require_empresa_user),
    db: AsyncSession = Depends(get_db_for_empresa_user),
) -> CompanyStatsOut:
    return await company_stats(empresa_id, db)


@router.patch("/inicio-ciclo", response_model=InicioCicloUpdate)
async def update_inicio_ciclo(
    payload: InicioCicloUpdate,
    _admin_id: uuid.UUID = Depends(require_empresa_admin),
    empresa_id: uuid.UUID = Depends(require_empresa_user),
    db: AsyncSession = Depends(get_db_for_empresa_user),
) -> InicioCicloUpdate:
    """El admin elige cómo se inicia un ciclo en la app: escaneando el QR
    (o escribiendo el código), desde la lista de máquinas, o ambas."""
    if not (payload.inicio_qr or payload.inicio_app):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Debe quedar al menos una forma de iniciar ciclos activa",
        )
    company = await db.get(Company, empresa_id)
    assert company is not None
    company.inicio_qr = payload.inicio_qr
    company.inicio_app = payload.inicio_app
    return payload


@router.patch("/devices/{device_id}/sede", response_model=list[DeviceOut])
async def update_my_device_sede(
    device_id: str,
    payload: SedeUpdate,
    db: AsyncSession = Depends(get_db_for_empresa_user),
) -> list[Device]:
    """Sede de la Pi (y de su segunda máquina). RLS limita a la empresa."""
    device = await db.get(Device, device_id)
    if device is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Dispositivo no encontrado"
        )
    maquinas = await poner_sede(db, device, payload.sede)
    await db.flush()
    await avisar_config(db, device)
    return maquinas
