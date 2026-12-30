
import pytest

from backend.app.services.containment_verification_engine import (
    verify_containment
)


def test_successful_block_ip_verification():
    report = {
        "action": "BLOCK_IP",
        "execution_status": "EXECUTED",
        "evidence_available": True,
        "expected_result": "BLOCKED",
        "observed_result": "BLOCKED"
    }

    result = verify_containment(report)

    assert result["verification_status"] == "VERIFIED"


def test_failed_execution():
    report = {
        "action": "BLOCK_IP",
        "execution_status": "FAILED",
        "evidence_available": True,
        "expected_result": "BLOCKED",
        "observed_result": "NOT_BLOCKED"
    }

    result = verify_containment(report)

    assert result["verification_status"] == "FAILED"


def test_missing_evidence():
    report = {
        "action": "ISOLATE_DEVICE",
        "execution_status": "EXECUTED",
        "evidence_available": False,
        "expected_result": "ISOLATED",
        "observed_result": "ISOLATED"
    }

    result = verify_containment(report)

    assert result["verification_status"] == "UNVERIFIED"


def test_pending_execution():
    report = {
        "action": "RESTRICT_ACCESS",
        "execution_status": "PENDING",
        "evidence_available": False,
        "expected_result": "RESTRICTED",
        "observed_result": "UNKNOWN"
    }

    result = verify_containment(report)

    assert result["verification_status"] == "PENDING"


def test_mismatched_observed_result():
    report = {
        "action": "BLOCK_IP",
        "execution_status": "EXECUTED",
        "evidence_available": True,
        "expected_result": "BLOCKED",
        "observed_result": "NOT_BLOCKED"
    }

    result = verify_containment(report)

    assert result["verification_status"] == "FAILED"


def test_unknown_observed_result():
    report = {
        "action": "ISOLATE_DEVICE",
        "execution_status": "EXECUTED",
        "evidence_available": True,
        "expected_result": "ISOLATED",
        "observed_result": "UNKNOWN"
    }

    result = verify_containment(report)

    assert result["verification_status"] == "UNVERIFIED"


def test_invalid_action():
    report = {
        "action": "DELETE_SERVER",
        "execution_status": "EXECUTED",
        "evidence_available": True,
        "expected_result": "BLOCKED",
        "observed_result": "BLOCKED"
    }

    with pytest.raises(ValueError):
        verify_containment(report)


def test_invalid_execution_status():
    report = {
        "action": "BLOCK_IP",
        "execution_status": "UNKNOWN",
        "evidence_available": True,
        "expected_result": "BLOCKED",
        "observed_result": "BLOCKED"
    }

    with pytest.raises(ValueError):
        verify_containment(report)
