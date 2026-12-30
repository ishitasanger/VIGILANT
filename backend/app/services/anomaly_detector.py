
from datetime import datetime, timedelta, timezone
from uuid import uuid4

from sqlalchemy.orm import Session
from sklearn.ensemble import IsolationForest
import numpy as np

from app.models.event import Event
from app.models.alert import Alert
from app.models.device import Device
from app.services.evidence_service import store_evidence


# Detection configuration
ANALYSIS_WINDOW_HOURS = 1
MINIMUM_EVENTS_REQUIRED = 10
CONTAMINATION_RATE = 0.10


def get_device_id(db: Session, source_ip: str) -> str:
    """
    Find the registered device associated with a source IP.
    """

    device = (
        db.query(Device)
        .filter(Device.ip_address == source_ip)
        .first()
    )

    return device.device_id if device else "UNKNOWN"


def extract_features(events):
    """
    Convert network events into numerical features
    for anomaly detection.
    """

    features = []

    for event in events:
        features.append([
            event.destination_port or 0,
            1 if event.source_ip else 0,
            1 if event.destination_ip else 0,
            len(event.details or {})
        ])

    return np.array(features, dtype=float)


def save_anomaly_alert(
    db: Session,
    event: Event,
    anomaly_score: float
):
    """
    Save an AI-detected anomaly and its supporting evidence.
    Evidence is stored through the central Evidence Vault.
    """

    alert_id = f"AI-{uuid4().hex[:8].upper()}"

    # Isolation Forest decision_function:
    # Negative values indicate anomalous observations.
    # Convert the score into a bounded confidence estimate.
    confidence = min(
        0.99,
        max(0.50, 0.50 + abs(anomaly_score))
    )

    alert = Alert(
        alert_id=alert_id,
        device_id=get_device_id(db, event.source_ip),
        attack_type="AI Detected Anomaly",
        severity="HIGH",
        confidence=confidence,
        source_ip=event.source_ip,
        destination_ip=event.destination_ip,
        rule_name="ISOLATION_FOREST_ANOMALY",
        timestamp=datetime.now(timezone.utc)
    )

    db.add(alert)
    db.flush()

    evidence_description = (
        f"Unusual network activity detected by Isolation Forest. "
        f"Destination port: {event.destination_port}. "
        f"Source IP: {event.source_ip}. "
        f"Destination IP: {event.destination_ip}. "
        f"Anomaly score: {anomaly_score:.6f}"
    )

    # Centralised evidence storage with SHA-256 hashing.
    store_evidence(
        db=db,
        alert_id=alert_id,
        evidence_type="AI Anomaly Detection",
        description=evidence_description
    )

    db.refresh(alert)

    return alert


def detect_anomalies(db: Session):
    """
    Use Isolation Forest to identify unusual network events
    recorded during the previous hour.
    """

    time_limit = datetime.now(timezone.utc) - timedelta(
        hours=ANALYSIS_WINDOW_HOURS
    )

    events = (
        db.query(Event)
        .filter(Event.timestamp >= time_limit)
        .all()
    )

    if len(events) < MINIMUM_EVENTS_REQUIRED:
        return {
            "message": "Insufficient events for AI anomaly detection",
            "events_analysed": len(events),
            "minimum_events_required": MINIMUM_EVENTS_REQUIRED,
            "anomalies_detected": 0,
            "alerts": []
        }

    features = extract_features(events)

    model = IsolationForest(
        contamination=CONTAMINATION_RATE,
        random_state=42
    )

    predictions = model.fit_predict(features)
    scores = model.decision_function(features)

    alerts = []

    for index, prediction in enumerate(predictions):

        if prediction == -1:
            event = events[index]

            alert = save_anomaly_alert(
                db=db,
                event=event,
                anomaly_score=float(scores[index])
            )

            alerts.append(alert.alert_id)

    return {
        "message": "AI anomaly detection completed",
        "events_analysed": len(events),
        "anomalies_detected": len(alerts),
        "alerts": alerts
    }
