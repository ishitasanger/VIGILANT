from backend.app.services.confidence_engine import calculate_confidence
from backend.app.services.risk_engine import calculate_business_risk

def assess_security_event(alert, asset):
    """
    Combine alert confidence and business risk
    into one security assessment.
    """

    confidence_result = calculate_confidence(alert)

    risk_result = calculate_business_risk(asset)

    return {
        "confidence": confidence_result,
        "business_risk": risk_result
    }