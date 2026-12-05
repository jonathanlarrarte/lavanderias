"""devices.tipo — agrega 'lavadora' y 'secadora' al enum device_type (primer
rubro con UI visual propia en panel-admin, cliente nuevo de lavanderías)

Revision ID: 0012
Revises: 0011
Create Date: 2026-10-27

"""
from collections.abc import Sequence

from alembic import op

revision: str = "0012"
down_revision: str | None = "0011"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # ALTER TYPE ... ADD VALUE no se puede revertir (Postgres no tiene DROP
    # VALUE) — "downgrade" de un enum agregado es, en la práctica, dejarlo
    # ahí sin usar. IF NOT EXISTS lo hace seguro de re-correr.
    op.execute("ALTER TYPE device_type ADD VALUE IF NOT EXISTS 'lavadora'")
    op.execute("ALTER TYPE device_type ADD VALUE IF NOT EXISTS 'secadora'")


def downgrade() -> None:
    # No-op a propósito — ver comentario de upgrade().
    pass
