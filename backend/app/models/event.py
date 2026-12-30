
from sqlalchemy import Column, Integer, String, DateTime, JSON
from datetime import datetime, timezone

from app.database import Base


class Event(Base):
    __tablename__ = "events"

    id = Column(Integer, primary_key=True, index=True)

    event_type = Column(String, nullable=False)

    source_ip = Column(String, nullable=True)
    destination_ip = Column(String, nullable=True)

    destination_port = Column(Integer, nullable=True)

    timestamp = Column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc)
    )

    details = Column(JSON, nullable=True)
