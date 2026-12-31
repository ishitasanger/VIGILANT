from http.server import BaseHTTPRequestHandler, HTTPServer
from datetime import datetime, timezone
import json
from pathlib import Path
from urllib.parse import urlparse, parse_qs

REPORT_DIR = Path(__file__).resolve().parents[1] / "reports"
REPORT_DIR.mkdir(exist_ok=True)

LOG_FILE = REPORT_DIR / "target_events.jsonl"


class LabHandler(BaseHTTPRequestHandler):

    def record_event(self, event_type, details):
        event = {
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "event_type": event_type,
            "source_ip": self.client_address[0],
            "path": self.path,
            "details": details
        }

        with LOG_FILE.open("a", encoding="utf-8") as file:
            file.write(json.dumps(event) + "\n")

        print(f"[LAB EVENT] {event_type} | {self.path}")

    def do_GET(self):
        parsed = urlparse(self.path)
        params = parse_qs(parsed.query)

        if parsed.path == "/":
            self.record_event("NORMAL_REQUEST", "Homepage accessed")
            response = "VIGILANT Local Security Testing Lab"

        elif parsed.path == "/search":
            query = params.get("q", [""])[0]

            self.record_event("SEARCH_REQUEST", query)
            response = "Search request recorded"

        else:
            self.record_event("HTTP_REQUEST", parsed.path)
            response = "Request recorded"

        self.send_response(200)
        self.send_header("Content-Type", "text/plain")
        self.end_headers()
        self.wfile.write(response.encode())

    def do_POST(self):
        length = int(self.headers.get("Content-Length", 0))
        body = self.rfile.read(length).decode("utf-8", errors="replace")

        if self.path == "/login":
            self.record_event("LOGIN_ATTEMPT", body)
            response = "Login attempt recorded"

        else:
            self.record_event("POST_REQUEST", body)
            response = "POST request recorded"

        self.send_response(200)
        self.send_header("Content-Type", "text/plain")
        self.end_headers()
        self.wfile.write(response.encode())


if __name__ == "__main__":
    server = HTTPServer(("127.0.0.1", 9000), LabHandler)

    print("VIGILANT Local Lab running at http://127.0.0.1:9000")

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nLab server stopped.")
        server.server_close()