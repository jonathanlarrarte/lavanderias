"""esquema inicial: multi-tenant + RLS por empresa_id

Revision ID: 0001
Revises:
Create Date: 2026-07-30

"""
from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "0001"
down_revision: str | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

# Rol de runtime (creado en infra/postgres/init/01-app-role.sh) — sin
# BYPASSRLS y sin ser owner de las tablas, para que RLS aplique de verdad.
APP_ROLE = "app_service"

# Tablas con empresa_id — a todas se les habilita RLS con la misma policy.
# usage_events queda afuera: es hypertable y su RLS se activa antes que la
# compresión (ver bloque de creación de la tabla), no en este loop.
TENANT_TABLES = [
    "users",
    "api_keys",
    "devices",
    "pricing_plans",
    "sessions",
    "transactions",
    "company_subscriptions",
    "hardware_orders",
    "platform_invoices",
]


def upgrade() -> None:
    op.execute('CREATE EXTENSION IF NOT EXISTS "uuid-ossp"')
    op.execute("CREATE EXTENSION IF NOT EXISTS timescaledb")

    # ---------- companies / users / api_keys ----------
    op.create_table(
        "companies",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("nombre", sa.String(255), nullable=False),
        sa.Column("nit", sa.String(50), nullable=False, unique=True),
        sa.Column("mp_access_token", sa.String(), nullable=True),
        sa.Column("mp_refresh_token", sa.String(), nullable=True),
        sa.Column("mp_user_id", sa.String(), nullable=True),
        sa.Column("mp_connected_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    op.create_table(
        "users",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "empresa_id", postgresql.UUID(as_uuid=True),
            sa.ForeignKey("companies.id", ondelete="CASCADE"), nullable=False, index=True,
        ),
        sa.Column("email", sa.String(255), nullable=False, unique=True),
        sa.Column(
            "rol", sa.Enum("super_admin", "empresa_admin", "operador", name="user_role"),
            nullable=False,
        ),
        sa.Column("password_hash", sa.String(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    op.create_table(
        "api_keys",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "empresa_id", postgresql.UUID(as_uuid=True),
            sa.ForeignKey("companies.id", ondelete="CASCADE"), nullable=False, index=True,
        ),
        sa.Column("key_hash", sa.String(64), nullable=False, unique=True),
        sa.Column("label", sa.String(100), nullable=False),
        sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    # ---------- devices / pricing_plans ----------
    op.create_table(
        "devices",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "empresa_id", postgresql.UUID(as_uuid=True),
            sa.ForeignKey("companies.id", ondelete="CASCADE"), nullable=False, index=True,
        ),
        sa.Column("tipo", sa.Enum("masajes", "garra", "otro", name="device_type"), nullable=False),
        sa.Column("ubicacion", sa.String(255), nullable=True),
        sa.Column("cert_fingerprint", sa.String(255), nullable=True, unique=True),
        sa.Column(
            "estado",
            sa.Enum("idle", "active", "offline", "maintenance", "suspendido", name="device_status"),
            nullable=False, server_default="idle",
        ),
        sa.Column("ultimo_heartbeat_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    op.create_table(
        "pricing_plans",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "empresa_id", postgresql.UUID(as_uuid=True),
            sa.ForeignKey("companies.id", ondelete="CASCADE"), nullable=False, index=True,
        ),
        sa.Column(
            "device_id", postgresql.UUID(as_uuid=True),
            sa.ForeignKey("devices.id", ondelete="CASCADE"), nullable=True,
        ),
        sa.Column("nombre", sa.String(100), nullable=False),
        sa.Column(
            "modalidad", sa.Enum("tiempo", "intentos", name="pricing_modalidad"), nullable=False
        ),
        sa.Column("valor", sa.Integer(), nullable=False),
        sa.Column("precio_centavos", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    # ---------- sessions / transactions / usage_events / webhooks_log ----------
    op.create_table(
        "sessions",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "empresa_id", postgresql.UUID(as_uuid=True),
            sa.ForeignKey("companies.id", ondelete="CASCADE"), nullable=False, index=True,
        ),
        sa.Column(
            "device_id", postgresql.UUID(as_uuid=True),
            sa.ForeignKey("devices.id", ondelete="CASCADE"), nullable=False,
        ),
        sa.Column(
            "pricing_plan_id", postgresql.UUID(as_uuid=True),
            sa.ForeignKey("pricing_plans.id"), nullable=False,
        ),
        sa.Column("qr_token", sa.String(255), nullable=False, unique=True),
        sa.Column("checkout_url", sa.String(), nullable=False),
        sa.Column(
            "estado",
            sa.Enum(
                "pendiente", "pagado", "expirado", "activo", "completado", name="session_status"
            ),
            nullable=False, server_default="pendiente",
        ),
        sa.Column("creado_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.Column("expira_at", sa.DateTime(timezone=True), nullable=False),
    )

    op.create_table(
        "transactions",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "empresa_id", postgresql.UUID(as_uuid=True),
            sa.ForeignKey("companies.id", ondelete="CASCADE"), nullable=False, index=True,
        ),
        sa.Column(
            "session_id", postgresql.UUID(as_uuid=True),
            sa.ForeignKey("sessions.id", ondelete="CASCADE"), nullable=False,
        ),
        sa.Column("monto_centavos", sa.BigInteger(), nullable=False),
        sa.Column("estado", sa.String(50), nullable=False),
        sa.Column("referencia_externa", sa.String(255), nullable=False, unique=True),
        sa.Column("webhook_payload", postgresql.JSONB(), nullable=False),
        sa.Column("creado_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    op.create_table(
        "usage_events",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column(
            "empresa_id", postgresql.UUID(as_uuid=True),
            sa.ForeignKey("companies.id", ondelete="CASCADE"), nullable=False, index=True,
        ),
        sa.Column(
            "session_id", postgresql.UUID(as_uuid=True),
            sa.ForeignKey("sessions.id", ondelete="CASCADE"), nullable=False,
        ),
        sa.Column(
            "device_id", postgresql.UUID(as_uuid=True),
            sa.ForeignKey("devices.id", ondelete="CASCADE"), nullable=False,
        ),
        sa.Column(
            "tipo", sa.Enum("activacion", "pulso", "error", name="usage_event_type"), nullable=False
        ),
        sa.Column("duracion_real_seg", sa.Integer(), nullable=True),
        sa.Column("pulsos_entregados", sa.Integer(), nullable=True),
        sa.Column(
            "timestamp", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.PrimaryKeyConstraint("id", "timestamp"),
    )
    # RLS debe habilitarse ANTES de activar compresión: TimescaleDB no permite
    # ALTER TABLE ... ENABLE ROW LEVEL SECURITY sobre una hypertable ya comprimida.
    op.execute("ALTER TABLE usage_events ENABLE ROW LEVEL SECURITY")
    op.execute("ALTER TABLE usage_events FORCE ROW LEVEL SECURITY")
    op.execute(
        """
        CREATE POLICY tenant_isolation ON usage_events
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

    # Hypertable de TimescaleDB — partición automática por tiempo (ver docs §3.3.1).
    op.execute(
        "SELECT create_hypertable('usage_events', 'timestamp', if_not_exists => TRUE)"
    )
    # NOTA: la compresión nativa de TimescaleDB queda deliberadamente sin activar.
    # TimescaleDB no permite combinar compresión con Row Level Security en la
    # misma hypertable ("compression cannot be used on table with row security",
    # confirmado en 2.16 contra Postgres 16). RLS es un requisito de seguridad
    # explícito (docs §10) y no es negociable, así que se prioriza sobre el
    # ahorro de almacenamiento. Alternativa a futuro si el volumen lo justifica:
    # mover chunks viejos a una tabla de agregados/rollup sin RLS por separado.

    op.create_table(
        "webhooks_log",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "origen", sa.Enum("mercadopago_cliente_final", name="webhook_origin"), nullable=False
        ),
        sa.Column("payload_raw", postgresql.JSONB(), nullable=False),
        sa.Column("firma_valida", sa.Boolean(), nullable=False),
        sa.Column("procesado_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("recibido_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    # ---------- billing de la plataforma (independiente) ----------
    op.create_table(
        "subscription_plans",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("nombre", sa.String(100), nullable=False),
        sa.Column("precio_mensual_centavos", sa.Integer(), nullable=False),
        sa.Column("incluye_soporte", sa.Boolean(), nullable=False, server_default=sa.false()),
    )

    op.create_table(
        "company_subscriptions",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "empresa_id", postgresql.UUID(as_uuid=True),
            sa.ForeignKey("companies.id", ondelete="CASCADE"), nullable=False, index=True,
        ),
        sa.Column(
            "plan_id", postgresql.UUID(as_uuid=True),
            sa.ForeignKey("subscription_plans.id"), nullable=False,
        ),
        sa.Column(
            "estado",
            sa.Enum("activa", "suspendida", "cancelada", name="subscription_status"),
            nullable=False, server_default="activa",
        ),
        sa.Column("fecha_inicio", sa.Date(), nullable=False),
        sa.Column("proximo_cobro_at", sa.DateTime(timezone=True), nullable=False),
    )

    op.create_table(
        "device_licenses",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "device_id", postgresql.UUID(as_uuid=True),
            sa.ForeignKey("devices.id", ondelete="CASCADE"), nullable=False,
        ),
        sa.Column(
            "company_subscription_id", postgresql.UUID(as_uuid=True),
            sa.ForeignKey("company_subscriptions.id", ondelete="CASCADE"), nullable=False,
        ),
        sa.Column(
            "estado", sa.Enum("activo", "suspendido", name="license_status"),
            nullable=False, server_default="activo",
        ),
        sa.Column("fecha_alta", sa.Date(), server_default=sa.func.current_date()),
        sa.Column("fecha_baja", sa.Date(), nullable=True),
    )

    op.create_table(
        "hardware_orders",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "empresa_id", postgresql.UUID(as_uuid=True),
            sa.ForeignKey("companies.id", ondelete="CASCADE"), nullable=False, index=True,
        ),
        sa.Column(
            "device_id", postgresql.UUID(as_uuid=True),
            sa.ForeignKey("devices.id", ondelete="SET NULL"), nullable=True,
        ),
        sa.Column("tipo", sa.Enum("venta", "alquiler", name="hardware_order_type"), nullable=False),
        sa.Column("monto_centavos", sa.Integer(), nullable=False),
        sa.Column(
            "estado",
            sa.Enum("pendiente", "pagado", "entregado", name="hardware_order_status"),
            nullable=False, server_default="pendiente",
        ),
    )

    op.create_table(
        "platform_invoices",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "empresa_id", postgresql.UUID(as_uuid=True),
            sa.ForeignKey("companies.id", ondelete="CASCADE"), nullable=False, index=True,
        ),
        sa.Column("periodo", sa.String(7), nullable=False),
        sa.Column("monto_centavos", sa.Integer(), nullable=False),
        sa.Column(
            "estado",
            sa.Enum("pendiente", "pagada", "vencida", name="invoice_status"),
            nullable=False, server_default="pendiente",
        ),
        sa.Column("metodo_cobro", sa.String(50), nullable=True),
        sa.Column("referencia_pago", sa.String(255), nullable=True),
    )

    # ---------- Row Level Security ----------
    # Misma policy en todas las tablas con empresa_id: solo son visibles/editables
    # las filas de la empresa activa en la sesión (set_config('app.current_empresa_id', ...)).
    # Esto solo protege de verdad si el rol de runtime NO es superuser ni owner
    # de las tablas (ver GRANT a APP_ROLE más abajo) — un superuser bypassea
    # RLS siempre, sin importar FORCE ROW LEVEL SECURITY.
    #
    # `NULLIF(..., '')` es necesario por un comportamiento no obvio de Postgres:
    # un GUC personalizado seteado con set_config(..., is_local=true) NO vuelve
    # a NULL cuando termina la transacción — vuelve a '' (string vacío). Con
    # pooling de conexiones (SQLAlchemy reutiliza conexiones físicas entre
    # requests), la próxima query en esa misma conexión que no vuelva a setear
    # el GUC se encuentra con '', y `''::uuid` explota en vez de evaluar a
    # NULL/false. Confirmado empíricamente: BEGIN; SELECT set_config(...,
    # true); COMMIT; SELECT current_setting(...) -> '' (no NULL).
    #
    # `OR current_setting('app.is_admin', true) = 'true'` es la única vía de
    # bypass, y es explícita/auditable: solo la setea
    # app.db.get_admin_db(), que a su vez solo se usa detrás del dependency
    # require_admin (ver app/api/deps.py) en los endpoints de super-admin
    # (alta de empresas, emisión de la primera API key). El rol de DB en sí
    # nunca tiene BYPASSRLS — el bypass vive en el dato de sesión, no en el rol.
    for table in TENANT_TABLES:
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

    # ---------- Privilegios del rol de runtime (APP_ROLE) ----------
    # El rol lo crea infra/postgres/init/01-app-role.sh (fuera de Alembic,
    # porque Alembic corre con el rol owner/superuser, no con este). Acá solo
    # se le dan los permisos mínimos sobre las tablas ya creadas + las que se
    # creen en migraciones futuras.
    op.execute(f"GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO {APP_ROLE}")
    op.execute(
        f"ALTER DEFAULT PRIVILEGES IN SCHEMA public "
        f"GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO {APP_ROLE}"
    )


def downgrade() -> None:
    op.execute("DROP POLICY IF EXISTS tenant_isolation ON usage_events")
    for table in TENANT_TABLES:
        op.execute(f"DROP POLICY IF EXISTS tenant_isolation ON {table}")

    op.drop_table("platform_invoices")
    op.drop_table("hardware_orders")
    op.drop_table("device_licenses")
    op.drop_table("company_subscriptions")
    op.drop_table("subscription_plans")
    op.drop_table("webhooks_log")
    op.drop_table("usage_events")
    op.drop_table("transactions")
    op.drop_table("sessions")
    op.drop_table("pricing_plans")
    op.drop_table("devices")
    op.drop_table("api_keys")
    op.drop_table("users")
    op.drop_table("companies")

    for enum_name in [
        "invoice_status",
        "hardware_order_status",
        "hardware_order_type",
        "license_status",
        "subscription_status",
        "webhook_origin",
        "usage_event_type",
        "session_status",
        "pricing_modalidad",
        "device_status",
        "device_type",
        "user_role",
    ]:
        op.execute(f"DROP TYPE IF EXISTS {enum_name}")
