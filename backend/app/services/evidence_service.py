
import hashlib
import json

from datetime import datetime, timezone
from sqlalchemy.orm import Session

from app.models.evidence import Evidence
from app.models.alert import Alert


def normalize_timestamp(timestamp: datetime) -> str:
    """
    Convert timestamps into a consistent UTC representation.

    SQLite may return timezone-aware timestamps as naive
    timestamps. This function ensures consistent hashing.
    """

    if timestamp.tzinfo is None:
        timestamp = timestamp.replace(tzinfo=timezone.utc)
    else:
        timestamp = timestamp.astimezone(timezone.utc)

    return timestamp.isoformat()


def generate_evidence_hash(evidence_data: dict) -> str:
    """
    Generate SHA-256 hash for evidence integrity verification.
    """

    canonical_data = json.dumps(
        evidence_data,
        sort_keys=True,
        default=str
    )

    return hashlib.sha256(
        canonical_data.encode("utf-8")
    ).hexdigest()


def store_evidence(
    db: Session,
    alert_id: str,
    evidence_type: str,
    description: str
):
    """
    Store evidence associated with an existing alert
    along with its SHA-256 integrity hash.
    """

    alert = (
        db.query(Alert)
        .filter(Alert.alert_id == alert_id)
        .first()
    )

    if not alert:
        raise ValueError("Alert does not exist")

    timestamp = datetime.now(timezone.utc)

    evidence_data = {
        "alert_id": alert_id,
        "evidence_type": evidence_type,
        "description": description,
        "timestamp": normalize_timestamp(timestamp)
    }

    evidence_hash = generate_evidence_hash(evidence_data)

    evidence = Evidence(
        alert_id=alert_id,
        evidence_type=evidence_type,
        description=description,
        timestamp=timestamp,
        sha256_hash=evidence_hash
    )

    db.add(evidence)
    db.commit()
    db.refresh(evidence)

    return {
        "evidence_id": evidence.id,
        "alert_id": evidence.alert_id,
        "evidence_type": evidence.evidence_type,
        "description": evidence.description,
        "timestamp": evidence.timestamp,
        "sha256_hash": evidence.sha256_hash
    }


def get_evidence_for_alert(db: Session, alert_id: str):
    """
    Retrieve all evidence associated with an alert.
    """

    return (
        db.query(Evidence)
        .filter(Evidence.alert_id == alert_id)
        .order_by(Evidence.timestamp.desc())
        .all()
    )


def verify_evidence_integrity(evidence: Evidence) -> bool:
    """
    Recalculate the evidence hash and compare it
    with the originally stored hash.
    """

    if not evidence.sha256_hash:
        return False

    evidence_data = {
        "alert_id": evidence.alert_id,
        "evidence_type": evidence.evidence_type,
        "description": evidence.description,
        "timestamp": normalize_timestamp(evidence.timestamp)
    }

    calculated_hash = generate_evidence_hash(evidence_data)

    return calculated_hash == evidence.sha256_hash
