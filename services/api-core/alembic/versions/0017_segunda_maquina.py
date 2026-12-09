"""Segunda máquina en la misma Raspberry Pi.

Una Pi se enrola una sola vez (un certificado, una conexión MQTT) y puede
controlar una segunda máquina en el canal 2 del relé. Esa segunda máquina
es un Device normal (su tipo, nombre, código, planes, sesiones y licencia)
con `principal_id` apuntando al device de la Pi y `canal = 2`.
mqtt-bridge enruta sus mensajes por el topic del principal.

Revision ID: 0017
Revises: 0016
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import UUID

revision: str = "0017"
down_revision: str | None = "0016"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "devices",
        sa.Column(
            "principal_id",
            UUID(as_uuid=True),
            sa.ForeignKey("devices.id", ondelete="CASCADE"),
            nullable=True,
        ),
    )
    op.add_column(
        "devices", sa.Column("canal", sa.SmallInteger(), nullable=False, server_default="1")
    )
    op.create_check_constraint("ck_devices_canal", "devices", "canal IN (1, 2)")
    op.create_check_constraint(
        "ck_devices_canal_principal",
        "devices",
        "(principal_id IS NULL AND canal = 1) OR (principal_id IS NOT NULL AND canal = 2)",
    )
    # Una sola segunda máquina por Pi (el relé tiene 2 canales).
    op.create_index(
        "uq_devices_principal",
        "devices",
        ["principal_id"],
        unique=True,
        postgresql_where=sa.text("principal_id IS NOT NULL"),
    )


def downgrade() -> None:
    op.execute("DELETE FROM devices WHERE principal_id IS NOT NULL")
    op.drop_index("uq_devices_principal", table_name="devices")
    op.drop_constraint("ck_devices_canal_principal", "devices", type_="check")
    op.drop_constraint("ck_devices_canal", "devices", type_="check")
    op.drop_column("devices", "canal")
    op.drop_column("devices", "principal_id")
