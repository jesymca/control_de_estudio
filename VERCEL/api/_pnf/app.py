"""
Lightweight multi-threaded web server for UPTPC PNF Certified Grades & Graduates.
Serves static UI and REST endpoints for graduate validation, PDF, and batch ZIP export.
"""

import io
import json
import os
import time
import zipfile
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

from engine import (
    PNF_CONFIG,
    diagnose_student_search,
    evaluate_student,
    find_graduates,
    get_conn,
    get_directivos,
    get_grado_keys,
    get_grado_modalidades,
    get_grado_report_list,
    get_ubicacion_rango_data,
    load_pensum_structure,
    save_malla1_txc_notas,
    suggest_ptf_enrollment,
    toggle_grado_request,
    toggle_ptf_paralelo,
)
from pdf_gen import (
    generate_batch_zip,
    generate_certificate_pdf,
    generate_grado_list_pdf,
    generate_menciones_pdf,
    generate_prosecucion_pdf,
    generate_servicio_comunitario_pdf,
    generate_ubicacion_rango_pdf,
)

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
STATIC_INDEX = os.path.join(BASE_DIR, "static", "index.html")


class PNFHandler(BaseHTTPRequestHandler):
    def _send_json(self, payload: dict, status: int = 200) -> None:
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _send_bytes(self, data: bytes, content_type: str, filename: str, inline: bool = False) -> None:
        disp = "inline" if inline else "attachment"
        self.send_response(200)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Disposition", f'{disp}; filename="{filename}"')
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self) -> None:
        parsed = urlparse(self.path)
        path = parsed.path
        qs = parse_qs(parsed.query)

        if path == "/" or path == "/index.html":
            with open(STATIC_INDEX, "rb") as f:
                data = f.read()
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)
            return

        if path == "/api/metadata":
            self._send_json({"pnfs": PNF_CONFIG})
            return

        if path == "/api/graduates":
            t0 = time.time()
            pensum = qs.get("pensum", [""])[0] or None
            nivel = qs.get("nivel", ["TSU"])[0] or "TSU"
            lapso = qs.get("lapso", [""])[0] or None
            cedula = qs.get("cedula", [""])[0] or None
            lapso_grado = qs.get("lapso_grado", ["2026-2"])[0] or "2026-2"
            solo_grado = qs.get("solo_grado", ["0"])[0] == "1"
            limit = int(qs.get("limit", ["200"])[0])

            conn = get_conn()
            grado_mods = get_grado_modalidades(conn, lapso_grado)
            conn.close()

            if solo_grado and not cedula:
                grads = get_grado_report_list(lapso_grado=lapso_grado, pensum=pensum, nivel=nivel)
                if lapso:
                    grads = [g for g in grads if g["max_lapso"].startswith(lapso)]
                for g in grads:
                    g["solicito_grado"] = True
            else:
                grads = find_graduates(
                    pensum=pensum,
                    nivel=nivel,
                    lapso_filter=lapso,
                    cedula_query=cedula,
                    limit=limit,
                )
                for g in grads:
                    key_g = (g["cedula"], g["pensum"], g["nivel"])
                    g["solicito_grado"] = key_g in grado_mods
                    g["modalidad_grado"] = grado_mods.get(key_g, "")
                if solo_grado:
                    grads = [g for g in grads if g["solicito_grado"]]

            diagnostics = []
            if cedula and not grads:
                diagnostics = diagnose_student_search(pensum, nivel, cedula)
                for d in diagnostics:
                    if d.get("other_complete"):
                        key_o = (d["cedula"], d["pensum"], d["other_nivel"])
                        d["other_solicito_grado"] = key_o in grado_mods
                        d["other_modalidad_grado"] = grado_mods.get(key_o, "")
            elapsed_ms = round((time.time() - t0) * 1000, 1)
            self._send_json({
                "graduates": grads,
                "diagnostics": diagnostics,
                "grado_count": len(grado_mods),
                "elapsed_ms": elapsed_ms,
            })
            return

        if path == "/api/grado/reporte":
            lapso_grado = qs.get("lapso_grado", ["2026-2"])[0] or "2026-2"
            pensum = qs.get("pensum", [""])[0] or None
            pensums_raw = qs.get("pensums", [""])[0]
            pensums = [p.strip().upper() for p in pensums_raw.split(",") if p.strip()] if pensums_raw else None
            nivel = qs.get("nivel", [""])[0] or None
            if nivel == "ALL":
                nivel = None
            modalidad_filter = qs.get("modalidad", [""])[0].strip()
            mode = qs.get("mode", ["alpha"])[0].lower()
            order_by = "ira_general" if mode in ("ira_general", "menciones") else (mode if mode == "ira_carrera" else "nombre")
            fmt = qs.get("format", ["pdf"])[0].lower()
            items = get_grado_report_list(
                lapso_grado=lapso_grado,
                pensum=pensum,
                nivel=nivel,
                pensums=pensums,
                order_by=order_by,
                modalidad=modalidad_filter,
            )
            if mode == "menciones":
                items = [it for it in items if it.get("mencion_honorifica")]

            actos_rango = qs.get("actos_rango", [""])[0].strip()
            actos_raw = qs.get("actos", [""])[0].strip()
            acto_num = int(qs.get("acto_num", ["0"])[0] or "0")
            if actos_rango:
                ranges = []
                for part in actos_rango.split(",")[:4]:
                    if "-" in part:
                        d_s, h_s = part.split("-", 1)
                        d_v = max(0, int(d_s or "0"))
                        h_v = max(0, int(h_s or "0"))
                        ranges.append((d_v, h_v))
                    else:
                        ranges.append((0, 0))
                while len(ranges) < 4:
                    ranges.append((0, 0))
                if any(d > 0 or h > 0 for d, h in ranges):
                    dxc_items = [it for it in items if it["pensum"] == "DXC"]
                    other_items = [it for it in items if it["pensum"] != "DXC"]
                    sliced_dxc = []
                    for a_idx, (d_v, h_v) in enumerate(ranges, 1):
                        if d_v <= 0 and h_v <= 0:
                            continue
                        start_i = (d_v - 1) if d_v > 0 else 0
                        end_i = h_v if h_v > 0 else len(dxc_items)
                        if start_i >= len(dxc_items) or end_i <= start_i:
                            continue
                        chunk = dxc_items[start_i:end_i]
                        real_end = min(end_i, len(dxc_items))
                        for offset, it in enumerate(chunk):
                            it_c = dict(it)
                            it_c["acto_num"] = a_idx
                            it_c["acto_label"] = f"DXC DISTRIBUCIÓN Y LOGÍSTICA — ACTO {a_idx} (Del {start_i + 1} al {real_end})"
                            it_c["pos_general"] = start_i + offset + 1
                            sliced_dxc.append(it_c)

                    dxc_filtered = [it for it in sliced_dxc if acto_num == 0 or it.get("acto_num") == acto_num]
                    if acto_num == 0 and other_items:
                        for idx_o, it in enumerate(other_items, 1):
                            it["acto_label"] = "DEMÁS CARRERAS (SIN DIVISIÓN)"
                            it["pos_general"] = idx_o
                        items = dxc_filtered + other_items
                    else:
                        items = dxc_filtered
            elif actos_raw:
                counts = [max(0, int(x or "0")) for x in actos_raw.split(",")[:4]]
                while len(counts) < 4:
                    counts.append(0)
                if any(c > 0 for c in counts):
                    dxc_items = [it for it in items if it["pensum"] == "DXC"]
                    other_items = [it for it in items if it["pensum"] != "DXC"]
                    sliced_dxc = []
                    pos_ptr = 0
                    for a_idx, cnt in enumerate(counts, 1):
                        if cnt <= 0:
                            continue
                        chunk = dxc_items[pos_ptr:pos_ptr + cnt]
                        for offset, it in enumerate(chunk):
                            it["acto_num"] = a_idx
                            it["acto_label"] = f"DXC DISTRIBUCIÓN Y LOGÍSTICA — ACTO {a_idx}"
                            it["pos_general"] = pos_ptr + offset + 1
                            sliced_dxc.append(it)
                        pos_ptr += cnt
                    if pos_ptr < len(dxc_items) and counts[3] == 0:
                        for offset, it in enumerate(dxc_items[pos_ptr:]):
                            it["acto_num"] = 4
                            it["acto_label"] = "DXC DISTRIBUCIÓN Y LOGÍSTICA — ACTO 4"
                            it["pos_general"] = pos_ptr + offset + 1
                            sliced_dxc.append(it)

                    dxc_filtered = [it for it in sliced_dxc if acto_num == 0 or it.get("acto_num") == acto_num]
                    if acto_num == 0 and other_items:
                        for idx_o, it in enumerate(other_items, 1):
                            it["acto_label"] = "DEMÁS CARRERAS (SIN DIVISIÓN)"
                            it["pos_general"] = idx_o
                        items = dxc_filtered + other_items
                    else:
                        items = dxc_filtered

            if fmt == "json":
                self._send_json({"items": items, "lapso_grado": lapso_grado})
                return
            if fmt == "csv":
                pos_hdr = "Posicion" if mode in ("ira_carrera", "ira_general") else "N"
                lines = [f"{pos_hdr};Acto;Cedula;Apellidos y Nombres;PNF;Salida;Modalidad;Nucleo;Ultimo Lapso;UC;IRA Certificado;Mencion Honorifica;Condicion;Lapso Grado"]
                for idx, r in enumerate(items, 1):
                    pos_val = r.get("pos_general") or idx
                    lines.append(
                        f'{pos_val};"{r.get("acto_label", "")}";{r["cedula"]};"{r["nombre"]}";{r["pensum"]} - {r["pnf_nombre"]};'
                        f'"{r["titulo"]}";"{r.get("modalidad_grado", "Acto de Grado")}";"{r.get("nucleo", "Núcleo Puerto Cabello")}";{r["max_lapso"]};{r["uc_total"]};{r["ira_certificado"]:.3f};'
                        f'"{r.get("mencion_honorifica", "")}";{r["condicion"]};{r["lapso_grado"]}'
                    )
                csv_bytes = ("\ufeff" + "\n".join(lines)).encode("utf-8")
                self._send_bytes(csv_bytes, "text/csv; charset=utf-8", f"listado_grado_{mode}_{lapso_grado}.csv", inline=False)
                return
            if fmt == "zip":
                tipo_rep = qs.get("tipo", [""])[0].lower()
                conn = get_conn()
                directivos = get_directivos(conn)
                if tipo_rep == "servicio":
                    tsu_items = [it for it in items if it["nivel"] == "TSU" and it["condicion"] == "COMPLETO"]
                    if not tsu_items:
                        conn.close()
                        self._send_json({"error": "No hay egresados TSU marcados para grado en esa carrera/período."}, status=400)
                        return
                    caches = {}
                    zbuf = io.BytesIO()
                    with zipfile.ZipFile(zbuf, "w", zipfile.ZIP_DEFLATED) as zf:
                        for it in tsu_items:
                            pen = it["pensum"]
                            if pen not in caches:
                                caches[pen] = load_pensum_structure(conn, pen)
                            ev = evaluate_student(conn, it["cedula"], pen, nivel="TSU", pensum_cache=caches[pen])
                            if ev:
                                pdf_b = generate_servicio_comunitario_pdf(ev, directivos)
                                zf.writestr(f"{it['cedula']}_{pen}_SERVICIO_COMUNITARIO.pdf", pdf_b)
                    conn.close()
                    suf = pensum or "TODAS"
                    self._send_bytes(zbuf.getvalue(), "application/zip", f"servicio_comunitario_{suf}_{lapso_grado}.zip", inline=False)
                    return

                if tipo_rep == "ubicacion":
                    conn.close()
                    if not items:
                        self._send_json({"error": "No hay egresados marcados para grado en esa carrera/período."}, status=400)
                        return
                    grouped: dict = {}
                    for it in items:
                        grouped.setdefault((it["pensum"], it["nivel"]), []).append(it)
                    zbuf = io.BytesIO()
                    with zipfile.ZipFile(zbuf, "w", zipfile.ZIP_DEFLATED) as zf:
                        for (pen, niv), grp in sorted(grouped.items()):
                            grp.sort(key=lambda x: (-x["ira_certificado"], x["nombre"]))
                            total_p = len(grp)
                            ira_p = round(sum(x["ira_certificado"] for x in grp) / total_p, 2)
                            for pos, it in enumerate(grp, 1):
                                udata = {**it, "posicion": pos, "total_promo": total_p, "ira_promocion": ira_p}
                                pdf_b = generate_ubicacion_rango_pdf(udata, directivos)
                                zf.writestr(f"{pen}_{niv}/{pos:02d}_{it['cedula']}_{pen}_{niv}_UBICACION.pdf", pdf_b)
                    suf = pensum or "TODAS"
                    self._send_bytes(zbuf.getvalue(), "application/zip", f"ubicacion_rango_{suf}_{lapso_grado}.zip", inline=False)
                    return

                if not items:
                    conn.close()
                    self._send_json({"error": "No hay egresados marcados para grado en esa carrera/período."}, status=400)
                    return
                caches = {}
                students = []
                for it in items:
                    pen = it["pensum"]
                    if pen not in caches:
                        caches[pen] = load_pensum_structure(conn, pen)
                    ev = evaluate_student(conn, it["cedula"], pen, nivel=it["nivel"], pensum_cache=caches[pen])
                    if ev:
                        students.append(ev)
                conn.close()
                zip_bytes = generate_batch_zip(students, directivos)
                suf = pensum or "TODAS"
                self._send_bytes(zip_bytes, "application/zip", f"notas_certificadas_{suf}_{lapso_grado}.zip", inline=False)
                return

            if mode == "menciones":
                pdf_bytes = generate_menciones_pdf(items, lapso_grado=lapso_grado)
            else:
                pdf_bytes = generate_grado_list_pdf(items, lapso_grado=lapso_grado, mode=mode, modalidad_filter=modalidad_filter)
            self._send_bytes(pdf_bytes, "application/pdf", f"listado_grado_{mode}_{lapso_grado}.pdf", inline=True)
            return

        if path == "/api/ptf/inscripcion":
            cedula = qs.get("cedula", [""])[0].strip()
            pensum = qs.get("pensum", [""])[0].strip().upper() or None
            if not cedula:
                self._send_json({"error": "Debe indicar una cédula"}, status=400)
                return
            res = suggest_ptf_enrollment(cedula, pensum=pensum)
            if not res:
                self._send_json({"error": "Estudiante no encontrado en PTF (AXC / RXC)"}, status=404)
                return
            self._send_json(res)
            return

        if path == "/api/history":
            cedula = qs.get("cedula", [""])[0].strip()
            pensum = qs.get("pensum", [""])[0].strip().upper()
            nivel = qs.get("nivel", ["TSU"])[0].strip().upper()
            if not cedula or pensum not in PNF_CONFIG:
                self._send_json({"error": "Parámetros inválidos"}, status=400)
                return
            conn = get_conn()
            ev = evaluate_student(conn, cedula, pensum, nivel=nivel)
            conn.close()
            if not ev:
                self._send_json({"error": "Estudiante no encontrado"}, status=404)
                return
            self._send_json({
                "cedula": ev["cedula"],
                "nombre": ev["nombre"],
                "pensum": ev["pensum"],
                "nivel": ev["nivel"],
                "ira_historico": ev["ira_historico"],
                "ira_historico_sum": ev["ira_historico_sum"],
                "ira_historico_count": ev["ira_historico_count"],
                "ira_certificado": ev["ira_certificado"],
                "historial": ev["historial_desglosado"],
            })
            return

        if path == "/api/pdf":
            cedula = qs.get("cedula", [""])[0].strip()
            pensum = qs.get("pensum", [""])[0].strip().upper()
            nivel = qs.get("nivel", ["TSU"])[0].strip().upper()
            completo = qs.get("completo", ["0"])[0] == "1"
            if not cedula or pensum not in PNF_CONFIG:
                self._send_json({"error": "Parámetros inválidos"}, status=400)
                return
            conn = get_conn()
            directivos = get_directivos(conn)
            ev = evaluate_student(conn, cedula, pensum, nivel=nivel, include_all_trayectos=completo)
            conn.close()
            if not ev:
                self._send_json({"error": "Estudiante no encontrado"}, status=404)
                return
            pdf_bytes = generate_certificate_pdf(ev, directivos)
            suf = "_COMPLETO" if completo else ""
            self._send_bytes(
                pdf_bytes,
                "application/pdf",
                f"{cedula}_{pensum}_{nivel}{suf}.pdf",
                inline=True,
            )
            return

        if path == "/api/constancia":
            tipo = qs.get("tipo", [""])[0].strip().lower()
            cedula = qs.get("cedula", [""])[0].strip()
            pensum = qs.get("pensum", [""])[0].strip().upper()
            nivel = qs.get("nivel", ["TSU"])[0].strip().upper()
            lapso_grado = qs.get("lapso_grado", ["2026-2"])[0].strip() or "2026-2"
            if not cedula or pensum not in PNF_CONFIG or tipo not in ("servicio", "ubicacion", "prosecucion"):
                self._send_json({"error": "Parámetros inválidos"}, status=400)
                return

            conn = get_conn()
            directivos = get_directivos(conn)
            if tipo == "ubicacion":
                conn.close()
                udata = get_ubicacion_rango_data(cedula, pensum, nivel, lapso_grado)
                if not udata:
                    self._send_json({"error": "El estudiante debe estar marcado para grado en este período para emitir Ubicación y Rango."}, status=400)
                    return
                pdf_bytes = generate_ubicacion_rango_pdf(udata, directivos)
                self._send_bytes(pdf_bytes, "application/pdf", f"ubicacion_{cedula}_{pensum}_{nivel}.pdf", inline=True)
                return

            ev = evaluate_student(conn, cedula, pensum, nivel=nivel)
            conn.close()
            if not ev or ev["condicion"] != "COMPLETO":
                self._send_json({"error": "El estudiante no cumple condición COMPLETO."}, status=400)
                return

            if tipo == "servicio":
                if nivel != "TSU":
                    self._send_json({"error": "Solvencia de Servicio Comunitario aplica solo para salida TSU completo."}, status=400)
                    return
                pdf_bytes = generate_servicio_comunitario_pdf(ev, directivos)
                self._send_bytes(pdf_bytes, "application/pdf", f"servicio_comunitario_{cedula}_{pensum}.pdf", inline=True)
                return

            if tipo == "prosecucion":
                if nivel != "SUP" or not ev.get("is_transicion_prosecucion"):
                    self._send_json({"error": "Prosecución aplica solo para Ingeniería/Licenciatura con Transición (T0, T3 y T4)."}, status=400)
                    return
                pdf_bytes = generate_prosecucion_pdf(ev, directivos)
                self._send_bytes(pdf_bytes, "application/pdf", f"prosecucion_{cedula}_{pensum}.pdf", inline=True)
                return

        self._send_json({"error": "Ruta no encontrada"}, status=404)

    def do_POST(self) -> None:
        parsed = urlparse(self.path)
        if parsed.path == "/api/sync":
            from sync_mysql import sync_from_mysql
            try:
                res = sync_from_mysql()
                self._send_json(res)
            except Exception as exc:
                self._send_json({"ok": False, "error": str(exc)}, status=500)
            return

        if parsed.path == "/api/ptf/paralelo":
            length = int(self.headers.get("Content-Length", "0"))
            raw = self.rfile.read(length)
            payload = json.loads(raw.decode("utf-8"))
            ok, msg = toggle_ptf_paralelo(
                cedula=str(payload.get("cedula", "")),
                pensum=str(payload.get("pensum", "")),
                cod_mat=str(payload.get("cod_mat", "")),
                marcado=bool(payload.get("marcado", True)),
            )
            if not ok:
                self._send_json({"ok": False, "error": msg}, status=400)
                return
            self._send_json({"ok": True, "msg": msg})
            return

        if parsed.path == "/api/grado/toggle":
            length = int(self.headers.get("Content-Length", "0"))
            raw = self.rfile.read(length)
            payload = json.loads(raw.decode("utf-8"))
            mod_val = str(payload.get("modalidad", "Acto de Grado"))
            marcado = toggle_grado_request(
                cedula=str(payload.get("cedula", "")),
                pensum=str(payload.get("pensum", "")),
                nivel=str(payload.get("nivel", "TSU")),
                lapso_grado=str(payload.get("lapso_grado", "2026-2")),
                marcado=bool(payload.get("marcado", True)),
                modalidad=mod_val,
            )
            conn = get_conn()
            cnt = len(get_grado_keys(conn, str(payload.get("lapso_grado", "2026-2"))))
            conn.close()
            self._send_json({"ok": True, "marcado": marcado, "modalidad": mod_val, "grado_count": cnt})
            return

        if parsed.path == "/api/txc/malla1":
            length = int(self.headers.get("Content-Length", "0"))
            raw = self.rfile.read(length)
            payload = json.loads(raw.decode("utf-8"))
            cedula = str(payload.get("cedula", "")).strip()
            items = payload.get("items", [])
            if not cedula:
                self._send_json({"ok": False, "error": "Cédula requerida"}, status=400)
                return
            res = save_malla1_txc_notas(cedula, items)
            self._send_json(res)
            return

        if parsed.path == "/api/zip":
            length = int(self.headers.get("Content-Length", "0"))
            raw = self.rfile.read(length)
            payload = json.loads(raw.decode("utf-8"))
            items = payload.get("items", [])
            if not items:
                self._send_json({"error": "Lista vacía"}, status=400)
                return
            conn = get_conn()
            directivos = get_directivos(conn)
            caches = {}
            students = []
            for it in items:
                ced = str(it.get("cedula", "")).strip()
                pen = str(it.get("pensum", "")).strip().upper()
                niv = str(it.get("nivel", "TSU")).strip().upper()
                if pen not in PNF_CONFIG:
                    continue
                if pen not in caches:
                    caches[pen] = load_pensum_structure(conn, pen)
                ev = evaluate_student(conn, ced, pen, nivel=niv, pensum_cache=caches[pen])
                if ev:
                    students.append(ev)
            conn.close()
            zip_bytes = generate_batch_zip(students, directivos)
            self._send_bytes(zip_bytes, "application/zip", "notas_certificadas_lote.zip", inline=False)
            return

        self._send_json({"error": "Ruta no encontrada"}, status=404)


def main() -> None:
    port = int(os.environ.get("PORT", "8080"))
    server = ThreadingHTTPServer(("0.0.0.0", port), PNFHandler)
    print(f"Servidor UPTPC PNF corriendo en http://127.0.0.1:{port}")
    server.serve_forever()


if __name__ == "__main__":
    main()
