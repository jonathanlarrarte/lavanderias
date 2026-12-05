"""sessions.efipay_payment_id — para consultar el estado real como
respaldo del webhook (sin dominio/TLS todavía, no hay garantía de que
Efí Pay pueda llamar a un webhook http plano)

Revision ID: 0008
Revises: 0007
Create Date: 2026-08-25

"""
from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0008"
down_revision: str | None = "0007"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "sessions", sa.Column("efipay_payment_id", sa.String(length=255), nullable=True)
    )


def downgrade() -> None:
    op.drop_column("sessions", "efipay_payment_id")
