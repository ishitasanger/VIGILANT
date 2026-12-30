import pytest

from backend.app.services.risk_engine import calculate_business_risk


def test_critical_asset_risk():
    asset = {
        "asset_criticality": 5,
        "data_sensitivity": 5,
        "user_impact": 4,
        "operational_impact": 5
    }

    result = calculate_business_risk(asset)

    assert result["business_risk_score"] == 96
    assert result["business_risk_level"] == "CRITICAL"


def test_low_business_risk():
    asset = {
        "asset_criticality": 1,
        "data_sensitivity": 1,
        "user_impact": 1,
        "operational_impact": 1
    }

    result = calculate_business_risk(asset)

    assert result["business_risk_score"] == 20
    assert result["business_risk_level"] == "LOW"


def test_invalid_asset_factor():
    asset = {
        "asset_criticality": 6,
        "data_sensitivity": 5,
        "user_impact": 4,
        "operational_impact": 5
    }

    with pytest.raises(ValueError):
        calculate_business_risk(asset)