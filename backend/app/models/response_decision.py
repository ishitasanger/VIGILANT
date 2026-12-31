from datetime import datetime, timezone
from sqlalchemy import Column, String, DateTime
from app.database import Base


class ResponseDecision(Base):
    """Persist analyst decisions without executing containment actions."""
    __tablename__ = "response_decisions"

    response_id = Column(String, primary_key=True, index=True)
    incident_id = Column(String, nullable=False, index=True)
    action = Column(String, nullable=False)
    status = Column(String, nullable=False, default="pending")
    analyst = Column(String, nullable=True)
    decided_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)
