import secrets
import uuid
from collections.abc import AsyncIterator
from datetime import UTC, datetime
from typing import Any

from fastapi import Depends, Header, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.core.security import decode_access_token, hash_api_key
from app.db import get_admin_db, get_tenant_db
from app.models import ApiKey, EndUser
from app.models.enums import EndUserEstado


async def require_bootstrap_secret(
    x_admin_secret: str = Header(
        ..., description="Secret de arranque (solo para crear el primer super_admin)"
    ),
) -> None:
    """Gatea ÚNICAMENTE POST /auth/bootstrap-superadmin. A diferencia del
    diseño anterior, este secret ya NO protege el resto de los endpoints de
    super-admin (alta de empresas, api-keys) — esos ahora van con JWT real
    (ver require_super_admin). El endpoint de bootstrap además se auto-
    desactiva apenas existe un super_admin (ver app/api/v1/auth.py), así
    que el secret queda inútil después del primer uso.

    Deliberadamente un secret PROPIO (`bootstrap_admin_secret`), NO
    `api_secret_key` (la key de firma de los JWT) — reusar esa key acá
    significaba que filtrar el secret de bootstrap por header (logs de
    proxy, error de un cliente, etc.) también filtraba lo que permite
    forjar un JWT de CUALQUIER usuario/rol, el secreto más sensible de
    todo el sistema. Con secrets separados, filtrar uno no compromete el
    otro."""
    settings = get_settings()
    if not secrets.compare_digest(x_admin_secret, settings.bootstrap_admin_secret):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="No autorizado")


async def get_current_user_claims(
    authorization: str = Header(..., description="Bearer <jwt> (obtenido en POST /auth/login)"),
) -> dict[str, Any]:
    scheme, _, token = authorization.partition(" ")
    if scheme.lower() != "bearer" or not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Header Authorization debe ser 'Bearer <token>'",
        )
    try:
        return decode_access_token(token)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(exc)) from exc


async def require_super_admin(
    claims: dict[str, Any] = Depends(get_current_user_claims),
) -> uuid.UUID:
    if claims.get("rol") != "super_admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN, detail="Requiere rol super_admin"
        )
    return uuid.UUID(claims["sub"])


async def require_empresa_user(
    claims: dict[str, Any] = Depends(get_current_user_claims),
) -> uuid.UUID:
    """empresa_admin u operador logueados en el portal self-service de su
    propia empresa (app/api/v1/me.py) — a diferencia de super_admin, estos
    roles SIEMPRE tienen empresa_id (ver User model), así que el JWT ya
    trae todo lo necesario para armar una sesión de DB scopeada por RLS sin
    ninguna consulta extra (a diferencia de get_current_empresa_id, que
    necesita buscar la API key primero)."""
    if claims.get("rol") not in ("empresa_admin", "operador"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Requiere ser un usuario de empresa (empresa_admin u operador)",
        )
    empresa_id = claims.get("empresa_id")
    if not empresa_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail="Token sin empresa asociada"
        )
    return uuid.UUID(empresa_id)


async def get_db_for_empresa_user(
    empresa_id: uuid.UUID = Depends(require_empresa_user),
) -> AsyncIterator[AsyncSession]:
    """Sesión con RLS ya activado para la empresa del usuario logueado —
    nunca recibe empresa_id de la URL, evita por completo la clase de bug
    "puedo pedir los datos de otra empresa cambiando el id en el path"."""
    async for session in get_tenant_db(empresa_id):
        yield session


async def get_current_empresa_id(
    x_api_key: str = Header(..., description="API key de la empresa (header X-API-Key)"),
    db: AsyncSession = Depends(get_admin_db),
) -> uuid.UUID:
    """La búsqueda de la key en `api_keys` es, por naturaleza, cross-tenant:
    todavía no sabemos a qué empresa pertenece hasta encontrarla por su hash
    (que es único). Por eso usa get_admin_db en vez de una sesión con
    empresa_id ya seteado — no hay forma de saberlo antes de esta consulta.
    Solo devuelve el empresa_id de la key que matchea; no expone nada más."""
    key_hash = hash_api_key(x_api_key)
    result = await db.execute(select(ApiKey).where(ApiKey.key_hash == key_hash))
    api_key = result.scalar_one_or_none()

    if api_key is None or (api_key.revoked_at and api_key.revoked_at <= datetime.now(UTC)):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="API key inválida")

    return api_key.empresa_id


async def get_db_for_current_empresa(
    empresa_id: uuid.UUID = Depends(get_current_empresa_id),
) -> AsyncIterator[AsyncSession]:
    """Dependency lista para usar en cualquier endpoint autenticado: entrega
    una sesión con RLS ya activado para la empresa de la API key."""
    async for session in get_tenant_db(empresa_id):
        yield session


# ---------------------------------------------------------------------------
# Arrendatarios (PWA). JWT con rol "arrendatario": sub = end_users.id,
# empresa_id = su empresa. require_super_admin / require_empresa_user ya
# rechazan este rol, así que un token de la app nunca entra al panel.
# ---------------------------------------------------------------------------


async def require_arrendatario(
    claims: dict[str, Any] = Depends(get_current_user_claims),
) -> tuple[uuid.UUID, uuid.UUID]:
    if claims.get("rol") != "arrendatario" or not claims.get("empresa_id"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN, detail="Requiere sesión de la app"
        )
    return uuid.UUID(claims["sub"]), uuid.UUID(claims["empresa_id"])


async def get_db_for_arrendatario(
    ids: tuple[uuid.UUID, uuid.UUID] = Depends(require_arrendatario),
) -> AsyncIterator[AsyncSession]:
    async for session in get_tenant_db(ids[1]):
        yield session


async def get_current_end_user(
    ids: tuple[uuid.UUID, uuid.UUID] = Depends(require_arrendatario),
    db: AsyncSession = Depends(get_db_for_arrendatario),
) -> EndUser:
    """Revalida en cada request: una cuenta suspendida/eliminada después de
    emitido el token deja de funcionar al instante, sin esperar a que el
    JWT expire."""
    user = await db.get(EndUser, ids[0])
    if user is None or user.eliminado_at is not None or user.estado != EndUserEstado.aprobado:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail="Sesión no válida"
        )
    return user


async def require_empresa_admin(
    claims: dict[str, Any] = Depends(get_current_user_claims),
) -> uuid.UUID:
    """Solo empresa_admin (no operador): operaciones que mueven plata o
    crean/borran cuentas de arrendatarios. Devuelve el users.id del admin
    para dejarlo registrado en el movimiento."""
    if claims.get("rol") != "empresa_admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN, detail="Requiere rol empresa_admin"
        )
    return uuid.UUID(claims["sub"])
