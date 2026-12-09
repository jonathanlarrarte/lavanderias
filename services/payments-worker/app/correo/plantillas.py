"""Qué dice cada correo. Cada constructor lee los datos frescos de la DB
(nombre, saldo, máquina...) y devuelve un `Correo`: título, hero animado,
filas de comprobante, botón... que una sola plantilla (templates/) dibuja
en HTML y en texto plano. Devolver None = no mandar (el usuario apagó ese
aviso en su perfil, ya no está pendiente, etc.)."""

from __future__ import annotations

import uuid
from collections.abc import Awaitable, Callable
from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncConnection

from app.config import settings

# Colombia no tiene horario de verano: UTC-5 fijo.
COLOMBIA = timedelta(hours=-5)
MESES = [
    "enero",
    "febrero",
    "marzo",
    "abril",
    "mayo",
    "junio",
    "julio",
    "agosto",
    "septiembre",
    "octubre",
    "noviembre",
    "diciembre",
]


def pesos(centavos: int, signo: bool = False) -> str:
    valor = f"$ {abs(centavos) // 100:,}".replace(",", ".")
    if signo:
        return ("+" if centavos >= 0 else "−") + valor
    return valor if centavos >= 0 else "−" + valor


def fecha(dt: datetime | None) -> str:
    if dt is None:
        return "—"
    local = dt.astimezone(UTC) + COLOMBIA
    hora = local.hour % 12 or 12
    ampm = "a. m." if local.hour < 12 else "p. m."
    return (
        f"{local.day} de {MESES[local.month - 1]} de {local.year}, {hora}:{local.minute:02d} {ampm}"
    )


def hora(dt: datetime) -> str:
    local = dt.astimezone(UTC) + COLOMBIA
    return f"{local.hour % 12 or 12}:{local.minute:02d} {'a. m.' if local.hour < 12 else 'p. m.'}"


def primer_nombre(nombre: str) -> str:
    return (nombre.split() or [nombre])[0].capitalize()


@dataclass
class Chip:
    texto: str
    color: str  # verde | ambar | coral | gris | azul


@dataclass
class Paso:
    texto: str
    estado: str  # hecho | actual | pendiente | guia (instrucción numerada)


@dataclass
class Correo:
    asunto: str
    preheader: str
    hero: str  # nombre del GIF en infra/email-assets/v1, sin extensión
    hero_alt: str
    chip: Chip
    titulo: str
    parrafos: list[str]
    empresa: str
    hero_fondo: str = "#EAF5F8"
    monto: str | None = None
    monto_color: str = "#0B6240"
    filas: list[tuple[str, str]] = field(default_factory=list)
    pasos: list[Paso] = field(default_factory=list)
    cta: tuple[str, str] | None = None  # (texto, url)
    nota: str | None = None
    pie: str = "Recibes este correo porque tienes una cuenta de SpinPay."


Fila = Any  # fila de email_outbox (Row de SQLAlchemy)
Constructor = Callable[[AsyncConnection, Fila], Awaitable[Correo | None]]


async def _usuario(conn: AsyncConnection, end_user_id: uuid.UUID | None) -> Any:
    if end_user_id is None:
        return None
    return (
        await conn.execute(
            text(
                """
                SELECT u.id, u.nombre, u.email, u.celular, u.apartamento, u.estado,
                       u.saldo_centavos, u.avisar_fin_ciclo, u.recibos_email,
                       u.eliminado_at, u.created_at, c.nombre AS empresa
                FROM end_users u JOIN companies c ON c.id = u.empresa_id
                WHERE u.id = :id
                """
            ),
            {"id": end_user_id},
        )
    ).first()


def _app(ruta: str = "") -> str:
    return f"{settings.app_web_base_url}{ruta}"


# ---------------------------------------------------------------- registro


