
from sqlalchemy import Column, Integer, String, ForeignKey, DateTime
from datetime import datetime, timezone

from app.database import Base


class Evidence(Base):
    __tablename__ = "evidence"

    id = Column(
        Integer,
        primary_key=True,
        index=True
    )

    alert_id = Column(
        String,
        ForeignKey("alerts.alert_id"),
        nullable=False,
        index=True
    )

    evidence_type = Column(
        String,
        nullable=False
    )

    description = Column(
        String,
        nullable=False
    )

    sha256_hash = Column(
        String(64),
        nullable=True
    )

    timestamp = Column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False
    )
