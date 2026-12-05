import os


class Settings:
    database_url: str = os.environ["DATABASE_URL"]
    redis_url: str = os.environ.get("REDIS_URL", "redis://redis:6379/0")


settings = Settings()
