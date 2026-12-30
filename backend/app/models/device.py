
from sqlalchemy import Column, Integer, String
from app.database import Base


class Device(Base):
    __tablename__ = "devices"

    id = Column(Integer, primary_key=True, index=True)

    device_id = Column(
        String,
        unique=True,
        nullable=False,
        index=True
    )

    name = Column(String, nullable=False)
    ip_address = Column(String, nullable=False)
    device_type = Column(String, nullable=False)

    purpose = Column(String, nullable=True)

    # Business criticality: 0 to 100
    criticality = Column(Integer, default=50)

    status = Column(String, default="Active")
