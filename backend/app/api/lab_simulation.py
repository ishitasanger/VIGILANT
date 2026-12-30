
from uuid import uuid4
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from pydantic import BaseModel

from app.database import get_db
from app.models.event import Event
from app.models.alert import Alert
from app.models.evidence import Evidence
from app.models.device import Device

from app.services.network_detector import run_network_detection
from app.services.anomaly_detector import detect_anomalies
from app.services.web_detector import detect_web_threats

from app.services.multiverse_engine import evaluate_responses
from app.services.response_approval_engine import evaluate_response_approval
from app.services.reversibility_engine import evaluate_reversibility


router = APIRouter(
    prefix="/api/lab",
    tags=["Security Lab Tests"]
)


# --------------------------------------------------
# COMMON HELPERS
# --------------------------------------------------

def get_source_ip(db: Session):
    """
    Use a registered device IP so generated alerts
    can be associated with an asset.
    """

    device = db.query(Device).first()

    if device and device.ip_address:
        return device.ip_address

    return "127.0.0.1"


def save_event(
    db: Session,
    event_type: str,
    source_ip: str,
    destination_ip: str = "127.0.0.1",
    destination_port: int = None,
    details: dict = None
):
    event = Event(
        event_type=event_type,
        source_ip=source_ip,
        destination_ip=destination_ip,
        destination_port=destination_port,
        details=details or {}
    )

    db.add(event)
    return event


def get_new_alerts(db: Session, previous_ids: set):
    """
    Return only alerts generated during this lab run.
    """

    alerts = (
        db.query(Alert)
        .order_by(Alert.timestamp.desc())
        .all()
    )

    return [
        alert for alert in alerts
        if alert.alert_id not in previous_ids
    ]


def get_alert_details(db: Session, alert: Alert):
    evidence_records = (
        db.query(Evidence)
        .filter(Evidence.alert_id == alert.alert_id)
        .order_by(Evidence.timestamp.desc())
        .all()
    )

    return {
        "alert_id": alert.alert_id,
        "device_id": alert.device_id,
        "attack_type": alert.attack_type,
        "severity": alert.severity,
        "confidence": alert.confidence,
        "source_ip": alert.source_ip,
        "destination_ip": alert.destination_ip,
        "timestamp": alert.timestamp,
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
    }


def run_intelligence_assessment(db: Session, alert: Alert):
    """
    Reuse the existing Response Intelligence Engine.
    This evaluates possible responses; it does not
    execute blocking or isolation actions.
    """

    device = (
        db.query(Device)
        .filter(Device.device_id == alert.device_id)
        .first()
    )

    if not device:
        return {
            "alert_id": alert.alert_id,
            "error": "Registered device not found",
            "execution_status": "NOT_EXECUTED"
        }

    # Alert confidence is stored between 0 and 1.
    # Convert it to the 0-100 scale expected by
    # the Response Intelligence Engine.
    raw_confidence = alert.confidence or 0

    if raw_confidence <= 1:
        confidence_score = round(raw_confidence * 100)
    else:
        confidence_score = round(raw_confidence)

    criticality = max(
        1,
        min(5, round(device.criticality / 20))
    )

    threat = {
        "confidence_score": max(0, min(100, confidence_score)),
        "business_risk_score": max(
            0, min(100, device.criticality)
        ),
        "asset_criticality": criticality
    }

    try:
        recommendation = evaluate_responses(threat)

        proposed_response = recommendation[
            "recommended_response"
        ]

        approval = evaluate_response_approval(
            threat,
            proposed_response
        )

        reversibility = evaluate_reversibility(
            proposed_response
        )

        return {
            "alert_id": alert.alert_id,
            "device_id": alert.device_id,
            "threat_assessment": threat,
            "recommendation": recommendation,
            "approval": approval,
            "reversibility": reversibility,
            "execution_status": "NOT_EXECUTED"
        }

    except (ValueError, KeyError) as exc:
        return {
            "alert_id": alert.alert_id,
            "error": str(exc),
            "execution_status": "NOT_EXECUTED"
        }


def build_lab_response(db: Session, alerts, message: str):
    """
    Package detection, evidence and intelligence results
    for the frontend.
    """

    intelligence_results = []

    for alert in alerts:
        intelligence_results.append(
            run_intelligence_assessment(db, alert)
        )

    return {
        "message": message,
        "alerts_generated": len(alerts),
        "alerts": [
            get_alert_details(db, alert)
            for alert in alerts
        ],
        "response_intelligence": intelligence_results
    }


# --------------------------------------------------
# 1. PORT SCAN SIMULATION
# --------------------------------------------------

@router.post("/port-scan")
def simulate_port_scan(db: Session = Depends(get_db)):

    source_ip = get_source_ip(db)
    run_id = str(uuid4())

    previous_ids = {
        alert.alert_id
        for alert in db.query(Alert).all()
    }

    ports = [8001, 8002, 8003, 8004, 8005, 8080]

    for port in ports:
        save_event(
            db=db,
            event_type="NETWORK_CONNECTION",
            source_ip=source_ip,
            destination_ip="127.0.0.1",
            destination_port=port,
            details={
                "lab_test": "PORT_SCAN",
                "run_id": run_id,
                "status": "CONNECTION_ATTEMPT"
            }
        )

    db.commit()

    run_network_detection(db)
    db.commit()

    alerts = get_new_alerts(db, previous_ids)

    return build_lab_response(
        db,
        alerts,
        "Port scan lab test completed"
    )


# --------------------------------------------------
# 2. BRUTE FORCE SIMULATION
# --------------------------------------------------

