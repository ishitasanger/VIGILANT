
import pytest

from backend.app.services.reversibility_engine import (
    evaluate_reversibility
)


def test_monitor_has_high_reversibility():
    result = evaluate_reversibility("MONITOR")

    assert result["reversibility_score"] == 100
    assert result["reversibility_level"] == "HIGH"


def test_block_ip_has_high_reversibility():
    result = evaluate_reversibility("BLOCK_IP")

    assert result["reversibility_score"] == 94
    assert result["reversibility_level"] == "HIGH"


def test_isolate_device_has_medium_reversibility():
    result = evaluate_reversibility("ISOLATE_DEVICE")

    assert result["reversibility_score"] == 68
    assert result["reversibility_level"] == "MEDIUM"


def test_unknown_response():
    with pytest.raises(ValueError):
        evaluate_reversibility("DELETE_NETWORK")


def test_invalid_input_type():
    with pytest.raises(ValueError):
        evaluate_reversibility(123)
