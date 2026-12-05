import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict

from app.models.enums import SessionStatus


class SessionCreate(BaseModel):
    device_id: uuid.UUID
    pricing_plan_id: uuid.UUID


class SessionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    device_id: uuid.UUID
    pricing_plan_id: uuid.UUID
    qr_token: str
    checkout_url: str
    estado: SessionStatus
    creado_at: datetime
    expira_at: datetime
