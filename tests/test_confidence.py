
from backend.app.services.confidence_engine import calculate_confidence


def test_high_confidence():
    alert = {
        "failed_attempts": 15,
        "window_seconds": 120,
        "unique_accounts_targeted": 3,
        "source_ip_flagged": False,
        "corroborating_detection": True
    }

    result = calculate_confidence(alert)

    assert result["confidence_score"] == 80
    assert result["confidence_level"] == "HIGH"


def test_low_confidence():
    alert = {
        "failed_attempts": 2,
        "window_seconds": 300,
        "unique_accounts_targeted": 1,
        "source_ip_flagged": False,
        "corroborating_detection": False
    }

    result = calculate_confidence(alert)

    assert result["confidence_score"] == 0
    assert result["confidence_level"] == "LOW"


def test_invalid_input():
    alert = {
        "failed_attempts": "fifteen",
        "window_seconds": 120,
        "unique_accounts_targeted": 3,
        "source_ip_flagged": False,
        "corroborating_detection": True
    }

    try:
        calculate_confidence(alert)
        assert False, "Expected ValueError"
    except ValueError:
        assert True