@router.post("/brute-force")
def simulate_brute_force(db: Session = Depends(get_db)):

    source_ip = get_source_ip(db)
    run_id = str(uuid4())

    previous_ids = {
        alert.alert_id
        for alert in db.query(Alert).all()
    }

    for attempt in range(6):
        save_event(
            db=db,
            event_type="LOGIN_FAILURE",
            source_ip=source_ip,
            destination_ip="127.0.0.1",
            details={
                "lab_test": "BRUTE_FORCE",
                "run_id": run_id,
                "attempt": attempt + 1,
                "username": "lab_test_user",
                "status": "FAILED"
            }
        )

    db.commit()

    run_network_detection(db)
    db.commit()

    alerts = get_new_alerts(db, previous_ids)

    return build_lab_response(
        db,
        alerts,
        "Brute force lab test completed"
    )


# --------------------------------------------------
# 3. SQL INJECTION SIMULATION
# --------------------------------------------------

@router.post("/sql-injection")
def simulate_sql_injection(db: Session = Depends(get_db)):

    source_ip = get_source_ip(db)
    run_id = str(uuid4())

    previous_ids = {
        alert.alert_id
        for alert in db.query(Alert).all()
    }

    payload = "' OR '1'='1' --"

    request_data = {
        "source_ip": source_ip,
        "destination_ip": "127.0.0.1",
        "url": "/login",
        "query": "",
        "body": f"username={payload}",
        "headers": {
            "Content-Type": "application/x-www-form-urlencoded"
        }
    }

    save_event(
        db=db,
        event_type="HTTP_REQUEST",
        source_ip=source_ip,
        destination_ip="127.0.0.1",
        details={
            "lab_test": "SQL_INJECTION",
            "run_id": run_id,
            "url": request_data["url"],
            "body": request_data["body"]
        }
    )

    db.commit()

    detect_web_threats(db, request_data)
    db.commit()

    alerts = get_new_alerts(db, previous_ids)

    return build_lab_response(
        db,
        alerts,
        "SQL injection lab test completed"
    )


# --------------------------------------------------
# 4. XSS SIMULATION
# --------------------------------------------------

@router.post("/xss")
def simulate_xss(db: Session = Depends(get_db)):

    source_ip = get_source_ip(db)
    run_id = str(uuid4())

    previous_ids = {
        alert.alert_id
        for alert in db.query(Alert).all()
    }

    payload = "<script>alert('XSS')</script>"

    request_data = {
        "source_ip": source_ip,
        "destination_ip": "127.0.0.1",
        "url": "/search",
        "query": f"q={payload}",
        "body": "",
        "headers": {
            "Content-Type": "application/x-www-form-urlencoded"
        }
    }

    save_event(
        db=db,
        event_type="HTTP_REQUEST",
        source_ip=source_ip,
        destination_ip="127.0.0.1",
        details={
            "lab_test": "XSS",
            "run_id": run_id,
            "url": request_data["url"],
            "query": request_data["query"]
        }
    )

    db.commit()

    detect_web_threats(db, request_data)
    db.commit()

    alerts = get_new_alerts(db, previous_ids)

    return build_lab_response(
        db,
        alerts,
        "XSS lab test completed"
    )


# --------------------------------------------------
# 5. AI ANOMALY SIMULATION
# --------------------------------------------------

@router.post("/ai-anomaly")
def simulate_ai_anomaly(db: Session = Depends(get_db)):

    source_ip = get_source_ip(db)
    run_id = str(uuid4())

    previous_ids = {
        alert.alert_id
        for alert in db.query(Alert).all()
    }

    # Generate ordinary network activity.
    normal_ports = [80, 443, 80, 443, 8080, 80, 443, 80,
                    443, 8080, 80, 443, 80, 443, 8080,
                    80, 443, 80, 443, 80]

    for port in normal_ports:
        save_event(
            db=db,
            event_type="NETWORK_CONNECTION",
            source_ip=source_ip,
            destination_ip="127.0.0.1",
            destination_port=port,
            details={
                "lab_test": "AI_ANOMALY",
                "run_id": run_id,
                "traffic_type": "NORMAL"
            }
        )

    # Add unusual events to the same dataset.
    for port in [65000, 65001]:
        save_event(
            db=db,
            event_type="NETWORK_CONNECTION",
            source_ip=source_ip,
            destination_ip="127.0.0.1",
            destination_port=port,
            details={
                "lab_test": "AI_ANOMALY",
                "run_id": run_id,
                "traffic_type": "UNUSUAL",
                "unusual_activity": True,
                "extra_metadata": {
                    "unexpected": True,
                    "source": "controlled_lab"
                }
            }
        )

    db.commit()

    detection_result = detect_anomalies(db)
    db.commit()

    alerts = get_new_alerts(db, previous_ids)

    response = build_lab_response(
        db,
        alerts,
        "AI anomaly lab test completed"
    )

    response["detection_result"] = detection_result

    return response


# --------------------------------------------------
# 6. NORMAL TRAFFIC SIMULATION
# --------------------------------------------------

@router.post("/normal-traffic")
def simulate_normal_traffic(db: Session = Depends(get_db)):

    source_ip = get_source_ip(db)
    run_id = str(uuid4())

    previous_ids = {
        alert.alert_id
        for alert in db.query(Alert).all()
    }

    ports = [80, 443, 80, 443, 8080]

    for port in ports:
        save_event(
            db=db,
            event_type="NETWORK_CONNECTION",
            source_ip=source_ip,
            destination_ip="127.0.0.1",
            destination_port=port,
            details={
                "lab_test": "NORMAL_TRAFFIC",
                "run_id": run_id,
                "traffic_type": "NORMAL"
            }
        )

    db.commit()

    run_network_detection(db)
    db.commit()

    alerts = get_new_alerts(db, previous_ids)

    return build_lab_response(
        db,
        alerts,
        "Normal traffic lab test completed"
    )
