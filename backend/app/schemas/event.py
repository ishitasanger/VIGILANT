
from pydantic import BaseModel
from datetime import datetime
from typing import Optional


class EventCreate(BaseModel):
    event_type: str

    source_ip: Optional[str] = None
    destination_ip: Optional[str] = None

    destination_port: Optional[int] = None

    details: Optional[dict] = None


class EventResponse(EventCreate):
    id: int
    timestamp: datetime

    class Config:
        from_attributes = True
