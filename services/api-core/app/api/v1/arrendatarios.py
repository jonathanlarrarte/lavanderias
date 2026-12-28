"""API de la PWA de arrendatarios (/app/...).

Públicos: lista de empresas para registrarse, registro (queda pendiente de
aprobación) y login. El resto exige un JWT con rol "arrendatario" y corre
en una sesión de DB scopeada por RLS a la empresa del usuario — nunca se
recibe empresa_id de la URL.
"""

import secrets
import uuid
from datetime import UTC, datetime, timedelta

import structlog
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app import efipay
from app.api.deps import get_current_end_user, get_db_for_arrendatario
from app.config import get_settings
from app.core.security import (
    DUMMY_PASSWORD_HASH,
    JWT_ARRENDATARIO_EXPIRES_MINUTES,
    create_access_token,
    hash_password,
    verify_password,
)
from app.db import get_admin_db
from app.models import (
    Company,
    Device,
    EndUser,
    EndUserToken,
    PaymentSession,
    PricingPlan,
    WalletMovimiento,
    WalletRecarga,
)
from app.models.billing import DeviceLicense
from app.models.enums import (
    CompanyAmbiente,
    DeviceStatus,
    EndUserEstado,
    LicenseStatus,
    SessionStatus,
    WalletMovimientoTipo,
    WalletRecargaEstado,
)
from app.mqtt_outbound import publish_outbound
from app.notificaciones import avisar_registro, crear_enlace, encolar_email, hash_token
from app.schemas.wallet import (
    AppLoginIn,
    AppMeOut,
    AppMeUpdate,
    AppTokenOut,
    CicloOut,
    EmpresaPublicaOut,
    EnlaceOut,
    IniciarCicloIn,
    MaquinaAppOut,
    MaquinaGrupoOut,
    MovimientoOut,
    OlvidoIn,
    PasswordChangeIn,
    PlanAppOut,
    RecargaIn,
    RecargaOut,
    RegistroIn,
    RegistroOut,
    RestablecerIn,
    WalletOut,
)
from app.wallet import SaldoInsuficienteError, acreditar_recarga, aplicar_movimiento

logger = structlog.get_logger()

router = APIRouter(prefix="/app", tags=["app arrendatarios"])

# Un heartbeat más viejo que esto = máquina sin conexión, aunque el barrido
# de mqtt-bridge todavía no la haya marcado offline.
HEARTBEAT_MAX_SEG = 120

MENSAJES_ESTADO = {
    EndUserEstado.pendiente: "Tu registro está pendiente de aprobación por la administración.",
    EndUserEstado.rechazado: "Tu registro fue rechazado. Comunícate con la administración.",
    EndUserEstado.suspendido: "Tu cuenta está suspendida. Comunícate con la administración.",
}


# ---------------------------------------------------------------- públicos


@router.get("/empresas", response_model=list[EmpresaPublicaOut])
async def listar_empresas(db: AsyncSession = Depends(get_admin_db)) -> list[EmpresaPublicaOut]:
    """Solo id y nombre de las empresas con registro abierto."""
    result = await db.execute(
        select(Company.id, Company.nombre)
        .where(Company.registro_abierto.is_(True))
        .order_by(Company.nombre)
    )
    return [EmpresaPublicaOut(id=r.id, nombre=r.nombre) for r in result.all()]


@router.post("/registro", response_model=RegistroOut, status_code=status.HTTP_201_CREATED)
async def registrarse(payload: RegistroIn, db: AsyncSession = Depends(get_admin_db)) -> RegistroOut:
    company = await db.get(Company, payload.empresa_id)
    if company is None or not company.registro_abierto:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Empresa no encontrada")

    email = payload.email.lower()
    existente = await db.execute(
        select(EndUser.id).where(
            EndUser.empresa_id == company.id,
            func.lower(EndUser.email) == email,
            EndUser.eliminado_at.is_(None),
        )
    )
    if existente.first() is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Ya existe una cuenta con ese email en esta lavandería",
        )

    user = EndUser(
        empresa_id=company.id,
        nombre=payload.nombre.strip(),
        email=email,
        celular=payload.celular,
        apartamento=payload.apartamento,
        password_hash=hash_password(payload.password),
        estado=EndUserEstado.pendiente,
    )
    db.add(user)
    await db.flush()
    await avisar_registro(db, user)
    await db.commit()
    return RegistroOut(
        estado=EndUserEstado.pendiente, mensaje=MENSAJES_ESTADO[EndUserEstado.pendiente]
    )


