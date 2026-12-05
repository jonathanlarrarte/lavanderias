import os

from celery import Celery
from celery.schedules import crontab

celery_app = Celery(
    "billing_worker",
    broker=os.environ.get("REDIS_URL", "redis://redis:6379/0"),
    backend=os.environ.get("REDIS_URL", "redis://redis:6379/0"),
    include=["app.tasks"],
)

celery_app.conf.task_routes = {"app.tasks.*": {"queue": "billing"}}
celery_app.conf.beat_schedule = {
    "ciclo-facturacion-diario": {
        "task": "app.tasks.run_billing_cycle",
        "schedule": crontab(hour=3, minute=0),  # 03:00 — fuera de horario pico
    },
}
