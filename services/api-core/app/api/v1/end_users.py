"""Portal de la empresa: gestión de arrendatarios y su wallet (/me/end-users)
y reportes descargables (/me/reportes).

Lectura: empresa_admin u operador. Todo lo que crea/borra cuentas o mueve
saldo: solo empresa_admin (require_empresa_admin). Sesión de DB siempre
scopeada por RLS a la empresa del JWT.
"""

import csv
import io
import secrets
import uuid
from datetime import UTC, date, datetime, time, timedelta
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from openpyxl import Workbook
from openpyxl.styles import Font
from openpyxl.utils import get_column_letter
from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_db_for_empresa_user, require_empresa_admin, require_empresa_user
from app.api.v1.arrendatarios import movimientos_out
from app.core.security import hash_password
from app.models import Company, Device, EndUser, WalletMovimiento
from app.models.enums import EndUserEstado, WalletMovimientoTipo
from app.notificaciones import avisar_estado, crear_enlace, encolar_email
from app.schemas.company import CompanyRegistroUpdate
from app.schemas.wallet import (
    AjusteSaldoIn,
    EndUserCreatedOut,
    EndUserCreateIn,
    EndUserDetailOut,
    EndUserOut,
    EndUserUpdateIn,
    MovimientoOut,
    PasswordResetOut,
)
from app.wallet import SaldoInsuficienteError, aplicar_movimiento

router = APIRouter(prefix="/me", tags=["me · arrendatarios"])


async def _get_end_user(db: AsyncSession, end_user_id: uuid.UUID) -> EndUser:
    user = await db.get(EndUser, end_user_id)
    if user is None or user.eliminado_at is not None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Usuario no encontrado")
    return user


async def _email_libre(db: AsyncSession, email: str, excluir_id: uuid.UUID | None = None) -> None:
    query = select(EndUser.id).where(
        func.lower(EndUser.email) == email.lower(), EndUser.eliminado_at.is_(None)
    )
    if excluir_id:
        query = query.where(EndUser.id != excluir_id)
    if (await db.execute(query)).first() is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT, detail="Ya existe un usuario con ese email"
        )


# ------------------------------------------------------------------ CRUD


@router.get("/end-users", response_model=list[EndUserOut])
async def listar_end_users(
    q: str | None = Query(default=None, description="Busca en nombre, email o apartamento"),
    estado: EndUserEstado | None = None,
    db: AsyncSession = Depends(get_db_for_empresa_user),
) -> list[EndUser]:
    query = select(EndUser).where(EndUser.eliminado_at.is_(None))
    if estado:
        query = query.where(EndUser.estado == estado)
    if q:
        patron = f"%{q.strip()}%"
        query = query.where(
            or_(
                EndUser.nombre.ilike(patron),
                EndUser.email.ilike(patron),
                EndUser.apartamento.ilike(patron),
            )
        )
    # Pendientes primero (lo que el admin tiene que resolver), después por nombre.
    query = query.order_by((EndUser.estado != EndUserEstado.pendiente), EndUser.nombre)
    return list((await db.execute(query)).scalars().all())


@router.post(
    "/end-users",
    response_model=EndUserCreatedOut,
    status_code=status.HTTP_201_CREATED,
)
async def crear_end_user(
    payload: EndUserCreateIn,
    admin_id: uuid.UUID = Depends(require_empresa_admin),
    empresa_id: uuid.UUID = Depends(require_empresa_user),
    db: AsyncSession = Depends(get_db_for_empresa_user),
) -> EndUserCreatedOut:
    """Alta directa por el admin: la cuenta nace aprobada. Si no se manda
    contraseña se genera una temporal (se muestra solo esta vez)."""
    await _email_libre(db, payload.email)
    temporal = None if payload.password else secrets.token_urlsafe(9)
    user = EndUser(
        empresa_id=empresa_id,
        nombre=payload.nombre.strip(),
        email=payload.email.lower(),
        celular=payload.celular,
        apartamento=payload.apartamento,
        password_hash=hash_password(payload.password or temporal or ""),
        estado=EndUserEstado.aprobado,
        aprobado_at=datetime.now(UTC),
        aprobado_por=admin_id,
    )
    db.add(user)
    await db.flush()
    # Bienvenida con enlace para que elija su propia contraseña (la
    # temporal que ve el admin sigue sirviendo hasta que la cambie).
    await encolar_email(
        db,
        plantilla="bienvenida",
        destinatario=user.email,
        empresa_id=empresa_id,
        end_user_id=user.id,
        datos={"enlace": await crear_enlace(db, user, "bienvenida")},
    )
    await db.refresh(user)
    return EndUserCreatedOut(
        **EndUserOut.model_validate(user).model_dump(), password_temporal=temporal
    )