async def registro_recibido(conn: AsyncConnection, fila: Fila) -> Correo | None:
    u = await _usuario(conn, fila.end_user_id)
    if u is None or u.eliminado_at:
        return None
    return Correo(
        asunto=f"Recibimos tu registro en {u.empresa} 🫧",
        preheader="La administración lo revisará y te avisamos apenas quede aprobado.",
        hero="espera",
        hero_alt="Lavadora esperando la aprobación",
        chip=Chip("Pendiente de aprobación", "ambar"),
        titulo=f"¡Hola, {primer_nombre(u.nombre)}! Ya casi estás",
        parrafos=[
            (
                f"Recibimos tu registro en la lavandería de <b>{_esc(u.empresa)}</b>. "
                "La administración lo va a revisar y te escribimos por aquí apenas quede aprobado."
            ),
        ],
        pasos=[
            Paso("Te registraste en la app", "hecho"),
            Paso("La administración aprueba tu cuenta", "actual"),
            Paso("Recargas tu wallet y lavas desde el celular", "pendiente"),
        ],
        cta=("Ver mi registro", _app("/ingresar")),
        nota="¿No fuiste tú? Ignora este correo y no se activará ninguna cuenta.",
        empresa=u.empresa,
    )


async def registro_nuevo_admin(conn: AsyncConnection, fila: Fila) -> Correo | None:
    u = await _usuario(conn, fila.end_user_id)
    if u is None or u.eliminado_at or u.estado != "pendiente":
        return None  # ya lo aprobó/rechazó otro admin: no molestar
    filas = [("Nombre", u.nombre), ("Email", u.email)]
    if u.apartamento:
        filas.append(("Apartamento", u.apartamento))
    if u.celular:
        filas.append(("Celular", u.celular))
    filas.append(("Se registró", fecha(u.created_at)))
    return Correo(
        asunto=f"Nuevo registro por aprobar: {u.nombre}",
        preheader=f"{u.nombre} se registró en la app de {u.empresa} y espera tu aprobación.",
        hero="nuevo-usuario",
        hero_alt="Nuevo usuario esperando aprobación",
        chip=Chip("Acción requerida", "coral"),
        titulo=f"{u.nombre} quiere usar SpinPay",
        parrafos=[
            (
                "Se registró desde la app y está esperando que lo apruebes. Mientras tanto "
                "no puede recargar ni usar las máquinas."
            ),
        ],
        filas=filas,
        cta=("Revisar en el panel", f"{settings.panel_web_base_url}/usuarios"),
        nota="Puedes aprobarlo o rechazarlo desde Usuarios → Pendientes.",
        pie=f"Recibes este correo porque administras {u.empresa} en SpinPay.",
        empresa=u.empresa,
    )


async def registro_aprobado(conn: AsyncConnection, fila: Fila) -> Correo | None:
    u = await _usuario(conn, fila.end_user_id)
    if u is None or u.eliminado_at or u.estado != "aprobado":
        return None
    return Correo(
        asunto=f"¡Tu cuenta en {u.empresa} está lista! 🎉",
        preheader="Ya puedes recargar tu wallet y pagar las máquinas desde el celular.",
        hero="aprobado",
        hero_alt="Lavadora celebrando con confeti",
        chip=Chip("Cuenta aprobada", "verde"),
        titulo=f"¡Ya puedes lavar, {primer_nombre(u.nombre)}!",
        parrafos=[
            (
                f"La administración de <b>{_esc(u.empresa)}</b> aprobó tu cuenta. Recarga tu wallet "
                "y arranca una lavadora o secadora escaneando su código QR."
            ),
        ],
        pasos=[
            Paso("Recarga saldo en tu wallet", "guia"),
            Paso("Escanea el QR de la máquina (o escribe su código)", "guia"),
            Paso("Elige el ciclo y listo: te avisamos cuando termine", "guia"),
        ],
        cta=("Abrir SpinPay", _app("/ingresar")),
        empresa=u.empresa,
    )


