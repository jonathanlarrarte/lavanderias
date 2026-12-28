"""Esquemas de la wallet: app de arrendatarios (/app/...) y gestión de
usuarios finales desde el portal de la empresa (/me/end-users/...)."""

import uuid
from typing import Literal
from datetime import datetime

from pydantic import BaseModel, ConfigDict, EmailStr, Field

from app.models.enums import DeviceType, EndUserEstado, WalletMovimientoTipo, WalletRecargaEstado

# Recarga en la app: entre $5.000 y $2.000.000 COP (en centavos).
RECARGA_MIN_CENTAVOS = 5_000_00
RECARGA_MAX_CENTAVOS = 2_000_000_00


# --- Público: registro y login de la app ---


class EmpresaPublicaOut(BaseModel):
    """Lo único que se expone de una empresa en la lista de registro."""

    id: uuid.UUID
    nombre: str


class RegistroIn(BaseModel):
    empresa_id: uuid.UUID
    nombre: str = Field(min_length=2, max_length=150)
    email: EmailStr
    celular: str | None = Field(default=None, max_length=30)
    apartamento: str | None = Field(default=None, max_length=100)
    password: str = Field(min_length=8, max_length=72)


class RegistroOut(BaseModel):
    estado: EndUserEstado
    mensaje: str


class AppLoginIn(BaseModel):
    email: EmailStr
    password: str
    # Solo hace falta si el mismo email tiene cuenta en más de una empresa
    # (la API responde 409 con la lista para elegir).
    empresa_id: uuid.UUID | None = None


class AppTokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    empresa_nombre: str


# --- App (arrendatario logueado) ---


class AppMeOut(BaseModel):
    id: uuid.UUID
    nombre: str
    email: str
    celular: str | None
    apartamento: str | None
    empresa_nombre: str
    saldo_centavos: int
    avisar_fin_ciclo: bool
    recibos_email: bool
    # Cómo puede iniciar ciclos (lo decide el admin de la empresa).
    inicio_qr: bool = True
    inicio_app: bool = False


class AppMeUpdate(BaseModel):
    nombre: str | None = Field(default=None, min_length=2, max_length=150)
    celular: str | None = Field(default=None, max_length=30)
    apartamento: str | None = Field(default=None, max_length=100)
    avisar_fin_ciclo: bool | None = None
    recibos_email: bool | None = None


class OlvidoIn(BaseModel):
    email: EmailStr
    # Opcional: si el email tiene cuenta en varias lavanderías y no se
    # manda, se envía un enlace por cada cuenta.
    empresa_id: uuid.UUID | None = None


class RestablecerIn(BaseModel):
    token: str = Field(min_length=20, max_length=100)
    password: str = Field(min_length=8, max_length=72)


class EnlaceOut(BaseModel):
    """Para que la PWA salude por nombre antes de pedir la contraseña."""

    nombre: str
    email: str
    empresa_nombre: str
    proposito: str


class PasswordChangeIn(BaseModel):
    actual: str
    nueva: str = Field(min_length=8, max_length=72)


class MovimientoOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    tipo: WalletMovimientoTipo
    monto_centavos: int
    saldo_resultante_centavos: int
    concepto: str
    detalle: str | None
    device_tipo: DeviceType | None = None
    created_at: datetime


class WalletOut(BaseModel):
    saldo_centavos: int
    movimientos: list[MovimientoOut]


class RecargaIn(BaseModel):
    monto_centavos: int = Field(ge=RECARGA_MIN_CENTAVOS, le=RECARGA_MAX_CENTAVOS)


class RecargaOut(BaseModel):
    id: uuid.UUID
    estado: WalletRecargaEstado
    monto_centavos: int
    # URL de la pasarela (Efí Pay) a la que redirigir. None = se acreditó
    # al instante (empresa sin Efí Pay configurado → mock, igual que checkout).
    redirect_url: str | None
    saldo_centavos: int


