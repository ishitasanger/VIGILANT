
def evaluate_reversibility(response):
    """
    Evaluate how easily a security response can be reversed.

    Returns a reversibility score between 0 and 100.
    This is a project-defined heuristic, not an actual recovery guarantee.
    """

    response_details = {
        "MONITOR": {
            "recovery_effort": 0,
            "permanent_impact": 0,
            "manual_intervention": 0
        },
        "BLOCK_IP": {
            "recovery_effort": 10,
            "permanent_impact": 0,
            "manual_intervention": 10
        },
        "RESTRICT_ACCESS": {
            "recovery_effort": 25,
            "permanent_impact": 5,
            "manual_intervention": 20
        },
        "ISOLATE_DEVICE": {
            "recovery_effort": 50,
            "permanent_impact": 10,
            "manual_intervention": 40
        }
    }

    if not isinstance(response, str):
        raise ValueError("Response must be a string")

    if response not in response_details:
        raise ValueError("Unknown security response")

    details = response_details[response]

    score = (
        100
        - details["recovery_effort"] * 0.4
        - details["permanent_impact"] * 0.4
        - details["manual_intervention"] * 0.2
    )

    score = round(max(0, min(score, 100)), 2)

    if score >= 80:
        reversibility_level = "HIGH"
    elif score >= 50:
        reversibility_level = "MEDIUM"
    else:
        reversibility_level = "LOW"

    return {
        "response": response,
        "reversibility_score": score,
        "reversibility_level": reversibility_level,
        "recovery_effort": details["recovery_effort"],
        "permanent_impact": details["permanent_impact"],
        "manual_intervention": details["manual_intervention"]
    }
