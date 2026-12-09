"""Encola correos en email_outbox (los envía payments-worker, ver
services/payments-worker/app/correo/) y crea los enlaces de contraseña.

Se llama dentro de la transacción del hecho que dispara el correo: si esa
transacción hace rollback, el correo tampoco existe. Los datos que se
muestran (nombre, empresa, saldo...) los lee el worker al enviar; acá solo
va lo que no está en otra tabla (el enlace con el token, el motivo).
"""

import hashlib
import secrets
import uuid
from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import select, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.models import EmailOutbox, EndUser, EndUserToken, User
from app.models.enums import UserRole

VIGENCIA_TOKEN = {
    "restablecer": timedelta(hours=1),
    "bienvenida": timedelta(days=3),
}


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


async def encolar_email(
    db: AsyncSession,
    *,
    plantilla: str,
    destinatario: str,
    empresa_id: uuid.UUID | None,
    end_user_id: uuid.UUID | None = None,
    ref_id: uuid.UUID | None = None,
    datos: dict[str, Any] | None = None,
    dedupe_key: str | None = None,
) -> None:
    stmt = insert(EmailOutbox).values(
        id=uuid.uuid4(),
        plantilla=plantilla,
        destinatario=destinatario,
        empresa_id=empresa_id,
        end_user_id=end_user_id,
        ref_id=ref_id,
        datos=datos or {},
        dedupe_key=dedupe_key,
    )
    if dedupe_key:
        stmt = stmt.on_conflict_do_nothing(index_elements=["dedupe_key"])
    await db.execute(stmt)


async def crear_enlace(db: AsyncSession, user: EndUser, proposito: str) -> str:
    """Invalida los enlaces anteriores del usuario y devuelve la URL nueva
    (el token en claro solo vive en esa URL y en el correo)."""
    ahora = datetime.now(UTC)
    await db.execute(
        update(EndUserToken)
        .where(EndUserToken.end_user_id == user.id, EndUserToken.usado_at.is_(None))
        .values(usado_at=ahora)
    )
    token = secrets.token_urlsafe(32)
    db.add(
        EndUserToken(
            empresa_id=user.empresa_id,
            end_user_id=user.id,
            token_hash=hash_token(token),
            proposito=proposito,
            expires_at=ahora + VIGENCIA_TOKEN[proposito],
        )
    )
    await db.flush()
    return f"{get_settings().app_web_base_url}/restablecer?t={token}"


async def avisar_registro(db: AsyncSession, user: EndUser) -> None:
    """Registro desde la app: acuse al usuario y aviso a los admins."""
    await encolar_email(
        db,
        plantilla="registro_recibido",
        destinatario=user.email,
        empresa_id=user.empresa_id,
        end_user_id=user.id,
    )
    admins = await db.execute(
        select(User.id, User.email).where(
            User.empresa_id == user.empresa_id, User.rol == UserRole.empresa_admin
        )
    )
    for admin_id, email in admins.all():
        await encolar_email(
            db,
            plantilla="registro_nuevo_admin",
            destinatario=email,
            empresa_id=user.empresa_id,
            end_user_id=user.id,
            dedupe_key=f"registro_admin:{user.id}:{admin_id}",
        )


async def avisar_estado(db: AsyncSession, user: EndUser, plantilla: str) -> None:
    """registro_aprobado / registro_rechazado."""
    await encolar_email(
        db,
        plantilla=plantilla,
        destinatario=user.email,
        empresa_id=user.empresa_id,
        end_user_id=user.id,
    )
