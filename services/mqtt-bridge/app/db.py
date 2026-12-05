from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncConnection, create_async_engine

from app.config import settings

engine = create_async_engine(settings.database_url, pool_pre_ping=True)


@asynccontextmanager
async def tenant_connection(empresa_id: str) -> AsyncIterator[AsyncConnection]:
    """Cada mensaje MQTT ya trae el empresa_id en el topic (namespacing de
    §2.2), así que a diferencia de api-core acá NO hace falta un bypass de
    admin: alcanza con setear el tenant correspondiente por mensaje. RLS
    protege igual si algún día un topic llega mal enrutado (ACL del broker
    debería impedirlo, pero es defensa en profundidad — mismo principio que
    el resto del sistema)."""
    async with engine.connect() as conn, conn.begin():
        await conn.execute(
            text("SELECT set_config('app.current_empresa_id', :empresa_id, true)"),
            {"empresa_id": empresa_id},
        )
        yield conn


@asynccontextmanager
async def admin_connection() -> AsyncIterator[AsyncConnection]:
    """Para el barrido de offline por timeout (app/offline_sweep.py), que
    recorre TODAS las empresas a la vez — mismo bypass explícito de sesión
    que api-core.get_admin_db y billing-worker.admin_connection
    (`app.is_admin`), nunca un rol de DB con BYPASSRLS."""
    async with engine.connect() as conn, conn.begin():
        await conn.execute(text("SELECT set_config('app.is_admin', 'true', true)"))
        yield conn
