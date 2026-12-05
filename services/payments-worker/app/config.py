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


settings = Settings()
