
def calculate_business_risk(asset):
    """
    Calculate business risk based on asset importance
    and potential organisational impact.

    Returns a score between 0 and 100.
    """

    # Read asset information
    asset_criticality = asset.get("asset_criticality", 1)
    data_sensitivity = asset.get("data_sensitivity", 1)
    user_impact = asset.get("user_impact", 1)
    operational_impact = asset.get("operational_impact", 1)


    # Validate business impact scores
    factors = {
        "asset_criticality": asset_criticality,
        "data_sensitivity": data_sensitivity,
        "user_impact": user_impact,
        "operational_impact": operational_impact
    }

    for factor_name, value in factors.items():

        if not isinstance(value, int) or isinstance(value, bool):
            raise ValueError(f"{factor_name} must be an integer")

        if value < 1 or value > 5:
            raise ValueError(f"{factor_name} must be between 1 and 5")


    # Calculate weighted business risk score
    score = (
        (asset_criticality / 5) * 30 +
        (data_sensitivity / 5) * 25 +
        (user_impact / 5) * 20 +
        (operational_impact / 5) * 25
    )

    score = round(score)

    # Classify business risk
    if score >= 80:
        risk_level = "CRITICAL"
    elif score >= 60:
        risk_level = "HIGH"
    elif score >= 40:
        risk_level = "MEDIUM"
    else:
        risk_level = "LOW"

    return {
        "business_risk_score": score,
        "business_risk_level": risk_level
    }
