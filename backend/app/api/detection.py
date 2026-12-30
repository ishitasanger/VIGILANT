
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.services.network_detector import run_network_detection
from app.models.alert import Alert
from app.models.evidence import Evidence


router = APIRouter(
    prefix="/api/detection",
    tags=["Network Intrusion Detection"]
)


@router.post("/run")
def run_detection(db: Session = Depends(get_db)):

    results = run_network_detection(db)

    return {
        "message": "Network detection completed",
        "total_alerts": results["total_alerts"],

        "port_scan_alerts": [
            alert.alert_id
            for alert in results["port_scan_alerts"]
        ],

        "repeated_connection_alerts": [
            alert.alert_id
            for alert in results["repeated_connection_alerts"]
        ],

        "failed_login_alerts": [
            alert.alert_id
            for alert in results["failed_login_alerts"]
        ]
    }


@router.get("/alerts")
def get_detection_alerts(db: Session = Depends(get_db)):

    alerts = (
        db.query(Alert)
        .filter(
            Alert.rule_name.in_([
                "PORT_SCAN_DETECTION",
                "REPEATED_CONNECTION_DETECTION",
                "REPEATED_LOGIN_FAILURE_DETECTION"
            ])
        )
        .order_by(Alert.timestamp.desc())
        .all()
    )

    result = []

    for alert in alerts:

        evidence_records = (
            db.query(Evidence)
            .filter(Evidence.alert_id == alert.alert_id)
            .all()
        )

        result.append({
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

    return result
