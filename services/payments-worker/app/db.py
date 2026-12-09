from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncConnection, create_async_engine
from sqlalchemy.pool import NullPool

from app.config import settings

# NullPool: cada tarea de Celery corre en su propio asyncio.run() (loop nuevo);
# un pool reutilizaría conexiones de asyncpg atadas a un loop ya cerrado
# ("attached to a different loop" desde la segunda corrida del beat).
engine = create_async_engine(settings.database_url, poolclass=NullPool)


@asynccontextmanager
async def admin_connection() -> AsyncIterator[AsyncConnection]:
    """La reconciliación recorre sesiones de TODAS las empresas a la vez —
    igual que api-core.get_admin_db, usa el bypass explícito de sesión
    (app.is_admin), nunca un rol de DB con BYPASSRLS (ver migración 0001 y
    README, sección "Dos roles de base de datos")."""
    async with engine.connect() as conn, conn.begin():
        await conn.execute(text("SELECT set_config('app.is_admin', 'true', true)"))
        yield conn
