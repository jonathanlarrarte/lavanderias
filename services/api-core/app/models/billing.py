import uuid
from datetime import date, datetime

from sqlalchemy import Boolean, DateTime, Enum, ForeignKey, Integer, String, UniqueConstraint, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, TenantMixin, UUIDPkMixin
from app.models.enums import (
    HardwareOrderStatus,
    HardwareOrderType,
    InvoiceStatus,
    LicenseStatus,
    SubscriptionStatus,
)

# ============================================================
# Billing de la PLATAFORMA hacia las empresas.
# Deliberadamente sin ninguna FK ni tabla compartida con los
# modelos de app/models/session.py (dinero del cliente final).
# Ver docs/arquitectura-plataforma-pagos-qr.md §5 y §10.
# ============================================================


class SubscriptionPlan(Base, UUIDPkMixin):
    __tablename__ = "subscription_plans"

    nombre: Mapped[str] = mapped_column(String(100), nullable=False)
    precio_mensual_centavos: Mapped[int] = mapped_column(Integer, nullable=False)
    incluye_soporte: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    # Cuántos dispositivos puede dar de alta una empresa con este plan
    # (self-service, ver app/api/v1/me.py) — sin suscripción activa, una
    # empresa no puede dar de alta ninguno (no hay plan del que sacar el
    # límite).
    max_devices: Mapped[int] = mapped_column(Integer, nullable=False, default=5)


class CompanySubscription(Base, UUIDPkMixin, TenantMixin):
    __tablename__ = "company_subscriptions"

    plan_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("subscription_plans.id"), nullable=False
    )
    estado: Mapped[SubscriptionStatus] = mapped_column(
        Enum(SubscriptionStatus, name="subscription_status"),
        nullable=False,
        default=SubscriptionStatus.activa,
    )
    fecha_inicio: Mapped[date] = mapped_column(nullable=False)
    proximo_cobro_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)


class DeviceLicense(Base, UUIDPkMixin):
    __tablename__ = "device_licenses"

    device_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("devices.id", ondelete="CASCADE"), nullable=False
    )
    company_subscription_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("company_subscriptions.id", ondelete="CASCADE"),
        nullable=False,
    )
    estado: Mapped[LicenseStatus] = mapped_column(
        Enum(LicenseStatus, name="license_status"), nullable=False, default=LicenseStatus.activo
    )
    fecha_alta: Mapped[date] = mapped_column(server_default=func.current_date())
    fecha_baja: Mapped[date | None] = mapped_column(nullable=True)


class HardwareOrder(Base, UUIDPkMixin, TenantMixin):
    __tablename__ = "hardware_orders"

    device_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("devices.id", ondelete="SET NULL"), nullable=True
    )
    tipo: Mapped[HardwareOrderType] = mapped_column(
        Enum(HardwareOrderType, name="hardware_order_type"), nullable=False
    )
    monto_centavos: Mapped[int] = mapped_column(Integer, nullable=False)
    estado: Mapped[HardwareOrderStatus] = mapped_column(
        Enum(HardwareOrderStatus, name="hardware_order_status"),
        nullable=False,
        default=HardwareOrderStatus.pendiente,
    )


class PlatformInvoice(Base, UUIDPkMixin, TenantMixin):
    __tablename__ = "platform_invoices"
    __table_args__ = (
        # billing-worker depende de esto para ON CONFLICT DO NOTHING —
        # sin el constraint, dos corridas concurrentes duplican la factura
        # (pasó en pruebas reales, ver migración 0004).
        UniqueConstraint("empresa_id", "periodo", name="uq_platform_invoices_empresa_periodo"),
    )

    periodo: Mapped[str] = mapped_column(String(7), nullable=False)  # "2026-07"
    monto_centavos: Mapped[int] = mapped_column(Integer, nullable=False)
    estado: Mapped[InvoiceStatus] = mapped_column(
        Enum(InvoiceStatus, name="invoice_status"), nullable=False, default=InvoiceStatus.pendiente
    )
    metodo_cobro: Mapped[str | None] = mapped_column(String(50), nullable=True)
    referencia_pago: Mapped[str | None] = mapped_column(String(255), nullable=True)
    creado_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