@router.post("/login", response_model=AppTokenOut)
async def login(payload: AppLoginIn, db: AsyncSession = Depends(get_admin_db)) -> AppTokenOut:
    """Un mismo email puede tener cuenta en varias empresas: se prueba la
    contraseña contra todas y, si coincide en más de una, se pide elegir.
    Siempre se corre bcrypt al menos una vez (mismo criterio que
    POST /auth/login) para no revelar por tiempo si el email existe."""
    query = select(EndUser).where(
        func.lower(EndUser.email) == payload.email.lower(), EndUser.eliminado_at.is_(None)
    )
    if payload.empresa_id:
        query = query.where(EndUser.empresa_id == payload.empresa_id)
    candidatos = list((await db.execute(query)).scalars().all())

    if not candidatos:
        verify_password(payload.password, DUMMY_PASSWORD_HASH)
    coinciden = [u for u in candidatos if verify_password(payload.password, u.password_hash)]
    if not coinciden:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail="Email o contraseña incorrectos"
        )

    if len(coinciden) > 1:
        empresas = await db.execute(
            select(Company.id, Company.nombre).where(
                Company.id.in_([u.empresa_id for u in coinciden])
            )
        )
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "codigo": "elegir_empresa",
                "mensaje": "Tienes cuenta en varias lavanderías, elige una",
                "empresas": [{"id": str(r.id), "nombre": r.nombre} for r in empresas.all()],
            },
        )

    user = coinciden[0]
    if user.estado != EndUserEstado.aprobado:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={"codigo": user.estado.value, "mensaje": MENSAJES_ESTADO[user.estado]},
        )
    company = await db.get(Company, user.empresa_id)
    assert company is not None
    token = create_access_token(
        user_id=user.id,
        empresa_id=user.empresa_id,
        rol="arrendatario",
        expires_minutes=JWT_ARRENDATARIO_EXPIRES_MINUTES,
    )
    return AppTokenOut(access_token=token, empresa_nombre=company.nombre)


# ------------------------------------------------------- olvidé mi clave

# Un enlace nuevo por cuenta cada tanto, como mucho: el endpoint es público
# y no debe servir para inundar el buzón de nadie.
ESPERA_ENTRE_ENLACES = timedelta(minutes=2)


@router.post("/password/olvido", status_code=status.HTTP_202_ACCEPTED)
async def olvide_password(
    payload: OlvidoIn, db: AsyncSession = Depends(get_admin_db)
) -> dict[str, str]:
    """Manda el enlace para restablecer. La respuesta es siempre la misma,
    exista o no la cuenta, para no revelar qué emails están registrados."""
    query = select(EndUser).where(
        func.lower(EndUser.email) == payload.email.lower(),
        EndUser.eliminado_at.is_(None),
        EndUser.estado == EndUserEstado.aprobado,
    )
    if payload.empresa_id:
        query = query.where(EndUser.empresa_id == payload.empresa_id)
    ahora = datetime.now(UTC)
    for user in (await db.execute(query)).scalars().all():
        reciente = await db.scalar(
            select(func.max(EndUserToken.created_at)).where(EndUserToken.end_user_id == user.id)
        )
        if reciente and ahora - reciente < ESPERA_ENTRE_ENLACES:
            continue
        await encolar_email(
            db,
            plantilla="restablecer",
            destinatario=user.email,
            empresa_id=user.empresa_id,
            end_user_id=user.id,
            datos={"enlace": await crear_enlace(db, user, "restablecer")},
        )
    await db.commit()
    return {"mensaje": "Si el email tiene una cuenta activa, te llegará un enlace en unos minutos."}


