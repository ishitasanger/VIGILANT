
from sqlalchemy import (
    Column, Integer, String, Float,
    DateTime, ForeignKey
)
from datetime import datetime, timezone

from app.database import Base


class Alert(Base):
    __tablename__ = "alerts"

    id = Column(Integer, primary_key=True, index=True)

    alert_id = Column(
        String,
        unique=True,
        nullable=False,
        index=True
    )

    device_id = Column(String, nullable=False)

    attack_type = Column(String, nullable=False)

    severity = Column(String, nullable=False)

    confidence = Column(Float, default=0.0)

    source_ip = Column(String, nullable=True)
    destination_ip = Column(String, nullable=True)

    rule_name = Column(String, nullable=False)

    timestamp = Column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc)
    )
