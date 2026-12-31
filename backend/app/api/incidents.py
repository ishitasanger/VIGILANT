from datetime import datetime, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.alert import Alert
from app.models.device import Device
from app.models.evidence import Evidence
from app.models.response_decision import ResponseDecision
from app.services.multiverse_engine import evaluate_responses
from app.services.reversibility_engine import evaluate_reversibility
from app.services.counterfactual_engine import analyze_counterfactuals
from app.services.risk_engine import calculate_business_risk
from app.api.network_intelligence import _network, _adjacency, _reachable

router = APIRouter(tags=["Incidents and Response Workflow"])

ACTIONS = ["MONITOR", "BLOCK_IP", "RESTRICT_ACCESS", "ISOLATE_DEVICE"]


def _incident_id(alert_id: str) -> str:
    return f"INC-{alert_id}"


def _get_alert(db: Session, incident_id: str):
    alert_id = incident_id[4:] if incident_id.startswith("INC-") else incident_id
    alert = db.query(Alert).filter(Alert.alert_id == alert_id).first()
    if not alert:
        raise HTTPException(status_code=404, detail="Incident not found")
    return alert


def _context(db: Session, incident_id: str):
    alert = _get_alert(db, incident_id)
    device = db.query(Device).filter(Device.device_id == alert.device_id).first()
    evidence_count = db.query(Evidence).filter(Evidence.alert_id == alert.alert_id).count()
    return alert, device, evidence_count


def _threat(alert, device):
    criticality = max(1, min(5, round((device.criticality if device else 50) / 20)))
    return {
        "confidence_score": round(max(0, min(1, alert.confidence or 0)) * 100),
        "business_risk_score": int(device.criticality if device else 50),
        "asset_criticality": criticality,
    }


class DecisionRequest(BaseModel):
    analyst: str = Field(min_length=2, max_length=120)


@router.get("/api/incidents")
def list_incidents(db: Session = Depends(get_db)):
    alerts = db.query(Alert).order_by(Alert.timestamp.desc()).all()
    result = []
    for alert in alerts:
        device = db.query(Device).filter(Device.device_id == alert.device_id).first()
        count = db.query(Evidence).filter(Evidence.alert_id == alert.alert_id).count()
        result.append({
            "id": _incident_id(alert.alert_id), "alert_id": alert.alert_id,
            "title": alert.attack_type, "status": "open", "severity": alert.severity.lower(),
            "source_device_id": alert.device_id, "device_ids": [alert.device_id] if alert.device_id else [],
            "confidence": {"score": round((alert.confidence or 0) * 100, 1), "scale": "0-100 derived from detector score; not calibrated probability", "level": "high" if (alert.confidence or 0) >= .7 else "medium" if (alert.confidence or 0) >= .4 else "low", "evidence_count": count},
            "evidence_count": count,
            "created_at": alert.timestamp.isoformat() if alert.timestamp else None,
            "updated_at": alert.timestamp.isoformat() if alert.timestamp else None,
            "asset_criticality": device.criticality if device else None,
            "incident_basis": "one alert per incident; grouping is not yet enabled",
        })
    return result


@router.get("/api/incidents/{incident_id}")
def get_incident(incident_id: str, db: Session = Depends(get_db)):
    alert, device, count = _context(db, incident_id)
    return {
        "id": _incident_id(alert.alert_id), "alert_id": alert.alert_id,
        "title": alert.attack_type, "status": "open", "severity": alert.severity.lower(),
        "source_device_id": alert.device_id, "device_ids": [alert.device_id] if alert.device_id else [],
        "confidence": {"score": round((alert.confidence or 0) * 100, 1), "scale": "0-100 derived from detector score; not calibrated probability", "level": "high" if (alert.confidence or 0) >= .7 else "medium" if (alert.confidence or 0) >= .4 else "low", "evidence_count": count},
        "evidence_count": count, "created_at": alert.timestamp.isoformat() if alert.timestamp else None,
        "updated_at": alert.timestamp.isoformat() if alert.timestamp else None,
        "incident_basis": "one alert per incident; grouping is not yet enabled",
    }


