"""Wallet y usuarios finales (arrendatarios) — docs/lavanderia-qr-spec.md §4.1.

- end_users: cuenta de la PWA, siempre de UNA empresa (su saldo solo se
  gasta en máquinas de esa empresa — el dinero de las recargas entra a la
  cuenta Efí Pay de esa empresa). Se registra eligiendo la empresa y queda
  `pendiente` hasta que un admin de la empresa lo aprueba. Borrado lógico
  (`eliminado_at`) para no perder el historial financiero.
- wallet_movimientos: libro de la wallet (recarga / uso / ajuste), con el
  saldo resultante de cada movimiento. `saldo_centavos` en end_users es la
  fuente de verdad que se bloquea con SELECT ... FOR UPDATE al debitar; el
  CHECK (saldo_centavos >= 0) es la última red si algo se saltea el lock.
- wallet_recargas: recargas iniciadas en Efí Pay, confirmadas por webhook
  o por la reconciliación de payments-worker.
- devices.codigo: código corto (LV-0001 / SC-0002) para escribir a mano en
  la app si la cámara no lee el QR. Lo genera un trigger, así cualquier
  camino de alta (panel, self-service, enrolamiento) queda cubierto.
- pricing_plans.descripcion: texto corto del ciclo ("Fría", "40°").
- companies.registro_abierto: si la empresa aparece en la lista de registro.
- sessions.end_user_id: qué arrendatario arrancó el ciclo con su wallet.

Revision ID: 0015
Revises: 0014
Create Date: 2026-12-09
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import UUID

from alembic import op

revision: str = "0015"
down_revision: str | None = "0014"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

TENANT_TABLES_NUEVAS = ("end_users", "wallet_recargas", "wallet_movimientos")


def _tenant_fk() -> sa.Column:
    return sa.Column(
        "empresa_id",
        UUID(as_uuid=True),
        sa.ForeignKey("companies.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )


def upgrade() -> None:
    end_user_estado = sa.Enum(
        "pendiente", "aprobado", "rechazado", "suspendido", name="end_user_estado"
    )
    recarga_estado = sa.Enum(
        "pendiente", "aprobada", "rechazada", "expirada", name="wallet_recarga_estado"
    )
    mov_tipo = sa.Enum("recarga", "uso", "ajuste", name="wallet_movimiento_tipo")

    op.create_table(
        "end_users",
        sa.Column("id", UUID(as_uuid=True), primary_key=True),
        _tenant_fk(),
        sa.Column("nombre", sa.String(150), nullable=False),
        sa.Column("email", sa.String(255), nullable=False),
        sa.Column("celular", sa.String(30), nullable=True),
        sa.Column("apartamento", sa.String(100), nullable=True),
        sa.Column("password_hash", sa.String, nullable=False),
        sa.Column("estado", end_user_estado, nullable=False, server_default="pendiente"),
        sa.Column("saldo_centavos", sa.BigInteger, nullable=False, server_default="0"),
        sa.Column("avisar_fin_ciclo", sa.Boolean, nullable=False, server_default=sa.true()),
        sa.Column("recibos_email", sa.Boolean, nullable=False, server_default=sa.false()),
        sa.Column("aprobado_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "aprobado_por",
            UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("eliminado_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.CheckConstraint("saldo_centavos >= 0", name="ck_end_users_saldo_no_negativo"),
    )
    # Email único por empresa entre las cuentas vivas — una cuenta eliminada
    # libera el email para volver a registrarse.
    op.execute(
        "CREATE UNIQUE INDEX uq_end_users_empresa_email ON end_users "
        "(empresa_id, lower(email)) WHERE eliminado_at IS NULL"
    )
    op.execute("CREATE INDEX ix_end_users_email ON end_users (lower(email))")

    op.create_table(
        "wallet_recargas",
        sa.Column("id", UUID(as_uuid=True), primary_key=True),
        _tenant_fk(),
        sa.Column(
            "end_user_id",
            UUID(as_uuid=True),
            sa.ForeignKey("end_users.id", ondelete="CASCADE"),
            nullable=False,
            index=True,
        ),
        sa.Column("monto_centavos", sa.BigInteger, nullable=False),
        sa.Column("estado", recarga_estado, nullable=False, server_default="pendiente"),
        sa.Column("referencia", sa.String(64), nullable=False, unique=True),
        sa.Column("efipay_payment_id", sa.String(255), nullable=True),
        sa.Column("metodo", sa.String(50), nullable=True),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.Column("confirmada_at", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint("monto_centavos > 0", name="ck_wallet_recargas_monto_positivo"),
    )

    op.add_column(
        "sessions",
        sa.Column(
            "end_user_id",
            UUID(as_uuid=True),
            sa.ForeignKey("end_users.id", ondelete="SET NULL"),
            nullable=True,
        ),
    )

    op.create_table(
        "wallet_movimientos",
        sa.Column("id", UUID(as_uuid=True), primary_key=True),
        _tenant_fk(),
        sa.Column(
            "end_user_id",
            UUID(as_uuid=True),
            sa.ForeignKey("end_users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("tipo", mov_tipo, nullable=False),
        sa.Column("monto_centavos", sa.BigInteger, nullable=False),
        sa.Column("saldo_resultante_centavos", sa.BigInteger, nullable=False),
        sa.Column("concepto", sa.String(255), nullable=False),
        sa.Column("detalle", sa.String(255), nullable=True),
        sa.Column(
            "session_id",
            UUID(as_uuid=True),
            sa.ForeignKey("sessions.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column(
            "device_id",
            UUID(as_uuid=True),
            sa.ForeignKey("devices.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column(
            "recarga_id",
            UUID(as_uuid=True),
            sa.ForeignKey("wallet_recargas.id", ondelete="SET NULL"),
            nullable=True,
            unique=True,  # una recarga acredita una sola vez
        ),
        sa.Column(
            "creado_por",
            UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.CheckConstraint("monto_centavos <> 0", name="ck_wallet_movimientos_monto_no_cero"),
        sa.CheckConstraint(
            "saldo_resultante_centavos >= 0", name="ck_wallet_movimientos_saldo_no_negativo"
        ),
    )
    op.create_index(
        "ix_wallet_movimientos_user_fecha", "wallet_movimientos", ["end_user_id", "created_at"]
    )
    op.create_index(
        "ix_wallet_movimientos_empresa_fecha", "wallet_movimientos", ["empresa_id", "created_at"]
    )

    for table in TENANT_TABLES_NUEVAS:
        op.execute(f"ALTER TABLE {table} ENABLE ROW LEVEL SECURITY")
        op.execute(f"ALTER TABLE {table} FORCE ROW LEVEL SECURITY")
        op.execute(
            f"""
            CREATE POLICY tenant_isolation ON {table}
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

    # --- devices.codigo (LV-0001 / SC-0002), único por empresa ---
    op.add_column("devices", sa.Column("codigo", sa.String(12), nullable=True))
    op.execute(
        """
        CREATE OR REPLACE FUNCTION devices_asignar_codigo() RETURNS trigger AS $$
        DECLARE
            siguiente integer;
        BEGIN
            IF NEW.codigo IS NULL OR NEW.codigo = '' THEN
                SELECT COALESCE(MAX(substring(codigo FROM 4)::integer), 0) + 1
                  INTO siguiente
                  FROM devices
                 WHERE empresa_id = NEW.empresa_id AND codigo ~ '^[A-Z]{2}-[0-9]+$';
                NEW.codigo := CASE WHEN NEW.tipo = 'secadora' THEN 'SC-' ELSE 'LV-' END
                              || lpad(siguiente::text, 4, '0');
            END IF;
            RETURN NEW;
        END;
        $$ LANGUAGE plpgsql;
        """
    )
    op.execute(
        "CREATE TRIGGER trg_devices_codigo BEFORE INSERT ON devices "
        "FOR EACH ROW EXECUTE FUNCTION devices_asignar_codigo()"
    )
    op.execute(
        """
        UPDATE devices d SET codigo = x.codigo
        FROM (
            SELECT id,
                   CASE WHEN tipo = 'secadora' THEN 'SC-' ELSE 'LV-' END
                   || lpad(row_number() OVER (PARTITION BY empresa_id ORDER BY created_at)::text,
                           4, '0') AS codigo
            FROM devices
        ) x
        WHERE d.id = x.id
        """
    )
    op.alter_column("devices", "codigo", nullable=False)
    op.create_unique_constraint("uq_devices_empresa_codigo", "devices", ["empresa_id", "codigo"])

    op.add_column("pricing_plans", sa.Column("descripcion", sa.String(60), nullable=True))
    op.add_column(
        "companies",
        sa.Column("registro_abierto", sa.Boolean, nullable=False, server_default=sa.true()),
    )


def downgrade() -> None:
    op.drop_column("companies", "registro_abierto")
    op.drop_column("pricing_plans", "descripcion")
    op.drop_constraint("uq_devices_empresa_codigo", "devices", type_="unique")
    op.execute("DROP TRIGGER IF EXISTS trg_devices_codigo ON devices")
    op.execute("DROP FUNCTION IF EXISTS devices_asignar_codigo()")
    op.drop_column("devices", "codigo")
    op.drop_table("wallet_movimientos")
    op.drop_column("sessions", "end_user_id")
    op.drop_table("wallet_recargas")
    op.drop_table("end_users")
    op.execute("DROP TYPE IF EXISTS wallet_movimiento_tipo")
    op.execute("DROP TYPE IF EXISTS wallet_recarga_estado")
    op.execute("DROP TYPE IF EXISTS end_user_estado")
