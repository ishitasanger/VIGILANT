
import re
from urllib.parse import unquote
from datetime import datetime, timezone
from uuid import uuid4

from sqlalchemy.orm import Session

from app.models.alert import Alert
from app.models.device import Device
from app.services.evidence_service import store_evidence


# Basic suspicious request patterns
SECURITY_RULES = {
    "SQL_INJECTION": [
        r"(\bUNION\b.*\bSELECT\b)",
        r"(\bOR\b\s+['\"]?\d+['\"]?\s*=\s*['\"]?\d+)",
        r"(--|#|/\*)"
    ],

    "XSS": [
        r"<script\b",
        r"javascript\s*:",
        r"onerror\s*=",
        r"onload\s*="
    ],

    "PATH_TRAVERSAL": [
        r"\.\./",
        r"\.\.\\",
        r"%2e%2e"
    ],

    "COMMAND_INJECTION": [
        r";\s*(cat|whoami|ls|id)\b",
        r"\|\s*(cat|whoami|ls|id)\b",
        r"`[^`]+`",
        r"\$\([^)]*\)"
    ]
}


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


def inspect_request(request_data: dict):
    """
    Inspect HTTP request information for suspicious patterns.
    """

    suspicious_findings = []

    searchable_data = " ".join([
        str(request_data.get("url", "")),
        str(request_data.get("query", "")),
        str(request_data.get("body", "")),
        str(request_data.get("headers", ""))
    ])

    searchable_data = unquote(searchable_data)

    for attack_type, patterns in SECURITY_RULES.items():

        for pattern in patterns:

            if re.search(pattern, searchable_data, re.IGNORECASE):

                suspicious_findings.append({
                    "attack_type": attack_type,
                    "matched_pattern": pattern
                })

                break

    return suspicious_findings


def save_security_alert(
    db: Session,
    source_ip: str,
    destination_ip: str,
    finding: dict
):
    """
    Save OWASP security alert and SHA-256-protected evidence.
    """

    alert_id = f"WEB-{uuid4().hex[:8].upper()}"

    alert = Alert(
        alert_id=alert_id,
        device_id=get_device_id(db, source_ip),
        attack_type=finding["attack_type"],
        severity="HIGH",
        confidence=0.90,
        source_ip=source_ip,
        destination_ip=destination_ip,
        rule_name=f"OWASP_{finding['attack_type']}",
        timestamp=datetime.now(timezone.utc)
    )

    db.add(alert)
    db.flush()

    evidence_description = (
        f"Detected {finding['attack_type']}. "
        f"Matched security pattern: "
        f"{finding['matched_pattern']}. "
        f"Source IP: {source_ip}. "
        f"Destination IP: {destination_ip}."
    )

    # Centralised Evidence Vault integration
    store_evidence(
        db=db,
        alert_id=alert_id,
        evidence_type="Suspicious HTTP Request",
        description=evidence_description
    )

    db.refresh(alert)

    return alert


def detect_web_threats(
    db: Session,
    request_data: dict
):
    """
    Analyse an HTTP request and generate security alerts.
    """

    findings = inspect_request(request_data)

    alerts = []

    for finding in findings:

        alert = save_security_alert(
            db=db,
            source_ip=request_data.get("source_ip", "UNKNOWN"),
            destination_ip=request_data.get(
                "destination_ip", "UNKNOWN"
            ),
            finding=finding
        )

        alerts.append(alert.alert_id)

    return {
        "message": "Web security inspection completed",
        "threats_detected": len(findings),
        "findings": findings,
        "alert_ids": alerts
    }
