"""SpinPay — un solo rubro (lavandería): se elimina companies.rubro, y los
enums device_type / pricing_modalidad quedan solo con lo que usa una
lavandería (lavadora/secadora, modalidad "tiempo"). Ver
docs/lavanderia-qr-spec.md §4.3.

Postgres no permite quitar valores de un enum, así que se recrea cada tipo
y se convierte la columna con USING. Si existiera alguna fila con un valor
eliminado (masajes/garra/otro, o un plan en "intentos"), la migración se
corta con un error explícito en vez de borrar o reclasificar datos a ciegas.

Revision ID: 0014
Revises: 0013
Create Date: 2026-12-09
"""

from collections.abc import Sequence

from alembic import op

revision: str = "0014"
down_revision: str | None = "0013"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def _fail_if_rows(query: str, msg: str) -> None:
    op.execute(
        f"""
        DO $$
        BEGIN
            IF EXISTS ({query}) THEN
                RAISE EXCEPTION '{msg}';
            END IF;
        END $$;
        """
    )


def _recreate_enum(table: str, column: str, type_name: str, values: tuple[str, ...]) -> None:
    labels = ", ".join(f"'{v}'" for v in values)
    op.execute(f"ALTER TYPE {type_name} RENAME TO {type_name}_old")
    op.execute(f"CREATE TYPE {type_name} AS ENUM ({labels})")
    op.execute(
        f"ALTER TABLE {table} ALTER COLUMN {column} TYPE {type_name} "
        f"USING {column}::text::{type_name}"
    )
    op.execute(f"DROP TYPE {type_name}_old")


def upgrade() -> None:
    _fail_if_rows(
        "SELECT 1 FROM devices WHERE tipo::text NOT IN ('lavadora', 'secadora')",
        "Hay devices con tipo distinto de lavadora/secadora: reclasificarlos antes de migrar",
    )
    _fail_if_rows(
        "SELECT 1 FROM pricing_plans WHERE modalidad::text <> 'tiempo'",
        "Hay planes de precio en modalidad distinta de tiempo: corregirlos antes de migrar",
    )

    op.drop_column("companies", "rubro")
    op.execute("DROP TYPE IF EXISTS company_rubro")

    _recreate_enum("devices", "tipo", "device_type", ("lavadora", "secadora"))
    _recreate_enum("pricing_plans", "modalidad", "pricing_modalidad", ("tiempo",))


def downgrade() -> None:
    _recreate_enum(
        "devices", "tipo", "device_type", ("masajes", "garra", "otro", "lavadora", "secadora")
    )
    _recreate_enum("pricing_plans", "modalidad", "pricing_modalidad", ("tiempo", "intentos"))
    op.execute("CREATE TYPE company_rubro AS ENUM ('lavanderia', 'arcades', 'masajes', 'otro')")
    op.execute(
        "ALTER TABLE companies ADD COLUMN rubro company_rubro NOT NULL DEFAULT 'lavanderia'"
    )
