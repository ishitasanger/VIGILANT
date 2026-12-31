
import requests
import time

LAB_URL = "http://127.0.0.1:9000"
BACKEND_URL = "http://127.0.0.1:8000/api/events"

def submit_event(event_type, attempt):
    payload = {
        "event_type": event_type,
        "source_ip": "127.0.0.1",
        "destination_ip": "127.0.0.1",
        "destination_port": 9000,
        "details": {
            "username": "test",
            "result": "failed",
            "attempt": attempt,
            "source": "VIGILANT_LOCAL_LAB"
        }
    }

    response = requests.post(BACKEND_URL, json=payload)
    print("Backend:", response.status_code, response.text)


def failed_login_test():
    for attempt in range(1, 6):
        response = requests.post(
            f"{LAB_URL}/login",
            data={
                "username": "test",
                "password": "incorrect"
            }
        )

        print(f"Lab login attempt {attempt}: {response.status_code}")

        submit_event("LOGIN_FAILURE", attempt)
        time.sleep(0.5)


if __name__ == "__main__":
    print("Starting VIGILANT failed-login integration test...")
    failed_login_test()
    print("Test completed.")
