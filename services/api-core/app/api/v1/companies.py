import secrets
from datetime import UTC, date, datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import require_super_admin
from app.billing_helpers import ensure_device_license
from app.ca import sign_device_csr
from app.core.crypto import encrypt_secret
from app.core.security import generate_api_key, hash_password
from app.db import get_admin_db
from app.maquinas import agregar_segunda, config_pi, enviar_config, limpiar_sede, poner_sede
from app.models import (
    ApiKey,
    Company,
    CompanySubscription,
    Device,
    DeviceEnrollment,
    DeviceLicense,
    PlatformInvoice,
    PricingPlan,
    SubscriptionPlan,
    User,
)
from app.models.enums import (
    EnrollmentStatus,
    InvoiceStatus,
    LicenseStatus,
    SubscriptionStatus,
    UserRole,
)
from app.mqtt_outbound import publish_outbound
from app.schemas.billing import (
    CompanySubscriptionCreate,
    CompanySubscriptionOut,
    PlatformInvoiceOut,
)
from app.schemas.company import (
    ApiKeyCreate,
    ApiKeyCreated,
    ApiKeyOut,
    CompanyAmbienteUpdate,
    CompanyCreate,
    CompanyCreated,
    CompanyEfipayUpdate,
    CompanyOut,
    CompanyRegistroUpdate,
    CompanyUserCreate,
    CompanyUserCreated,
    CompanyUserOut,
    CompanyUserPasswordReset,
    CompanyUserUpdate,
)
from app.schemas.device import DeviceCreate, DeviceOut, DevicePulseUpdate, SegundaMaquinaIn, SedeUpdate
from app.schemas.enrollment import EnrollmentLink
from app.schemas.pricing_plan import PricingPlanCreate, PricingPlanOut, PricingPlanUpdate
from app.schemas.stats import CompanyStatsOut
from app.stats import company_stats

router = APIRouter(prefix="/companies", tags=["companies"])

SUBSCRIPTION_PERIOD_DAYS = 30


def _apply_efipay_fields(
    company: Company,
    *,
    efipay_client_id: str | None,
    efipay_client_secret: str | None,
    efipay_webhook_token: str | None,
    efipay_office_id: str | None,
) -> None:
    """Comparte la lógica de cifrar-antes-de-guardar entre el alta de
    empresa y PATCH /{empresa_id}/efipay — `None` en client_secret/
    webhook_token significa "no la mandaron en este request", nunca "borrar
    la que ya había" (ver CompanyEfipayUpdate y su uso con
    exclude_unset=True)."""
    if efipay_client_id is not None:
        company.efipay_client_id = efipay_client_id
    if efipay_client_secret is not None:
        company.efipay_client_secret_encrypted = encrypt_secret(efipay_client_secret)
    if efipay_webhook_token is not None:
        company.efipay_webhook_token_encrypted = encrypt_secret(efipay_webhook_token)
    if efipay_office_id is not None:
        company.efipay_office_id = efipay_office_id
    if any(
        v is not None
        for v in (efipay_client_id, efipay_client_secret, efipay_webhook_token, efipay_office_id)
    ):
        company.efipay_configured_at = datetime.now(UTC)


@router.get("", response_model=list[CompanyOut], dependencies=[Depends(require_super_admin)])
async def list_companies(db: AsyncSession = Depends(get_admin_db)) -> list[Company]:
    result = await db.execute(select(Company).order_by(Company.created_at.desc()))
    return list(result.scalars().all())


