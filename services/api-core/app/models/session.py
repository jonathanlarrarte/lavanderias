import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import BigInteger, Boolean, DateTime, Enum, ForeignKey, String, func
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, TenantMixin, UUIDPkMixin
from app.models.enums import SessionStatus, UsageEventType, WebhookOrigin


class PaymentSession(Base, UUIDPkMixin, TenantMixin):
    """Sesión de cobro de UNA máquina a un cliente final. No confundir con
    sesiones de usuario del panel — nombre de tabla `sessions` tal como en
    el doc de arquitectura."""

    __tablename__ = "sessions"

    device_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("devices.id", ondelete="CASCADE"), nullable=False
    )
    pricing_plan_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("pricing_plans.id"), nullable=False
    )
    qr_token: Mapped[str] = mapped_column(String(255), nullable=False, unique=True)
    checkout_url: Mapped[str] = mapped_column(String, nullable=False)
    estado: Mapped[SessionStatus] = mapped_column(
        Enum(SessionStatus, name="session_status"), nullable=False, default=SessionStatus.pendiente
    )
    creado_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    expira_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    # Id del pago en Efí Pay (POST /checkout/{qr_token}/pay) — permite
    # consultar el estado real vía POST /payment/transaction-status/{id}
    # como respaldo del webhook (ver app/api/v1/checkout.py): sin
    # dominio/TLS todavía, no hay garantía de que Efí Pay pueda llamar a
    # nuestro webhook por http plano, así que el polling desde el propio
    # cliente (GET /checkout/{qr_token}, que ya refresca solo) es lo que
    # de verdad confirma el pago hoy.
    efipay_payment_id: Mapped[str | None] = mapped_column(String(255), nullable=True)
    # Arrendatario que arrancó el ciclo pagando con su wallet (NULL = checkout web).
    end_user_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("end_users.id", ondelete="SET NULL"), nullable=True
    )


class Transaction(Base, UUIDPkMixin, TenantMixin):
    __tablename__ = "transactions"

    session_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("sessions.id", ondelete="CASCADE"), nullable=False
    )
    # Monto en centavos, sin comisión de plataforma: el 100% es de la empresa.
    monto_centavos: Mapped[int] = mapped_column(BigInteger, nullable=False)
    estado: Mapped[str] = mapped_column(String(50), nullable=False)
    referencia_externa: Mapped[str] = mapped_column(String(255), nullable=False, unique=True)
    webhook_payload: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False)
    creado_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class UsageEvent(Base, UUIDPkMixin, TenantMixin):
    """Hypertable TimescaleDB (ver migración 0001) — alto volumen de escritura."""

    __tablename__ = "usage_events"

    session_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("sessions.id", ondelete="CASCADE"), nullable=False
    )
    device_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("devices.id", ondelete="CASCADE"), nullable=False
    )
    tipo: Mapped[UsageEventType] = mapped_column(
        Enum(UsageEventType, name="usage_event_type"), nullable=False
    )
    duracion_real_seg: Mapped[int | None] = mapped_column(nullable=True)
    pulsos_entregados: Mapped[int | None] = mapped_column(nullable=True)
    timestamp: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), primary_key=True
    )


class WebhookLog(Base, UUIDPkMixin):
    """Sin empresa_id: llega un único endpoint público para todas las
    empresas (se identifica la empresa recién al procesar el payload)."""

    __tablename__ = "webhooks_log"

    origen: Mapped[WebhookOrigin] = mapped_column(
        Enum(WebhookOrigin, name="webhook_origin"), nullable=False
    )
    payload_raw: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False)
    firma_valida: Mapped[bool] = mapped_column(Boolean, nullable=False)
    procesado_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    recibido_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
