
import requests

URL = "http://127.0.0.1:8000/api/lab/normal-traffic"

response = requests.post(URL, timeout=60)
print("NORMAL TRAFFIC LAB TEST")
print(response.status_code)
print(response.json())
