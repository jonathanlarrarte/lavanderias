import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict

from app.models.enums import CompanyAmbiente, CompanyRubro, UserRole


class CompanyCreate(BaseModel):
    nombre: str
    nit: str
    ambiente: CompanyAmbiente = CompanyAmbiente.prueba
    # Sin default a propósito — a diferencia de ambiente, este campo define
    # para siempre qué tipo de dispositivo puede dar de alta la empresa
    # (ver RUBRO_DEVICE_TIPOS), así que quien la crea tiene que elegirlo
    # explícito, no heredar un valor por omisión que después haya que corregir.
    rubro: CompanyRubro
    # Con esto se crea también el primer usuario (empresa_admin) de la
    # empresa — ver POST /companies. La empresa nunca se autoregistra sola.
    admin_email: str
    # Cuenta de Efí Pay DE LA EMPRESA — son ellas las recaudadoras, no la
    # plataforma (ver app/efipay.py). Todos opcionales: si no las tiene a
    # mano quien da de alta la empresa, se cargan después con
    # PATCH /companies/{id}/efipay — mientras tanto el checkout de sus
    # dispositivos cae al mock explícito.
    efipay_client_id: str | None = None
    efipay_client_secret: str | None = None
    efipay_webhook_token: str | None = None
    efipay_office_id: str | None = None


class CompanyOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    nombre: str
    nit: str
    ambiente: CompanyAmbiente
    rubro: CompanyRubro
    created_at: datetime
    efipay_configured: bool


class CompanyRubroUpdate(BaseModel):
    rubro: CompanyRubro


class CompanyCreated(CompanyOut):
    """Única vez que se devuelve la contraseña temporal del primer usuario
    (empresa_admin) de la empresa — no se puede recuperar después, hay que
    pasársela a la empresa en el momento."""

    admin_email: str
    admin_temp_password: str


class CompanyAmbienteUpdate(BaseModel):
    ambiente: CompanyAmbiente


class CompanyEfipayUpdate(BaseModel):
    """PATCH /companies/{id}/efipay — todos opcionales a propósito: dejar un
    campo afuera del body NO lo borra, solo actualiza los que vienen (así
    se puede, por ejemplo, rotar el client_secret sin tener que volver a
    mandar el webhook_token que no cambió)."""

    efipay_client_id: str | None = None
    efipay_client_secret: str | None = None
    efipay_webhook_token: str | None = None
    efipay_office_id: str | None = None


class CompanyUserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    email: str
    rol: UserRole
    created_at: datetime


class CompanyUserCreate(BaseModel):
    email: str
    # empresa_admin por default — es el caso de uso principal (activar el
    # login de una empresa que quedó sin ninguno, dada de alta antes de
    # que existiera el portal self-service). super_admin explícitamente
    # NO es una opción válida acá, ver create_company_user.
    rol: UserRole = UserRole.empresa_admin


class CompanyUserCreated(BaseModel):
    """Única vez que se devuelve la contraseña temporal — no se puede
    recuperar después, hay que pasársela a la empresa en el momento (mismo
    criterio que ApiKeyCreated/CompanyCreated)."""

    email: str
    rol: UserRole
    temp_password: str


class CompanyUserUpdate(BaseModel):
    """PATCH /companies/{id}/users/{user_id} — todos opcionales a
    propósito, mismo criterio que CompanyEfipayUpdate: un campo ausente del
    body deja el valor ya guardado intacto. `rol=super_admin` no es válido
    acá, mismo motivo que en CompanyUserCreate."""

    email: str | None = None
    rol: UserRole | None = None


class CompanyUserPasswordReset(BaseModel):
    """Única vez que se devuelve la contraseña nueva — mismo criterio que
    CompanyUserCreated: no se puede recuperar después."""

    email: str
    temp_password: str


class ApiKeyCreate(BaseModel):
    label: str


class ApiKeyOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    label: str
    created_at: datetime
    revoked_at: datetime | None = None


class ApiKeyCreated(ApiKeyOut):
    """Única vez que se devuelve la key en texto plano — no se puede recuperar después."""

    api_key: str