@router.get("/api/incidents/{incident_id}/analysis")
def incident_analysis(incident_id: str, db: Session = Depends(get_db)):
    alert, device, evidence_count = _context(db, incident_id)
    threat = _threat(alert, device)
    criticality = threat["asset_criticality"]
    asset = {"asset_criticality": criticality, "data_sensitivity": criticality,
             "user_impact": criticality, "operational_impact": criticality}
    risk = calculate_business_risk(asset)
    confidence_score = threat["confidence_score"]
    nodes, edges = _network(db)
    graph = _adjacency(nodes, edges)
    source_id = alert.device_id
    if source_id not in graph and alert.source_ip:
        candidates = [node["id"] for node in nodes if node.get("ip") == alert.source_ip]
        if len(candidates) == 1:
            source_id = candidates[0]
        elif f"ip:{alert.source_ip}" in graph:
            source_id = f"ip:{alert.source_ip}"
    paths = []
    reachable = []
    if source_id and source_id in graph:
        reachable = _reachable(graph, source_id, 12)
        by_id = {node["id"]: node for node in nodes}
        critical_targets = [target for target in reachable if (by_id.get(target, {}).get("criticality") or 0) >= 70]
        from collections import deque
        for target in critical_targets[:12]:
            queue = deque([(source_id, [source_id])])
            seen = {source_id}
            while queue:
                current, path = queue.popleft()
                if current == target:
                    paths.append({"id": f"path-{len(paths)+1}", "device_ids": path, "basis": "inferred", "note": "Shortest path over event-derived relationships; not proof of attacker movement."})
                    break
                for nxt in graph.get(current, []):
                    if nxt not in seen:
                        seen.add(nxt)
                        queue.append((nxt, path + [nxt]))
    return {
        "incident_id": _incident_id(alert.alert_id), "severity": alert.severity.lower(),
        "confidence": {"score": confidence_score, "scale": "0-100 derived from detector score; not calibrated probability",
                       "level": "high" if confidence_score >= 70 else "medium" if confidence_score >= 40 else "low",
                       "evidence_count": evidence_count,
                       "explanation": "Detector confidence is shown separately from severity; evidence count is reported but not used to recalibrate this score.",
                       "factors": [f"{evidence_count} supporting evidence record(s)", "Original detector confidence retained"]},
        "risk": {"priority": risk["business_risk_level"].lower(), "score": risk["business_risk_score"],
                 "scale": "0-100 weighted estimate using asset criticality as a proxy for impact dimensions",
                 "business_impact": "Potential impact inferred from registered asset criticality; not confirmed damage.",
                 "rationale": "The current Device model stores a single criticality score, so the four business-impact inputs use that value as a transparent proxy."},
        "owasp": [{"id": "pattern", "name": alert.attack_type, "detail": "Detection rule: " + alert.rule_name}] if any(x in alert.attack_type.lower() for x in ["sql", "xss", "path", "command"]) else [],
        "attack_paths": paths,
        "blast_radius": {"source_device_id": source_id, "reachable_device_ids": reachable,
                         "note": "Estimated reachability from event-derived relationships, not confirmed compromise or damage."},
    }