async def _token_valido(db: AsyncSession, token: str) -> tuple[EndUserToken, EndUser]:
    fila = (
        await db.execute(
            select(EndUserToken, EndUser)
            .join(EndUser, EndUser.id == EndUserToken.end_user_id)
            .where(EndUserToken.token_hash == hash_token(token))
            .with_for_update(of=EndUserToken)
        )
    ).first()
    if (
        fila is None
        or fila[0].usado_at is not None
        or fila[0].expires_at < datetime.now(UTC)
        or fila[1].eliminado_at is not None
        or fila[1].estado != EndUserEstado.aprobado
    ):
        raise HTTPException(
            status_code=status.HTTP_410_GONE,
            detail={
                "codigo": "enlace_invalido",
                "mensaje": "El enlace ya se usó o venció. Pide uno nuevo.",
            },
        )
    return fila[0], fila[1]


@router.get("/password/enlace", response_model=EnlaceOut)
async def ver_enlace(
    t: str = Query(min_length=20, max_length=100), db: AsyncSession = Depends(get_admin_db)
) -> EnlaceOut:
    tok, user = await _token_valido(db, t)
    company = await db.get(Company, user.empresa_id)
    assert company is not None
    return EnlaceOut(
        nombre=user.nombre, email=user.email, empresa_nombre=company.nombre, proposito=tok.proposito
    )


@router.post("/password/restablecer", response_model=AppTokenOut)
async def restablecer_password(
    payload: RestablecerIn, db: AsyncSession = Depends(get_admin_db)
) -> AppTokenOut:
    """Fija la contraseña nueva, quema el enlace y deja la sesión iniciada."""
    tok, user = await _token_valido(db, payload.token)
    tok.usado_at = datetime.now(UTC)
    user.password_hash = hash_password(payload.password)
    company = await db.get(Company, user.empresa_id)
    assert company is not None
    await db.commit()
    token = create_access_token(
        user_id=user.id,
        empresa_id=user.empresa_id,
        rol="arrendatario",
        expires_minutes=JWT_ARRENDATARIO_EXPIRES_MINUTES,
    )
    return AppTokenOut(access_token=token, empresa_nombre=company.nombre)


# ------------------------------------------------------------------ perfil


async def _me_out(user: EndUser, db: AsyncSession) -> AppMeOut:
    company = await db.get(Company, user.empresa_id)
    assert company is not None
    return AppMeOut(
        id=user.id,
        nombre=user.nombre,
        email=user.email,
        celular=user.celular,
        apartamento=user.apartamento,
        empresa_nombre=company.nombre,
        saldo_centavos=user.saldo_centavos,
        avisar_fin_ciclo=user.avisar_fin_ciclo,
        recibos_email=user.recibos_email,
        inicio_qr=company.inicio_qr,
        inicio_app=company.inicio_app,
    )


@router.get("/me", response_model=AppMeOut)
async def get_me(
    user: EndUser = Depends(get_current_end_user),
    db: AsyncSession = Depends(get_db_for_arrendatario),
) -> AppMeOut:
    return await _me_out(user, db)


@router.patch("/me", response_model=AppMeOut)
async def update_me(
    payload: AppMeUpdate,
    user: EndUser = Depends(get_current_end_user),
    db: AsyncSession = Depends(get_db_for_arrendatario),
) -> AppMeOut:
    for campo, valor in payload.model_dump(exclude_unset=True).items():
        if campo in ("nombre",) and valor is None:
            continue
        setattr(user, campo, valor.strip() if isinstance(valor, str) else valor)
    await db.flush()
    return await _me_out(user, db)