@router.post(
    "",
    response_model=CompanyCreated,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_super_admin)],
)
async def create_company(
    payload: CompanyCreate, db: AsyncSession = Depends(get_admin_db)
) -> CompanyCreated:
    """Da de alta la empresa Y su primer usuario (empresa_admin) en el mismo
    paso — la empresa nunca se autoregistra sola, siempre arranca acá. La
    contraseña temporal se genera al azar y se devuelve UNA sola vez en la
    respuesta (mismo criterio que ApiKeyCreated: no se puede recuperar
    después, hay que pasársela a la empresa en el momento)."""
    company = Company(nombre=payload.nombre, nit=payload.nit, ambiente=payload.ambiente)
    _apply_efipay_fields(
        company,
        efipay_client_id=payload.efipay_client_id,
        efipay_client_secret=payload.efipay_client_secret,
        efipay_webhook_token=payload.efipay_webhook_token,
        efipay_office_id=payload.efipay_office_id,
    )
    db.add(company)
    try:
        # flush (no commit) para poblar created_at vía RETURNING mientras el
        # bypass de RLS de esta transacción sigue activo; con
        # expire_on_commit=False el valor sobrevive al commit sin refresh().
        await db.flush()
    except IntegrityError as exc:
        await db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT, detail="Ya existe una empresa con ese NIT"
        ) from exc

    temp_password = secrets.token_urlsafe(9)
    admin_user = User(
        empresa_id=company.id,
        email=payload.admin_email,
        rol=UserRole.empresa_admin,
        password_hash=hash_password(temp_password),
    )
    db.add(admin_user)
    try:
        await db.flush()
    except IntegrityError as exc:
        await db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT, detail="Ya existe un usuario con ese email"
        ) from exc

    await db.commit()
    return CompanyCreated(
        id=company.id,
        nombre=company.nombre,
        nit=company.nit,
        ambiente=company.ambiente,
        registro_abierto=company.registro_abierto,
        created_at=company.created_at,
        efipay_configured=company.efipay_configured,
        admin_email=admin_user.email,
        admin_temp_password=temp_password,
    )


@router.post(
    "/{empresa_id}/api-keys",
    response_model=ApiKeyCreated,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_super_admin)],
)
async def create_api_key(
    empresa_id: str, payload: ApiKeyCreate, db: AsyncSession = Depends(get_admin_db)
) -> ApiKeyCreated:
    company = await db.get(Company, empresa_id)
    if company is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Empresa no encontrada")

    raw_key, key_hash = generate_api_key()
    api_key = ApiKey(empresa_id=company.id, key_hash=key_hash, label=payload.label)
    db.add(api_key)
    await db.flush()
    await db.commit()

    return ApiKeyCreated(
        id=api_key.id, label=api_key.label, created_at=api_key.created_at, api_key=raw_key
    )


@router.get("/{empresa_id}", response_model=CompanyOut, dependencies=[Depends(require_super_admin)])
async def get_company(empresa_id: str, db: AsyncSession = Depends(get_admin_db)) -> Company:
    company = await db.get(Company, empresa_id)
    if company is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Empresa no encontrada")
    return company


@router.delete(
    "/{empresa_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    dependencies=[Depends(require_super_admin)],
)
async def delete_company(
    empresa_id: str, confirm_nombre: str, db: AsyncSession = Depends(get_admin_db)
) -> None:
    """Irreversible — borra la empresa y, en CASCADA a nivel de base de
    datos (ON DELETE CASCADE en cada FK a companies.id, ver TenantMixin),
    todos sus devices, sesiones, transacciones, usuarios, api keys,
    suscripción y facturas. No hay soft-delete ni backup automático.

    `confirm_nombre` tiene que matchear EXACTO el nombre de la empresa —
    no alcanza con clickear el botón en el panel. Esto protege tanto del
    typo humano (un click de más) como de un script/integración que llame
    al endpoint por error sin ese cuidado explícito."""
    company = await db.get(Company, empresa_id)
    if company is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Empresa no encontrada")
    if confirm_nombre != company.nombre:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="El nombre no coincide con el de la empresa — no se borró nada.",
        )
    await db.delete(company)
    await db.commit()


@router.patch(
    "/{empresa_id}/registro",
    response_model=CompanyOut,
    dependencies=[Depends(require_super_admin)],
)
async def update_company_registro(
    empresa_id: str, payload: CompanyRegistroUpdate, db: AsyncSession = Depends(get_admin_db)
) -> Company:
    """Abre/cierra el registro de arrendatarios desde la PWA (si la empresa
    aparece en la lista de GET /app/empresas)."""
    company = await db.get(Company, empresa_id)
    if company is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Empresa no encontrada")
    company.registro_abierto = payload.registro_abierto
    await db.commit()
    return company


