"""companies.efipay_* — cada empresa es su propia recaudadora en Efí Pay,
credenciales por empresa en vez de una única cuenta global de la
plataforma (client_secret/webhook_token cifrados a nivel de aplicación,
ver app/core/crypto.py)

Revision ID: 0011
Revises: 0010
Create Date: 2026-09-04

"""
from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0011"
down_revision: str | None = "0010"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("companies", sa.Column("efipay_client_id", sa.String(), nullable=True))
    op.add_column(
        "companies", sa.Column("efipay_client_secret_encrypted", sa.String(), nullable=True)
    )
    op.add_column(
        "companies", sa.Column("efipay_webhook_token_encrypted", sa.String(), nullable=True)
    )
    op.add_column("companies", sa.Column("efipay_office_id", sa.String(), nullable=True))
    op.add_column(
        "companies",
        sa.Column("efipay_configured_at", sa.DateTime(timezone=True), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("companies", "efipay_configured_at")
    op.drop_column("companies", "efipay_office_id")
    op.drop_column("companies", "efipay_webhook_token_encrypted")
    op.drop_column("companies", "efipay_client_secret_encrypted")
    op.drop_column("companies", "efipay_client_id")
