from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import require_bootstrap_secret
from app.core.security import (
    DUMMY_PASSWORD_HASH,
    create_access_token,
    hash_password,
    verify_password,
)
from app.db import get_admin_db
from app.models import User
from app.models.enums import UserRole
from app.schemas.auth import BootstrapSuperAdminRequest, LoginRequest, TokenResponse

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/login", response_model=TokenResponse)
async def login(payload: LoginRequest, db: AsyncSession = Depends(get_admin_db)) -> TokenResponse:
    """Login cross-tenant por diseño: todavía no sabemos a qué empresa
    pertenece el usuario hasta encontrarlo por email (igual que la búsqueda
    de API keys en app.api.deps.get_current_empresa_id)."""
    result = await db.execute(select(User).where(User.email == payload.email))
    user = result.scalar_one_or_none()

    # verify_password corre SIEMPRE, incluso con user=None (contra un hash
    # dummy) — si no, un email inexistente responde casi al instante (nunca
    # llega a bcrypt) mientras uno existente con password incorrecta tarda
    # lo que tarda bcrypt, y esa diferencia de tiempo por sí sola permite
    # enumerar emails registrados sin necesitar la contraseña.
    password_hash = user.password_hash if user else DUMMY_PASSWORD_HASH
    password_valida = verify_password(payload.password, password_hash)

    if user is None or not password_valida:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail="Credenciales inválidas"
        )

    token = create_access_token(user_id=user.id, empresa_id=user.empresa_id, rol=user.rol.value)
    return TokenResponse(access_token=token)


@router.post(
    "/bootstrap-superadmin",
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_bootstrap_secret)],
)
async def bootstrap_superadmin(
    payload: BootstrapSuperAdminRequest, db: AsyncSession = Depends(get_admin_db)
) -> TokenResponse:
    """Crea el primer usuario super_admin. Se autodesactiva apenas existe
    uno: después de este único uso, el X-Admin-Secret ya no sirve para
    nada — el resto de la administración se hace logueado (POST /auth/login)
    y creando más super_admins desde ahí (endpoint todavía no implementado,
    TODO)."""
    existing = await db.execute(select(User).where(User.rol == UserRole.super_admin))
    if existing.scalar_one_or_none() is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Ya existe un super_admin. Usá POST /auth/login.",
        )

    user = User(
        empresa_id=None,
        email=payload.email,
        rol=UserRole.super_admin,
        password_hash=hash_password(payload.password),
    )
    db.add(user)
    await db.flush()
    await db.commit()

    token = create_access_token(user_id=user.id, empresa_id=None, rol=user.rol.value)
    return TokenResponse(access_token=token)