@router.post("/me/password", status_code=status.HTTP_204_NO_CONTENT)
async def change_password(
    payload: PasswordChangeIn,
    user: EndUser = Depends(get_current_end_user),
) -> None:
    if not verify_password(payload.actual, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail="La contraseña actual no coincide"
        )
    user.password_hash = hash_password(payload.nueva)


# ------------------------------------------------------------------ wallet


async def movimientos_out(
    db: AsyncSession, movimientos: list[WalletMovimiento]
) -> list[MovimientoOut]:
    device_ids = {m.device_id for m in movimientos if m.device_id}
    tipos: dict[uuid.UUID, object] = {}
    if device_ids:
        rows = await db.execute(select(Device.id, Device.tipo).where(Device.id.in_(device_ids)))
        tipos = {r.id: r.tipo for r in rows.all()}
    return [
        MovimientoOut(
            id=m.id,
            tipo=m.tipo,
            monto_centavos=m.monto_centavos,
            saldo_resultante_centavos=m.saldo_resultante_centavos,
            concepto=m.concepto,
            detalle=m.detalle,
            device_tipo=tipos.get(m.device_id) if m.device_id else None,  # type: ignore[arg-type]
            created_at=m.created_at,
        )
        for m in movimientos
    ]


@router.get("/wallet", response_model=WalletOut)
async def get_wallet(
    tipo: WalletMovimientoTipo | None = None,
    limit: int = Query(default=50, ge=1, le=200),
    user: EndUser = Depends(get_current_end_user),
    db: AsyncSession = Depends(get_db_for_arrendatario),
) -> WalletOut:
    query = (
        select(WalletMovimiento)
        .where(WalletMovimiento.end_user_id == user.id)
        .order_by(WalletMovimiento.created_at.desc())
        .limit(limit)
    )
    if tipo:
        query = query.where(WalletMovimiento.tipo == tipo)
    movimientos = list((await db.execute(query)).scalars().all())
    return WalletOut(
        saldo_centavos=user.saldo_centavos, movimientos=await movimientos_out(db, movimientos)
    )


@router.post("/wallet/recargas", response_model=RecargaOut, status_code=status.HTTP_201_CREATED)
async def crear_recarga(
    payload: RecargaIn,
    user: EndUser = Depends(get_current_end_user),
    db: AsyncSession = Depends(get_db_for_arrendatario),
) -> RecargaOut:
    company = await db.get(Company, user.empresa_id)
    assert company is not None
    recarga = WalletRecarga(
        empresa_id=user.empresa_id,
        end_user_id=user.id,
        monto_centavos=payload.monto_centavos,
        estado=WalletRecargaEstado.pendiente,
        referencia=f"rec_{secrets.token_urlsafe(18)}",
    )
    db.add(recarga)
    await db.flush()

    if efipay.is_configured(company):
        settings = get_settings()
        vuelta = f"{settings.app_web_base_url}/wallet/recarga/{recarga.id}"
        pago = await efipay.create_redirect_payment(
            company=company,
            description=f"Recarga SpinPay — {company.nombre}",
            precio_centavos=payload.monto_centavos,
            reference=recarga.referencia,
            approved_url=vuelta,
            rejected_url=vuelta,
            pending_url=vuelta,
            webhook_url=f"{settings.api_public_base_url}/api/v1/webhooks/efipay",
        )
        recarga.efipay_payment_id = pago.payment_id
        await db.flush()
        return RecargaOut(
            id=recarga.id,
            estado=recarga.estado,
            monto_centavos=recarga.monto_centavos,
            redirect_url=pago.url,
            saldo_centavos=user.saldo_centavos,
        )

    # Sin pasarela configurada: solo en ambiente de prueba se simula el pago
    # (en producción sería saldo gratis para cualquiera).
    if company.ambiente != CompanyAmbiente.prueba:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Las recargas en línea todavía no están disponibles en esta lavandería",
        )
    await acreditar_recarga(db, recarga.id, metodo="Simulada (prueba)")
    await db.refresh(user)
    return RecargaOut(
        id=recarga.id,
        estado=WalletRecargaEstado.aprobada,
        monto_centavos=recarga.monto_centavos,
        redirect_url=None,
        saldo_centavos=user.saldo_centavos,
    )