@router.patch(
    "/{empresa_id}/ambiente",
    response_model=CompanyOut,
    dependencies=[Depends(require_super_admin)],
)
async def update_company_ambiente(
    empresa_id: str, payload: CompanyAmbienteUpdate, db: AsyncSession = Depends(get_admin_db)
) -> Company:
    """Prueba/producción (ver docstring de CompanyAmbiente) — hoy solo
    determina cómo se marca el checkout mock de POST /sessions. Se guarda
    aparte de create_company para que quede un cambio explícito y auditable
    (pasar una empresa a producción no debería ser un efecto secundario de
    otro formulario)."""
    company = await db.get(Company, empresa_id)
    if company is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Empresa no encontrada")
    company.ambiente = payload.ambiente
    await db.commit()
    return company


@router.patch(
    "/{empresa_id}/efipay",
    response_model=CompanyOut,
    dependencies=[Depends(require_super_admin)],
)
async def update_company_efipay(
    empresa_id: str, payload: CompanyEfipayUpdate, db: AsyncSession = Depends(get_admin_db)
) -> Company:
    """Carga o rota la cuenta de Efí Pay de esta empresa — son ellas las
    recaudadoras (ver app/efipay.py), no hay una cuenta de la plataforma de
    respaldo. `exclude_unset=True`: un campo ausente del body deja el valor
    ya guardado intacto (ver CompanyEfipayUpdate)."""
    company = await db.get(Company, empresa_id)
    if company is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Empresa no encontrada")

    fields = payload.model_dump(exclude_unset=True)
    _apply_efipay_fields(
        company,
        efipay_client_id=fields.get("efipay_client_id"),
        efipay_client_secret=fields.get("efipay_client_secret"),
        efipay_webhook_token=fields.get("efipay_webhook_token"),
        efipay_office_id=fields.get("efipay_office_id"),
    )
    await db.commit()
    return company


@router.get(
    "/{empresa_id}/users",
    response_model=list[CompanyUserOut],
    dependencies=[Depends(require_super_admin)],
)
async def list_company_users(
    empresa_id: str, db: AsyncSession = Depends(get_admin_db)
) -> list[User]:
    result = await db.execute(
        select(User).where(User.empresa_id == empresa_id).order_by(User.created_at.desc())
    )
    return list(result.scalars().all())


@router.post(
    "/{empresa_id}/users",
    response_model=CompanyUserCreated,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_super_admin)],
)
async def create_company_user(
    empresa_id: str, payload: CompanyUserCreate, db: AsyncSession = Depends(get_admin_db)
) -> CompanyUserCreated:
    """Activa el login de una empresa que quedó sin ningún usuario — las
    dadas de alta antes de que `POST /companies` empezara a crear el
    primer usuario de una (ver CompanyCreate.admin_email) se quedaron sin
    forma de entrar a su propio portal (`/mi-empresa`). También sirve para
    agregar un segundo usuario (ej. un `operador` de turno) a cualquier
    empresa. Mismo criterio que ApiKeyCreated/CompanyCreated: la
    contraseña temporal se genera random y se devuelve UNA sola vez — no
    se puede recuperar después, hay que pasársela a la empresa en el
    momento."""
    company = await db.get(Company, empresa_id)
    if company is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Empresa no encontrada")
    if payload.rol == UserRole.super_admin:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No se puede crear un super_admin acá — ver POST /auth/bootstrap-superadmin",
        )

    temp_password = secrets.token_urlsafe(9)
    user = User(
        empresa_id=company.id,
        email=payload.email,
        rol=payload.rol,
        password_hash=hash_password(temp_password),
    )
    db.add(user)
    try:
        await db.flush()
    except IntegrityError as exc:
        await db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT, detail="Ya existe un usuario con ese email"
        ) from exc

    await db.commit()
    return CompanyUserCreated(email=user.email, rol=user.rol, temp_password=temp_password)


