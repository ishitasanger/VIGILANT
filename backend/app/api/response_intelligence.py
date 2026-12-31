
from fastapi import APIRouter, HTTPException, Depends
from sqlalchemy.orm import Session
from pydantic import BaseModel, Field
from typing import Literal

from app.database import get_db
from app.models.alert import Alert
from app.models.device import Device

from app.services.security_assessment import assess_security_event
from app.services.multiverse_engine import evaluate_responses
from app.services.response_approval_engine import evaluate_response_approval
from app.services.reversibility_engine import evaluate_reversibility
from app.services.counterfactual_engine import analyze_counterfactuals
from app.services.containment_verification_engine import verify_containment


router = APIRouter(
    prefix="/api/intelligence",
    tags=["Response Intelligence"]
)


class AssessmentRequest(BaseModel):
    alert: dict
    asset: dict


class ThreatRequest(BaseModel):
    confidence_score: int = Field(ge=0, le=100)
    business_risk_score: int = Field(ge=0, le=100)
    asset_criticality: int = Field(ge=1, le=5)


class ApprovalRequest(ThreatRequest):
    proposed_response: Literal[
        "MONITOR", "BLOCK_IP", "RESTRICT_ACCESS", "ISOLATE_DEVICE"
    ]


class ReversibilityRequest(BaseModel):
    response: Literal[
        "MONITOR", "BLOCK_IP", "RESTRICT_ACCESS", "ISOLATE_DEVICE"
    ]


class CounterfactualRequest(ThreatRequest):
    baseline_response: Literal[
        "MONITOR", "BLOCK_IP", "RESTRICT_ACCESS", "ISOLATE_DEVICE"
    ]


class ContainmentRequest(BaseModel):
    action: Literal["BLOCK_IP", "RESTRICT_ACCESS", "ISOLATE_DEVICE"]
    execution_status: Literal["EXECUTED", "FAILED", "PENDING"]
    evidence_available: bool
    expected_result: Literal["BLOCKED", "RESTRICTED", "ISOLATED"]
    observed_result: Literal[
        "BLOCKED", "RESTRICTED", "ISOLATED",
        "NOT_BLOCKED", "NOT_RESTRICTED", "NOT_ISOLATED", "UNKNOWN"
    ]


@router.post("/assess")
def assess_event(data: AssessmentRequest):
    try:
        return assess_security_event(data.alert, data.asset)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


# Assess an actual alert already stored in the database
@router.post("/assess/{alert_id}")
def assess_existing_alert(
    alert_id: str,
    db: Session = Depends(get_db)
):
    alert = db.query(Alert).filter(
        Alert.alert_id == alert_id
    ).first()

    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found")

    device = db.query(Device).filter(
        Device.device_id == alert.device_id
    ).first()

    if not device:
        raise HTTPException(status_code=404, detail="Device not found")

    criticality = max(1, min(5, round(device.criticality / 20)))

    threat = {
       "confidence_score": round(max(0, min(1, alert.confidence or 0)) * 100),
        "business_risk_score": device.criticality,
        "asset_criticality": criticality
    }

    try:
        recommendation = evaluate_responses(threat)

        proposed_response = recommendation["recommended_response"]

        approval = evaluate_response_approval(
            threat,
            proposed_response
        )

        reversibility = evaluate_reversibility(proposed_response)

        return {
            "alert_id": alert.alert_id,
            "device_id": alert.device_id,
            "attack_type": alert.attack_type,
            "severity": alert.severity,
            "threat_assessment": threat,
            "recommendation": recommendation,
            "approval": approval,
            "reversibility": reversibility,
            "execution_status": "NOT_EXECUTED"
        }

    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.post("/evaluate-response")
def evaluate_response(data: ThreatRequest):
    try:
        return evaluate_responses(data.model_dump())
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.post("/approve-response")
def approve_response(data: ApprovalRequest):
    try:
        threat = data.model_dump()
        proposed = threat.pop("proposed_response")
        return evaluate_response_approval(threat, proposed)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.post("/reversibility")
def check_reversibility(data: ReversibilityRequest):
    try:
        return evaluate_reversibility(data.response)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.post("/counterfactual")
def counterfactual_analysis(data: CounterfactualRequest):
    try:
        threat = data.model_dump()
        baseline = threat.pop("baseline_response")
        return analyze_counterfactuals(threat, baseline)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.post("/verify-containment")
def containment_verification(data: ContainmentRequest):
    try:
        return verify_containment(data.model_dump())
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
