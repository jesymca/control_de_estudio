"""
Vercel Python Serverless Function para el módulo de Certificaciones y Grados PNF.
- Valida la cookie 'uptpc_session' firmada con HMAC SHA-256 (AUTH_SECRET) igual que Next.js.
- Conecta con Turso a través de _pnf/turso_adapter.py (cero SQLite local).
- Expone todas las rutas /api/pnf/* delegando en _pnf/app.py (PNFHandler).
"""

import base64
import hashlib
import hmac
import json
import os
import sys
import time
from http.cookies import SimpleCookie
from urllib.parse import urlparse

PNF_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "_pnf")
if PNF_DIR not in sys.path:
    sys.path.insert(0, PNF_DIR)

from app import PNFHandler  # noqa: E402


def _verify_session_cookie(cookie_header: str) -> dict | None:
    if not cookie_header:
        return None
    secret = os.environ.get("AUTH_SECRET", "")
    if not secret:
        return None

    cookies = SimpleCookie()
    cookies.load(cookie_header)
    if "uptpc_session" not in cookies:
        return None
    token = cookies["uptpc_session"].value
    if "." not in token:
        return None

    b64_payload, signature = token.split(".", 1)
    expected = base64.urlsafe_b64encode(
        hmac.new(secret.encode("utf-8"), b64_payload.encode("utf-8"), hashlib.sha256).digest()
    ).decode("ascii").rstrip("=")

    if not hmac.compare_digest(signature, expected):
        return None

    try:
        padded = b64_payload + "=" * (-len(b64_payload) % 4)
        data = json.loads(base64.urlsafe_b64decode(padded).decode("utf-8"))
        if data.get("exp") and time.time() * 1000 > float(data["exp"]):
            return None
        return data
    except Exception:
        return None


def _is_authorized(session: dict | None) -> bool:
    if not session:
        return False
    roles = session.get("roles") or {}
    return bool(roles.get("isAdmin") or roles.get("isSuperUser"))


class handler(PNFHandler):
    def _normalize_path(self) -> None:
        parsed = urlparse(self.path)
        p = parsed.path
        if p.startswith("/api/pnf/"):
            p = "/" + p[len("/api/pnf/") :].lstrip("/")
            if not p.startswith("/api/") and p != "/":
                p = "/api" + p
        elif p == "/api/pnf":
            p = "/api/metadata"
        self.path = p + (("?" + parsed.query) if parsed.query else "")

    def _check_auth(self) -> bool:
        session = _verify_session_cookie(self.headers.get("Cookie", ""))
        if not _is_authorized(session):
            self._send_json({"error": "No autorizado. Se requiere sesión admin o super_user."}, status=401)
            return False
        return True

    def do_GET(self) -> None:
        if not self._check_auth():
            return
        self._normalize_path()
        super().do_GET()

    def do_POST(self) -> None:
        if not self._check_auth():
            return
        self._normalize_path()
        if self.path.startswith("/api/sync"):
            # En Vercel + Turso las vistas leen en tiempo real; no se requiere sync de SQLite local
            self._send_json({"ok": True, "source_db": "turso-live", "elapsed_s": 0.0, "message": "Turso opera en tiempo real"})
            return
        super().do_POST()