@router.patch(
    "/{empresa_id}/users/{user_id}",
    response_model=CompanyUserOut,
    dependencies=[Depends(require_super_admin)],
)
async def update_company_user(
    empresa_id: str,
    user_id: str,
    payload: CompanyUserUpdate,
    db: AsyncSession = Depends(get_admin_db),
) -> User:
    """Cambia email y/o rol de un acceso ya existente — `exclude_unset=True`
    mismo criterio que CompanyEfipayUpdate: un campo ausente del body deja
    el valor ya guardado intacto."""
    user = await db.get(User, user_id)
    if user is None or str(user.empresa_id) != empresa_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Usuario no encontrado")

    fields = payload.model_dump(exclude_unset=True)
    if fields.get("rol") == UserRole.super_admin:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No se puede pasar un acceso de empresa a super_admin acá",
        )
    if "email" in fields:
        user.email = fields["email"]
    if "rol" in fields:
        user.rol = fields["rol"]

    try:
        await db.flush()
    except IntegrityError as exc:
        await db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT, detail="Ya existe un usuario con ese email"
        ) from exc

    await db.commit()
    return user


@router.post(
    "/{empresa_id}/users/{user_id}/reset-password",
    response_model=CompanyUserPasswordReset,
    dependencies=[Depends(require_super_admin)],
)
async def reset_company_user_password(
    empresa_id: str, user_id: str, db: AsyncSession = Depends(get_admin_db)
) -> CompanyUserPasswordReset:
    """Genera una contraseña temporal nueva para un acceso que ya existe —
    para cuando la empresa la perdió u olvidó, sin tener que borrar y
    recrear el usuario (lo que le cambiaría el id y perdería su historial
    de auditoría, si llegara a existir). Mismo criterio que
    CompanyUserCreated: se devuelve UNA sola vez, no se puede recuperar
    después."""
    user = await db.get(User, user_id)
    if user is None or str(user.empresa_id) != empresa_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Usuario no encontrado")

    temp_password = secrets.token_urlsafe(9)
    user.password_hash = hash_password(temp_password)
    await db.commit()
    return CompanyUserPasswordReset(email=user.email, temp_password=temp_password)


@router.delete(
    "/{empresa_id}/users/{user_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    dependencies=[Depends(require_super_admin)],
)
async def delete_company_user(
    empresa_id: str, user_id: str, confirm_email: str, db: AsyncSession = Depends(get_admin_db)
) -> None:
    """Irreversible. `confirm_email` tiene que matchear EXACTO el email del
    usuario — mismo criterio que DELETE /companies/{id} (confirm_nombre) y
    DELETE /companies/{id}/devices/{id} (confirm_id): protege tanto del
    typo humano como de un script que llame al endpoint sin ese cuidado."""
    user = await db.get(User, user_id)
    if user is None or str(user.empresa_id) != empresa_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Usuario no encontrado")
    if confirm_email != user.email:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="El email no coincide con el del usuario — no se borró nada.",
        )
    await db.delete(user)
    await db.commit()


@router.get(
    "/{empresa_id}/api-keys",
    response_model=list[ApiKeyOut],
    dependencies=[Depends(require_super_admin)],
)
async def list_api_keys(empresa_id: str, db: AsyncSession = Depends(get_admin_db)) -> list[ApiKey]:
    # get_admin_db bypassea RLS (§3.3 del doc) — acá el filtro por empresa_id
    # lo tiene que poner la query a mano, no la policy.
    result = await db.execute(
        select(ApiKey).where(ApiKey.empresa_id == empresa_id).order_by(ApiKey.created_at.desc())
    )
    return list(result.scalars().all())


