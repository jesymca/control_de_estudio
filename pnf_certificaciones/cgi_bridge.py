"""
Bridge CLI/CGI sin sockets para ejecutar PNFHandler de app.py directamente desde PHP
sin requerir un demonio ni puerto TCP abierto.
Lee una petición JSON desde stdin (method, path, content_type, body_b64) y
escribe en stdout una línea JSON con status/headers seguida de "\n" y el body binario.
"""

import base64
import io
import json
import os
import sys

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
if BASE_DIR not in sys.path:
    sys.path.insert(0, BASE_DIR)

from app import PNFHandler


class _BridgeHandler(PNFHandler):
    def __init__(self, method: str, path: str, content_type: str, body_bytes: bytes):
        self.command = method
        self.path = path
        self.request_version = "HTTP/1.1"
        self.headers = {
            "Content-Length": str(len(body_bytes)),
            "Content-Type": content_type,
        }
        self.rfile = io.BytesIO(body_bytes)
        self.wfile = io.BytesIO()
        self._status = 200
        self._resp_headers = {}

    def send_response(self, code: int, message=None) -> None:
        self._status = int(code)

    def send_header(self, keyword: str, value: str) -> None:
        self._resp_headers[keyword] = value

    def end_headers(self) -> None:
        pass

    def log_message(self, format: str, *args) -> None:
        pass


def main() -> None:
    raw_req = sys.stdin.buffer.read().decode("utf-8")
    req = json.loads(raw_req)
    method = req.get("method", "GET").upper()
    path = req.get("path", "/")
    content_type = req.get("content_type", "application/json")
    body_b64 = req.get("body_b64", "")
    body_bytes = base64.b64decode(body_b64) if body_b64 else b""

    handler = _BridgeHandler(method, path, content_type, body_bytes)
    if method == "POST":
        handler.do_POST()
    else:
        handler.do_GET()

    meta = json.dumps(
        {"status": handler._status, "headers": handler._resp_headers},
        ensure_ascii=False,
    ).encode("utf-8")
    sys.stdout.buffer.write(meta + b"\n" + handler.wfile.getvalue())


if __name__ == "__main__":
    main()
