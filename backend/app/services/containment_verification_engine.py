
def verify_containment(action_report):
    """
    Verify a reported containment action using supplied evidence.

    This function does not execute containment.
    """

    action = action_report.get("action")
    execution_status = action_report.get("execution_status")
    evidence_available = action_report.get("evidence_available")
    expected_result = action_report.get("expected_result")
    observed_result = action_report.get("observed_result")

    allowed_actions = {
        "BLOCK_IP",
        "RESTRICT_ACCESS",
        "ISOLATE_DEVICE"
    }

    if action not in allowed_actions:
        raise ValueError("Invalid containment action")

    if execution_status not in {"EXECUTED", "FAILED", "PENDING"}:
        raise ValueError("Invalid execution_status")

    if not isinstance(evidence_available, bool):
        raise ValueError("evidence_available must be True or False")

    if expected_result not in {"BLOCKED", "RESTRICTED", "ISOLATED"}:
        raise ValueError("Invalid expected_result")

    if observed_result not in {
        "BLOCKED",
        "RESTRICTED",
        "ISOLATED",
        "NOT_BLOCKED",
        "NOT_RESTRICTED",
        "NOT_ISOLATED",
        "UNKNOWN"
    }:
        raise ValueError("Invalid observed_result")

    if execution_status == "PENDING":
        status = "PENDING"
        reason = "Containment action has not finished."

    elif execution_status == "FAILED":
        status = "FAILED"
        reason = "The enforcement mechanism reported failure."

    elif not evidence_available or observed_result == "UNKNOWN":
        status = "UNVERIFIED"
        reason = "Insufficient evidence to verify containment."

    elif observed_result == expected_result:
        status = "VERIFIED"
        reason = "Observed result matches the expected result."

    else:
        status = "FAILED"
        reason = "Observed result does not match the expected result."

    return {
        "action": action,
        "verification_status": status,
        "expected_result": expected_result,
        "observed_result": observed_result,
        "reason": reason
    }
