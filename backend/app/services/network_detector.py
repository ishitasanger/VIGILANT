
from datetime import datetime, timedelta, timezone
from uuid import uuid4

from sqlalchemy.orm import Session

from app.models.event import Event
from app.models.alert import Alert
from app.models.device import Device
from app.services.evidence_service import store_evidence


TIME_WINDOW_MINUTES = 5
PORT_SCAN_THRESHOLD = 5
REPEATED_CONNECTION_THRESHOLD = 10
FAILED_LOGIN_THRESHOLD = 5


def get_device_id(db: Session, source_ip: str) -> str:
    device = (
        db.query(Device)
        .filter(Device.ip_address == source_ip)
        .first()
    )
    return device.device_id if device else "UNKNOWN"


def create_alert(
    db: Session,
    source_ip: str,
    destination_ip: str,
    attack_type: str,
    severity: str,
    confidence: float,
    rule_name: str,
    evidence_description: str
):
    alert_id = f"ALT-{uuid4().hex[:8].upper()}"

    alert = Alert(
        alert_id=alert_id,
        device_id=get_device_id(db, source_ip),
        attack_type=attack_type,
        severity=severity,
        confidence=confidence,
        source_ip=source_ip,
        destination_ip=destination_ip,
        rule_name=rule_name,
        timestamp=datetime.now(timezone.utc)
    )

    db.add(alert)
    db.flush()

    store_evidence(
        db=db,
        alert_id=alert_id,
        evidence_type="Network Activity",
        description=evidence_description
    )

    db.refresh(alert)
    return alert


def detect_port_scan(db: Session):
    time_limit = datetime.now(timezone.utc) - timedelta(
        minutes=TIME_WINDOW_MINUTES
    )

    events = (
        db.query(Event)
        .filter(
            Event.timestamp >= time_limit,
            Event.source_ip.isnot(None),
            Event.destination_ip.isnot(None),
            Event.destination_port.isnot(None)
        )
        .all()
    )

    grouped_events = {}

    for event in events:
        key = (event.source_ip, event.destination_ip)
        grouped_events.setdefault(key, []).append(event)

    detected_alerts = []

    for (source_ip, destination_ip), records in grouped_events.items():
        unique_ports = {
            event.destination_port for event in records
        }

        if len(unique_ports) >= PORT_SCAN_THRESHOLD:
            existing = (
                db.query(Alert)
                .filter(
                    Alert.rule_name == "PORT_SCAN_DETECTION",
                    Alert.source_ip == source_ip,
                    Alert.timestamp >= time_limit
                )
                .first()
            )

            if existing:
                continue

            description = (
                f"Source IP {source_ip} attempted connections to "
                f"{len(unique_ports)} different destination ports "
                f"on {destination_ip} within "
                f"{TIME_WINDOW_MINUTES} minutes. "
                f"Ports observed: {sorted(unique_ports)}"
            )

            alert = create_alert(
                db, source_ip, destination_ip,
                "Port Scanning", "HIGH", 0.90,
                "PORT_SCAN_DETECTION", description
            )
            detected_alerts.append(alert)

    return detected_alerts


def detect_repeated_connections(db: Session):
    time_limit = datetime.now(timezone.utc) - timedelta(
        minutes=TIME_WINDOW_MINUTES
    )

    events = (
        db.query(Event)
        .filter(
            Event.timestamp >= time_limit,
            Event.source_ip.isnot(None)
        )
        .all()
    )

    grouped_events = {}

    for event in events:
        grouped_events.setdefault(event.source_ip, []).append(event)

    detected_alerts = []

    for source_ip, records in grouped_events.items():
        if len(records) >= REPEATED_CONNECTION_THRESHOLD:

            existing = (
                db.query(Alert)
                .filter(
                    Alert.rule_name == "REPEATED_CONNECTION_DETECTION",
                    Alert.source_ip == source_ip,
                    Alert.timestamp >= time_limit
                )
                .first()
            )

            if existing:
                continue

            destination_ips = {
                event.destination_ip
                for event in records
                if event.destination_ip
            }

            description = (
                f"Source IP {source_ip} generated "
                f"{len(records)} connection events within "
                f"{TIME_WINDOW_MINUTES} minutes. "
                f"Destination IPs observed: "
                f"{sorted(destination_ips)}"
            )

            alert = create_alert(
                db, source_ip, ", ".join(sorted(destination_ips)),
                "Repeated Connection Attempts", "MEDIUM", 0.85,
                "REPEATED_CONNECTION_DETECTION", description
            )
            detected_alerts.append(alert)

    return detected_alerts


def detect_repeated_login_failures(db: Session):
    time_limit = datetime.now(timezone.utc) - timedelta(
        minutes=TIME_WINDOW_MINUTES
    )

    events = (
        db.query(Event)
        .filter(
            Event.timestamp >= time_limit,
            Event.event_type == "LOGIN_FAILURE",
            Event.source_ip.isnot(None)
        )
        .all()
    )

    grouped_events = {}

    for event in events:
        key = (event.source_ip, event.destination_ip)
        grouped_events.setdefault(key, []).append(event)

    detected_alerts = []

    for (source_ip, destination_ip), records in grouped_events.items():
        if len(records) < FAILED_LOGIN_THRESHOLD:
            continue

        existing = (
            db.query(Alert)
            .filter(
                Alert.rule_name == "REPEATED_LOGIN_FAILURE_DETECTION",
                Alert.source_ip == source_ip,
                Alert.timestamp >= time_limit
            )
            .first()
        )

        if existing:
            continue

        description = (
            f"Detected {len(records)} failed login attempts "
            f"from {source_ip} against {destination_ip} "
            f"within {TIME_WINDOW_MINUTES} minutes. "
            f"Possible brute-force login activity."
        )

        alert = create_alert(
            db=db,
            source_ip=source_ip,
            destination_ip=destination_ip or "UNKNOWN",
            attack_type="Repeated Failed Login Attempts",
            severity="HIGH",
            confidence=0.90,
            rule_name="REPEATED_LOGIN_FAILURE_DETECTION",
            evidence_description=description
        )

        detected_alerts.append(alert)

    return detected_alerts


def run_network_detection(db: Session):
    port_scan_alerts = detect_port_scan(db)
    repeated_connection_alerts = detect_repeated_connections(db)
    failed_login_alerts = detect_repeated_login_failures(db)

    return {
        "port_scan_alerts": port_scan_alerts,
        "repeated_connection_alerts": repeated_connection_alerts,
        "failed_login_alerts": failed_login_alerts,
        "total_alerts": (
            len(port_scan_alerts)
            + len(repeated_connection_alerts)
            + len(failed_login_alerts)
        )
    }
