
def evaluate_response_approval(threat, proposed_response):
    """
    Decide whether a proposed security response can be recommended
    or requires human approval.

    This function does not execute containment.
    """

    confidence_score = threat.get("confidence_score")
    business_risk_score = threat.get("business_risk_score")
    asset_criticality = threat.get("asset_criticality")

    allowed_responses = {
        "MONITOR",
        "BLOCK_IP",
        "RESTRICT_ACCESS",
        "ISOLATE_DEVICE"
    }

    if proposed_response not in allowed_responses:
        raise ValueError("Invalid proposed response")

    if not isinstance(confidence_score, int) or isinstance(confidence_score, bool):
        raise ValueError("confidence_score must be an integer")

    if not 0 <= confidence_score <= 100:
        raise ValueError("confidence_score must be between 0 and 100")

    if not isinstance(business_risk_score, int) or isinstance(business_risk_score, bool):
        raise ValueError("business_risk_score must be an integer")

    if not 0 <= business_risk_score <= 100:
        raise ValueError("business_risk_score must be between 0 and 100")

    if not isinstance(asset_criticality, int) or isinstance(asset_criticality, bool):
        raise ValueError("asset_criticality must be an integer")

    if not 1 <= asset_criticality <= 5:
        raise ValueError("asset_criticality must be between 1 and 5")

    if proposed_response == "MONITOR":
        return {
            "decision": "AUTO_RECOMMEND",
            "proposed_response": proposed_response,
            "reason": "Monitoring does not actively restrict the system.",
            "execution_status": "NOT_EXECUTED"
        }

    if confidence_score < 40:
        return {
            "decision": "REJECT",
            "proposed_response": proposed_response,
            "reason": "Confidence is too low to recommend active containment.",
            "execution_status": "NOT_EXECUTED"
        }

    if proposed_response == "ISOLATE_DEVICE":
        return {
            "decision": "HUMAN_APPROVAL",
            "proposed_response": proposed_response,
            "reason": "Device isolation may significantly disrupt operations.",
            "execution_status": "NOT_EXECUTED"
        }

    if asset_criticality >= 4:
        return {
            "decision": "HUMAN_APPROVAL",
            "proposed_response": proposed_response,
            "reason": "The affected asset has high business criticality.",
            "execution_status": "NOT_EXECUTED"
        }

    if confidence_score >= 70:
        return {
            "decision": "AUTO_RECOMMEND",
            "proposed_response": proposed_response,
            "reason": "Confidence is high and the proposed action has limited impact.",
            "execution_status": "NOT_EXECUTED"
        }

    return {
        "decision": "HUMAN_APPROVAL",
        "proposed_response": proposed_response,
        "reason": "Moderate confidence requires human review.",
        "execution_status": "NOT_EXECUTED"
    }
