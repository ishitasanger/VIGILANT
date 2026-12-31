
import requests

URL = "http://127.0.0.1:8000/api/lab/brute-force"

response = requests.post(URL, timeout=60)
print("BRUTE FORCE LAB TEST")
print(response.status_code)
print(response.json())
