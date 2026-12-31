
def evaluate_responses(threat):
    """
    Compare possible security responses and recommend
    the most suitable response.

    This engine only evaluates and recommends actions.
    It does not execute containment.
    """

    confidence = threat.get("confidence_score", 0)
    business_risk = threat.get("business_risk_score", 0)
    asset_criticality = threat.get("asset_criticality", 1)

    # Validate input
    for name, value in {
        "confidence_score": confidence,
        "business_risk_score": business_risk
    }.items():
        if not isinstance(value, (int, float)) or isinstance(value, bool):
            raise ValueError(f"{name} must be a number")
        if not 0 <= value <= 100:
            raise ValueError(f"{name} must be between 0 and 100")

    if (
        not isinstance(asset_criticality, int)
        or isinstance(asset_criticality, bool)
        or not 1 <= asset_criticality <= 5
    ):
        raise ValueError("asset_criticality must be an integer between 1 and 5")
    # Avoid aggressive responses when threat confidence is low
    if confidence < 40:
        return {
            "recommended_response": "MONITOR",
            "response_score": 0,
            "alternatives": [],
            "reason": "Threat confidence is too low for active containment.",
            "execution_status": "NOT_EXECUTED"
        }
    # Define possible responses
    responses = {
        "MONITOR": {
            "security_effectiveness": 30,
            "business_disruption": 5,
            "reversibility": 100
        },
        "BLOCK_IP": {
            "security_effectiveness": 75,
            "business_disruption": 20,
            "reversibility": 90
        },
        "RESTRICT_ACCESS": {
            "security_effectiveness": 80,
            "business_disruption": 40,
            "reversibility": 80
        },
        "ISOLATE_DEVICE": {
            "security_effectiveness": 95,
            "business_disruption": 80,
            "reversibility": 60
        }
    }

    evaluated_responses = []

    for action, details in responses.items():

        security_benefit = (
            details["security_effectiveness"] * confidence / 100
        )

        business_penalty = (
            details["business_disruption"] * business_risk / 100
        )

        reversibility_benefit = details["reversibility"] * 0.10

        score = (
            security_benefit * 0.60
            + reversibility_benefit
            - business_penalty * 0.30
        )

        # High criticality increases the importance
        # of protecting the asset.
        if asset_criticality >= 4:
            score += details["security_effectiveness"] * 0.05

        evaluated_responses.append({
            "action": action,
            "score": round(score, 2),
            "security_effectiveness": details["security_effectiveness"],
            "business_disruption": details["business_disruption"],
            "reversibility": details["reversibility"]
        })

    # Highest-scoring response first
    evaluated_responses.sort(
        key=lambda item: item["score"],
        reverse=True
    )

    best_response = evaluated_responses[0]

    return {
        "recommended_response": best_response["action"],
        "response_score": best_response["score"],
        "alternatives": evaluated_responses[1:],
        "recommended_details": best_response,
        "reason": (
            f"{best_response['action']} received the highest "
            "overall evaluation score."
        ),
        "execution_status": "NOT_EXECUTED"
    }
