"""users.empresa_id nullable — soporta usuarios super_admin sin empresa

Revision ID: 0002
Revises: 0001
Create Date: 2026-07-30

"""
from collections.abc import Sequence

from alembic import op

revision: str = "0002"
down_revision: str | None = "0001"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # super_admin es un usuario de la plataforma, no de una empresa
    # particular (§7 del doc: "super-admin (vos)"). empresa_admin/operador
    # siguen requiriendo empresa_id a nivel de aplicación (ver app/schemas).
    #
    # No hace falta tocar la policy de RLS: NULLIF(current_setting(...), '')
    # nunca es igual a NULL, así que las filas con empresa_id NULL solo son
    # visibles vía el bypass app.is_admin — comportamiento correcto, un
    # super_admin no debería filtrarse a través del contexto de un tenant.
    op.alter_column("users", "empresa_id", nullable=True)


def downgrade() -> None:
    op.execute("DELETE FROM users WHERE empresa_id IS NULL")
    op.alter_column("users", "empresa_id", nullable=False)
