"""platform_invoices: unique(empresa_id, periodo) — encontrado con una
condición de carrera real: dos corridas concurrentes de billing-worker
(SELECT para chequear si ya existe, después INSERT) generaron dos facturas
duplicadas para la misma empresa+período. La app ahora hace
`INSERT ... ON CONFLICT DO NOTHING`, que necesita este constraint para ser
atómico de verdad (antes era select-then-insert, no atómico entre procesos).

Revision ID: 0004
Revises: 0003
Create Date: 2026-07-31

"""
from collections.abc import Sequence

from alembic import op

revision: str = "0004"
down_revision: str | None = "0003"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute(
        "ALTER TABLE platform_invoices "
        "ADD CONSTRAINT uq_platform_invoices_empresa_periodo UNIQUE (empresa_id, periodo)"
    )


def downgrade() -> None:
    op.execute(
        "ALTER TABLE platform_invoices DROP CONSTRAINT uq_platform_invoices_empresa_periodo"
    )
