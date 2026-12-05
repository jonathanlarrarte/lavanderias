"""device_enrollments — CA propia + enrolamiento con certificado (§6 del doc)

Revision ID: 0005
Revises: 0004
Create Date: 2026-07-31

"""
from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "0005"
down_revision: str | None = "0004"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "device_enrollments",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("codigo", sa.String(6), nullable=False, unique=True),
        sa.Column("device_serial", sa.String(255), nullable=False),
        sa.Column("csr_pem", sa.Text(), nullable=False),
        sa.Column(
            "estado",
            sa.Enum(
                "pendiente", "vinculado", "emitido", "retirado", "expirado",
                name="enrollment_status",
            ),
            nullable=False, server_default="pendiente",
        ),
        sa.Column(
            "empresa_id", postgresql.UUID(as_uuid=True),
            sa.ForeignKey("companies.id", ondelete="CASCADE"), nullable=True,
        ),
        sa.Column(
            "device_id", postgresql.UUID(as_uuid=True),
            sa.ForeignKey("devices.id", ondelete="SET NULL"), nullable=True,
        ),
        sa.Column("cert_pem", sa.Text(), nullable=True),
        sa.Column("creado_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.Column("expira_at", sa.DateTime(timezone=True), nullable=False),
    )
    # Sin RLS a propósito — ver docstring de DeviceEnrollment (app/models/enrollment.py).


def downgrade() -> None:
    op.drop_table("device_enrollments")
    op.execute("DROP TYPE IF EXISTS enrollment_status")
