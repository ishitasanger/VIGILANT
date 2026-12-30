
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from pydantic import BaseModel, Field

from app.database import get_db
from app.models.alert import Alert
from app.services.evidence_service import (
    store_evidence,
    get_evidence_for_alert,
    verify_evidence_integrity
)


router = APIRouter(
    prefix="/api/evidence",
    tags=["Evidence Vault"]
)


# Request schema
class EvidenceCreate(BaseModel):
    evidence_type: str = Field(..., min_length=1)
    description: str = Field(..., min_length=1)


@router.post("/{alert_id}")
def add_evidence(
    alert_id: str,
    evidence_data: EvidenceCreate,
    db: Session = Depends(get_db)
):
    """
    Store evidence for an existing alert.
    """

    try:
        return store_evidence(
            db=db,
            alert_id=alert_id,
            evidence_type=evidence_data.evidence_type,
            description=evidence_data.description
        )

    except ValueError as error:
        raise HTTPException(
            status_code=404,
            detail=str(error)
        )


@router.get("/{alert_id}")
def retrieve_evidence(
    alert_id: str,
    db: Session = Depends(get_db)
):
    """
    Retrieve evidence associated with an alert.
    """

    alert = (
        db.query(Alert)
        .filter(Alert.alert_id == alert_id)
        .first()
    )

    if not alert:
        raise HTTPException(
            status_code=404,
            detail="Alert not found"
        )

    records = get_evidence_for_alert(db, alert_id)

    return {
        "alert_id": alert_id,
        "total_evidence": len(records),
        "evidence": [
            {
                "evidence_id": item.id,
                "evidence_type": item.evidence_type,
                "description": item.description,
                "timestamp": item.timestamp,
                "sha256_hash": item.sha256_hash
            }
            for item in records
        ]
    }


@router.get("/{alert_id}/verify")
def verify_alert_evidence(
    alert_id: str,
    db: Session = Depends(get_db)
):
    """
    Verify the integrity of all evidence associated with an alert.
    """

    alert = (
        db.query(Alert)
        .filter(Alert.alert_id == alert_id)
        .first()
    )

    if not alert:
        raise HTTPException(
            status_code=404,
            detail="Alert not found"
        )

    records = get_evidence_for_alert(db, alert_id)

    if not records:
        raise HTTPException(
            status_code=404,
            detail="No evidence found for this alert"
        )

    results = []

    for evidence in records:

        is_valid = verify_evidence_integrity(evidence)

        results.append({
            "evidence_id": evidence.id,
            "alert_id": evidence.alert_id,
            "sha256_hash": evidence.sha256_hash,
            "integrity_status": (
                "VALID" if is_valid
                else "TAMPERED_OR_MISSING_HASH"
            )
        })

    valid_count = sum(
        1 for item in results
        if item["integrity_status"] == "VALID"
    )

    return {
        "alert_id": alert_id,
        "total_evidence": len(results),
        "valid_evidence": valid_count,
        "invalid_evidence": len(results) - valid_count,
        "overall_integrity": (
            "VALID" if valid_count == len(results)
            else "WARNING"
        ),
        "results": results
    }