async def registro_rechazado(conn: AsyncConnection, fila: Fila) -> Correo | None:
    u = await _usuario(conn, fila.end_user_id)
    if u is None or u.eliminado_at or u.estado != "rechazado":
        return None
    return Correo(
        asunto=f"Sobre tu registro en {u.empresa}",
        preheader="La administración no aprobó tu registro.",
        hero="aviso",
        hero_alt="Aviso",
        hero_fondo="#F2F8FA",
        chip=Chip("Registro no aprobado", "gris"),
        titulo="No pudimos aprobar tu registro",
        parrafos=[
            (
                f"Hola, {_esc(primer_nombre(u.nombre))}. La administración de <b>{_esc(u.empresa)}</b> "
                "no aprobó tu registro en SpinPay."
            ),
            (
                "Si crees que es un error, comunícate con la administración de tu edificio: "
                "pueden aprobarlo después desde su panel."
            ),
        ],
        empresa=u.empresa,
    )


# ------------------------------------------------------------- contraseña


async def bienvenida(conn: AsyncConnection, fila: Fila) -> Correo | None:
    u = await _usuario(conn, fila.end_user_id)
    enlace = (fila.datos or {}).get("enlace")
    if u is None or u.eliminado_at or not enlace:
        return None
    return Correo(
        asunto=f"{u.empresa} te dio acceso a SpinPay 🫧",
        preheader="Crea tu contraseña y paga las lavadoras desde tu celular.",
        hero="bienvenida",
        hero_alt="Lavadora girando con burbujas",
        chip=Chip("Te damos la bienvenida", "azul"),
        titulo=f"¡Hola, {primer_nombre(u.nombre)}! Tu wallet de lavandería ya existe",
        parrafos=[
            (
                f"La administración de <b>{_esc(u.empresa)}</b> te creó una cuenta en SpinPay para "
                "pagar las lavadoras y secadoras desde tu celular, sin monedas ni fichas."
            ),
            "Solo falta que elijas tu contraseña:",
        ],
        cta=("Crear mi contraseña", enlace),
        filas=[("Tu usuario", u.email), ("Lavandería", u.empresa)],
        nota="El enlace vence en 3 días y sirve una sola vez.",
        empresa=u.empresa,
    )


async def restablecer(conn: AsyncConnection, fila: Fila) -> Correo | None:
    u = await _usuario(conn, fila.end_user_id)
    enlace = (fila.datos or {}).get("enlace")
    if u is None or u.eliminado_at or not enlace:
        return None
    return Correo(
        asunto="Restablece tu contraseña de SpinPay 🔑",
        preheader="El enlace vence en 1 hora.",
        hero="candado",
        hero_alt="Candado abriéndose",
        chip=Chip("Seguridad de tu cuenta", "azul"),
        titulo="¿Olvidaste tu contraseña?",
        parrafos=[
            (
                f"Hola, {_esc(primer_nombre(u.nombre))}. Recibimos una solicitud para restablecer la "
                f"contraseña de tu cuenta en <b>{_esc(u.empresa)}</b>. Toca el botón para elegir una "
                "nueva."
            ),
        ],
        cta=("Elegir nueva contraseña", enlace),
        nota=(
            "El enlace vence en 1 hora y sirve una sola vez. Si no lo pediste, ignora este "
            "correo: tu contraseña sigue igual."
        ),
        empresa=u.empresa,
    )


# ------------------------------------------------------------------ wallet


async def recarga_acreditada(conn: AsyncConnection, fila: Fila) -> Correo | None:
    u = await _usuario(conn, fila.end_user_id)
    if u is None or u.eliminado_at or not u.recibos_email:
        return None
    r = (
        await conn.execute(
            text(
                """
                SELECT r.monto_centavos, r.metodo, r.referencia, r.confirmada_at,
                       m.saldo_resultante_centavos
                FROM wallet_recargas r
                LEFT JOIN wallet_movimientos m ON m.recarga_id = r.id
                WHERE r.id = :id AND r.estado = 'aprobada'
                """
            ),
            {"id": fila.ref_id},
        )
    ).first()
    if r is None:
        return None
    return Correo(
        asunto=f"Recarga confirmada: {pesos(r.monto_centavos, signo=True)} 💸",
        preheader=f"Tu nuevo saldo es {pesos(r.saldo_resultante_centavos or u.saldo_centavos)}.",
        hero="recarga",
        hero_alt="Monedas cayendo en la billetera",
        chip=Chip("Recarga confirmada", "verde"),
        monto=pesos(r.monto_centavos, signo=True),
        titulo=f"¡Listo, {primer_nombre(u.nombre)}! Tu saldo ya está disponible",
        parrafos=["Este es el comprobante de tu recarga."],
        filas=[
            ("Nuevo saldo", pesos(r.saldo_resultante_centavos or u.saldo_centavos)),
            ("Método", r.metodo or "Pasarela de pago"),
            ("Fecha", fecha(r.confirmada_at)),
            ("Referencia", r.referencia),
            ("Lavandería", u.empresa),
        ],
        cta=("Ver mi wallet", _app("/wallet")),
        pie="Recibes los comprobantes porque los activaste en tu perfil de SpinPay. "
        "Puedes apagarlos desde la app.",
        empresa=u.empresa,
    )