@router.get("/wallet/recargas/{recarga_id}", response_model=RecargaOut)
async def get_recarga(
    recarga_id: uuid.UUID,
    user: EndUser = Depends(get_current_end_user),
    db: AsyncSession = Depends(get_db_for_arrendatario),
) -> RecargaOut:
    """La app la consulta al volver de la pasarela. Si sigue pendiente,
    pregunta a Efí Pay en el momento (respaldo del webhook, igual que
    GET /checkout/{qr_token})."""
    recarga = await db.get(WalletRecarga, recarga_id)
    if recarga is None or recarga.end_user_id != user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Recarga no encontrada")
    if recarga.estado == WalletRecargaEstado.pendiente and recarga.efipay_payment_id:
        company = await db.get(Company, user.empresa_id)
        assert company is not None
        if efipay.is_configured(company):
            estado = await efipay.check_transaction_status(recarga.efipay_payment_id, company)
            if estado == "Aprobada":
                await acreditar_recarga(db, recarga.id, metodo="Efí Pay")
                await db.refresh(recarga)
                await db.refresh(user)
            elif estado in ESTADOS_EFIPAY_FALLIDOS:
                # La app deja de esperar y ofrece reintentar. Si después
                # llegara aprobada (webhook tardío), acreditar_recarga la
                # acredita igual: acepta rechazada.
                recarga.estado = WalletRecargaEstado.rechazada
                await db.commit()
    return RecargaOut(
        id=recarga.id,
        estado=recarga.estado,
        monto_centavos=recarga.monto_centavos,
        redirect_url=None,
        saldo_centavos=user.saldo_centavos,
    )


# Estados finales negativos de Efí Pay (data.status). Solo los explícitos:
# cualquier otro valor se trata como "sigue pendiente".
ESTADOS_EFIPAY_FALLIDOS = {"Rechazada", "Fallida"}


# ---------------------------------------------------------------- máquinas


async def _ciclo_en_curso(db: AsyncSession, device_id: uuid.UUID) -> PaymentSession | None:
    """Última sesión pagada/activa de la máquina cuyo tiempo todavía no
    terminó — la máquina está ocupada aunque el heartbeat diga idle."""
    result = await db.execute(
        select(PaymentSession, PricingPlan.valor)
        .join(PricingPlan, PricingPlan.id == PaymentSession.pricing_plan_id)
        .where(
            PaymentSession.device_id == device_id,
            PaymentSession.estado.in_([SessionStatus.pagado, SessionStatus.activo]),
        )
        .order_by(PaymentSession.creado_at.desc())
        .limit(1)
    )
    row = result.first()
    if row is None:
        return None
    session: PaymentSession = row[0]
    minutos: int = row[1]
    if session.creado_at + timedelta(minutes=minutos) > datetime.now(UTC):
        return session
    return None


def _conectada(device: Device) -> bool:
    if device.estado == DeviceStatus.offline or device.ultimo_heartbeat_at is None:
        return False
    ultimo = device.ultimo_heartbeat_at
    if ultimo.tzinfo is None:
        ultimo = ultimo.replace(tzinfo=UTC)
    return datetime.now(UTC) - ultimo < timedelta(seconds=HEARTBEAT_MAX_SEG)


