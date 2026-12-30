from backend.app.services.security_assessment import assess_security_event


def test_combined_security_assessment():

    alert = {
        "failed_attempts": 15,
        "window_seconds": 60,
        "unique_accounts_targeted": 3,
        "source_ip_flagged": True,
        "corroborating_detection": False
    }

    asset = {
        "asset_criticality": 5,
        "data_sensitivity": 5,
        "user_impact": 4,
        "operational_impact": 5
    }

    result = assess_security_event(alert, asset)

    assert result["confidence"]["confidence_score"] == 85
    assert result["confidence"]["confidence_level"] == "HIGH"

    assert result["business_risk"]["business_risk_score"] == 96
    assert result["business_risk"]["business_risk_level"] == "CRITICAL"