async def saldo_ajustado(conn: AsyncConnection, fila: Fila) -> Correo | None:
    """Cambio de saldo hecho por la administración: se avisa siempre (es su
    plata), sin depender de la preferencia de recibos."""
    u = await _usuario(conn, fila.end_user_id)
    if u is None or u.eliminado_at:
        return None
    m = (
        await conn.execute(
            text(
                "SELECT monto_centavos, saldo_resultante_centavos, detalle, created_at "
                "FROM wallet_movimientos WHERE id = :id"
            ),
            {"id": fila.ref_id},
        )
    ).first()
    if m is None:
        return None
    suma = m.monto_centavos > 0
    return Correo(
        asunto=(
            f"Te acreditaron {pesos(m.monto_centavos)} en tu wallet ✨"
            if suma
            else f"Se descontaron {pesos(-m.monto_centavos)} de tu wallet"
        ),
        preheader=f"Motivo: {m.detalle}. Nuevo saldo: {pesos(m.saldo_resultante_centavos)}.",
        hero="recarga" if suma else "aviso",
        hero_alt="Billetera" if suma else "Aviso",
        hero_fondo="#EAF5F8" if suma else "#F2F8FA",
        chip=Chip("Saldo agregado" if suma else "Saldo descontado", "verde" if suma else "gris"),
        monto=pesos(m.monto_centavos, signo=True),
        monto_color="#0B6240" if suma else "#0E2A3B",
        titulo=(
            f"{primer_nombre(u.nombre)}, la administración "
            + ("te agregó saldo" if suma else "ajustó tu saldo")
        ),
        parrafos=[f"La administración de <b>{_esc(u.empresa)}</b> hizo un ajuste en tu wallet."],
        filas=[
            ("Motivo", m.detalle or "—"),
            ("Nuevo saldo", pesos(m.saldo_resultante_centavos)),
            ("Fecha", fecha(m.created_at)),
        ],
        cta=("Ver mi wallet", _app("/wallet")),
        nota="¿Tienes dudas sobre este ajuste? Comunícate con la administración.",
        empresa=u.empresa,
    )


# ------------------------------------------------------------------ ciclos


async def _ciclo(conn: AsyncConnection, *, session_id: Any = None, mov_id: Any = None) -> Any:
    filtro = "s.id = :id" if session_id else "m.id = :id"
    return (
        await conn.execute(
            text(
                f"""
                SELECT s.id AS session_id, s.creado_at, p.nombre AS plan, p.descripcion,
                       p.valor AS minutos, p.precio_centavos, d.tipo, d.codigo,
                       COALESCE(d.ubicacion, d.codigo) AS maquina,
                       m.monto_centavos, m.saldo_resultante_centavos
                FROM sessions s
                JOIN pricing_plans p ON p.id = s.pricing_plan_id
                JOIN devices d ON d.id = s.device_id
                LEFT JOIN wallet_movimientos m ON m.session_id = s.id AND m.tipo = 'uso'
                WHERE {filtro}
                """
            ),
            {"id": session_id or mov_id},
        )
    ).first()


