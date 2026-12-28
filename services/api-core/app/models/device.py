import uuid
from datetime import datetime

from sqlalchemy import DateTime, Enum, FetchedValue, ForeignKey, Integer, SmallInteger, String
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, TenantMixin, TimestampMixin, UUIDPkMixin
from app.models.enums import DeviceStatus, DeviceType, PricingModalidad


class Device(Base, UUIDPkMixin, TenantMixin, TimestampMixin):
    __tablename__ = "devices"

    tipo: Mapped[DeviceType] = mapped_column(Enum(DeviceType, name="device_type"), nullable=False)
    ubicacion: Mapped[str | None] = mapped_column(String(255), nullable=True)
    # Sede donde está la máquina (migración 0019); la 2da máquina de una Pi
    # comparte la de la Pi.
    sede: Mapped[str | None] = mapped_column(String(80), nullable=True)
    # LV-0001 / SC-0002 — lo asigna un trigger en la DB al insertar (ver
    # migración 0015); se escribe a mano en la app si la cámara no lee el QR.
    codigo: Mapped[str] = mapped_column(String(12), nullable=False, server_default=FetchedValue())
    cert_fingerprint: Mapped[str | None] = mapped_column(String(255), nullable=True, unique=True)
    estado: Mapped[DeviceStatus] = mapped_column(
        Enum(DeviceStatus, name="device_status"), nullable=False, default=DeviceStatus.idle
    )
    ultimo_heartbeat_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    # Timing del pulso de "coin-in" que emite device-agent al confirmar un
    # pago en modalidad "intentos" (ver app/payment_sessions.py,
    # device-agent/app/actuators.py) — NULL = el device usa su propio
    # default local (PULSE_SEG/PULSE_GAP_SEG en su .env). Cada
    # máquina física puede tolerar un timing distinto (ver README) así que
    # queda configurable por dispositivo, no una sola env var global.
    pulso_ms: Mapped[int | None] = mapped_column(Integer, nullable=True)
    pulso_gap_ms: Mapped[int | None] = mapped_column(Integer, nullable=True)
    # Segunda máquina de la misma Raspberry Pi (migración 0017): apunta al
    # device enrolado de la Pi y usa el canal 2 del relé. NULL = es la Pi.
    principal_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("devices.id", ondelete="CASCADE"), nullable=True
    )
    canal: Mapped[int] = mapped_column(SmallInteger, nullable=False, server_default="1")


class PricingPlan(Base, UUIDPkMixin, TenantMixin, TimestampMixin):
    __tablename__ = "pricing_plans"

    # NULL = plan aplicado a nivel de tipo de máquina en vez de a un device puntual.
    device_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("devices.id", ondelete="CASCADE"), nullable=True
    )
    nombre: Mapped[str] = mapped_column(String(100), nullable=False)
    modalidad: Mapped[PricingModalidad] = mapped_column(
        Enum(PricingModalidad, name="pricing_modalidad"), nullable=False
    )
    valor: Mapped[int] = mapped_column(Integer, nullable=False)
    precio_centavos: Mapped[int] = mapped_column(Integer, nullable=False)
    # Texto corto que ve el arrendatario bajo el nombre del ciclo ("Fría", "40°").
    descripcion: Mapped[str | None] = mapped_column(String(60), nullable=True)
