
import pytest

from backend.app.services.counterfactual_engine import (
    analyze_counterfactuals
)


def test_counterfactual_comparison():
    threat = {
        "confidence_score": 90,
        "business_risk_score": 70,
        "asset_criticality": 5
    }

    result = analyze_counterfactuals(
        threat,
        "BLOCK_IP"
    )

    assert result["baseline_response"] == "BLOCK_IP"
    assert len(result["counterfactuals"]) == 3
    assert result["execution_status"] == "NOT_EXECUTED"
    assert result["best_estimated_alternative"] is not None


def test_best_alternative_is_highest_scoring():
    threat = {
        "confidence_score": 100,
        "business_risk_score": 10,
        "asset_criticality": 5
    }

    result = analyze_counterfactuals(
        threat,
        "MONITOR"
    )

    scores = [
        item["estimated_net_outcome"]
        for item in result["counterfactuals"]
    ]

    assert scores == sorted(scores, reverse=True)
    assert result["best_estimated_alternative"] == (
        result["counterfactuals"][0]["response"]
    )


def test_invalid_confidence():
    threat = {
        "confidence_score": 120,
        "business_risk_score": 50,
        "asset_criticality": 3
    }

    with pytest.raises(ValueError):
        analyze_counterfactuals(threat, "BLOCK_IP")


def test_invalid_baseline_response():
    threat = {
        "confidence_score": 80,
        "business_risk_score": 60,
        "asset_criticality": 4
    }

    with pytest.raises(ValueError):
        analyze_counterfactuals(threat, "DELETE_NETWORK")
