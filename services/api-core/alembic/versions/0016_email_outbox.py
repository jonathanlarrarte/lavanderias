"""Correos transaccionales (Resend) y enlaces para crear/restablecer contraseña.

- email_outbox: bandeja de salida. api-core y payments-worker solo INSERTAN
  la fila en la misma transacción del hecho (registro, aprobación, recarga,
  fin de ciclo...), así un correo nunca sale por algo que después se
  deshizo con un rollback, ni se pierde si Resend está caído. payments-worker
  la vacía: arma el correo con los datos frescos de la DB, lo manda y
  reintenta con espera creciente. `dedupe_key` (UNIQUE; NULL = sin control)
  evita duplicados cuando el mismo hecho se confirma por dos caminos
  (webhook y reconciliación de una recarga, por ejemplo).
- end_user_tokens: enlace de un solo uso para restablecer la contraseña o
  crearla (alta hecha por el admin). Solo se guarda el sha256 del token.

Revision ID: 0016
Revises: 0015
Create Date: 2026-12-09
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB, UUID

from alembic import op

revision: str = "0016"
down_revision: str | None = "0015"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

TABLAS = ("email_outbox", "end_user_tokens")


def upgrade() -> None:
    op.create_table(
        "email_outbox",
        sa.Column("id", UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "empresa_id",
            UUID(as_uuid=True),
            sa.ForeignKey("companies.id", ondelete="CASCADE"),
            nullable=True,
        ),
        sa.Column("plantilla", sa.String(40), nullable=False),
        sa.Column("destinatario", sa.String(255), nullable=False),
        sa.Column(
            "end_user_id",
            UUID(as_uuid=True),
            sa.ForeignKey("end_users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        # Fila relacionada según la plantilla (recarga, movimiento, sesión).
        sa.Column("ref_id", UUID(as_uuid=True), nullable=True),
        sa.Column("datos", JSONB, nullable=False, server_default=sa.text("'{}'::jsonb")),
        sa.Column("dedupe_key", sa.String(120), nullable=True, unique=True),
        sa.Column("estado", sa.String(12), nullable=False, server_default="pendiente"),
        sa.Column("intentos", sa.Integer, nullable=False, server_default="0"),
        sa.Column(
            "proximo_intento_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.Column("enviado_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("resend_id", sa.String(80), nullable=True),
        sa.Column("error", sa.Text, nullable=True),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()
        ),
        sa.CheckConstraint(
            "estado IN ('pendiente', 'enviado', 'fallido', 'omitido')",
            name="ck_email_outbox_estado",
        ),
    )
    op.create_index(
        "ix_email_outbox_pendientes",
        "email_outbox",
        ["proximo_intento_at"],
        postgresql_where=sa.text("estado = 'pendiente'"),
    )

    op.create_table(
        "end_user_tokens",
        sa.Column("id", UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "empresa_id",
            UUID(as_uuid=True),
            sa.ForeignKey("companies.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "end_user_id",
            UUID(as_uuid=True),
            sa.ForeignKey("end_users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("token_hash", sa.String(64), nullable=False, unique=True),
        sa.Column("proposito", sa.String(20), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("usado_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()
        ),
        sa.CheckConstraint(
            "proposito IN ('restablecer', 'bienvenida')", name="ck_end_user_tokens_proposito"
        ),
    )
    op.create_index("ix_end_user_tokens_usuario", "end_user_tokens", ["end_user_id", "created_at"])

    for tabla in TABLAS:
        op.execute(f"ALTER TABLE {tabla} ENABLE ROW LEVEL SECURITY")
        op.execute(f"ALTER TABLE {tabla} FORCE ROW LEVEL SECURITY")
        op.execute(
            f"""
            CREATE POLICY tenant_isolation ON {tabla}
            USING (
                empresa_id = NULLIF(current_setting('app.current_empresa_id', true), '')::uuid
                OR current_setting('app.is_admin', true) = 'true'
            )
            WITH CHECK (
                empresa_id = NULLIF(current_setting('app.current_empresa_id', true), '')::uuid
                OR current_setting('app.is_admin', true) = 'true'
            )
            """
        )


def downgrade() -> None:
    op.drop_table("end_user_tokens")
    op.drop_table("email_outbox")
