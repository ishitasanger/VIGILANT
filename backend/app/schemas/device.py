
from pydantic import BaseModel, Field


class DeviceCreate(BaseModel):
    device_id: str
    name: str
    ip_address: str
    device_type: str
    purpose: str
    criticality: int = Field(default=50, ge=0, le=100)


class DeviceResponse(DeviceCreate):
    status: str

    class Config:
        from_attributes = True
