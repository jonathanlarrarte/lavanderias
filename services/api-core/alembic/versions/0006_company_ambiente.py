"""companies.ambiente — separa empresas de prueba/producción (pasarela de pago)

Revision ID: 0006
Revises: 0005
Create Date: 2026-08-04

"""
from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0006"
down_revision: str | None = "0005"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    company_ambiente = sa.Enum("prueba", "produccion", name="company_ambiente")
    company_ambiente.create(op.get_bind())
    op.add_column(
        "companies",
        sa.Column(
            "ambiente", company_ambiente, nullable=False, server_default="prueba"
        ),
    )


def downgrade() -> None:
    op.drop_column("companies", "ambiente")
    op.execute("DROP TYPE IF EXISTS company_ambiente")