@router.get("/end-users/{end_user_id}", response_model=EndUserDetailOut)
async def get_end_user(
    end_user_id: uuid.UUID,
    limit: int = Query(default=100, ge=1, le=500),
    db: AsyncSession = Depends(get_db_for_empresa_user),
) -> EndUserDetailOut:
    user = await _get_end_user(db, end_user_id)
    movimientos = (
        (
            await db.execute(
                select(WalletMovimiento)
                .where(WalletMovimiento.end_user_id == user.id)
                .order_by(WalletMovimiento.created_at.desc())
                .limit(limit)
            )
        )
        .scalars()
        .all()
    )
    return EndUserDetailOut(
        **EndUserOut.model_validate(user).model_dump(),
        movimientos=await movimientos_out(db, list(movimientos)),
    )


@router.patch("/end-users/{end_user_id}", response_model=EndUserOut)
async def editar_end_user(
    end_user_id: uuid.UUID,
    payload: EndUserUpdateIn,
    admin_id: uuid.UUID = Depends(require_empresa_admin),
    db: AsyncSession = Depends(get_db_for_empresa_user),
) -> EndUser:
    """Edita datos y/o cambia el estado (aprobar, rechazar, suspender,
    reactivar)."""
    user = await _get_end_user(db, end_user_id)
    cambios = payload.model_dump(exclude_unset=True)
    if "email" in cambios and cambios["email"]:
        await _email_libre(db, cambios["email"], excluir_id=user.id)
        cambios["email"] = cambios["email"].lower()
    nuevo_estado = cambios.pop("estado", None)
    for campo, valor in cambios.items():
        if campo in ("nombre", "email") and valor is None:
            continue
        setattr(user, campo, valor.strip() if isinstance(valor, str) else valor)
    if nuevo_estado and nuevo_estado != user.estado:
        anterior = user.estado
        if nuevo_estado == EndUserEstado.aprobado and user.aprobado_at is None:
            user.aprobado_at = datetime.now(UTC)
            user.aprobado_por = admin_id
        user.estado = nuevo_estado
        await _avisar_cambio_estado(db, user, anterior)
    await db.flush()
    await db.refresh(user)
    return user


async def _avisar_cambio_estado(db: AsyncSession, user: EndUser, anterior: EndUserEstado) -> None:
    """Correo solo en las decisiones sobre el registro: aprobar (también al
    reactivar un rechazado) y rechazar un pendiente. Suspender/reactivar a
    alguien ya aprobado no manda nada."""
    if user.estado == EndUserEstado.aprobado and anterior in (
        EndUserEstado.pendiente,
        EndUserEstado.rechazado,
    ):
        await avisar_estado(db, user, "registro_aprobado")
    elif user.estado == EndUserEstado.rechazado and anterior == EndUserEstado.pendiente:
        await avisar_estado(db, user, "registro_rechazado")


@router.post("/end-users/{end_user_id}/aprobar", response_model=EndUserOut)
async def aprobar_end_user(
    end_user_id: uuid.UUID,
    admin_id: uuid.UUID = Depends(require_empresa_admin),
    db: AsyncSession = Depends(get_db_for_empresa_user),
) -> EndUser:
    user = await _get_end_user(db, end_user_id)
    anterior = user.estado
    user.estado = EndUserEstado.aprobado
    user.aprobado_at = datetime.now(UTC)
    user.aprobado_por = admin_id
    await _avisar_cambio_estado(db, user, anterior)
    await db.flush()
    await db.refresh(user)
    return user


@router.post("/end-users/{end_user_id}/rechazar", response_model=EndUserOut)
async def rechazar_end_user(
    end_user_id: uuid.UUID,
    _admin_id: uuid.UUID = Depends(require_empresa_admin),
    db: AsyncSession = Depends(get_db_for_empresa_user),
) -> EndUser:
    user = await _get_end_user(db, end_user_id)
    anterior = user.estado
    user.estado = EndUserEstado.rechazado
    await _avisar_cambio_estado(db, user, anterior)
    await db.flush()
    await db.refresh(user)
    return user


@router.post("/end-users/{end_user_id}/reset-password", response_model=PasswordResetOut)
async def reset_password_end_user(
    end_user_id: uuid.UUID,
    _admin_id: uuid.UUID = Depends(require_empresa_admin),
    db: AsyncSession = Depends(get_db_for_empresa_user),
) -> PasswordResetOut:
    user = await _get_end_user(db, end_user_id)
    temporal = secrets.token_urlsafe(9)
    user.password_hash = hash_password(temporal)
    return PasswordResetOut(password_temporal=temporal)


