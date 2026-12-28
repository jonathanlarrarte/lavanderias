"""Sede de cada máquina (ej. "Sede 1", "Torre Norte"), para agruparlas en la
app y que el arrendatario no escanee la de otra sede. La segunda máquina de
una Pi hereda la sede de la Pi (están en el mismo lugar).

Revision ID: 0019
Revises: 0018
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0019"
down_revision: str | None = "0018"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("devices", sa.Column("sede", sa.String(80), nullable=True))


def downgrade() -> None:
    op.drop_column("devices", "sede")
