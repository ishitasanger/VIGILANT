
import pytest

from backend.app.services.response_approval_engine import (
    evaluate_response_approval
)


def test_high_confidence_low_impact_response():
    threat = {
        "confidence_score": 85,
        "business_risk_score": 50,
        "asset_criticality": 2
    }

    result = evaluate_response_approval(threat, "BLOCK_IP")

    assert result["decision"] == "AUTO_RECOMMEND"
    assert result["execution_status"] == "NOT_EXECUTED"


def test_low_confidence_response_rejected():
    threat = {
        "confidence_score": 25,
        "business_risk_score": 80,
        "asset_criticality": 3
    }

    result = evaluate_response_approval(threat, "BLOCK_IP")

    assert result["decision"] == "REJECT"


def test_device_isolation_requires_approval():
    threat = {
        "confidence_score": 95,
        "business_risk_score": 90,
        "asset_criticality": 3
    }

    result = evaluate_response_approval(threat, "ISOLATE_DEVICE")

    assert result["decision"] == "HUMAN_APPROVAL"


def test_critical_asset_requires_approval():
    threat = {
        "confidence_score": 90,
        "business_risk_score": 95,
        "asset_criticality": 5
    }

    result = evaluate_response_approval(threat, "BLOCK_IP")

    assert result["decision"] == "HUMAN_APPROVAL"


def test_monitor_is_recommended():
    threat = {
        "confidence_score": 20,
        "business_risk_score": 30,
        "asset_criticality": 1
    }

    result = evaluate_response_approval(threat, "MONITOR")

    assert result["decision"] == "AUTO_RECOMMEND"


def test_invalid_response_rejected():
    threat = {
        "confidence_score": 80,
        "business_risk_score": 60,
        "asset_criticality": 2
    }

    with pytest.raises(ValueError):
        evaluate_response_approval(threat, "DELETE_SERVER")


def test_invalid_confidence_rejected():
    threat = {
        "confidence_score": 120,
        "business_risk_score": 60,
        "asset_criticality": 2
    }

    with pytest.raises(ValueError):
        evaluate_response_approval(threat, "BLOCK_IP")
