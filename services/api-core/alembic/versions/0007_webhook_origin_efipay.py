"""webhook_origin: agregar efipay_cliente_final — pivot de Mercado Pago a Efí Pay

Revision ID: 0007
Revises: 0006
Create Date: 2026-08-25

"""
from collections.abc import Sequence

from alembic import op

revision: str = "0007"
down_revision: str | None = "0006"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # No se puede quitar un valor de un enum de Postgres sin recrear el tipo
    # — mercadopago_cliente_final se deja (no rompe nada mantenerlo).
    op.execute("ALTER TYPE webhook_origin ADD VALUE IF NOT EXISTS 'efipay_cliente_final'")


def downgrade() -> None:
    # Postgres no soporta quitar un valor de un enum — downgrade es un no-op
    # a propósito (mismo motivo que arriba).
    pass
