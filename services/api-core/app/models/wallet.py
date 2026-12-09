"""Wallet de arrendatarios — ver alembic/versions/0015_wallet_arrendatarios.py."""

import uuid
from datetime import datetime

from sqlalchemy import BigInteger, Boolean, DateTime, Enum, ForeignKey, String, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, TenantMixin, UUIDPkMixin
from app.models.enums import EndUserEstado, WalletMovimientoTipo, WalletRecargaEstado


class EndUser(Base, UUIDPkMixin, TenantMixin):
    """Arrendatario (usuario de la PWA). Distinto de `User` (panel B2B)."""

    __tablename__ = "end_users"

    nombre: Mapped[str] = mapped_column(String(150), nullable=False)
    email: Mapped[str] = mapped_column(String(255), nullable=False)
    celular: Mapped[str | None] = mapped_column(String(30), nullable=True)
    apartamento: Mapped[str | None] = mapped_column(String(100), nullable=True)
    password_hash: Mapped[str] = mapped_column(String, nullable=False)
    estado: Mapped[EndUserEstado] = mapped_column(
        Enum(EndUserEstado, name="end_user_estado"),
        nullable=False,
        default=EndUserEstado.pendiente,
    )
    # Fuente de verdad del saldo. Siempre se modifica con la fila bloqueada
    # (app/wallet.py), nunca leyendo y escribiendo sin lock.
    saldo_centavos: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)
    avisar_fin_ciclo: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    recibos_email: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    aprobado_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    aprobado_por: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    eliminado_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )


class WalletRecarga(Base, UUIDPkMixin, TenantMixin):
    __tablename__ = "wallet_recargas"

    end_user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("end_users.id", ondelete="CASCADE"), nullable=False
    )
    monto_centavos: Mapped[int] = mapped_column(BigInteger, nullable=False)
    estado: Mapped[WalletRecargaEstado] = mapped_column(
        Enum(WalletRecargaEstado, name="wallet_recarga_estado"),
        nullable=False,
        default=WalletRecargaEstado.pendiente,
    )
    # Viaja como `reference` a Efí Pay (prefijo "rec_") — así el webhook
    # distingue una recarga de una sesión de checkout (que usa el qr_token).
    referencia: Mapped[str] = mapped_column(String(64), nullable=False, unique=True)
    efipay_payment_id: Mapped[str | None] = mapped_column(String(255), nullable=True)
    metodo: Mapped[str | None] = mapped_column(String(50), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    confirmada_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class WalletMovimiento(Base, UUIDPkMixin, TenantMixin):
    __tablename__ = "wallet_movimientos"

    end_user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("end_users.id", ondelete="CASCADE"), nullable=False
    )
    tipo: Mapped[WalletMovimientoTipo] = mapped_column(
        Enum(WalletMovimientoTipo, name="wallet_movimiento_tipo"), nullable=False
    )
    monto_centavos: Mapped[int] = mapped_column(BigInteger, nullable=False)  # con signo
    saldo_resultante_centavos: Mapped[int] = mapped_column(BigInteger, nullable=False)
    concepto: Mapped[str] = mapped_column(String(255), nullable=False)
    detalle: Mapped[str | None] = mapped_column(String(255), nullable=True)
    session_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("sessions.id", ondelete="SET NULL"), nullable=True
    )
    device_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("devices.id", ondelete="SET NULL"), nullable=True
    )
    recarga_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("wallet_recargas.id", ondelete="SET NULL"), nullable=True
    )
    creado_por: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