@router.get(
    "/{empresa_id}/devices",
    response_model=list[DeviceOut],
    dependencies=[Depends(require_super_admin)],
)
async def list_company_devices(
    empresa_id: str, db: AsyncSession = Depends(get_admin_db)
) -> list[Device]:
    result = await db.execute(
        select(Device).where(Device.empresa_id == empresa_id).order_by(Device.created_at.desc())
    )
    return list(result.scalars().all())


@router.post(
    "/{empresa_id}/devices",
    response_model=DeviceOut,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_super_admin)],
)
async def create_company_device(
    empresa_id: str, payload: DeviceCreate, db: AsyncSession = Depends(get_admin_db)
) -> Device:
    """Alta de device a mano desde el panel — sin certificado, sin CSR. Sigue
    existiendo como atajo rápido (para el simulador, sobre todo); el camino
    "real" para hardware de verdad es POST /{empresa_id}/enrollments/link,
    que sí exige un CSR firmado (§6 del doc)."""
    company = await db.get(Company, empresa_id)
    if company is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Empresa no encontrada")
    device = Device(empresa_id=company.id, tipo=payload.tipo, ubicacion=payload.ubicacion, 
        sede=limpiar_sede(payload.sede),
    )
    db.add(device)
    await db.flush()
    await ensure_device_license(db, company.id, device.id)
    await db.commit()
    return device


@router.patch(
    "/{empresa_id}/devices/{device_id}",
    response_model=DeviceOut,
    dependencies=[Depends(require_super_admin)],
)
async def update_company_device_pulse(
    empresa_id: str,
    device_id: str,
    payload: DevicePulseUpdate,
    db: AsyncSession = Depends(get_admin_db),
) -> Device:
    """Timing del pulso de coin-in para un dispositivo puntual — mismo
    endpoint que la empresa tiene en self-service (POST /me/devices/{id}),
    acá para cuando lo ajusta un super-admin (ej. el dispositivo de Lab).
    También reclasifica el `tipo` si viene en el payload — ver docstring
    de DevicePulseUpdate.tipo."""
    device = await db.get(Device, device_id)
    if device is None or str(device.empresa_id) != empresa_id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Dispositivo no encontrado"
        )

    if payload.tipo is not None:
        device.tipo = payload.tipo

    device.pulso_ms = payload.pulso_ms
    device.pulso_gap_ms = payload.pulso_gap_ms
    await db.flush()
    config = await config_pi(db, device) if payload.tipo is not None else None
    await db.commit()
    if config is not None:
        await enviar_config(config)
    return device


@router.delete(
    "/{empresa_id}/devices/{device_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    dependencies=[Depends(require_super_admin)],
)
async def delete_company_device(
    empresa_id: str, device_id: str, confirm_id: str, db: AsyncSession = Depends(get_admin_db)
) -> None:
    """Irreversible — borra el device y, en cascada (ON DELETE CASCADE),
    sus planes de precio propios, sesiones, licencia y eventos de uso. NO
    borra la empresa ni afecta otros devices.

    `confirm_id` tiene que ser el UUID completo del device — a diferencia
    del nombre de una empresa, `ubicacion` puede estar vacía o repetida
    entre devices, así que el único valor siempre único y sin ambigüedad
    para confirmar es el id mismo (el panel lo muestra para copiar)."""
    device = await db.get(Device, device_id)
    if device is None or str(device.empresa_id) != empresa_id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Dispositivo no encontrado"
        )
    if confirm_id != str(device.id):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="El ID no coincide con el del dispositivo — no se borró nada.",
        )
    # Era la segunda máquina: la Pi vuelve a mostrar una sola.
    config = await config_pi(db, device, sin=device.id) if device.principal_id else None
    await db.delete(device)
    await db.commit()
    if config is not None:
        await enviar_config(config)