class PlanAppOut(BaseModel):
    id: uuid.UUID
    nombre: str
    descripcion: str | None
    minutos: int
    precio_centavos: int
    alcanza: bool


class MaquinaGrupoOut(BaseModel):
    """Una máquina de la misma Pi, para el selector "¿Lavadora o secadora?"
    que la app muestra al escanear el QR (uno solo por Pi)."""

    device_id: uuid.UUID
    codigo: str
    tipo: DeviceType
    nombre: str
    sede: str | None = None
    canal: int
    disponible: bool
    estado: str
    estado_texto: str
    fin_estimado_at: datetime | None = None
    ciclo_propio: bool = False
    cantidad_ciclos: int = 0


class MaquinaAppOut(BaseModel):
    device_id: uuid.UUID
    codigo: str
    tipo: DeviceType
    nombre: str
    sede: str | None = None
    conectada: bool
    disponible: bool
    # Para animar la máquina en la app: libre | en_uso | sin_conexion |
    # fuera_de_servicio. estado_texto es la misma idea, para mostrar.
    estado: str
    estado_texto: str
    # Si está en uso por un ciclo pagado con wallet: cuándo termina y si es
    # el ciclo de quien consulta.
    fin_estimado_at: datetime | None = None
    ciclo_propio: bool = False
    saldo_centavos: int
    planes: list[PlanAppOut]
    # Las máquinas de la misma Pi (esta incluida), por canal. Vacío si la Pi
    # controla una sola máquina: entonces la app va directo a los ciclos.
    grupo: list[MaquinaGrupoOut] = []


class IniciarCicloIn(BaseModel):
    plan_id: uuid.UUID
    # "qr": llegó escaneando el QR o escribiendo el código de la máquina;
    # "app": tocó la máquina en la lista de la app, sin escanear.
    origen: Literal["qr", "app"] = "qr"


class CicloOut(BaseModel):
    session_id: uuid.UUID
    device_id: uuid.UUID
    maquina_nombre: str
    maquina_codigo: str | None = None
    tipo: DeviceType
    plan_nombre: str
    plan_descripcion: str | None
    minutos: int
    precio_centavos: int
    inicio_at: datetime
    fin_estimado_at: datetime
    # Ya pasó el tiempo del ciclo: la app muestra "Tu ropa está lista" hasta
    # que el usuario confirma que la retiró (POST /app/ciclos/{id}/retirar).
    terminado: bool = False
    saldo_centavos: int


# --- Portal de empresa: gestión de arrendatarios ---


class EndUserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    nombre: str
    email: str
    celular: str | None
    apartamento: str | None
    estado: EndUserEstado
    saldo_centavos: int
    created_at: datetime
    aprobado_at: datetime | None


class EndUserCreateIn(BaseModel):
    nombre: str = Field(min_length=2, max_length=150)
    email: EmailStr
    celular: str | None = Field(default=None, max_length=30)
    apartamento: str | None = Field(default=None, max_length=100)
    # Si no se manda, se genera una temporal y se devuelve una sola vez.
    password: str | None = Field(default=None, min_length=8, max_length=72)


class EndUserCreatedOut(EndUserOut):
    password_temporal: str | None


class EndUserUpdateIn(BaseModel):
    nombre: str | None = Field(default=None, min_length=2, max_length=150)
    email: EmailStr | None = None
    celular: str | None = Field(default=None, max_length=30)
    apartamento: str | None = Field(default=None, max_length=100)
    estado: EndUserEstado | None = None


class AjusteSaldoIn(BaseModel):
    """Positivo acredita, negativo descuenta. El motivo queda en el
    movimiento (lo ve el arrendatario y sale en los reportes)."""

    monto_centavos: int = Field(ge=-RECARGA_MAX_CENTAVOS, le=RECARGA_MAX_CENTAVOS)
    motivo: str = Field(min_length=5, max_length=255)


class EndUserDetailOut(EndUserOut):
    movimientos: list[MovimientoOut]


class PasswordResetOut(BaseModel):
    password_temporal: str
