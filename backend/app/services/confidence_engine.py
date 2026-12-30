
def calculate_confidence(alert):
    """
    Evaluate the evidence supporting a security alert.
    Returns a confidence score from 0 to 100.
    """

    # Read alert information
    failed_attempts = alert.get("failed_attempts", 0)
    window_seconds = alert.get("window_seconds", 0)
    unique_accounts = alert.get("unique_accounts_targeted", 0)

    source_ip_flagged = alert.get("source_ip_flagged", False)
    corroborating_detection = alert.get(
        "corroborating_detection", False
    )

    # Validate numeric inputs
    if not isinstance(failed_attempts, int) or isinstance(failed_attempts, bool):
        raise ValueError("failed_attempts must be an integer")

    if not isinstance(window_seconds, (int, float)) or isinstance(window_seconds, bool):
        raise ValueError("window_seconds must be a number")

    if not isinstance(unique_accounts, int) or isinstance(unique_accounts, bool):
        raise ValueError("unique_accounts_targeted must be an integer")

    if failed_attempts < 0 or window_seconds < 0 or unique_accounts < 0:
        raise ValueError("Alert values cannot be negative")

    if not isinstance(source_ip_flagged, bool):
        raise ValueError("source_ip_flagged must be True or False")

    if not isinstance(corroborating_detection, bool):
        raise ValueError("corroborating_detection must be True or False")

    # Start with zero points
    score = 0
    reasons = []

    # Rule 1: Failed login attempts
    if failed_attempts >= 10:
        score += 30
        reasons.append("10 or more failed login attempts")

    elif failed_attempts >= 5:
        score += 15
        reasons.append("5 or more failed login attempts")

    # Rule 2: Attempts happened within 2 minutes
    if failed_attempts >= 5 and 0 < window_seconds <= 120:
        score += 20
        reasons.append("Repeated attempts within 2 minutes")

    # Rule 3: Multiple accounts targeted
    if unique_accounts >= 3:
        score += 15
        reasons.append("Multiple accounts targeted")

    # Rule 4: Suspicious source IP
    if source_ip_flagged:
        score += 20
        reasons.append("Source IP is flagged as suspicious")

    # Rule 5: Another detector confirms the alert
    if corroborating_detection:
        score += 15
        reasons.append("Another security detection supports this alert")

    # Keep score within 0–100
    score = min(score, 100)

    # Classify confidence
    if score >= 70:
        confidence_level = "HIGH"
    elif score >= 40:
        confidence_level = "MEDIUM"
    else:
        confidence_level = "LOW"

    return {
        "confidence_score": score,
        "confidence_level": confidence_level,
        "reasons": reasons
    }