@router.post(
    "/{empresa_id}/devices/{device_id}/segunda-maquina",
    response_model=DeviceOut,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_super_admin)],
)
async def add_company_second_machine(
    empresa_id: str,
    device_id: str,
    payload: SegundaMaquinaIn,
    db: AsyncSession = Depends(get_admin_db),
) -> Device:
    """El "+" de la ficha del dispositivo: suma la máquina del canal 2 a
    una Pi ya enrolada, sin otro código de vinculación."""
    principal = await db.get(Device, device_id)
    if principal is None or str(principal.empresa_id) != empresa_id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Dispositivo no encontrado"
        )
    segunda = await agregar_segunda(db, principal.id, payload.tipo, payload.ubicacion)
    config = await config_pi(db, principal)
    await db.commit()
    await enviar_config(config)
    return segunda


@router.get(
    "/{empresa_id}/pricing-plans",
    response_model=list[PricingPlanOut],
    dependencies=[Depends(require_super_admin)],
)
async def list_company_pricing_plans(
    empresa_id: str, db: AsyncSession = Depends(get_admin_db)
) -> list[PricingPlan]:
    result = await db.execute(
        select(PricingPlan)
        .where(PricingPlan.empresa_id == empresa_id)
        .order_by(PricingPlan.created_at.desc())
    )
    return list(result.scalars().all())


@router.post(
    "/{empresa_id}/pricing-plans",
    response_model=PricingPlanOut,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_super_admin)],
)
async def create_company_pricing_plan(
    empresa_id: str, payload: PricingPlanCreate, db: AsyncSession = Depends(get_admin_db)
) -> PricingPlan:
    """`device_id=null` = aplica a cualquier device de la empresa; si viene
    seteado, tiene que ser un device de ESTA empresa — get_admin_db bypassea
    RLS (a propósito, ver docstring de get_admin_db), así que ese chequeo
    hay que hacerlo a mano acá, a diferencia de POST /pricing-plans (la
    versión con X-API-Key, que sí queda protegida por RLS solo)."""
    company = await db.get(Company, empresa_id)
    if company is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Empresa no encontrada")

    if payload.device_id is not None:
        device = await db.get(Device, payload.device_id)
        if device is None or str(device.empresa_id) != empresa_id:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail="Dispositivo no encontrado"
            )

    plan = PricingPlan(
        empresa_id=company.id,
        device_id=payload.device_id,
        nombre=payload.nombre,
        modalidad=payload.modalidad,
        valor=payload.valor,
        precio_centavos=payload.precio_centavos,
        descripcion=payload.descripcion,
    )
    db.add(plan)
    await db.flush()
    await db.commit()
    return plan


@router.patch(
    "/{empresa_id}/pricing-plans/{plan_id}",
    response_model=PricingPlanOut,
    dependencies=[Depends(require_super_admin)],
)
async def update_company_pricing_plan(
    empresa_id: str,
    plan_id: str,
    payload: PricingPlanUpdate,
    db: AsyncSession = Depends(get_admin_db),
) -> PricingPlan:
    plan = await db.get(PricingPlan, plan_id)
    if plan is None or str(plan.empresa_id) != empresa_id:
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
    await db.commit()
    return plan


@router.delete(
    "/{empresa_id}/pricing-plans/{plan_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    dependencies=[Depends(require_super_admin)],
)
async def delete_company_pricing_plan(
    empresa_id: str, plan_id: str, db: AsyncSession = Depends(get_admin_db)
) -> None:
    plan = await db.get(PricingPlan, plan_id)
    if plan is None or str(plan.empresa_id) != empresa_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Plan no encontrado")
    await db.delete(plan)
    await db.commit()


