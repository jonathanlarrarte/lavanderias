from fastapi import APIRouter

from app.api.v1 import (
    admin,
    arrendatarios,
    auth,
    checkout,
    companies,
    devices,
    end_users,
    enrollments,
    health,
    me,
    pricing_plans,
    sessions,
    subscription_plans,
    webhooks,
)

api_router = APIRouter(prefix="/api/v1")
api_router.include_router(health.router)
api_router.include_router(auth.router)
api_router.include_router(companies.router)
api_router.include_router(devices.router)
api_router.include_router(admin.router)
api_router.include_router(me.router)
api_router.include_router(pricing_plans.router)
api_router.include_router(sessions.router)
api_router.include_router(subscription_plans.router)
api_router.include_router(enrollments.router)
api_router.include_router(checkout.router)
api_router.include_router(webhooks.router)
api_router.include_router(arrendatarios.router)
api_router.include_router(end_users.router)
