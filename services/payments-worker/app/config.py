import os


class Settings:
    database_url: str = os.environ["DATABASE_URL"]
    redis_url: str = os.environ.get("REDIS_URL", "redis://redis:6379/0")
    # Mismo host para cualquier comercio — las credenciales SÍ son por
    # empresa (ver app/efipay.py), pero la API de Efí Pay es una sola.
    efipay_base_url: str = os.environ.get("EFIPAY_BASE_URL", "https://sag.efipay.co")
    # Fernet key — tiene que ser la MISMA que usó api-core para cifrar
    # companies.efipay_client_secret_encrypted (ver app/crypto.py). Viene
    # del mismo .env compartido (env_file en docker-compose.yml).
    app_encryption_key: str = os.environ.get("APP_ENCRYPTION_KEY", "")

    # --- Correos (app/correo/) ---
    resend_api_key: str = os.environ.get("RESEND_API_KEY", "")
    email_from: str = os.environ.get("EMAIL_FROM", "SpinPay <no-reply@localhost>")
    app_web_base_url: str = os.environ.get("APP_WEB_BASE_URL", "http://localhost:3002").rstrip("/")
    panel_web_base_url: str = os.environ.get("PANEL_WEB_BASE_URL", "http://localhost:3000").rstrip(
        "/"
    )
    # GIFs animados de infra/email-assets, servidos por nginx. La versión
    # va en la ruta para poder cachearlos para siempre (ver generar.py).
    email_assets_base_url: str = os.environ.get(
        "EMAIL_ASSETS_BASE_URL",
        os.environ.get("API_PUBLIC_BASE_URL", "http://localhost:8000").rstrip("/") + "/email/v1",
    )


settings = Settings()