async def _maquina_out(db: AsyncSession, device: Device, user: EndUser) -> MaquinaAppOut:
    conectada = _conectada(device)
    ciclo = await _ciclo_en_curso(db, device.id)
    ocupada = device.estado == DeviceStatus.active or ciclo is not None
    licencia = await db.execute(
        select(DeviceLicense.estado).where(DeviceLicense.device_id == device.id)
    )
    suspendida = licencia.scalar_one_or_none() == LicenseStatus.suspendido or device.estado in (
        DeviceStatus.suspendido,
        DeviceStatus.maintenance,
    )
    if not conectada:
        estado, estado_texto = "sin_conexion", "Sin conexión"
    elif suspendida:
        estado, estado_texto = "fuera_de_servicio", "Fuera de servicio"
    elif ocupada:
        estado, estado_texto = "en_uso", "En uso"
    else:
        estado, estado_texto = "libre", "Libre"
    fin = None
    if ciclo is not None:
        minutos = await db.scalar(
            select(PricingPlan.valor).where(PricingPlan.id == ciclo.pricing_plan_id)
        )
        fin = ciclo.creado_at + timedelta(minutes=minutos or 0)

    planes = await db.execute(
        select(PricingPlan)
        .where(
            PricingPlan.empresa_id == device.empresa_id,
            or_(PricingPlan.device_id == device.id, PricingPlan.device_id.is_(None)),
        )
        .order_by(PricingPlan.precio_centavos)
    )
    return MaquinaAppOut(
        device_id=device.id,
        codigo=device.codigo,
        tipo=device.tipo,
        nombre=device.ubicacion or device.codigo,
        sede=device.sede,
        conectada=conectada,
        disponible=conectada and not suspendida and not ocupada,
        estado=estado,
        estado_texto=estado_texto,
        fin_estimado_at=fin,
        ciclo_propio=ciclo is not None and ciclo.end_user_id == user.id,
        saldo_centavos=user.saldo_centavos,
        planes=[
            PlanAppOut(
                id=p.id,
                nombre=p.nombre,
                descripcion=p.descripcion,
                minutos=p.valor,
                precio_centavos=p.precio_centavos,
                alcanza=user.saldo_centavos >= p.precio_centavos,
            )
            for p in planes.scalars().all()
        ],
    )


@router.get("/maquinas", response_model=list[MaquinaAppOut])
async def listar_maquinas(
    user: EndUser = Depends(get_current_end_user),
    db: AsyncSession = Depends(get_db_for_arrendatario),
) -> list[MaquinaAppOut]:
    # Por sede (las sin sede al final) y luego por código.
    devices = (
        (await db.execute(select(Device).order_by(Device.sede.is_(None), Device.sede, Device.codigo)))
        .scalars()
        .all()
    )
    return [await _maquina_out(db, d, user) for d in devices]


async def _buscar_maquina(db: AsyncSession, ref: str) -> Device:
    """`ref` es el device_id (lo que codifica el QR) o el código corto
    (LV-0427) escrito a mano. RLS ya limita a la empresa del usuario."""
    device: Device | None = None
    try:
        device = await db.get(Device, uuid.UUID(ref))
    except ValueError:
        result = await db.execute(
            select(Device).where(func.upper(Device.codigo) == ref.strip().upper())
        )
        device = result.scalar_one_or_none()
    if device is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No encontramos esa máquina en tu lavandería",
        )
    return device


async def _grupo(db: AsyncSession, device: Device, user: EndUser) -> list[MaquinaGrupoOut]:
    """Máquinas de la Pi de `device` (la enrolada, canal 1, y la agregada con
    "+", canal 2). La Pi muestra un solo QR; la app pregunta cuál usar."""
    principal_id = device.principal_id or device.id
    hermanas = (
        (
            await db.execute(
                select(Device)
                .where(or_(Device.id == principal_id, Device.principal_id == principal_id))
                .order_by(Device.canal)
            )
        )
        .scalars()
        .all()
    )
    if len(hermanas) < 2:
        return []
    grupo = []
    for d in hermanas:
        out = await _maquina_out(db, d, user)
        grupo.append(
            MaquinaGrupoOut(
                device_id=out.device_id,
                codigo=out.codigo,
                tipo=out.tipo,
                nombre=out.nombre,
                sede=out.sede,
                canal=d.canal,
                disponible=out.disponible,
                estado=out.estado,
                estado_texto=out.estado_texto,
                fin_estimado_at=out.fin_estimado_at,
                ciclo_propio=out.ciclo_propio,
                cantidad_ciclos=len(out.planes),
            )
        )
    return grupo


