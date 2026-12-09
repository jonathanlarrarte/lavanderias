import hashlib
import secrets
import uuid
from datetime import UTC, datetime, timedelta
from typing import Any

import bcrypt
from jose import JWTError, jwt

from app.config import get_settings

JWT_ALGORITHM = "HS256"
JWT_EXPIRES_MINUTES = 60 * 12  # 12hs — sesión de panel admin, no un token de vida larga
# Arrendatarios (PWA en el celular): sesión larga para no pedir login cada día.
# Igual se revalida el estado de la cuenta en cada request (ver
# get_current_end_user), así que suspender/eliminar corta el acceso al toque.
JWT_ARRENDATARIO_EXPIRES_MINUTES = 60 * 24 * 30

# Hash bcrypt válido de una contraseña que nadie tiene — usado por
# POST /auth/login para correr un verify_password() de tiempo equivalente
# incluso cuando el email no existe (ver app/api/v1/auth.py). Sin esto, un
# email inexistente devuelve 401 casi instantáneo (nunca llega a bcrypt) y
# uno existente con password incorrecta tarda lo que tarda bcrypt (~100ms+)
# — la diferencia de tiempo por sí sola permite enumerar emails registrados
# sin necesitar la contraseña.
DUMMY_PASSWORD_HASH = "$2b$12$1X1aD4pbd3lashN5AACMJuklfthWs8WBcCgqDbTKXfiSTyn5.0GXm"


def generate_api_key() -> tuple[str, str]:
    """Devuelve (key_en_texto_plano, hash_para_guardar). El texto plano
    se muestra una única vez al crear la key; solo el hash se persiste."""
    raw = f"pqr_{secrets.token_urlsafe(32)}"
    return raw, hash_api_key(raw)


def hash_api_key(raw_key: str) -> str:
    return hashlib.sha256(raw_key.encode("utf-8")).hexdigest()


def hash_password(raw_password: str) -> str:
    # bcrypt trunca (y algunas versiones directamente rechazan) inputs de más
    # de 72 bytes — se trunca explícito acá para que el comportamiento sea
    # determinístico en vez de depender de si la versión instalada lanza error.
    password_bytes = raw_password.encode("utf-8")[:72]
    return bcrypt.hashpw(password_bytes, bcrypt.gensalt()).decode("utf-8")


def verify_password(raw_password: str, password_hash: str) -> bool:
    password_bytes = raw_password.encode("utf-8")[:72]
    return bcrypt.checkpw(password_bytes, password_hash.encode("utf-8"))


def create_access_token(
    *,
    user_id: uuid.UUID,
    empresa_id: uuid.UUID | None,
    rol: str,
    expires_minutes: int = JWT_EXPIRES_MINUTES,
) -> str:
    settings = get_settings()
    expires_at = datetime.now(UTC) + timedelta(minutes=expires_minutes)
    claims = {
        "sub": str(user_id),
        "empresa_id": str(empresa_id) if empresa_id else None,
        "rol": rol,
        "exp": expires_at,
    }
    encoded: str = jwt.encode(claims, settings.api_secret_key, algorithm=JWT_ALGORITHM)
    return encoded


def decode_access_token(token: str) -> dict[str, Any]:
    settings = get_settings()
    try:
        claims: dict[str, Any] = jwt.decode(
            token, settings.api_secret_key, algorithms=[JWT_ALGORITHM]
        )
        return claims
    except JWTError as exc:
        raise ValueError("Token inválido o expirado") from exc
