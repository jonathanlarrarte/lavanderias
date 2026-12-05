"""companies.rubro — una empresa administra un solo rubro de negocio
(lavanderia/arcades/masajes/otro), fija qué DeviceType puede dar de alta y
qué UI le muestra el portal self-service (ver RUBRO_DEVICE_TIPOS en
app/models/enums.py). Filas existentes quedan en 'otro' — hay que
revisarlas a mano desde el panel (PATCH /companies/{id}/rubro), sobre todo
las que ya mezclan tipos de device (no se migran datos automáticamente:
ninguna heurística por nombre de empresa sería confiable en todos los
ambientes donde corre esta migración).

Revision ID: 0013
Revises: 0012
Create Date: 2026-10-27

"""
from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0013"
down_revision: str | None = "0012"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    company_rubro = sa.Enum("lavanderia", "arcades", "masajes", "otro", name="company_rubro")
    company_rubro.create(op.get_bind())
    op.add_column(
        "companies",
        sa.Column("rubro", company_rubro, nullable=False, server_default="otro"),
    )


def downgrade() -> None:
    op.drop_column("companies", "rubro")
    op.execute("DROP TYPE IF EXISTS company_rubro")
