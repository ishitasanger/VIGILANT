
from pydantic import BaseModel
from datetime import datetime
from typing import List, Optional


class EvidenceResponse(BaseModel):
    evidence_type: str
    description: str
    timestamp: datetime

    class Config:
        from_attributes = True


class AlertResponse(BaseModel):
    alert_id: str
    device_id: str
    attack_type: str
    severity: str
    confidence: float

    timestamp: datetime

    source_ip: Optional[str] = None
    destination_ip: Optional[str] = None

    rule_name: str
    evidence: List[EvidenceResponse] = []

    class Config:
        from_attributes = True
