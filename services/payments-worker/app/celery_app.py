import os

from celery import Celery

celery_app = Celery(
    "payments_worker",
    broker=os.environ.get("REDIS_URL", "redis://redis:6379/0"),
    backend=os.environ.get("REDIS_URL", "redis://redis:6379/0"),
    include=["app.tasks"],
)

celery_app.conf.task_routes = {"app.tasks.*": {"queue": "payments"}}
celery_app.conf.beat_schedule = {
    "reconciliar-pagos-efipay": {
        "task": "app.tasks.reconcile_pending_efipay_sessions",
        # 30s, no diario como billing-worker — una sesión de pago expira a
        # los 5 minutos (SESSION_TTL_MINUTES en api-core), así que esto
        # tiene que correr seguido para alcanzar a confirmarla a tiempo.
        "schedule": 30.0,
    },
    "procesar-correos": {
        "task": "app.tasks.procesar_correos",
        # Los correos (y el aviso de fin de ciclo) tienen que sentirse al
        # instante; la cola vacía cuesta un SELECT.
        "schedule": 10.0,
    },
}
