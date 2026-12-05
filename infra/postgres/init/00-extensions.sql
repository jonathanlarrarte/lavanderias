-- Se ejecuta una sola vez, en la creación del volumen de datos.
-- Habilita las extensiones que el esquema (ver alembic/versions) necesita.
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS timescaledb;
CREATE EXTENSION IF NOT EXISTS pgcrypto;
