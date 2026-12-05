import uuid
from datetime import datetime

from sqlalchemy import DateTime, Enum, ForeignKey, String
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, TimestampMixin, UUIDPkMixin
from app.models.enums import CompanyAmbiente, CompanyRubro, UserRole


class Company(Base, UUIDPkMixin, TimestampMixin):
    __tablename__ = "companies"

    nombre: Mapped[str] = mapped_column(String(255), nullable=False)
    nit: Mapped[str] = mapped_column(String(50), nullable=False, unique=True)

    # Prueba por default a propósito: una empresa nueva no debería poder
    # cobrar plata real hasta que un admin la pase a producción a mano.
    ambiente: Mapped[CompanyAmbiente] = mapped_column(
        Enum(CompanyAmbiente, name="company_ambiente"),
        nullable=False,
        default=CompanyAmbiente.prueba,
    )

    # Qué tipo de negocio administra esta empresa — fija de por vida el
    # conjunto de DeviceType que puede dar de alta (ver RUBRO_DEVICE_TIPOS
    # en app/models/enums.py) y qué UI le muestra el portal self-service.
    # "otro" de default solo por compatibilidad con filas existentes de
    # antes de que este campo existiera — toda empresa nueva lo elige
    # explícito al alta (ver CompanyCreate, sin default ahí a propósito).
    rubro: Mapped[CompanyRubro] = mapped_column(
        Enum(CompanyRubro, name="company_rubro"),
        nullable=False,
        default=CompanyRubro.otro,
    )

    # Cuenta de Mercado Pago DE LA EMPRESA — cobros a sus clientes finales.
    # Cifrado a nivel de aplicación antes de persistir (ver app/core/crypto.py).
    mp_access_token: Mapped[str | None] = mapped_column(String, nullable=True)
    mp_refresh_token: Mapped[str | None] = mapped_column(String, nullable=True)
    mp_user_id: Mapped[str | None] = mapped_column(String, nullable=True)
    mp_connected_at: Mapped[datetime | None] = mapped_column(nullable=True)

    # Cuenta de Efí Pay DE LA EMPRESA — cada empresa es su propia
    # recaudadora (a diferencia de mp_access_token de arriba, todavía sin
    # usar porque el OAuth Connect de MP está bloqueado, esto sí está en
    # uso real desde el alta de empresa, ver app/api/v1/companies.py).
    # client_secret/webhook_token cifrados (app/core/crypto.py) — client_id
    # y office_id no son secretos por sí solos (no sirven sin el secret) así
    # que quedan en plano, más simple de mostrar/editar en el panel.
    efipay_client_id: Mapped[str | None] = mapped_column(String, nullable=True)
    efipay_client_secret_encrypted: Mapped[str | None] = mapped_column(String, nullable=True)
    efipay_webhook_token_encrypted: Mapped[str | None] = mapped_column(String, nullable=True)
    efipay_office_id: Mapped[str | None] = mapped_column(String, nullable=True)
    # timezone=True explícito — a diferencia de mp_connected_at arriba
    # (naive, nunca ejercitado en la práctica porque el Connect de MP sigue
    # bloqueado), este sí se escribe en cada alta/edición real, y
    # datetime.now(UTC) es tz-aware — asyncpg rechaza mezclar naive/aware.
    efipay_configured_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    @property
    def efipay_configured(self) -> bool:
        """Para CompanyOut (from_attributes=True la lee como cualquier
        columna) — nunca se expone el secret en sí, solo si ya está
        cargado."""
        return bool(
            self.efipay_client_id and self.efipay_client_secret_encrypted and self.efipay_office_id
        )


class User(Base, UUIDPkMixin, TimestampMixin):
    __tablename__ = "users"

    # NULL solo para rol=super_admin: es un usuario de la plataforma, no de
    # una empresa particular. empresa_admin/operador siempre tienen empresa_id.
    empresa_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("companies.id", ondelete="CASCADE"), nullable=True
    )
    email: Mapped[str] = mapped_column(String(255), nullable=False, unique=True)
    rol: Mapped[UserRole] = mapped_column(Enum(UserRole, name="user_role"), nullable=False)
    password_hash: Mapped[str] = mapped_column(String, nullable=False)


class ApiKey(Base, UUIDPkMixin, TimestampMixin):
    """API keys para integraciones server-to-server por empresa (§3.4 del doc).

    Se guarda solo el hash (sha256) de la key; la key en texto plano se
    muestra una única vez al crearla.
    """

    __tablename__ = "api_keys"

    empresa_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("companies.id", ondelete="CASCADE"), nullable=False
    )
    key_hash: Mapped[str] = mapped_column(String(64), nullable=False, unique=True)
    label: Mapped[str] = mapped_column(String(100), nullable=False)
    revoked_at: Mapped[datetime | None] = mapped_column(nullable=True)
