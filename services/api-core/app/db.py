import uuid
from collections.abc import AsyncIterator

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.config import get_settings

settings = get_settings()

engine = create_async_engine(settings.database_url, pool_pre_ping=True)
async_session_factory = async_sessionmaker(engine, expire_on_commit=False)


async def get_db() -> AsyncIterator[AsyncSession]:
    """Sesión sin tenant seteado — solo para rutas que todavía no conocen
    la empresa (enrolamiento, login, health checks)."""
    async with async_session_factory() as session:
        yield session


async def get_tenant_db(empresa_id: uuid.UUID) -> AsyncIterator[AsyncSession]:
    """Sesión con `app.current_empresa_id` seteado a nivel de transacción
    Postgres, para que las policies de Row Level Security (ver
    alembic/versions/0001_initial_schema.py) filtren automáticamente por
    empresa incluso si una query del ORM se olvida el filtro.

    Se usa vía app.api.deps.get_db_for_current_empresa, que primero
    resuelve `empresa_id` desde el JWT o la API key.
    """
    async with async_session_factory() as session:
        async with session.begin():
            # SET/SET LOCAL no aceptan parámetros bindeados en Postgres; se usa
            # set_config(), que sí es una función normal y evita cualquier
            # riesgo de inyección SQL (empresa_id viaja como parámetro real).
            await session.execute(
                text("SELECT set_config('app.current_empresa_id', :empresa_id, true)"),
                {"empresa_id": str(empresa_id)},
            )
            yield session


async def get_admin_db() -> AsyncIterator[AsyncSession]:
    """Sesión con el bypass explícito de RLS (`app.is_admin`) para operaciones
    que cruzan tenants por diseño: alta de empresas, emisión de la primera
    API key de una empresa (todavía no existe un `empresa_id` de sesión en
    ese momento). SOLO se usa detrás de app.api.deps.require_admin.

    El rol de DB (APP_ROLE, ver migración 0001) nunca tiene BYPASSRLS — este
    bypass es a nivel de dato de sesión, gateado por lógica de aplicación,
    no un privilegio permanente del rol.

    A diferencia de get_tenant_db, NO envuelve en `session.begin()`: el
    caller es responsable de hacer `db.commit()` (mismo contrato que
    get_db), porque los endpoints de companies.py necesitan controlar la
    transacción a mano para poder capturar IntegrityError y hacer rollback.
    set_config(..., is_local=true) igual queda acotado a la transacción
    implícita que SQLAlchemy auto-abre con el primer statement.
    """
    async with async_session_factory() as session:
        await session.execute(text("SELECT set_config('app.is_admin', 'true', true)"))
        yield session
