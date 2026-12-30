
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.services.anomaly_detector import detect_anomalies
from app.models.alert import Alert
from app.models.evidence import Evidence


router = APIRouter(
    prefix="/api/anomaly",
    tags=["AI-Based Threat Detection"]
)


@router.post("/run")
def run_anomaly_detection(db: Session = Depends(get_db)):
    """
    Run AI-based anomaly detection.
    """

    return detect_anomalies(db)


@router.get("/alerts")
def get_anomaly_alerts(db: Session = Depends(get_db)):
    """
    Retrieve AI-generated anomaly alerts.
    """

    alerts = (
        db.query(Alert)
        .filter(Alert.rule_name == "ISOLATION_FOREST_ANOMALY")
        .order_by(Alert.timestamp.desc())
        .all()
    )

    results = []

    for alert in alerts:
        evidence_records = (
            db.query(Evidence)
            .filter(Evidence.alert_id == alert.alert_id)
            .all()
        )

        results.append({
            "alert_id": alert.alert_id,
            "device_id": alert.device_id,
            "attack_type": alert.attack_type,
            "severity": alert.severity,
            "confidence": alert.confidence,
            "source_ip": alert.source_ip,
            "destination_ip": alert.destination_ip,
            "timestamp": alert.timestamp,
            "rule_name": alert.rule_name,
            "evidence": [
                {
                    "evidence_type": item.evidence_type,
                    "description": item.description,
                    "timestamp": item.timestamp
                }
                for item in evidence_records
            ]
        })

    return results
