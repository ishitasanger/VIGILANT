
import requests

URL = "http://127.0.0.1:8000/api/lab/port-scan"

response = requests.post(URL, timeout=60)
print("PORT SCAN LAB TEST")
print(response.status_code)
print(response.json())
