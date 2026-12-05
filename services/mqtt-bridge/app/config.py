import os


class Settings:
    database_url: str = os.environ["DATABASE_URL"]
    redis_url: str = os.environ.get("REDIS_URL", "redis://redis:6379/0")
    mqtt_host: str = os.environ.get("MQTT_HOST", "emqx")
    mqtt_port: int = int(os.environ.get("MQTT_PORT_PLAIN", "1883"))
    mqtt_client_id: str = os.environ.get("MQTT_CLIENT_ID", "mqtt-bridge")

    # El LWT del broker cubre desconexiones TCP abruptas, no un proceso
    # colgado con el socket vivo — este es el timeout de respaldo (ver
    # app/offline_sweep.py). Default 90s = 3x el HEARTBEAT_INTERVAL_SEG por
    # default de device-agent (30s, ver docker-compose.yml).
    offline_threshold_seg: int = int(os.environ.get("OFFLINE_THRESHOLD_SEG", "90"))
    offline_sweep_interval_seg: int = int(os.environ.get("OFFLINE_SWEEP_INTERVAL_SEG", "30"))


settings = Settings()
