
def analyze_counterfactuals(threat, baseline_response):
    """
    Compare alternative security responses against a baseline response.

    Uses transparent project-defined heuristics.
    This is a simulation only; it does not predict real-world outcomes
    or execute security actions.
    """

    confidence = threat.get("confidence_score", 0)
    business_risk = threat.get("business_risk_score", 0)
    asset_criticality = threat.get("asset_criticality", 1)

    # Validate scores
    for name, value in {
        "confidence_score": confidence,
        "business_risk_score": business_risk
    }.items():
        if (
            not isinstance(value, (int, float))
            or isinstance(value, bool)
            or not 0 <= value <= 100
        ):
            raise ValueError(
                f"{name} must be a number between 0 and 100"
            )

    if (
        not isinstance(asset_criticality, int)
        or isinstance(asset_criticality, bool)
        or not 1 <= asset_criticality <= 5
    ):
        raise ValueError(
            "asset_criticality must be an integer between 1 and 5"
        )

    responses = {
        "MONITOR": {
            "security_effectiveness": 30,
            "business_disruption": 5
        },
        "BLOCK_IP": {
            "security_effectiveness": 75,
            "business_disruption": 20
        },
        "RESTRICT_ACCESS": {
            "security_effectiveness": 80,
            "business_disruption": 40
        },
        "ISOLATE_DEVICE": {
            "security_effectiveness": 95,
            "business_disruption": 80
        }
    }

    if baseline_response not in responses:
        raise ValueError("Unknown baseline response")

    def estimate_outcome(action, details):
        security_benefit = (
            details["security_effectiveness"] * confidence / 100
        )

        business_cost = (
            details["business_disruption"] * business_risk / 100
        )

        if asset_criticality >= 4:
            security_benefit *= 1.10

        return {
            "estimated_security_benefit": round(
                security_benefit, 2
            ),
            "estimated_business_cost": round(
                business_cost, 2
            ),
            "estimated_net_outcome": round(
                security_benefit - business_cost, 2
            )
        }

    baseline = estimate_outcome(
        baseline_response,
        responses[baseline_response]
    )

    comparisons = []

    for action, details in responses.items():
        if action == baseline_response:
            continue

        outcome = estimate_outcome(action, details)

        comparisons.append({
            "response": action,
            **outcome,
            "difference_from_baseline": round(
                outcome["estimated_net_outcome"]
                - baseline["estimated_net_outcome"],
                2
            )
        })

    comparisons.sort(
        key=lambda item: item["estimated_net_outcome"],
        reverse=True
    )

    return {
        "baseline_response": baseline_response,
        "baseline_outcome": baseline,
        "counterfactuals": comparisons,
        "best_estimated_alternative": (
            comparisons[0]["response"]
            if comparisons else None
        ),
        "execution_status": "NOT_EXECUTED"
    }
