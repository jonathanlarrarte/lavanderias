from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    api_env: str = "local"
    api_secret_key: str
    # Secret propio para POST /auth/bootstrap-superadmin (header
    # X-Admin-Secret) — deliberadamente DISTINTO de api_secret_key (esa
    # firma los JWT). Ver require_bootstrap_secret en app/api/deps.py.
    bootstrap_admin_secret: str
    api_cors_origins: str = "http://localhost:3000"
    # Fernet key (ver app/core/crypto.py) — cifra credenciales de terceros
    # por empresa (ej. Efí Pay) antes de persistirlas. Generar con
    # `python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"`.
    # Rotarla invalida todo lo ya cifrado (ver crypto.decrypt_secret).
    app_encryption_key: str = ""

    database_url: str
    redis_url: str = "redis://redis:6379/0"
    ca_data_dir: str = "/data/ca"
    # Host/IP público por el que los devices reales (fuera del docker network)
    # alcanzan a EMQX — tiene que estar en el SAN del cert de servidor, si no
    # falla la verificación TLS del lado del cliente (visto de verdad con la
    # Pi: "IP address mismatch, certificate is not valid for '<ip>'"), aunque
    # el handshake contra "emqx"/"localhost" (uso interno del docker network)
    # ande perfecto.
    emqx_public_host: str = "localhost"
    # Base pública de checkout-web (la página que abre el cliente final al
    # escanear el QR) — ver POST /sessions. Sin dominio/TLS todavía, en el
    # VPS se fija a http://<ip-pública>:3001 vía .env.
    checkout_web_base_url: str = "http://localhost:3001"
    # Base pública de ESTE servicio — Efí Pay necesita una URL de webhook
    # alcanzable desde internet (ver app/efipay.py). Sin dominio/TLS
    # todavía, en el VPS se fija a http://<ip-pública>:8000 vía .env.
    api_public_base_url: str = "http://localhost:8000"
    # Base pública de la PWA de arrendatarios — Efí Pay vuelve acá al
    # terminar una recarga de wallet.
    app_web_base_url: str = "http://localhost:3002"

    # --- Efí Pay (cliente final, pasarela real) — cada empresa es su
    # propia recaudadora, así que client_id/client_secret/webhook_token/
    # office_id viven por empresa en Company.efipay_* (cifrados, ver
    # app/core/crypto.py y app/efipay.py), no acá. Lo único global es el
    # host de la API de Efí, igual para cualquier comercio. Sin credenciales
    # configuradas para una empresa, su checkout cae al mock explícito (ver
    # app/api/v1/checkout.py). ---
    efipay_base_url: str = "https://sag.efipay.co"

    @property
    def cors_origins(self) -> list[str]:
        return [origin.strip() for origin in self.api_cors_origins.split(",")]


@lru_cache
def get_settings() -> Settings:
    return Settings()  # type: ignore[call-arg]