@router.get("/api/incidents/{incident_id}/responses")
def incident_responses(incident_id: str, db: Session = Depends(get_db)):
    alert, device, _ = _context(db, incident_id)
    threat = _threat(alert, device)
    evaluation = evaluate_responses(threat)
    scored = [{"action": evaluation["recommended_response"], "score": evaluation.get("response_score", 0)}]
    # Keep the recommended option's metrics, which the alternatives already carry.
    scored[0] = {**evaluation.get("recommended_details", {}), **scored[0]}
    scored.extend(evaluation.get("alternatives", []))
    saved = {d.response_id: d for d in db.query(ResponseDecision).filter(ResponseDecision.incident_id == _incident_id(alert.alert_id)).all()}
    counterfactual = analyze_counterfactuals(threat, evaluation["recommended_response"])
    counterfactual_by_action = {item["response"]: item for item in counterfactual.get("counterfactuals", [])}
    options = []
    for item in scored:
        action = item["action"]
        reversibility = evaluate_reversibility(action)
        alternative = counterfactual_by_action.get(action)
        counterfactual_summary = (
            f"Estimated net outcome difference vs {evaluation['recommended_response']}: {alternative['difference_from_baseline']}"
            if alternative else "This is the baseline response scenario."
        )
        response_id = f"resp-{_incident_id(alert.alert_id)}-{action}".replace("/", "-")
        decision = saved.get(response_id)
        options.append({
            "id": response_id, "incident_id": _incident_id(alert.alert_id), "title": action.replace("_", " ").title(),
            "description": "Evaluated response option. Approval records an analyst decision only; no containment is executed.",
            "actions": [action], "disruption": str(item["business_disruption"]) if "business_disruption" in item else None,
            "security_effectiveness": item.get("security_effectiveness"),
            "business_disruption": item.get("business_disruption"),
            "reversibility_score": reversibility["reversibility_score"],
            "analyst": decision.analyst if decision else None,
            "decided_at": decision.decided_at.isoformat() if decision and decision.decided_at else None,
            "reversibility": f"{reversibility['reversibility_level']} ({reversibility['reversibility_score']}/100 heuristic)",
            "expected_effect": f"Estimated security effectiveness: {item.get('security_effectiveness', 'not supplied')}",
            "counterfactual": counterfactual_summary,
            "recommended": action == evaluation["recommended_response"],
            "rationale": evaluation.get("reason"), "score": item.get("score"),
            "status": decision.status if decision else "pending",
        })
    return options


@router.post("/api/responses/{response_id}/{decision}")
def decide_response(response_id: str, decision: Literal["approve", "reject"], data: DecisionRequest, db: Session = Depends(get_db)):
    # The incident/action are encoded in the stable response identifier.
    if not response_id.startswith("resp-INC-"):
        raise HTTPException(status_code=404, detail="Response option not found")
    parts = response_id.rsplit("-", 1)
    if len(parts) != 2 or parts[1] not in ACTIONS:
        raise HTTPException(status_code=404, detail="Response option not found")
    incident_id, action = parts[0][5:], parts[1]
    _context(db, incident_id)
    status = "approved" if decision == "approve" else "rejected"
    row = db.query(ResponseDecision).filter(ResponseDecision.response_id == response_id).first()
    if row is None:
        row = ResponseDecision(response_id=response_id, incident_id=incident_id, action=action)
        db.add(row)
    row.status = status
    row.analyst = data.analyst.strip()
    row.decided_at = datetime.now(timezone.utc)
    db.commit()
    return {"response_id": response_id, "incident_id": incident_id, "action": action,
            "status": status, "analyst": row.analyst, "execution_status": "NOT_EXECUTED",
            "message": "Decision recorded. No containment action was executed."}


@router.get("/api/responses/{response_id}/verification")
def response_verification(response_id: str, db: Session = Depends(get_db)):
    row = db.query(ResponseDecision).filter(ResponseDecision.response_id == response_id).first()
    if row is None:
        raise HTTPException(status_code=404, detail="No saved analyst decision for this response")
    return {"response_id": response_id, "status": "not_executed",
            "summary": f"Decision is {row.status}; the platform does not execute containment actions, so operational containment cannot be verified.",
            "verified_at": None,
            "checks": [{"name": "Analyst decision", "result": row.status.upper(), "detail": f"Recorded by {row.analyst or 'unknown analyst'}"},
                       {"name": "Containment execution", "result": "NOT EXECUTED", "detail": "No firewall, endpoint, or access-control integration is configured."}]}