@router.delete("/end-users/{end_user_id}", status_code=status.HTTP_204_NO_CONTENT)
async def eliminar_end_user(
    end_user_id: uuid.UUID,
    _admin_id: uuid.UUID = Depends(require_empresa_admin),
    db: AsyncSession = Depends(get_db_for_empresa_user),
) -> None:
    """Borrado lógico: la cuenta deja de existir para login y listados,
    pero sus movimientos quedan en los reportes. Con saldo a favor no se
    permite — primero hay que devolverlo/ajustarlo a cero con un motivo,
    para que quede registrado qué pasó con esa plata."""
    user = await _get_end_user(db, end_user_id)
    if user.saldo_centavos > 0:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "codigo": "saldo_pendiente",
                "mensaje": (
                    "El usuario tiene saldo a favor. Ajústalo a cero (con motivo) "
                    "antes de eliminarlo."
                ),
                "saldo_centavos": user.saldo_centavos,
            },
        )
    user.eliminado_at = datetime.now(UTC)
    user.estado = EndUserEstado.suspendido


# ------------------------------------------------------------------ saldo


@router.post("/end-users/{end_user_id}/ajustes", response_model=MovimientoOut)
async def ajustar_saldo(
    end_user_id: uuid.UUID,
    payload: AjusteSaldoIn,
    admin_id: uuid.UUID = Depends(require_empresa_admin),
    db: AsyncSession = Depends(get_db_for_empresa_user),
) -> MovimientoOut:
    """Recarga manual (efectivo), compensación por un ciclo cortado, o
    corrección. Positivo suma, negativo resta; nunca deja saldo negativo."""
    user = await _get_end_user(db, end_user_id)
    if payload.monto_centavos == 0:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Monto en cero")
    try:
        mov = await aplicar_movimiento(
            db,
            end_user_id=end_user_id,
            monto_centavos=payload.monto_centavos,
            tipo=WalletMovimientoTipo.ajuste,
            concepto="Ajuste de saldo",
            detalle=payload.motivo.strip(),
            creado_por=admin_id,
        )
    except SaldoInsuficienteError as exc:
        raise exc.as_http() from exc
    await encolar_email(
        db,
        plantilla="saldo_ajustado",
        destinatario=user.email,
        empresa_id=user.empresa_id,
        end_user_id=user.id,
        ref_id=mov.id,
    )
    await db.refresh(mov)
    return (await movimientos_out(db, [mov]))[0]


# ------------------------------------------------------------------ reportes

Formato = Literal["xlsx", "csv"]


def _archivo(
    nombre: str, encabezados: list[str], filas: list[list[object]], formato: Formato
) -> Response:
    if formato == "csv":
        buf = io.StringIO()
        # ";" + BOM: Excel en español (es-CO) lo abre bien con doble clic.
        writer = csv.writer(buf, delimiter=";")
        writer.writerow(encabezados)
        writer.writerows(filas)
        contenido: bytes = ("﻿" + buf.getvalue()).encode("utf-8")
        media = "text/csv; charset=utf-8"
    else:
        wb = Workbook()
        ws = wb.active
        assert ws is not None
        ws.title = nombre[:31]
        ws.append(encabezados)
        for celda in ws[1]:
            celda.font = Font(bold=True)
        for fila in filas:
            ws.append(fila)
        for idx, columna in enumerate(ws.columns, start=1):
            ancho = max(len(str(c.value or "")) for c in columna)
            ws.column_dimensions[get_column_letter(idx)].width = min(max(ancho + 2, 10), 50)
        ws.freeze_panes = "A2"
        out = io.BytesIO()
        wb.save(out)
        contenido = out.getvalue()
        media = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    hoy = date.today().isoformat()
    return Response(
        content=contenido,
        media_type=media,
        headers={"Content-Disposition": f'attachment; filename="{nombre}-{hoy}.{formato}"'},
    )


def _pesos(centavos: int) -> float:
    return centavos / 100


def _local(dt: datetime) -> str:
    # Colombia no tiene horario de verano: UTC-5 fijo.
    return (dt - timedelta(hours=5)).strftime("%Y-%m-%d %H:%M")