async def uso_comprobante(conn: AsyncConnection, fila: Fila) -> Correo | None:
    u = await _usuario(conn, fila.end_user_id)
    if u is None or u.eliminado_at or not u.recibos_email:
        return None
    c = await _ciclo(conn, mov_id=fila.ref_id)
    if c is None:
        return None
    secadora = c.tipo == "secadora"
    plan = c.plan + (f" · {c.descripcion}" if c.descripcion else "")
    return Correo(
        asunto=f"Comprobante: {c.plan} en {c.maquina} · {pesos(-c.precio_centavos)}",
        preheader=f"Termina a eso de las {hora(c.creado_at + timedelta(minutes=c.minutos))}.",
        hero="bienvenida",
        hero_alt="Máquina en marcha",
        chip=Chip("Secado en marcha" if secadora else "Lavado en marcha", "azul"),
        monto=pesos(-c.precio_centavos, signo=True),
        monto_color="#0E2A3B",
        titulo=f"¡A {'secar' if secadora else 'lavar'}, {primer_nombre(u.nombre)}!",
        parrafos=["Este es el comprobante del ciclo que acabas de pagar con tu wallet."],
        filas=[
            ("Máquina", f"{c.maquina} ({c.codigo})" if c.codigo else c.maquina),
            ("Ciclo", f"{plan} · {c.minutos} min"),
            ("Inició", fecha(c.creado_at)),
            ("Termina aprox.", hora(c.creado_at + timedelta(minutes=c.minutos))),
            ("Saldo restante", pesos(c.saldo_resultante_centavos or u.saldo_centavos)),
        ],
        cta=("Ver mi ciclo", _app("/")),
        pie="Recibes los comprobantes porque los activaste en tu perfil de SpinPay. "
        "Puedes apagarlos desde la app.",
        empresa=u.empresa,
    )


async def ciclo_terminado(conn: AsyncConnection, fila: Fila) -> Correo | None:
    u = await _usuario(conn, fila.end_user_id)
    if u is None or u.eliminado_at or not u.avisar_fin_ciclo:
        return None
    c = await _ciclo(conn, session_id=fila.ref_id)
    if c is None:
        return None
    secadora = c.tipo == "secadora"
    fin = c.creado_at + timedelta(minutes=c.minutos)
    return Correo(
        asunto=("Tu ropa ya está seca ✨" if secadora else "Tu ropa está lista 🧺")
        + f" · {c.maquina}",
        preheader="Pasa por ella para que la máquina quede libre para otra persona.",
        hero="lista-secadora" if secadora else "lista-lavadora",
        hero_alt="Máquina lista con destellos",
        hero_fondo="#FFF1EA" if secadora else "#EAF5F8",
        chip=Chip("Ciclo terminado", "verde"),
        titulo=f"¡Tu {'secado' if secadora else 'lavado'} terminó, {primer_nombre(u.nombre)}!",
        parrafos=[
            (
                f"La <b>{_esc(c.maquina)}</b> ya terminó tu ciclo. Pasa por tu ropa para que la "
                "máquina quede libre para otra persona. 💙"
            ),
        ],
        filas=[
            ("Máquina", f"{c.maquina} ({c.codigo})" if c.codigo else c.maquina),
            ("Ciclo", f"{c.plan} · {c.minutos} min"),
            ("Terminó", fecha(fin)),
        ],
        cta=("Abrir SpinPay", _app("/")),
        pie="Recibes este aviso porque lo tienes activado en tu perfil de SpinPay. "
        "Puedes apagarlo desde la app.",
        empresa=u.empresa,
    )


def _esc(s: str) -> str:
    """Los párrafos admiten <b>: lo que viene de la DB se escapa a mano."""
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace('"', "&quot;")


CONSTRUCTORES: dict[str, Constructor] = {
    "registro_recibido": registro_recibido,
    "registro_nuevo_admin": registro_nuevo_admin,
    "registro_aprobado": registro_aprobado,
    "registro_rechazado": registro_rechazado,
    "bienvenida": bienvenida,
    "restablecer": restablecer,
    "recarga_acreditada": recarga_acreditada,
    "saldo_ajustado": saldo_ajustado,
    "uso_comprobante": uso_comprobante,
    "ciclo_terminado": ciclo_terminado,
}
