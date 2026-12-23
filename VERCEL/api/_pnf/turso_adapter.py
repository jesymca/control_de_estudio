"""
Adaptador compatible con sqlite3.Connection / sqlite3.Row para Turso (libSQL)
mediante su HTTP Pipeline API v2 (/v2/pipeline), usando exclusivamente stdlib de Python.
Permite que engine.py funcione 100% en Vercel Serverless contra Turso sin SQLite local.
"""

import json
import os
import urllib.error
import urllib.request
from typing import Any, Iterable, List, Optional, Sequence


class TursoRow:
    """Objeto fila compatible con sqlite3.Row (acceso por índice y por nombre de columna)."""

    def __init__(self, columns: List[str], values: List[Any]):
        self._columns = columns
        self._values = values
        self._map = {col: val for col, val in zip(columns, values)}

    def __getitem__(self, key):
        if isinstance(key, int):
            return self._values[key]
        return self._map[key]

    def __contains__(self, key) -> bool:
        return key in self._map

    def __len__(self) -> int:
        return len(self._values)

    def __iter__(self):
        return iter(self._values)

    def keys(self) -> List[str]:
        return list(self._columns)

    def get(self, key: str, default=None):
        return self._map.get(key, default)


def _encode_arg(val: Any) -> dict:
    if val is None:
        return {"type": "null"}
    if isinstance(val, bool):
        return {"type": "integer", "value": "1" if val else "0"}
    if isinstance(val, int):
        return {"type": "integer", "value": str(val)}
    if isinstance(val, float):
        return {"type": "float", "value": val}
    if isinstance(val, bytes):
        import base64
        return {"type": "blob", "base64": base64.b64encode(val).decode("ascii")}
    return {"type": "text", "value": str(val)}


def _decode_cell(cell: dict) -> Any:
    ctype = cell.get("type")
    if ctype == "null":
        return None
    if ctype == "integer":
        return int(cell["value"])
    if ctype == "float":
        return float(cell["value"])
    if ctype == "blob":
        import base64
        return base64.b64decode(cell.get("base64", ""))
    return cell.get("value")


class TursoCursor:
    def __init__(self, columns: List[str], rows: List[TursoRow], rowcount: int = 0):
        self._columns = columns
        self._rows = rows
        self._pos = 0
        self.rowcount = rowcount

    def fetchone(self) -> Optional[TursoRow]:
        if self._pos >= len(self._rows):
            return None
        row = self._rows[self._pos]
        self._pos += 1
        return row

    def fetchall(self) -> List[TursoRow]:
        rem = self._rows[self._pos :]
        self._pos = len(self._rows)
        return rem

    def __iter__(self):
        return iter(self.fetchall())


class TursoConnection:
    def __init__(self, url: str, auth_token: str = ""):
        http_url = url.strip()
        if http_url.startswith("libsql://"):
            http_url = "https://" + http_url[len("libsql://") :]
        self._endpoint = http_url.rstrip("/") + "/v2/pipeline"
        self._token = auth_token.strip()
        self.row_factory = None

    def _pipeline(self, requests_payload: List[dict]) -> List[dict]:
        body = json.dumps({"requests": requests_payload + [{"type": "close"}]}).encode("utf-8")
        headers = {"Content-Type": "application/json"}
        if self._token:
            headers["Authorization"] = f"Bearer {self._token}"
        req = urllib.request.Request(self._endpoint, data=body, headers=headers, method="POST")
        try:
            with urllib.request.urlopen(req, timeout=30) as resp:
                data = json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as exc:
            detail = exc.read().decode("utf-8", errors="replace")
            raise RuntimeError(f"Turso HTTP {exc.code}: {detail}") from exc

        results = data.get("results", [])
        for r in results:
            if r.get("type") == "error":
                err = r.get("error", {})
                raise RuntimeError(f"Turso SQL error: {err.get('message', str(err))}")
        return results

    def execute(self, sql: str, params: Sequence[Any] = ()) -> TursoCursor:
        stmt: dict = {"sql": sql}
        if params:
            stmt["args"] = [_encode_arg(p) for p in params]
        results = self._pipeline([{"type": "execute", "stmt": stmt}])
        res = results[0]["response"]["result"]
        cols = [c["name"] for c in res.get("cols", [])]
        raw_rows = res.get("rows", [])
        rows = [TursoRow(cols, [_decode_cell(cell) for cell in r]) for r in raw_rows]
        affected = int(res.get("affected_row_count", 0))
        return TursoCursor(cols, rows, rowcount=affected)

    def executemany(self, sql: str, seq_of_params: Iterable[Sequence[Any]]) -> TursoCursor:
        reqs = []
        for params in seq_of_params:
            reqs.append({"type": "execute", "stmt": {"sql": sql, "args": [_encode_arg(p) for p in params]}})
        if not reqs:
            return TursoCursor([], [], 0)
        self._pipeline(reqs)
        return TursoCursor([], [], len(reqs))

    def executescript(self, script: str) -> None:
        stmts = [s.strip() for s in script.split(";") if s.strip()]
        if not stmts:
            return
        self._pipeline([{"type": "execute", "stmt": {"sql": s}} for s in stmts])

    def cursor(self) -> "TursoConnection":
        return self

    def commit(self) -> None:
        pass

    def close(self) -> None:
        pass


def get_turso_conn() -> Optional[TursoConnection]:
    url = os.environ.get("TURSO_DATABASE_URL", "").strip()
    token = os.environ.get("TURSO_AUTH_TOKEN", "").strip()
    if not url or url.startswith("file:"):
        return None
    return TursoConnection(url, token)