@router.get("/maquinas/{ref}", response_model=MaquinaAppOut)
async def get_maquina(
    ref: str,
    user: EndUser = Depends(get_current_end_user),
    db: AsyncSession = Depends(get_db_for_arrendatario),
) -> MaquinaAppOut:
    device = await _buscar_maquina(db, ref)
    out = await _maquina_out(db, device, user)
    out.grupo = await _grupo(db, device, user)
    return out


@router.post(
    "/maquinas/{ref}/iniciar", response_model=CicloOut, status_code=status.HTTP_201_CREATED
)
async def iniciar_ciclo(
    ref: str,
    payload: IniciarCicloIn,
    user: EndUser = Depends(get_current_end_user),
    db: AsyncSession = Depends(get_db_for_arrendatario),
) -> CicloOut:
    """Débito atómico + sesión pagada en la misma transacción; el aviso al
    dispositivo por MQTT sale recién después del commit, así nunca arranca
    una máquina por un débito que terminó revirtiéndose."""
    company = await db.get(Company, user.empresa_id)
    assert company is not None
    permitido = company.inicio_qr if payload.origen == "qr" else company.inicio_app
    if not permitido:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={
                "codigo": "origen_no_permitido",
                "mensaje": "Escanea el QR de la máquina para iniciar el ciclo"
                if payload.origen == "app"
                else "En esta lavandería los ciclos se inician desde la lista de máquinas de la app",
            },
        )
    # Lock por máquina: dos personas tocando "Pagar" a la vez en la misma
    # máquina se serializan acá; la segunda ve el ciclo de la primera.
    result = await db.execute(
        select(Device)
        .where(Device.id == (await _buscar_maquina(db, ref)).id)
        .with_for_update()
        .execution_options(populate_existing=True)
    )
    device = result.scalar_one()
    maquina = await _maquina_out(db, device, user)
    if not maquina.disponible:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "codigo": "no_disponible",
                "mensaje": f"Máquina {maquina.estado_texto.lower()}",
            },
        )

    plan = await db.get(PricingPlan, payload.plan_id)
    if plan is None or (plan.device_id is not None and plan.device_id != device.id):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Ciclo no encontrado")

    ahora = datetime.now(UTC)
    session = PaymentSession(
        empresa_id=device.empresa_id,
        device_id=device.id,
        pricing_plan_id=plan.id,
        qr_token=f"wal_{secrets.token_urlsafe(18)}",
        checkout_url="wallet",
        estado=SessionStatus.pagado,
        expira_at=ahora,
        end_user_id=user.id,
    )
    db.add(session)
    await db.flush()

    nombre = device.ubicacion or device.codigo
    try:
        mov = await aplicar_movimiento(
            db,
            end_user_id=user.id,
            monto_centavos=-plan.precio_centavos,
            tipo=WalletMovimientoTipo.uso,
            concepto=nombre,
            detalle=plan.nombre,
            session_id=session.id,
            device_id=device.id,
        )
    except SaldoInsuficienteError as exc:
        raise exc.as_http() from exc
    # Comprobante de uso: el worker lo descarta si el usuario no pidió
    # recibos por email (preferencia del perfil).
    await encolar_email(
        db,
        plantilla="uso_comprobante",
        destinatario=user.email,
        empresa_id=user.empresa_id,
        end_user_id=user.id,
        ref_id=mov.id,
    )

    await db.refresh(user)
    saldo = user.saldo_centavos
    ciclo = CicloOut(
        session_id=session.id,
        device_id=device.id,
        maquina_nombre=nombre,
        maquina_codigo=device.codigo,
        tipo=device.tipo,
        plan_nombre=plan.nombre,
        plan_descripcion=plan.descripcion,
        minutos=plan.valor,
        precio_centavos=plan.precio_centavos,
        inicio_at=ahora,
        fin_estimado_at=ahora + timedelta(minutes=plan.valor),
        saldo_centavos=saldo,
    )
    mensaje = {
        "estado": "pagado",
        "modalidad": plan.modalidad.value,
        "valor": plan.valor,
        "pulso_ms": device.pulso_ms,
        "pulso_gap_ms": device.pulso_gap_ms,
    }
    await db.commit()

    await publish_outbound(
        empresa_id=str(device.empresa_id),
        device_id=str(device.id),
        topic_suffix=f"sessions/{session.id}",
        payload=mensaje,
    )
    logger.info(
        "ciclo_iniciado_con_wallet",
        session_id=str(session.id),
        device_id=str(device.id),
        end_user_id=str(user.id),
    )
    return ciclo


