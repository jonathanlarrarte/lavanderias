"""Cómo se inicia un ciclo en la app: escaneando el QR / escribiendo el
código de la máquina (inicio_qr, default) y/o tocando la máquina en la
lista de la app sin escanear (inicio_app). Siempre al menos una activa.

Revision ID: 0018
Revises: 0017
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0018"
down_revision: str | None = "0017"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "companies", sa.Column("inicio_qr", sa.Boolean(), nullable=False, server_default=sa.true())
    )
    op.add_column(
        "companies", sa.Column("inicio_app", sa.Boolean(), nullable=False, server_default=sa.false())
    )
    op.create_check_constraint("ck_companies_inicio_ciclo", "companies", "inicio_qr OR inicio_app")


def downgrade() -> None:
    op.drop_constraint("ck_companies_inicio_ciclo", "companies", type_="check")
    op.drop_column("companies", "inicio_app")
    op.drop_column("companies", "inicio_qr")