@router.get("/reportes/movimientos")
async def reporte_movimientos(
    desde: date | None = None,
    hasta: date | None = None,
    tipo: WalletMovimientoTipo | None = None,
    end_user_id: uuid.UUID | None = None,
    formato: Formato = "xlsx",
    db: AsyncSession = Depends(get_db_for_empresa_user),
) -> Response:
    """Todos los movimientos de wallet (recargas, usos, ajustes) del rango,
    en hora de Colombia. Por defecto, los últimos 30 días."""
    hasta = hasta or date.today()
    desde = desde or hasta - timedelta(days=30)
    inicio = datetime.combine(desde, time.min, tzinfo=UTC) + timedelta(hours=5)
    fin = datetime.combine(hasta + timedelta(days=1), time.min, tzinfo=UTC) + timedelta(hours=5)

    query = (
        select(WalletMovimiento, EndUser, Device)
        .join(EndUser, EndUser.id == WalletMovimiento.end_user_id)
        .outerjoin(Device, Device.id == WalletMovimiento.device_id)
        .where(WalletMovimiento.created_at >= inicio, WalletMovimiento.created_at < fin)
        .order_by(WalletMovimiento.created_at)
    )
    if tipo:
        query = query.where(WalletMovimiento.tipo == tipo)
    if end_user_id:
        query = query.where(WalletMovimiento.end_user_id == end_user_id)

    filas: list[list[object]] = [
        [
            _local(m.created_at),
            u.nombre,
            u.email,
            u.apartamento or "",
            m.tipo.value,
            m.concepto,
            m.detalle or "",
            d.codigo if d else "",
            _pesos(m.monto_centavos),
            _pesos(m.saldo_resultante_centavos),
        ]
        for m, u, d in (await db.execute(query)).all()
    ]
    return _archivo(
        "movimientos",
        [
            "Fecha (hora Colombia)",
            "Usuario",
            "Email",
            "Apartamento",
            "Tipo",
            "Concepto",
            "Detalle",
            "Máquina",
            "Monto (COP)",
            "Saldo después (COP)",
        ],
        filas,
        formato,
    )


@router.get("/reportes/usuarios")
async def reporte_usuarios(
    formato: Formato = "xlsx",
    db: AsyncSession = Depends(get_db_for_empresa_user),
) -> Response:
    """Saldo actual de cada usuario + totales históricos de recargas y usos."""
    totales = (
        select(
            WalletMovimiento.end_user_id,
            func.coalesce(
                func.sum(WalletMovimiento.monto_centavos).filter(
                    WalletMovimiento.tipo == WalletMovimientoTipo.recarga
                ),
                0,
            ).label("recargas"),
            func.coalesce(
                -func.sum(WalletMovimiento.monto_centavos).filter(
                    WalletMovimiento.tipo == WalletMovimientoTipo.uso
                ),
                0,
            ).label("usos"),
            func.coalesce(
                func.sum(WalletMovimiento.monto_centavos).filter(
                    WalletMovimiento.tipo == WalletMovimientoTipo.ajuste
                ),
                0,
            ).label("ajustes"),
            func.count().filter(WalletMovimiento.tipo == WalletMovimientoTipo.uso).label("ciclos"),
        )
        .group_by(WalletMovimiento.end_user_id)
        .subquery()
    )
    query = (
        select(EndUser, totales)
        .outerjoin(totales, totales.c.end_user_id == EndUser.id)
        .where(EndUser.eliminado_at.is_(None))
        .order_by(EndUser.nombre)
    )
    filas: list[list[object]] = []
    for row in (await db.execute(query)).all():
        u: EndUser = row[0]
        filas.append(
            [
                u.nombre,
                u.email,
                u.celular or "",
                u.apartamento or "",
                u.estado.value,
                _pesos(u.saldo_centavos),
                _pesos(row.recargas or 0),
                _pesos(row.usos or 0),
                _pesos(row.ajustes or 0),
                row.ciclos or 0,
                _local(u.created_at),
            ]
        )
    return _archivo(
        "usuarios",
        [
            "Nombre",
            "Email",
            "Celular",
            "Apartamento",
            "Estado",
            "Saldo actual (COP)",
            "Total recargas (COP)",
            "Total usos (COP)",
            "Total ajustes (COP)",
            "Ciclos",
            "Registrado (hora Colombia)",
        ],
        filas,
        formato,
    )


@router.patch("/registro", response_model=CompanyRegistroUpdate)
async def update_mi_registro(
    payload: CompanyRegistroUpdate,
    _admin_id: uuid.UUID = Depends(require_empresa_admin),
    empresa_id: uuid.UUID = Depends(require_empresa_user),
    db: AsyncSession = Depends(get_db_for_empresa_user),
) -> CompanyRegistroUpdate:
    """El admin de la empresa abre/cierra el registro de nuevos
    arrendatarios desde la PWA."""
    company = await db.get(Company, empresa_id)
    assert company is not None
    company.registro_abierto = payload.registro_abierto
    return payload