@router.post(
    "/{empresa_id}/enrollments/link",
    response_model=DeviceOut,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_super_admin)],
)
async def link_enrollment(
    empresa_id: str, payload: EnrollmentLink, db: AsyncSession = Depends(get_admin_db)
) -> Device:
    """El admin ingresa acá el código de 6 dígitos que lee de la pantalla
    del dispositivo (§6 del doc). Crea el Device, firma el CSR que el
    dispositivo ya mandó, y deja el certificado listo para que el device lo
    retire con su próximo poll a GET /enrollments/{id}."""
    company = await db.get(Company, empresa_id)
    if company is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Empresa no encontrada")
    result = await db.execute(
        select(DeviceEnrollment).where(DeviceEnrollment.codigo == payload.codigo)
    )
    enrollment = result.scalar_one_or_none()
    if enrollment is None or enrollment.estado != EnrollmentStatus.pendiente:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail="Código inválido o ya usado"
        )
    if datetime.now(UTC) >= enrollment.expira_at:
        enrollment.estado = EnrollmentStatus.expirado
        await db.commit()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="El código expiró — el dispositivo tiene que generar uno nuevo",
        )

    device = Device(empresa_id=company.id, tipo=payload.tipo, ubicacion=payload.ubicacion, 
        sede=limpiar_sede(payload.sede),
    )
    db.add(device)
    await db.flush()
    await ensure_device_license(db, company.id, device.id)

    try:
        cert_pem = sign_device_csr(enrollment.csr_pem, device_id=str(device.id))
    except ValueError as exc:
        await db.rollback()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail=f"CSR inválido: {exc}"
        ) from exc

    enrollment.empresa_id = company.id
    enrollment.device_id = device.id
    enrollment.cert_pem = cert_pem
    enrollment.estado = EnrollmentStatus.emitido
    await db.flush()
    await db.commit()
    return device


# ============================================================
# Billing de la plataforma (§5 del doc) — suscripción y facturas
# de ESTA empresa hacia la plataforma. Nada que ver con el dinero
# de sus máquinas (eso vive en /sessions, /devices, etc.).
# ============================================================


@router.post(
    "/{empresa_id}/subscription",
    response_model=CompanySubscriptionOut,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_super_admin)],
)
async def create_company_subscription(
    empresa_id: str, payload: CompanySubscriptionCreate, db: AsyncSession = Depends(get_admin_db)
) -> CompanySubscription:
    company = await db.get(Company, empresa_id)
    if company is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Empresa no encontrada")
    plan = await db.get(SubscriptionPlan, payload.plan_id)
    if plan is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Plan de suscripción no encontrado"
        )

    subscription = CompanySubscription(
        empresa_id=company.id,
        plan_id=plan.id,
        estado=SubscriptionStatus.activa,
        fecha_inicio=date.today(),
        proximo_cobro_at=datetime.now(UTC) + timedelta(days=SUBSCRIPTION_PERIOD_DAYS),
    )
    db.add(subscription)
    await db.flush()

    # Dispositivos que la empresa ya tenía ANTES de suscribirse — les crea
    # la license retroactivamente (los nuevos ya la reciben solos, ver
    # ensure_device_license en el alta de devices).
    result = await db.execute(select(Device.id).where(Device.empresa_id == company.id))
    for (device_id,) in result.all():
        existing = await db.execute(
            select(DeviceLicense.id).where(DeviceLicense.device_id == device_id)
        )
        if existing.scalar_one_or_none() is None:
            db.add(
                DeviceLicense(
                    device_id=device_id,
                    company_subscription_id=subscription.id,
                    estado=LicenseStatus.activo,
                )
            )
    await db.flush()
    await db.commit()
    return subscription


@router.get(
    "/{empresa_id}/subscription",
    response_model=CompanySubscriptionOut | None,
    dependencies=[Depends(require_super_admin)],
)
async def get_company_subscription(
    empresa_id: str, db: AsyncSession = Depends(get_admin_db)
) -> CompanySubscription | None:
    result = await db.execute(
        select(CompanySubscription)
        .where(CompanySubscription.empresa_id == empresa_id)
        .order_by(CompanySubscription.fecha_inicio.desc())
        .limit(1)
    )
    return result.scalar_one_or_none()


@router.get(
    "/{empresa_id}/invoices",
    response_model=list[PlatformInvoiceOut],
    dependencies=[Depends(require_super_admin)],
)
async def list_invoices(
    empresa_id: str, db: AsyncSession = Depends(get_admin_db)
) -> list[PlatformInvoice]:
    result = await db.execute(
        select(PlatformInvoice)
        .where(PlatformInvoice.empresa_id == empresa_id)
        .order_by(PlatformInvoice.periodo.desc())
    )
    return list(result.scalars().all())


