"""Operaciones de saldo de la wallet de arrendatarios.

Regla única: el saldo (`end_users.saldo_centavos`) solo cambia acá, con la
fila del usuario bloqueada (`SELECT ... FOR UPDATE`) durante la misma
transacción en la que se registra el movimiento. Así dos requests
concurrentes (doble toque en "Pagar", o un ajuste del admin a la vez que
un débito) se serializan y nunca se gasta dos veces el mismo saldo. El
CHECK (saldo_centavos >= 0) de la tabla es la red de seguridad final.

Ninguna función hace commit: el caller decide cuándo.
"""

import uuid
from datetime import UTC, datetime

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import EndUser, WalletMovimiento, WalletRecarga
from app.models.enums import WalletMovimientoTipo, WalletRecargaEstado
from app.notificaciones import encolar_email


class SaldoInsuficienteError(Exception):
    def __init__(self, saldo_centavos: int, requerido_centavos: int) -> None:
        super().__init__("saldo insuficiente")
        self.saldo_centavos = saldo_centavos
        self.requerido_centavos = requerido_centavos

    def as_http(self) -> HTTPException:
        faltan = self.requerido_centavos - self.saldo_centavos
        return HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "codigo": "saldo_insuficiente",
                "mensaje": "Saldo insuficiente",
                "saldo_centavos": self.saldo_centavos,
                "faltan_centavos": faltan,
            },
        )


async def lock_end_user(db: AsyncSession, end_user_id: uuid.UUID) -> EndUser:
    result = await db.execute(
        select(EndUser)
        .where(EndUser.id == end_user_id, EndUser.eliminado_at.is_(None))
        .with_for_update()
        # El EndUser suele estar ya en la sesión (lo cargó la autenticación)
        # con el saldo de antes del lock: sin esto SQLAlchemy devuelve ese
        # objeto viejo y dos débitos simultáneos pisan el mismo saldo.
        .execution_options(populate_existing=True)
    )
    user = result.scalar_one_or_none()
    if user is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Usuario no encontrado")
    return user


async def aplicar_movimiento(
    db: AsyncSession,
    *,
    end_user_id: uuid.UUID,
    monto_centavos: int,
    tipo: WalletMovimientoTipo,
    concepto: str,
    detalle: str | None = None,
    session_id: uuid.UUID | None = None,
    device_id: uuid.UUID | None = None,
    recarga_id: uuid.UUID | None = None,
    creado_por: uuid.UUID | None = None,
) -> WalletMovimiento:
    """Suma (o resta, con monto negativo) al saldo y deja el movimiento.
    Lanza SaldoInsuficienteError si el saldo quedaría negativo."""
    if monto_centavos == 0:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Monto en cero")
    user = await lock_end_user(db, end_user_id)
    nuevo_saldo = user.saldo_centavos + monto_centavos
    if nuevo_saldo < 0:
        raise SaldoInsuficienteError(user.saldo_centavos, -monto_centavos)
    user.saldo_centavos = nuevo_saldo
    movimiento = WalletMovimiento(
        empresa_id=user.empresa_id,
        end_user_id=user.id,
        tipo=tipo,
        monto_centavos=monto_centavos,
        saldo_resultante_centavos=nuevo_saldo,
        concepto=concepto,
        detalle=detalle,
        session_id=session_id,
        device_id=device_id,
        recarga_id=recarga_id,
        creado_por=creado_por,
    )
    db.add(movimiento)
    await db.flush()
    return movimiento


async def acreditar_recarga(
    db: AsyncSession, recarga_id: uuid.UUID, *, metodo: str | None = None
) -> bool:
    """Marca la recarga aprobada y acredita el saldo — idempotente: si ya
    no estaba pendiente (la confirmó antes el webhook, el polling o
    payments-worker), no hace nada y devuelve False."""
    result = await db.execute(
        select(WalletRecarga)
        .where(WalletRecarga.id == recarga_id)
        .with_for_update()
        .execution_options(populate_existing=True)
    )
    recarga = result.scalar_one_or_none()
    if recarga is None or recarga.estado not in (
        WalletRecargaEstado.pendiente,
        WalletRecargaEstado.expirada,
        # Efí Pay la reportó rechazada pero luego llegó aprobada (webhook
        # tardío): la plata entró, se acredita.
        WalletRecargaEstado.rechazada,
    ):
        return False
    recarga.estado = WalletRecargaEstado.aprobada
    recarga.confirmada_at = datetime.now(UTC)
    if metodo:
        recarga.metodo = metodo
    await aplicar_movimiento(
        db,
        end_user_id=recarga.end_user_id,
        monto_centavos=recarga.monto_centavos,
        tipo=WalletMovimientoTipo.recarga,
        concepto=f"Recarga · {recarga.metodo}" if recarga.metodo else "Recarga",
        detalle="Pasarela de pago",
        recarga_id=recarga.id,
    )
    user = await db.get(EndUser, recarga.end_user_id)
    assert user is not None
    await encolar_email(
        db,
        plantilla="recarga_acreditada",
        destinatario=user.email,
        empresa_id=recarga.empresa_id,
        end_user_id=user.id,
        ref_id=recarga.id,
        dedupe_key=f"recarga:{recarga.id}",
    )
    return True
