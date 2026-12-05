import uuid
from datetime import datetime

from sqlalchemy import DateTime, Enum, ForeignKey, String, Text, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, UUIDPkMixin
from app.models.enums import EnrollmentStatus


class DeviceEnrollment(Base, UUIDPkMixin):
    """Enrolamiento con certificado X.509 (§6 del doc). Sin RLS ni
    TenantMixin a propósito: la empresa recién se sabe cuando un admin
    vincula el código — hasta entonces es, por diseño, una operación pública
    sin tenant (mismo criterio que webhooks_log)."""

    __tablename__ = "device_enrollments"

    codigo: Mapped[str] = mapped_column(String(6), nullable=False, unique=True)
    device_serial: Mapped[str] = mapped_column(String(255), nullable=False)
    csr_pem: Mapped[str] = mapped_column(Text, nullable=False)
    estado: Mapped[EnrollmentStatus] = mapped_column(
        Enum(EnrollmentStatus, name="enrollment_status"),
        nullable=False,
        default=EnrollmentStatus.pendiente,
    )
    empresa_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("companies.id", ondelete="CASCADE"), nullable=True
    )
    device_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("devices.id", ondelete="SET NULL"), nullable=True
    )
    cert_pem: Mapped[str | None] = mapped_column(Text, nullable=True)
    creado_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    expira_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