@router.post(
    "/{empresa_id}/invoices/{invoice_id}/pay",
    response_model=PlatformInvoiceOut,
    dependencies=[Depends(require_super_admin)],
)
async def pay_invoice(
    empresa_id: str, invoice_id: str, db: AsyncSession = Depends(get_admin_db)
) -> PlatformInvoice:
    """Marca una factura como pagada a mano (sin Preapproval real todavía —
    bloqueado por la cuenta de MP, igual que el checkout del cliente final).
    Si ya no quedan facturas vencidas para la empresa, reactiva sus
    licencias solas — el mismo chequeo que corre `billing-worker` a diario,
    pero al toque en vez de esperar al próximo ciclo."""
    invoice = await db.get(PlatformInvoice, invoice_id)
    if invoice is None or str(invoice.empresa_id) != empresa_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Factura no encontrada")

    invoice.estado = InvoiceStatus.pagada
    invoice.metodo_cobro = "manual"
    invoice.referencia_pago = f"manual-{datetime.now(UTC).isoformat()}"
    await db.flush()

    pending_vencidas = await db.execute(
        select(PlatformInvoice.id).where(
            PlatformInvoice.empresa_id == empresa_id,
            PlatformInvoice.estado == InvoiceStatus.vencida,
        )
    )
    if pending_vencidas.first() is None:
        sub_ids_result = await db.execute(
            select(CompanySubscription.id).where(CompanySubscription.empresa_id == empresa_id)
        )
        sub_ids = [row[0] for row in sub_ids_result.all()]
        if sub_ids:
            licenses_result = await db.execute(
                select(DeviceLicense).where(
                    DeviceLicense.company_subscription_id.in_(sub_ids),
                    DeviceLicense.estado == LicenseStatus.suspendido,
                )
            )
            licenses = list(licenses_result.scalars().all())
            for license_ in licenses:
                license_.estado = LicenseStatus.activo
                license_.fecha_baja = None
            await db.flush()
            for license_ in licenses:
                await publish_outbound(
                    empresa_id=empresa_id,
                    device_id=str(license_.device_id),
                    topic_suffix="license",
                    payload={"estado": "activo"},
                )

    await db.commit()
    return invoice


@router.get(
    "/{empresa_id}/stats",
    response_model=CompanyStatsOut,
    dependencies=[Depends(require_super_admin)],
)
async def get_company_stats(
    empresa_id: str, db: AsyncSession = Depends(get_admin_db)
) -> CompanyStatsOut:
    """Sesiones por dispositivo y por estado, más el conteo online/offline —
    todo calculado de datos reales (`sessions.estado`, heartbeat real), nunca
    inventado. A propósito NO incluye ingresos ni tasa de conversión de
    pago: hoy ninguna sesión llega a `pagado` en la DB por ningún camino
    (payments-worker sigue bloqueado por la cuenta de MP) — mostrar esa
    métrica ahora mismo sería un 0% permanente y engañoso, no un dato real."""
    company = await db.get(Company, empresa_id)
    if company is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Empresa no encontrada")

    return await company_stats(empresa_id, db)


@router.patch(
    "/{empresa_id}/devices/{device_id}/sede",
    response_model=list[DeviceOut],
    dependencies=[Depends(require_super_admin)],
)
async def update_company_device_sede(
    empresa_id: str,
    device_id: str,
    payload: SedeUpdate,
    db: AsyncSession = Depends(get_admin_db),
) -> list[Device]:
    device = await db.get(Device, device_id)
    if device is None or str(device.empresa_id) != empresa_id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Dispositivo no encontrado"
        )
    maquinas = await poner_sede(db, device, payload.sede)
    await db.flush()
    config = await config_pi(db, device)
    for m in maquinas:
        await db.refresh(m)
    await db.commit()
    await enviar_config(config)
    return maquinas
