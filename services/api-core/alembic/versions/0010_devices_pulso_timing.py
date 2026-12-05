"""devices.pulso_ms / pulso_gap_ms — timing configurable por dispositivo
del pulso de coin-in que emite device-agent al confirmar un pago

Revision ID: 0010
Revises: 0009
Create Date: 2026-08-29

"""
from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0010"
down_revision: str | None = "0009"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("devices", sa.Column("pulso_ms", sa.Integer(), nullable=True))
    op.add_column("devices", sa.Column("pulso_gap_ms", sa.Integer(), nullable=True))


def downgrade() -> None:
    op.drop_column("devices", "pulso_gap_ms")
    op.drop_column("devices", "pulso_ms")
