
from fastapi import FastAPI, Depends, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session

from app.database import Base, engine, get_db

# Models
from app.models.device import Device
from app.models.event import Event
from app.models.alert import Alert
from app.models.evidence import Evidence
from app.models.response_decision import ResponseDecision  # noqa: F401 - register table metadata

# API routers
from app.api.detection import router as detection_router
from app.api.anomaly import router as anomaly_router
from app.api.response_intelligence import router as response_intelligence_router
from app.api.evidence import router as evidence_router
from app.api.web_security import router as web_security_router
from app.api.lab_simulation import router as lab_simulation_router
from app.api.network_intelligence import router as network_intelligence_router
from app.api.incidents import router as incidents_router

# Schemas
from app.schemas.device import DeviceCreate, DeviceResponse
from app.schemas.event import EventCreate, EventResponse


# Create database tables
Base.metadata.create_all(bind=engine)


# Create FastAPI application
app = FastAPI(
    title="DOOMSDAY SENTINEL",
    description="Evidence-Driven Cybersecurity Intelligence Platform",
    version="1.0"
)


# CORS CONFIGURATION
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "YOUR_NEW_RENDER_FRONTEND_URL",
        "https://vigilant-ochre.vercel.app",
        "http://localhost:5173"
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# Register API routers
app.include_router(detection_router)
app.include_router(anomaly_router)
app.include_router(evidence_router)
app.include_router(web_security_router)
app.include_router(response_intelligence_router)
app.include_router(lab_simulation_router)
app.include_router(network_intelligence_router)
app.include_router(incidents_router)


# --------------------------------
# HOME API
# --------------------------------

@app.get("/")
def home():
    return {
        "message": "DOOMSDAY SENTINEL Backend Running",
        "status": "Active"
    }


# --------------------------------
# DEVICE APIs
# --------------------------------

@app.post("/api/devices", response_model=DeviceResponse)
def add_device(
    device: DeviceCreate,
    db: Session = Depends(get_db)
):
    existing = db.query(Device).filter(
        Device.device_id == device.device_id
    ).first()

    if existing:
        raise HTTPException(
            status_code=409,
            detail="Device already exists"
        )

    new_device = Device(**device.model_dump())

    try:
        db.add(new_device)
        db.commit()
        db.refresh(new_device)

    except Exception:
        db.rollback()
        raise

    return new_device


@app.get("/api/devices")
def get_devices(db: Session = Depends(get_db)):
    return (
        db.query(Device)
        .order_by(Device.id.desc())
        .all()
    )


# --------------------------------
# EVENT APIs
# --------------------------------

@app.post("/api/events", response_model=EventResponse)
def receive_event(
    event: EventCreate,
    db: Session = Depends(get_db)
):
    new_event = Event(**event.model_dump())

    try:
        db.add(new_event)
        db.commit()
        db.refresh(new_event)

    except Exception:
        db.rollback()
        raise

    return new_event


@app.get("/api/events")
def get_events(db: Session = Depends(get_db)):
    return (
        db.query(Event)
        .order_by(Event.timestamp.desc())
        .all()
    )


# --------------------------------
# ALERT APIs
# --------------------------------

@app.get("/api/alerts")
def get_alerts(db: Session = Depends(get_db)):

    alerts = (
        db.query(Alert)
        .order_by(Alert.timestamp.desc())
        .all()
    )

    result = []

    for alert in alerts:

        evidence_records = (
            db.query(Evidence)
            .filter(Evidence.alert_id == alert.alert_id)
            .order_by(Evidence.timestamp.desc())
            .all()
        )

        result.append({
            "alert_id": alert.alert_id,
            "incident_id": f"INC-{alert.alert_id}",
            "device_id": alert.device_id,
            "attack_type": alert.attack_type,
            "severity": alert.severity,
            "confidence": alert.confidence,
            "timestamp": alert.timestamp,
            "source_ip": alert.source_ip,
            "destination_ip": alert.destination_ip,
            "rule_name": alert.rule_name,
            "evidence_count": len(evidence_records),
            "evidence": [
                {
                    "evidence_id": item.id,
                    "evidence_type": item.evidence_type,
                    "description": item.description,
                    "timestamp": item.timestamp,
                    "sha256_hash": item.sha256_hash
                }
                for item in evidence_records
            ]
        })

    return result


@app.get("/api/alerts/{alert_id}")
def get_alert(
    alert_id: str,
    db: Session = Depends(get_db)
):
    alert = db.query(Alert).filter(
        Alert.alert_id == alert_id
    ).first()

    if not alert:
        raise HTTPException(
            status_code=404,
            detail="Alert not found"
        )

    return alert


@app.get("/api/alerts/{alert_id}/evidence")
def get_alert_evidence(
    alert_id: str,
    db: Session = Depends(get_db)
):
    alert = db.query(Alert).filter(
        Alert.alert_id == alert_id
    ).first()

    if not alert:
        raise HTTPException(
            status_code=404,
            detail="Alert not found"
        )

    return (
        db.query(Evidence)
        .filter(Evidence.alert_id == alert_id)
        .order_by(Evidence.timestamp.desc())
        .all()
    )
