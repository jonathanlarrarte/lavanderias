"""platform_invoices.creado_at — falta en el schema original del doc; sin
esto no se puede calcular hace cuántos días una factura pendiente quedó
vencida (billing-worker lo necesita para el ciclo de suspensión, §5).

Revision ID: 0003
Revises: 0002
Create Date: 2026-07-31

"""
from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0003"
down_revision: str | None = "0002"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "platform_invoices",
        sa.Column(
            "creado_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
    )


def downgrade() -> None:
    op.drop_column("platform_invoices", "creado_at")
