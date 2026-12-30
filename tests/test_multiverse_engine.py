
import pytest

from backend.app.services.multiverse_engine import evaluate_responses


def test_high_confidence_high_risk_threat():
    threat = {
        "confidence_score": 85,
        "business_risk_score": 96,
        "asset_criticality": 5
    }

    result = evaluate_responses(threat)

    assert result["recommended_response"] in [
        "MONITOR",
        "BLOCK_IP",
        "RESTRICT_ACCESS",
        "ISOLATE_DEVICE"
    ]

    assert result["response_score"] > 0
    assert len(result["alternatives"]) == 3
    assert result["execution_status"] == "NOT_EXECUTED"


def test_low_confidence_threat():
    threat = {
        "confidence_score": 10,
        "business_risk_score": 20,
        "asset_criticality": 1
    }

    result = evaluate_responses(threat)

    assert result["recommended_response"] == "MONITOR"


def test_invalid_confidence():
    threat = {
        "confidence_score": 120,
        "business_risk_score": 50,
        "asset_criticality": 3
    }

    with pytest.raises(ValueError):
        evaluate_responses(threat)


def test_invalid_asset_criticality():
    threat = {
        "confidence_score": 80,
        "business_risk_score": 70,
        "asset_criticality": 6
    }

    with pytest.raises(ValueError):
        evaluate_responses(threat)