# Después de terminado, el ciclo se sigue mostrando como "listo" hasta que
# el usuario confirma que retiró la ropa — o hasta este tope.
VISIBLE_TRAS_FIN = timedelta(hours=6)


def _ciclo_out(
    session: PaymentSession, plan: PricingPlan, device: Device, user: EndUser
) -> CicloOut:
    fin = session.creado_at + timedelta(minutes=plan.valor)
    return CicloOut(
        session_id=session.id,
        device_id=device.id,
        maquina_nombre=device.ubicacion or device.codigo,
        maquina_codigo=device.codigo,
        tipo=device.tipo,
        plan_nombre=plan.nombre,
        plan_descripcion=plan.descripcion,
        minutos=plan.valor,
        precio_centavos=plan.precio_centavos,
        inicio_at=session.creado_at,
        fin_estimado_at=fin,
        terminado=fin <= datetime.now(UTC),
        saldo_centavos=user.saldo_centavos,
    )


@router.get("/ciclos/activo", response_model=CicloOut | None)
async def ciclo_activo(
    user: EndUser = Depends(get_current_end_user),
    db: AsyncSession = Depends(get_db_for_arrendatario),
) -> CicloOut | None:
    """El ciclo en curso del usuario, o el último ya terminado cuya ropa
    todavía no confirmó haber retirado."""
    result = await db.execute(
        select(PaymentSession, PricingPlan, Device)
        .join(PricingPlan, PricingPlan.id == PaymentSession.pricing_plan_id)
        .join(Device, Device.id == PaymentSession.device_id)
        .where(
            PaymentSession.end_user_id == user.id,
            PaymentSession.estado.in_([SessionStatus.pagado, SessionStatus.activo]),
        )
        .order_by(PaymentSession.creado_at.desc())
        .limit(1)
    )
    row = result.first()
    if row is None:
        return None
    session, plan, device = row
    if session.creado_at + timedelta(minutes=plan.valor) + VISIBLE_TRAS_FIN <= datetime.now(UTC):
        return None
    return _ciclo_out(session, plan, device, user)


@router.post("/ciclos/{session_id}/retirar", status_code=status.HTTP_204_NO_CONTENT)
async def retirar_ropa(
    session_id: uuid.UUID,
    user: EndUser = Depends(get_current_end_user),
    db: AsyncSession = Depends(get_db_for_arrendatario),
) -> None:
    """ "Ya abrí la puerta": cierra el ciclo (estado completado)."""
    result = await db.execute(
        select(PaymentSession, PricingPlan)
        .join(PricingPlan, PricingPlan.id == PaymentSession.pricing_plan_id)
        .where(PaymentSession.id == session_id, PaymentSession.end_user_id == user.id)
        .with_for_update(of=PaymentSession)
    )
    row = result.first()
    if row is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Ciclo no encontrado")
    session, plan = row
    if session.estado not in (SessionStatus.pagado, SessionStatus.activo):
        return
    if session.creado_at + timedelta(minutes=plan.valor) > datetime.now(UTC):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={"codigo": "ciclo_en_curso", "mensaje": "El ciclo todavía no termina."},
        )
    session.estado = SessionStatus.completado
    await db.commit()
