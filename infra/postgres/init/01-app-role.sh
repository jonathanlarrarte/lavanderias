#!/bin/bash
# Crea el rol de aplicación que usan api-core y los workers en runtime.
# Deliberadamente NO superuser y NO owner de las tablas (eso lo es
# POSTGRES_USER) — así las policies de Row Level Security aplican de
# verdad. Ver docs/arquitectura-plataforma-pagos-qr.md §10.
set -euo pipefail

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<-EOSQL
	DO \$\$
	BEGIN
	   IF NOT EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname = '${APP_DB_USER}') THEN
	      CREATE ROLE ${APP_DB_USER} LOGIN PASSWORD '${APP_DB_PASSWORD}';
	   END IF;
	END
	\$\$;
	GRANT CONNECT ON DATABASE ${POSTGRES_DB} TO ${APP_DB_USER};
	GRANT USAGE ON SCHEMA public TO ${APP_DB_USER};
EOSQL
