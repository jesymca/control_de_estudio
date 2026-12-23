"""
Academic validation engine, IRA calculator, and transcript builder for UPTPC PNF.
"""

import json
import os
import sqlite3
from datetime import datetime
from typing import Any, Dict, List, Optional, Tuple

from ptf_data import AXC_PREREQS, PTF_CODES, PTF_MIN_UC

DB_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "data", "pnf.db")

PNF_CONFIG: Dict[str, Dict[str, Any]] = {
    "MXC": {
        "carrera": "M",
        "nombre": "MECÁNICA",
        "regimen": "Trimestral",
        "secciones": "10 a 19",
        "titulo_tsu": "Técnico Superior Universitario",
        "titulo_tsu_desc": "TSU en Mecánica",
        "grado_sup": "I",
        "titulo_sup": "INGENIERO",
        "titulo_sup_desc": "Ingeniero(a) en Mecánica",
    },
    "EXC": {
        "carrera": "E",
        "nombre": "MATERIALES INDUSTRIALES",
        "nombre_tsu": "METALURGIA",
        "regimen": "Trimestral",
        "secciones": "20 a 29",
        "titulo_tsu": "Técnico Superior Universitario",
        "titulo_tsu_desc": "TSU en Metalurgia",
        "grado_sup": "I",
        "titulo_sup": "INGENIERO",
        "titulo_sup_desc": "Ingeniero(a) en Materiales Industriales",
    },
    "TXC": {
        "carrera": "T",
        "nombre": "MANTENIMIENTO",
        "nombre_tsu": "MANTENIMIENTO MECÁNICO",
        "regimen": "Trimestral",
        "secciones": "50 a 59",
        "titulo_tsu": "Técnico Superior Universitario",
        "titulo_tsu_desc": "TSU en Mantenimiento Mecánico",
        "grado_sup": "I",
        "titulo_sup": "INGENIERO",
        "titulo_sup_desc": "Ingeniero(a) en Mantenimiento",
    },
    "IXC": {
        "carrera": "I",
        "nombre": "INFORMÁTICA",
        "regimen": "Trimestral",
        "secciones": "70 a 79",
        "titulo_tsu": "Técnico Superior Universitario",
        "titulo_tsu_desc": "TSU en Informática",
        "grado_sup": "I",
        "titulo_sup": "INGENIERO",
        "titulo_sup_desc": "Ingeniero(a) en Informática",
    },
    "GXC": {
        "carrera": "G",
        "nombre": "TURISMO",
        "nombre_sup": "TURISMO MENCIÓN GESTIÓN TURÍSTICA",
        "regimen": "Semestral",
        "secciones": "60 a 69",
        "titulo_tsu": "Técnico Superior Universitario",
        "titulo_tsu_desc": "TSU en Turismo",
        "grado_sup": "L",
        "titulo_sup": "LICENCIADO",
        "titulo_sup_desc": "Licenciado(a) en Turismo mención Gestión Turística",
    },
    "DXC": {
        "carrera": "D",
        "nombre": "DISTRIBUCIÓN Y LOGÍSTICA",
        "regimen": "Semestral",
        "secciones": "90 a 110",
        "titulo_tsu": "Técnico Superior Universitario",
        "titulo_tsu_desc": "TSU en Distribución y Logística",
        "grado_sup": "L",
        "titulo_sup": "LICENCIADO",
        "titulo_sup_desc": "Licenciado(a) en Distribución y Logística",
    },
    "AXC": {
        "carrera": "A",
        "tipo": "PTF",
        "solo_tsu": True,
        "nombre": "MECÁNICA AUTOMOTRIZ (PTF)",
        "nombre_ptf": "MECÁNICA AUTOMOTRIZ",
        "regimen": "Semestral",
        "secciones": "40 a 49",
        "titulo_tsu": "TÉCNICO SUPERIOR UNIVERSITARIO",
        "titulo_tsu_desc": "TSU en Mecánica Automotriz",
        "grado_sup": "T",
        "titulo_sup": "TÉCNICO SUPERIOR UNIVERSITARIO",
        "titulo_sup_desc": "TSU en Mecánica Automotriz",
    },
    "RXC": {
        "carrera": "R",
        "tipo": "PTF",
        "solo_tsu": True,
        "nombre": "MECÁNICA TÉRMICA (PTF)",
        "nombre_ptf": "MECÁNICA TÉRMICA",
        "regimen": "Semestral",
        "secciones": "30 a 39",
        "titulo_tsu": "TÉCNICO SUPERIOR UNIVERSITARIO",
        "titulo_tsu_desc": "TSU en Mecánica Térmica",
        "grado_sup": "T",
        "titulo_sup": "TÉCNICO SUPERIOR UNIVERSITARIO",
        "titulo_sup_desc": "TSU en Mecánica Térmica",
    },
}

CARRERA_TO_PENSUM = {v["carrera"]: k for k, v in PNF_CONFIG.items()}


def get_conn():
    from turso_adapter import get_turso_conn
    tconn = get_turso_conn()
    if tconn is not None:
        return tconn
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def round_half_up(val: float) -> int:
    return int(val + 0.5)


def subject_key(cod_mat: str) -> str:
    """Extract canonical 4-char key (career_char + 3-char subject suffix) from 5+ char cod_mat."""
    c = (cod_mat or "").strip().upper()
    if len(c) >= 5:
        return c[0] + c[2:]
    return c


def parse_grade(nota_str: str) -> Tuple[Optional[int], bool]:
    """Return (numeric_value_or_None, is_literal_AP)."""
    s = (nota_str or "").strip().upper()
    if s == "AP":
        return None, True
    if s.isdigit():
        return int(s), False
    return None, False


def compute_mencion_honorifica(
    is_complete: bool,
    ira_ponderado: float,
    historial_desglosado: List[Dict[str, Any]],
    target_keys: Optional[set] = None,
) -> str:
    """Return Summa Cum Laude / Magna Cum Laude / Cum Laude or '' per UPTPC rules."""
    if not is_complete or ira_ponderado < 17.0:
        return ""
    for h in historial_desglosado:
        if target_keys is not None and subject_key(h.get("cod_mat", "")) not in target_keys:
            continue
        if h.get("estado") == "REPROBADA":
            return ""
        if (h.get("nota") or "").strip().upper() == "IN":
            return ""
        if (h.get("obs") or "").strip().upper() in ("T", "E", "P"):
            return ""
    if ira_ponderado >= 19.0:
        return "Summa Cum Laude"
    if ira_ponderado >= 18.0:
        return "Magna Cum Laude"
    return "Cum Laude"


def _calc_per_formula(nota_t: float, nota_p: float) -> int:
    """
    Fórmula PER vigente hasta 2026-2:
    A = (Nota_T * 100) / 20; B = 100 - A; C = Nota_P * (B / 100); R = Nota_T + C.
    """
    a = (nota_t * 100.0) / 20.0
    b = 100.0 - a
    c = nota_p * (b / 100.0)
    return min(20, max(0, round_half_up(nota_t + c)))


def get_directivos(conn: sqlite3.Connection) -> Dict[str, Dict[str, str]]:
    rows = conn.execute("SELECT * FROM directivos ORDER BY id").fetchall()
    res = {}
    for r in rows:
        cargo = (r["cargo"] or "").lower()
        if "secretario" in cargo:
            res["secretario"] = dict(r)
        elif "jefa" in cargo or "control" in cargo:
            res["control"] = dict(r)
        elif "rector" in cargo:
            res["rector"] = dict(r)
    return res


def load_pensum_structure(conn: sqlite3.Connection, pensum: str) -> Dict[str, Any]:
    """
    Load canonical R-rows and module counts per subject from lismat for a given pensum.
    """
    r_rows = conn.execute(
        """
        SELECT id, cod_mat, descrip2, creditos, aprobatori, semestre, trayecto,
               divicion, cod_mat_libro_rector, grado, electiva, pre1, pre2, pre3, pre4
        FROM lismat
        WHERE pensum = ? AND nota = 'R'
        ORDER BY CAST(NULLIF(semestre, '') AS INTEGER), trayecto, id
        """,
        (pensum,),
    ).fetchall()

    # Count expected modules (lnota in '1','2','3') for each subject key
    mod_rows = conn.execute(
        """
        SELECT cod_mat, nota as lnota, creditos, descrip2, trayecto
        FROM lismat
        WHERE pensum = ? AND nota IN ('1', '2', '3')
        """,
        (pensum,),
    ).fetchall()

    modules_by_key: Dict[str, set] = {}
    for mr in mod_rows:
        cm = (mr["cod_mat"] or "").strip().upper()
        if len(cm) >= 5 and cm[1] in ("1", "2", "3"):
            k = subject_key(cm)
            modules_by_key.setdefault(k, set()).add(cm[1])

    electivas_map: Dict[str, str] = {}
    for er in conn.execute(
        "SELECT cod_ele, descrip2 FROM electivas WHERE pensum = ?", (pensum,)
    ).fetchall():
        electivas_map[(er["cod_ele"] or "").strip().upper()] = (er["descrip2"] or "").strip()

    ptf_map = PTF_CODES.get(pensum, {})
    subjects = []
    for r in r_rows:
        cm = (r["cod_mat"] or "").strip().upper()
        k = subject_key(cm)
        exp_mods = sorted(modules_by_key.get(k, set()))
        cod_rector = (r["cod_mat_libro_rector"] or "").strip()
        cod_rep = cm
        if k in ptf_map:
            cod_rector, cod_rep = ptf_map[k]
        prereqs = []
        for pf in ("pre1", "pre2", "pre3", "pre4"):
            pv = (r[pf] or "").strip().upper()
            if pv:
                prereqs.append(subject_key(pv))
        if pensum == "AXC" and k in AXC_PREREQS:
            prereqs = AXC_PREREQS[k]

        sem_str = (r["semestre"] or "").strip()
        sem_int = int(sem_str) if sem_str.isdigit() else 0
        subjects.append(
            {
                "id": r["id"],
                "cod_mat": cod_rep,
                "cod_mat_raw": cm,
                "key": k,
                "cod_rector": cod_rector,
                "descrip2": (r["descrip2"] or "").strip(),
                "creditos": int(r["creditos"] or 0),
                "aprobatori": int(r["aprobatori"] or 12),
                "semestre": sem_int,
                "trayecto": int(r["trayecto"] or 0),
                "grado": (r["grado"] or "T").strip().upper(),
                "electiva": int(r["electiva"] or 0),
                "expected_modules": exp_mods,
                "prereqs": prereqs,
            }
        )

    return {"subjects": subjects, "electivas": electivas_map}


def _evaluate_ptf_student(
    alu: sqlite3.Row,
    notas_rows: List[sqlite3.Row],
    pensum: str,
    nivel: str,
    pensum_cache: Dict[str, Any],
) -> Optional[Dict[str, Any]]:
    """
    Evaluate a Traditional Training Program (PTF: AXC, RXC) student.
    - Only TSU exit exists.
    - Semesters 0..6, scale 1..20, min passing grade = 10.
    - No PER ('P'); allows regular, Extraordinario ('T'), and Suficiencia ('E').
    - Enforces subject prerequisites from Semester 1 onward.
    """
    if nivel != "TSU":
        return None
    cfg = PNF_CONFIG[pensum]
    subjects = pensum_cache["subjects"]
    all_numeric_grades: List[int] = []
    grades_by_key: Dict[str, List[Dict[str, Any]]] = {}
    lapsos_seen: List[str] = []

    for nr in notas_rows:
        cm = (nr["cod_mat"] or "").strip().upper()
        nota_str = (nr["nota"] or "").strip()
        lapso = (nr["lapso"] or "").strip()
        tiplap = (nr["tiplap"] or "").strip().upper()
        num_val, is_ap = parse_grade(nota_str)
        if num_val is not None:
            all_numeric_grades.append(num_val)
        if lapso:
            lapsos_seen.append(lapso)
        obs = tiplap
        if not obs and len(cm) >= 5 and cm[1] in ("E", "T"):
            obs = cm[1]
        # PTF does not use PER ('P')
        if obs == "P" or (len(cm) >= 5 and cm[1] == "P"):
            continue
        k = subject_key(cm)
        grades_by_key.setdefault(k, []).append({
            "cod_mat": cm,
            "nota_raw": nota_str,
            "num": num_val,
            "is_ap": is_ap,
            "lapso": lapso,
            "obs": obs,
        })

    ira_historico = round(sum(all_numeric_grades) / len(all_numeric_grades), 3) if all_numeric_grades else 0.0
    max_lapso = max(lapsos_seen) if lapsos_seen else ""

    resolved_by_key: Dict[str, Dict[str, Any]] = {}
    resolved_all: List[Dict[str, Any]] = []
    for subj in subjects:
        k = subj["key"]
        recs = grades_by_key.get(k, [])
        passed = [r for r in recs if r["is_ap"] or (r["num"] is not None and r["num"] >= 10)]
        # In Semestre 0 of PTF reports, only MATEMÁTICA carries 1 UC; others display 0 UC
        uc_disp = subj["creditos"]
        if subj["semestre"] == 0 and "MATEM" not in subj["descrip2"].upper():
            uc_disp = 0
        if passed:
            best = max(passed, key=lambda r: (r["lapso"], r["num"] or 0))
            item = {
                **subj,
                "creditos": uc_disp,
                "nombre_uc": subj["descrip2"],
                "approved": True,
                "nota_final": best["num"],
                "nota_display": "AP" if best["is_ap"] else str(best["num"]),
                "lapso_year": best["lapso"],  # PTF reports show full lapso e.g. 2023-2
                "obs": best["obs"],
            }
        else:
            item = {
                **subj,
                "creditos": uc_disp,
                "nombre_uc": subj["descrip2"],
                "approved": False,
                "nota_final": None,
                "nota_display": "",
                "lapso_year": "",
                "obs": "",
            }
        resolved_by_key[k] = item
        resolved_all.append(item)

    # Enforce prerequisites from Semestre 1 onward
    for item in resolved_all:
        if item["semestre"] >= 1 and item["approved"]:
            for pre_k in item.get("prereqs", []):
                pre_item = resolved_by_key.get(pre_k)
                if pre_item and not pre_item["approved"]:
                    item["approved"] = False
                    item["nota_final"] = None
                    item["nota_display"] = ""
                    break

    semestres_display = []
    semestre_stats = {}
    for sem_num in range(0, 7):
        s_list = [s for s in resolved_all if s["semestre"] == sem_num]
        if not s_list:
            continue
        if sem_num == 0 and not any(s["approved"] for s in s_list):
            continue
        s_uc = sum(s["creditos"] for s in s_list if s["approved"])
        w_sum = sum(s["creditos"] * s["nota_final"] for s in s_list if s["approved"] and s["nota_final"] is not None)
        w_uc = sum(s["creditos"] for s in s_list if s["approved"] and s["nota_final"] is not None)
        s_ira = round(w_sum / w_uc, 3) if w_uc > 0 else 0.0
        semestres_display.append((sem_num, s_list))
        semestre_stats[sem_num] = {"uc": s_uc, "ira": s_ira}

    req_subjs = [s for s in resolved_all if s["semestre"] >= 1]
    s0_subjs = [s for s in resolved_all if s["semestre"] == 0]
    s0_ok = all(s["approved"] for s in s0_subjs) if any(s["approved"] for s in s0_subjs) else True
    is_complete = bool(req_subjs) and s0_ok and all(s["approved"] for s in req_subjs)
    uc_total = sum(s["creditos"] for _, lst in semestres_display for s in lst if s["approved"])

    subj_by_key = {s["key"]: s for s in subjects}
    historial_desglosado = []
    for nr in notas_rows:
        cm = (nr["cod_mat"] or "").strip().upper()
        nota_str = (nr["nota"] or "").strip()
        lapso = (nr["lapso"] or "").strip()
        tiplap = (nr["tiplap"] or "").strip().upper()
        obs = tiplap or (cm[1] if len(cm) >= 5 and cm[1] in ("E", "T") else "")
        num_val, is_ap = parse_grade(nota_str)
        s_info = subj_by_key.get(subject_key(cm))
        if is_ap or (num_val is not None and num_val >= 10):
            estado = "APROBADA"
        elif num_val is not None:
            estado = "REPROBADA"
        else:
            estado = nota_str or "N/A"
        historial_desglosado.append({
            "lapso": lapso,
            "cod_mat": cm,
            "nombre_uc": s_info["descrip2"] if s_info else cm,
            "trayecto": f"S{s_info['semestre']}" if s_info else "-",
            "nota": nota_str,
            "num": num_val,
            "obs": obs,
            "estado": estado,
        })

    return {
        "cedula": alu["cedula"],
        "nombre": (alu["nombre"] or "").strip(),
        "pensum": pensum,
        "carrera": cfg["carrera"],
        "tipo": "PTF",
        "nivel": "TSU",
        "condicion": "COMPLETO" if is_complete else "INCOMPLETO",
        "max_lapso": max_lapso,
        "ira_historico": ira_historico,
        "ira_historico_sum": sum(all_numeric_grades),
        "ira_historico_count": len(all_numeric_grades),
        "ira_certificado": ira_historico,
        "uc_tsu": uc_total,
        "uc_sup": 0,
        "uc_total": uc_total,
        "trayectos": semestres_display,
        "trayecto_stats": semestre_stats,
        "historial_desglosado": historial_desglosado,
    }

    # Enforce DXC Trayecto 1 prerequisites: Matemática I -> II, Contabilidad I -> II, Logística I -> II
    if pensum == "DXC":
        by_cod = {s["cod_mat"]: s for s in resolved_all}
        for pre_cod, post_cod in [("DRANC", "DRAOC"), ("DRAJC", "DRAKC"), ("DRAPC", "DRAQC")]:
            if pre_cod in by_cod and post_cod in by_cod and not by_cod[pre_cod]["approved"]:
                by_cod[post_cod]["approved"] = False
                by_cod[post_cod]["nota_final"] = None
                by_cod[post_cod]["nota_display"] = ""

    # Enforce Proyecto Socio Integrador/Tecnológico as limiting condition between Trayectos
    def _proyecto_approved(trayecto_num: int) -> bool:
        proys = [
            s for s in resolved_all
            if s["trayecto"] == trayecto_num and "PROYECTO SOCIO" in (s["descrip2"] or "").upper()
        ]
        return all(p["approved"] for p in proys) if proys else True

    # Determine target trayectos based on nivel ('TSU' vs 'SUP')
    grado_sup = cfg["grado_sup"]

    if nivel == "TSU":
        t0_subjs = [s for s in resolved_all if s["trayecto"] == 0 and s["grado"] == "T"]
        t1_subjs = [s for s in resolved_all if s["trayecto"] == 1 and s["grado"] == "T"]
        t2_subjs = [s for s in resolved_all if s["trayecto"] == 2 and s["grado"] == "T"]

        # Special rule for Turismo (GXC) Prácticas Profesionales before 2027
        if pensum == "GXC":
            _apply_turismo_practicas_rule(t1_subjs + t2_subjs, max_lapso)

        t0_ok = all(s["approved"] for s in t0_subjs) if t0_subjs else True
        t1_ok = all(s["approved"] for s in t1_subjs) if t1_subjs else False
        t2_ok = all(s["approved"] for s in t2_subjs) if t2_subjs else False

        is_complete = bool(t1_subjs and t2_subjs and t0_ok and t1_ok and t2_ok)
        trayectos_display = [
            (0, t0_subjs),
            (1, t1_subjs),
            (2, t2_subjs),
        ]
        uc_tsu = sum(s["creditos"] for s in t0_subjs + t1_subjs + t2_subjs if s["approved"])
        uc_sup = 0
        has_full_t0_t4 = False
        is_transicion_prosecucion = False
    else:
        # SUP (Ingeniería o Licenciatura): el egreso se determina por T3 y T4.
        # Solo los estudiantes sin TSU interno usan el Trayecto 0 superior como
        # transición/prosecución. Las materias T1/T2 no forman parte del cómputo SUP.
        t0_tsu = [s for s in resolved_all if s["trayecto"] == 0 and s["grado"] == "T"]
        t1_subjs = [s for s in resolved_all if s["trayecto"] == 1 and s["grado"] == "T"]
        t2_subjs = [s for s in resolved_all if s["trayecto"] == 2 and s["grado"] == "T"]
        t0_sup = [s for s in resolved_all if s["trayecto"] == 0 and s["grado"] == grado_sup]
        t3_subjs = [s for s in resolved_all if s["trayecto"] == 3 and s["grado"] == grado_sup]
        t4_subjs = [s for s in resolved_all if s["trayecto"] == 4 and s["grado"] == grado_sup]

        if pensum == "GXC":
            _apply_turismo_practicas_rule(t3_subjs + t4_subjs, max_lapso)

        has_tsu_internal = bool(t1_subjs and t2_subjs and all(s["approved"] for s in t1_subjs + t2_subjs))
        has_t0_sup = bool(t0_sup and all(s["approved"] for s in t0_sup))

        t3_ok = bool(t3_subjs and all(s["approved"] for s in t3_subjs))
        t4_ok = bool(t4_subjs and all(s["approved"] for s in t4_subjs))

        # Ruta normal / prosecución: T3 y T4 completos determinan el egreso SUP.
        is_complete = t3_ok and t4_ok
        has_full_t0_t4 = has_tsu_internal and t3_ok and t4_ok
        is_transicion_prosecucion = (not has_tsu_internal) and has_t0_sup and t3_ok and t4_ok

        trayectos_display = []
        if is_transicion_prosecucion:
            trayectos_display.append((0, t0_sup))
        trayectos_display.extend([(3, t3_subjs), (4, t4_subjs)])

        uc_tsu = 0
        sup_items = (t0_sup if is_transicion_prosecucion else []) + t3_subjs + t4_subjs
        uc_sup = sum(s["creditos"] for s in sup_items if s["approved"])

    # Compute per-trayecto IRA and overall Certificate IRA (weighted by UC)
    trayecto_stats = {}
    all_cert_num_uc = 0
    all_cert_weighted = 0
    for t_num, s_list in trayectos_display:
        t_uc = sum(s["creditos"] for s in s_list if s["approved"])
        w_sum = sum(s["creditos"] * s["nota_final"] for s in s_list if s["approved"] and s["nota_final"] is not None)
        w_uc = sum(s["creditos"] for s in s_list if s["approved"] and s["nota_final"] is not None)
        t_ira = round(w_sum / w_uc, 3) if w_uc > 0 else 0.0
        trayecto_stats[t_num] = {"uc": t_uc, "ira": t_ira}

        all_cert_num_uc += w_uc
        all_cert_weighted += w_sum

    ira_certificado = round(all_cert_weighted / all_cert_num_uc, 3) if all_cert_num_uc > 0 else 0.0

    target_keys = {s["key"] for _, s_list in trayectos_display for s in s_list}
    nivel_numeric_grades = [
        r["num"]
        for k in target_keys
        for r in grades_by_key.get(k, [])
        if r["num"] is not None
    ]
    if nivel_numeric_grades:
        ira_historico = round(sum(nivel_numeric_grades) / len(nivel_numeric_grades), 3)
        ira_hist_sum = sum(nivel_numeric_grades)
        ira_hist_count = len(nivel_numeric_grades)
    else:
        ira_hist_sum = sum(all_numeric_grades)
        ira_hist_count = len(all_numeric_grades)
    ira_certificado = ira_historico

    subj_by_key = {s["key"]: s for s in subjects}
    historial_desglosado = []
    for nr in notas_rows:
        cm = (nr["cod_mat"] or "").strip().upper()
        nota_str = (nr["nota"] or "").strip()
        lapso = (nr["lapso"] or "").strip()
        tiplap = (nr["tiplap"] or "").strip().upper()
        obs = tiplap
        if not obs and len(cm) >= 5 and cm[1] in ("E", "T", "P"):
            obs = cm[1]
        num_val, is_ap = parse_grade(nota_str)
        s_info = subj_by_key.get(subject_key(cm))
        is_mod_partial = bool(s_info and len(s_info.get("expected_modules") or []) > 1 and len(cm) >= 2 and cm[1] in ("1", "2", "3"))
        if s_info and "PROYECTO SOCIO" in s_info["descrip2"].upper() and s_info["trayecto"] >= 1 and not is_mod_partial:
            min_p = 10 if (pensum in ("MXC", "EXC", "TXC") and "2009-1" <= lapso < "2012-1") else 16
        else:
            min_p = 10 if (pensum in ("MXC", "EXC", "TXC") and "2009-1" <= lapso <= "2016-1") else (12 if is_mod_partial else (s_info["aprobatori"] if s_info else 12))
        if is_ap or (num_val is not None and num_val >= min_p):
            estado = "APROBADA"
        elif num_val is not None:
            estado = "REPROBADA"
        else:
            estado = nota_str or "N/A"
        historial_desglosado.append({
            "lapso": lapso,
            "cod_mat": cm,
            "nombre_uc": s_info["descrip2"] if s_info else cm,
            "trayecto": s_info["trayecto"] if s_info else "-",
            "nota": nota_str,
            "num": num_val,
            "obs": obs,
            "estado": estado,
        })

    return {
        "cedula": alu["cedula"],
        "nombre": (alu["nombre"] or "").strip(),
        "pensum": pensum,
        "carrera": carrera,
        "nivel": nivel,
        "condicion": "COMPLETO" if is_complete else "INCOMPLETO",
        "max_lapso": max_lapso,
        "ira_historico": ira_historico,
        "ira_historico_sum": ira_hist_sum,
        "ira_historico_count": ira_hist_count,
        "ira_certificado": ira_certificado,
        "uc_tsu": uc_tsu,
        "uc_sup": uc_sup,
        "uc_total": (uc_tsu + uc_sup) if nivel != "TSU" else uc_tsu,
        "has_full_t0_t4": has_full_t0_t4,
        "is_transicion_prosecucion": is_transicion_prosecucion,
        "nucleo": "Núcleo Puerto Cabello",
        "mencion_honorifica": compute_mencion_honorifica(is_complete, ira_certificado, historial_desglosado, target_keys),
        "trayectos": trayectos_display,
        "trayecto_stats": trayecto_stats,
        "historial_desglosado": historial_desglosado,
    }


def evaluate_student(
    conn: sqlite3.Connection,
    cedula: str,
    pensum: str,
    nivel: str = "TSU",
    pensum_cache: Optional[Dict[str, Any]] = None,
    include_all_trayectos: bool = False,
) -> Optional[Dict[str, Any]]:
    """
    Evaluate a student for a specific PNF/PTF and exit level ('TSU' or 'SUP').
    Returns full transcript, graduation status ('COMPLETO' / 'INCOMPLETO'), and IRAs.
    """
    cfg = PNF_CONFIG.get(pensum)
    if not cfg:
        return None
    carrera = cfg["carrera"]

    alu = conn.execute(
        """
        SELECT cedula, codigo, nombre, carrera, mencion, plan, tipingreso, ingreso, egreso, grado, ira
        FROM alumno
        WHERE cedula = ? AND carrera = ?
        LIMIT 1
        """,
        (cedula, carrera),
    ).fetchone()
    if not alu:
        alu = conn.execute(
            """
            SELECT cedula, codigo, nombre, carrera, mencion, plan, tipingreso, ingreso, egreso, grado, ira
            FROM alumno
            WHERE cedula = ?
            LIMIT 1
            """,
            (cedula,),
        ).fetchone()
    if not alu:
        coef_ev = get_coef_student(conn, cedula, pensum, nivel)
        if coef_ev:
            return coef_ev
        return None

    if pensum_cache is None:
        pensum_cache = load_pensum_structure(conn, pensum)

    subjects = pensum_cache["subjects"]
    electivas_map = pensum_cache["electivas"]

    notas_rows = conn.execute(
        """
        SELECT cod_mat, nota, lapso, tiplap, seccion, electiva, cod_doc
        FROM notas
        WHERE codigo = ? AND (carrera = ? OR substr(cod_mat, 1, 1) = ?)
        ORDER BY lapso ASC, id ASC
        """,
        (cedula, carrera, carrera),
    ).fetchall()

    if not notas_rows:
        coef_ev = get_coef_student(conn, cedula, pensum, nivel)
        if coef_ev:
            return coef_ev
        return None

    ensure_grado_table(conn)
    is_marked_grad = conn.execute(
        "SELECT 1 FROM solicitudes_grado WHERE cedula = ? AND pensum = ? AND nivel = ? LIMIT 1",
        (alu["cedula"], pensum, nivel),
    ).fetchone() is not None
    filtered_rows = []
    for nr in notas_rows:
        cod_doc = nr["cod_doc"]
        if cod_doc is None or cod_doc == 0:
            nota_clean = (nr["nota"] or "").strip().upper()
            nv, ap_flag = parse_grade(nota_clean)
            if nota_clean in ("0", "") or nv == 0:
                continue
            if is_marked_grad and not ap_flag and (nv is None or nv < 10):
                continue
        filtered_rows.append(nr)
    notas_rows = filtered_rows

    if cfg.get("tipo") == "PTF":
        return _evaluate_ptf_student(alu, notas_rows, pensum, nivel, pensum_cache)

    # 1. Historical IRA (arithmetic mean of ALL numeric grades including failed attempts)
    all_numeric_grades: List[int] = []
    # Group grades by subject_key -> list of grade records
    grades_by_key: Dict[str, List[Dict[str, Any]]] = {}
    lapsos_seen: List[str] = []

    for nr in notas_rows:
        cm = (nr["cod_mat"] or "").strip().upper()
        nota_str = (nr["nota"] or "").strip()
        lapso = (nr["lapso"] or "").strip()
        tiplap = (nr["tiplap"] or "").strip().upper()
        elect = (nr["electiva"] or "").strip().upper()
        num_val, is_ap = parse_grade(nota_str)

        if num_val is not None:
            all_numeric_grades.append(num_val)
        if lapso:
            lapsos_seen.append(lapso)

        # Infer modality from cod_mat[1] if tiplap is empty and cod_mat[1] in ('E','T','P')
        obs = tiplap
        if not obs and len(cm) >= 5 and cm[1] in ("E", "T", "P"):
            obs = cm[1]

        k = subject_key(cm)
        mod_char = cm[1] if len(cm) >= 5 else ""
        grades_by_key.setdefault(k, []).append(
            {
                "cod_mat": cm,
                "mod": mod_char,
                "nota_raw": nota_str,
                "num": num_val,
                "is_ap": is_ap,
                "lapso": lapso,
                "year": lapso[:4] if len(lapso) >= 4 else lapso,
                "obs": obs,
                "electiva": elect,
            }
        )

    ira_historico = (
        round(sum(all_numeric_grades) / len(all_numeric_grades), 3)
        if all_numeric_grades
        else 0.0
    )
    max_lapso = max(lapsos_seen) if lapsos_seen else ""
    malla1_map = get_malla1_txc_notas(conn, alu["cedula"]) if pensum == "TXC" else {}

    # Helper to resolve a single subject from lismat
    def resolve_subject(subj: Dict[str, Any]) -> Dict[str, Any]:
        k = subj["key"]
        if k in malla1_map and malla1_map[k].get("nota"):
            m1 = malla1_map[k]
            num_val, is_ap = parse_grade(m1["nota"])
            lap_m1 = (m1.get("lapso") or "").strip()
            min_m1 = 10 if (lap_m1 and "2009-1" <= lap_m1 <= "2016-1") else (subj["aprobatori"] or 12)
            ok_m1 = is_ap or (num_val is not None and num_val >= min_m1)
            sec_m1 = (m1.get("seccion") or "").strip()
            return {
                **subj,
                "nombre_uc": m1.get("nombre_uc") or subj["descrip2"],
                "approved": ok_m1,
                "nota_final": num_val,
                "nota_display": "AP" if is_ap else (str(num_val) if num_val is not None else m1["nota"]),
                "lapso_year": lap_m1[:4] if len(lap_m1) >= 4 else lap_m1,
                "obs": f"S.{sec_m1}" if sec_m1 else "",
            }
        recs = grades_by_key.get(k, [])
        is_proyecto = "PROYECTO SOCIO" in (subj["descrip2"] or "").upper() and subj["trayecto"] >= 1
        rec_lapsos = [r["lapso"] for r in recs if r["lapso"]]
        is_hist_2009_2016 = (
            pensum in ("MXC", "EXC", "TXC")
            and bool(rec_lapsos)
            and max(rec_lapsos) <= "2016-1"
            and min(rec_lapsos) >= "2009-1"
        )
        if is_proyecto:
            min_pass = 10 if (is_hist_2009_2016 and min(rec_lapsos) < "2012-1") else 16
        else:
            min_pass = 10 if is_hist_2009_2016 else (subj["aprobatori"] or 12)
        exp_mods = subj["expected_modules"]

        # Check electiva name override
        nombre_uc = subj["descrip2"]
        if subj["electiva"] == 1:
            for r in recs:
                if r["electiva"] and r["electiva"] in electivas_map:
                    nombre_uc = f"{nombre_uc} ({electivas_map[r['electiva']]})"
                    break

        if not recs:
            return {
                **subj,
                "nombre_uc": nombre_uc,
                "approved": False,
                "nota_final": None,
                "nota_display": "",
                "lapso_year": "",
                "obs": "",
            }

        # 1. Direct 'R' passed record
        r_recs = [
            r for r in recs
            if r["mod"] == "R" and (r["is_ap"] or (r["num"] is not None and r["num"] >= min_pass))
        ]
        if r_recs:
            best = r_recs[-1]
            return {
                **subj,
                "nombre_uc": nombre_uc,
                "approved": True,
                "nota_final": best["num"],
                "nota_display": "AP" if best["is_ap"] else str(best["num"]),
                "lapso_year": best["year"],
                "obs": best["obs"],
            }

        # 2. Passed E (Suficiencia) or T (Intensivo) approves the subject directly
        et_recs = [
            r for r in recs
            if (r["mod"] in ("E", "T") or r["obs"] in ("E", "T"))
            and (r["is_ap"] or (r["num"] is not None and r["num"] >= min_pass))
        ]
        if et_recs:
            best = et_recs[-1]
            return {
                **subj,
                "nombre_uc": nombre_uc,
                "approved": True,
                "nota_final": best["num"],
                "nota_display": "AP" if best["is_ap"] else str(best["num"]),
                "lapso_year": best["year"],
                "obs": best["obs"] or best["mod"],
            }

        # 3. Modular evaluation (with cumulative PER 'P' support):
        mod_slots = set(exp_mods) if exp_mods else set()
        if not mod_slots:
            for r in recs:
                if r["mod"] in ("1", "2", "3"):
                    mod_slots.add(r["mod"])

        per_recs = [
            r for r in recs
            if (r["mod"] == "P" or r["obs"] == "P") and r["num"] is not None and r["num"] > 0
        ]

        # Single-module or Trayecto 0 (mod='0')
        if len(mod_slots) <= 1:
            passed = [
                r for r in recs
                if (r["mod"] not in ("P",) and r["obs"] != "P")
                and (r["is_ap"] or (r["num"] is not None and r["num"] >= min_pass))
            ]
            if passed:
                best = passed[-1]
                return {
                    **subj,
                    "nombre_uc": nombre_uc,
                    "approved": True,
                    "nota_final": best["num"],
                    "nota_display": "AP" if best["is_ap"] else str(best["num"]),
                    "lapso_year": best["year"],
                    "obs": best["obs"],
                }
            # Check cumulative PER on single-module
            if per_recs:
                p_rec = per_recs[-1]
                base_recs = [
                    r for r in recs
                    if r is not p_rec and r["mod"] != "P" and r["obs"] != "P" and r["num"] is not None
                ]
                base_num = base_recs[-1]["num"] if base_recs else 0
                if p_rec["lapso"] and p_rec["lapso"] <= "2026-2":
                    final_num = _calc_per_formula(base_num, p_rec["num"])
                elif p_rec["num"] >= min_pass:
                    final_num = p_rec["num"]
                else:
                    final_num = min_pass if (base_num + p_rec["num"]) >= min_pass else (base_num + p_rec["num"])
                if final_num >= min_pass:
                    return {
                        **subj,
                        "nombre_uc": nombre_uc,
                        "approved": True,
                        "nota_final": final_num,
                        "nota_display": str(final_num),
                        "lapso_year": p_rec["year"],
                        "obs": "P",
                    }
            return {
                **subj,
                "nombre_uc": nombre_uc,
                "approved": False,
                "nota_final": None,
                "nota_display": "",
                "lapso_year": "",
                "obs": "",
            }

        # Multi-module subject (e.g., 2 or 3 modules):
        slot_best: Dict[str, Dict[str, Any]] = {}
        for r in recs:
            if r["mod"] in mod_slots:
                prev = slot_best.get(r["mod"])
                r_pass = r["is_ap"] or (r["num"] is not None and r["num"] >= 12)
                r_nonzero = r["is_ap"] or (r["num"] is not None and r["num"] > 0)
                if prev is None:
                    slot_best[r["mod"]] = r
                else:
                    prev_pass = prev["is_ap"] or (prev["num"] is not None and prev["num"] >= 12)
                    prev_nonzero = prev["is_ap"] or (prev["num"] is not None and prev["num"] > 0)
                    if r_pass and not prev_pass:
                        slot_best[r["mod"]] = r
                    elif r_pass == prev_pass:
                        if r_nonzero and not prev_nonzero:
                            slot_best[r["mod"]] = r
                        elif r_nonzero == prev_nonzero:
                            if r["lapso"] > prev["lapso"]:
                                slot_best[r["mod"]] = r
                            elif r["lapso"] == prev["lapso"] and (r["num"] or 0) > (prev["num"] or 0):
                                slot_best[r["mod"]] = r

        # Apply PER ('P')
        per_obs = ""
        if per_recs:
            p_rec = per_recs[-1]
            use_new_formula = bool(p_rec["lapso"] and p_rec["lapso"] <= "2026-2")
            if use_new_formula:
                mod_nums = []
                all_slots_resolved = True
                for slot in sorted(mod_slots):
                    cur = slot_best.get(slot)
                    if cur is None:
                        all_slots_resolved = False
                        break
                    if cur["num"] is not None:
                        mod_nums.append(cur["num"])
                    elif (cur.get("nota_raw") or "").strip().upper() == "IN":
                        mod_nums.append(0)
                    else:
                        all_slots_resolved = False
                        break

                if all_slots_resolved and mod_nums:
                    base_avg = round_half_up(sum(mod_nums) / len(mod_nums))
                    final_num = base_avg if base_avg >= min_pass else _calc_per_formula(base_avg, p_rec["num"])
                    if final_num >= min_pass:
                        return {
                            **subj,
                            "nombre_uc": nombre_uc,
                            "approved": True,
                            "nota_final": final_num,
                            "nota_display": str(final_num),
                            "lapso_year": p_rec["year"],
                            "obs": "P",
                        }
                elif p_rec["num"] >= min_pass:
                    failed_slots = [
                        (slot, slot_best[slot]["num"])
                        for slot in sorted(mod_slots)
                        if slot in slot_best and slot_best[slot]["num"] is not None and slot_best[slot]["num"] < min_pass
                    ]
                    if failed_slots:
                        target_slot, base_num = min(failed_slots, key=lambda x: x[1])
                        new_num = _calc_per_formula(base_num, p_rec["num"])
                        slot_best[target_slot] = {
                            **slot_best[target_slot],
                            "num": new_num,
                            "year": p_rec["year"] or slot_best[target_slot]["year"],
                            "obs": "P",
                        }
                        per_obs = "P"
                    else:
                        return {
                            **subj,
                            "nombre_uc": nombre_uc,
                            "approved": True,
                            "nota_final": p_rec["num"],
                            "nota_display": str(p_rec["num"]),
                            "lapso_year": p_rec["year"],
                            "obs": "P",
                        }
            else:
                if p_rec["num"] >= min_pass:
                    failed_slots = [
                        (slot, slot_best[slot]["num"])
                        for slot in sorted(mod_slots)
                        if slot in slot_best and slot_best[slot]["num"] is not None and slot_best[slot]["num"] < min_pass
                    ]
                    if failed_slots:
                        target_slot, base_num = min(failed_slots, key=lambda x: x[1])
                        new_num = min(20, base_num + p_rec["num"])
                        slot_best[target_slot] = {
                            **slot_best[target_slot],
                            "num": new_num,
                            "year": p_rec["year"] or slot_best[target_slot]["year"],
                            "obs": "P",
                        }
                        per_obs = "P"
                    else:
                        return {
                            **subj,
                            "nombre_uc": nombre_uc,
                            "approved": True,
                            "nota_final": p_rec["num"],
                            "nota_display": str(p_rec["num"]),
                            "lapso_year": p_rec["year"],
                            "obs": "P",
                        }
                else:
                    # Additive PER (< min_pass): applies to the subject's averaged modules to reach min_pass (12)
                    mod_nums = []
                    all_slots_resolved = True
                    for slot in sorted(mod_slots):
                        cur = slot_best.get(slot)
                        if cur is None:
                            all_slots_resolved = False
                            break
                        if cur["num"] is not None:
                            mod_nums.append(cur["num"])
                        elif (cur.get("nota_raw") or "").strip().upper() == "IN":
                            mod_nums.append(0)
                        else:
                            all_slots_resolved = False
                            break

                    if all_slots_resolved and mod_nums:
                        base_avg = round_half_up(sum(mod_nums) / len(mod_nums))
                        if base_avg + p_rec["num"] >= min_pass:
                            return {
                                **subj,
                                "nombre_uc": nombre_uc,
                                "approved": True,
                                "nota_final": min_pass,
                                "nota_display": str(min_pass),
                                "lapso_year": p_rec["year"],
                                "obs": "P",
                            }

        all_present = True
        nums: List[int] = []
        years: List[str] = []
        obs_list: List[str] = []
        has_ap = False

        for slot in sorted(mod_slots):
            cur = slot_best.get(slot)
            if cur is None:
                all_present = False
                break
            if cur["is_ap"]:
                has_ap = True
            elif cur["num"] is not None:
                nums.append(cur["num"])
            elif (cur.get("nota_raw") or "").strip().upper() == "IN":
                # Inasistente: el módulo cuenta como 0 dentro de la sumatoria
                nums.append(0)
            else:
                all_present = False
                break
            if cur["year"]:
                years.append(cur["year"])
            if cur["obs"]:
                obs_list.append(cur["obs"])

        if not all_present:
            return {
                **subj,
                "nombre_uc": nombre_uc,
                "approved": False,
                "nota_final": None,
                "nota_display": "",
                "lapso_year": "",
                "obs": "",
            }

        if has_ap and not nums:
            return {
                **subj,
                "nombre_uc": nombre_uc,
                "approved": True,
                "nota_final": None,
                "nota_display": "AP",
                "lapso_year": max(years) if years else "",
                "obs": obs_list[-1] if obs_list else "",
            }

        avg_num = round_half_up(sum(nums) / len(nums))
        if avg_num < min_pass:
            return {
                **subj,
                "nombre_uc": nombre_uc,
                "approved": False,
                "nota_final": None,
                "nota_display": "",
                "lapso_year": "",
                "obs": "",
            }
        if per_obs == "P" and per_recs[-1]["num"] < min_pass:
            avg_num = min_pass

        return {
            **subj,
            "nombre_uc": nombre_uc,
            "approved": True,
            "nota_final": avg_num,
            "nota_display": str(avg_num),
            "lapso_year": max(years) if years else "",
            "obs": obs_list[-1] if obs_list else "",
        }

    # Resolve all subjects in pensum
    resolved_all = [resolve_subject(s) for s in subjects]

    # Enforce DXC Trayecto 1 prerequisites: Matemática I -> II, Contabilidad I -> II, Logística I -> II
    if pensum == "DXC":
        by_cod = {s["cod_mat"]: s for s in resolved_all}
        for pre_cod, post_cod in [("DRANC", "DRAOC"), ("DRAJC", "DRAKC"), ("DRAPC", "DRAQC")]:
            if pre_cod in by_cod and post_cod in by_cod and not by_cod[pre_cod]["approved"]:
                by_cod[post_cod]["approved"] = False
                by_cod[post_cod]["nota_final"] = None
                by_cod[post_cod]["nota_display"] = ""

    # Enforce Proyecto Socio Integrador/Tecnológico as limiting condition between Trayectos
    def _proyecto_approved(trayecto_num: int) -> bool:
        proys = [
            s for s in resolved_all
            if s["trayecto"] == trayecto_num and "PROYECTO SOCIO" in (s["descrip2"] or "").upper()
        ]
        return all(p["approved"] for p in proys) if proys else True

    # Determine target trayectos based on nivel ('TSU' vs 'SUP')
    grado_sup = cfg["grado_sup"]

    if nivel == "TSU":
        t0_subjs = [s for s in resolved_all if s["trayecto"] == 0 and s["grado"] == "T"]
        t1_subjs = [s for s in resolved_all if s["trayecto"] == 1 and s["grado"] == "T"]
        t2_subjs = [s for s in resolved_all if s["trayecto"] == 2 and s["grado"] == "T"]

        # Special rule for Turismo (GXC) Prácticas Profesionales before 2027
        if pensum == "GXC":
            _apply_turismo_practicas_rule(t1_subjs + t2_subjs, max_lapso)

        t0_ok = all(s["approved"] for s in t0_subjs) if t0_subjs else True
        t1_ok = all(s["approved"] for s in t1_subjs) if t1_subjs else False
        t2_ok = all(s["approved"] for s in t2_subjs) if t2_subjs else False

        is_complete = bool(t1_subjs and t2_subjs and t0_ok and t1_ok and t2_ok)
        trayectos_display = [
            (0, t0_subjs),
            (1, t1_subjs),
            (2, t2_subjs),
        ]
        uc_tsu = sum(s["creditos"] for s in t0_subjs + t1_subjs + t2_subjs if s["approved"])
        uc_sup = 0
        has_full_t0_t4 = False
        is_transicion_prosecucion = False
    else:
        # SUP (Ingeniería o Licenciatura): el egreso se determina por T3 y T4.
        # Solo los estudiantes sin TSU interno usan el Trayecto 0 superior como
        # transición/prosecución. Las materias T1/T2 no forman parte del cómputo SUP.
        t0_tsu = [s for s in resolved_all if s["trayecto"] == 0 and s["grado"] == "T"]
        t1_subjs = [s for s in resolved_all if s["trayecto"] == 1 and s["grado"] == "T"]
        t2_subjs = [s for s in resolved_all if s["trayecto"] == 2 and s["grado"] == "T"]
        t0_sup = [s for s in resolved_all if s["trayecto"] == 0 and s["grado"] == grado_sup]
        t3_subjs = [s for s in resolved_all if s["trayecto"] == 3 and s["grado"] == grado_sup]
        t4_subjs = [s for s in resolved_all if s["trayecto"] == 4 and s["grado"] == grado_sup]

        if pensum == "GXC":
            _apply_turismo_practicas_rule(t3_subjs + t4_subjs, max_lapso)

        has_tsu_internal = bool(t1_subjs and t2_subjs and all(s["approved"] for s in t1_subjs + t2_subjs))
        has_t0_sup = bool(t0_sup and all(s["approved"] for s in t0_sup))

        t3_ok = bool(t3_subjs and all(s["approved"] for s in t3_subjs))
        t4_ok = bool(t4_subjs and all(s["approved"] for s in t4_subjs))

        # Ruta normal / prosecución: T3 y T4 completos determinan el egreso SUP.
        # Si además cursó T0 superior sin TSU interno, se marca como transición.
        is_complete = t3_ok and t4_ok
        has_full_t0_t4 = has_tsu_internal and t3_ok and t4_ok
        is_transicion_prosecucion = (not has_tsu_internal) and has_t0_sup and t3_ok and t4_ok

        trayectos_display = []
        if is_transicion_prosecucion:
            trayectos_display.append((0, t0_sup))
        trayectos_display.extend([(3, t3_subjs), (4, t4_subjs)])

        uc_tsu = 0
        sup_items = (t0_sup if is_transicion_prosecucion else []) + t3_subjs + t4_subjs
        uc_sup = sum(s["creditos"] for s in sup_items if s["approved"])

    # Compute per-trayecto IRA and overall Certificate IRA (weighted by UC)
    trayecto_stats = {}
    all_cert_num_uc = 0
    all_cert_weighted = 0
    for t_num, s_list in trayectos_display:
        t_uc = sum(s["creditos"] for s in s_list if s["approved"])
        w_sum = sum(s["creditos"] * s["nota_final"] for s in s_list if s["approved"] and s["nota_final"] is not None)
        w_uc = sum(s["creditos"] for s in s_list if s["approved"] and s["nota_final"] is not None)
        t_ira = round(w_sum / w_uc, 3) if w_uc > 0 else 0.0
        trayecto_stats[t_num] = {"uc": t_uc, "ira": t_ira}

        all_cert_num_uc += w_uc
        all_cert_weighted += w_sum

    ira_certificado = round(all_cert_weighted / all_cert_num_uc, 3) if all_cert_num_uc > 0 else 0.0

    target_keys = {s["key"] for _, s_list in trayectos_display for s in s_list}
    nivel_numeric_grades = [
        r["num"]
        for k in target_keys
        for r in grades_by_key.get(k, [])
        if r["num"] is not None
    ]
    if nivel_numeric_grades:
        ira_historico = round(sum(nivel_numeric_grades) / len(nivel_numeric_grades), 3)
        ira_hist_sum = sum(nivel_numeric_grades)
        ira_hist_count = len(nivel_numeric_grades)
    else:
        ira_hist_sum = sum(all_numeric_grades)
        ira_hist_count = len(all_numeric_grades)
    ira_certificado = ira_historico

    subj_by_key = {s["key"]: s for s in subjects}
    historial_desglosado = []
    for nr in notas_rows:
        cm = (nr["cod_mat"] or "").strip().upper()
        nota_str = (nr["nota"] or "").strip()
        lapso = (nr["lapso"] or "").strip()
        tiplap = (nr["tiplap"] or "").strip().upper()
        obs = tiplap
        if not obs and len(cm) >= 5 and cm[1] in ("E", "T", "P"):
            obs = cm[1]
        num_val, is_ap = parse_grade(nota_str)
        s_info = subj_by_key.get(subject_key(cm))
        is_mod_partial = bool(s_info and len(s_info.get("expected_modules") or []) > 1 and len(cm) >= 2 and cm[1] in ("1", "2", "3"))
        if s_info and "PROYECTO SOCIO" in s_info["descrip2"].upper() and s_info["trayecto"] >= 1 and not is_mod_partial:
            min_p = 10 if (pensum in ("MXC", "EXC", "TXC") and "2009-1" <= lapso < "2012-1") else 16
        else:
            min_p = 10 if (pensum in ("MXC", "EXC", "TXC") and "2009-1" <= lapso <= "2016-1") else (12 if is_mod_partial else (s_info["aprobatori"] if s_info else 12))
        if is_ap or (num_val is not None and num_val >= min_p):
            estado = "APROBADA"
        elif num_val is not None:
            estado = "REPROBADA"
        else:
            estado = nota_str or "N/A"
        historial_desglosado.append({
            "lapso": lapso,
            "cod_mat": cm,
            "nombre_uc": s_info["descrip2"] if s_info else cm,
            "trayecto": s_info["trayecto"] if s_info else "-",
            "nota": nota_str,
            "num": num_val,
            "obs": obs,
            "estado": estado,
        })

    return {
        "cedula": alu["cedula"],
        "nombre": (alu["nombre"] or "").strip(),
        "pensum": pensum,
        "carrera": carrera,
        "nivel": nivel,
        "condicion": "COMPLETO" if is_complete else "INCOMPLETO",
        "max_lapso": max_lapso,
        "ira_historico": ira_historico,
        "ira_historico_sum": ira_hist_sum,
        "ira_historico_count": ira_hist_count,
        "ira_certificado": ira_certificado,
        "uc_tsu": uc_tsu,
        "uc_sup": uc_sup,
        "uc_total": (uc_tsu + uc_sup) if nivel != "TSU" else uc_tsu,
        "has_full_t0_t4": has_full_t0_t4,
        "is_transicion_prosecucion": is_transicion_prosecucion,
        "has_malla1_txc": bool(malla1_map),
        "malla1_txc_saved": malla1_map,
        "nucleo": "Núcleo Puerto Cabello",
        "mencion_honorifica": compute_mencion_honorifica(is_complete, ira_certificado, historial_desglosado, target_keys),
        "trayectos": trayectos_display,
        "trayecto_stats": trayecto_stats,
        "historial_desglosado": historial_desglosado,
    }


def _apply_turismo_practicas_rule(subjs: List[Dict[str, Any]], max_lapso: str) -> None:
    """Mark Turismo professional-practice subjects as AP before the 2027 plan change."""
    if max_lapso >= "2027-1":
        return
    for subj in subjs:
        nombre = (subj.get("descrip2") or "").upper()
        if "PRACTICA PROFESIONAL" in nombre or "PRÁCTICA PROFESIONAL" in nombre:
            subj["approved"] = True
            subj["nota_final"] = None
            subj["nota_display"] = "AP"
            subj["lapso_year"] = max_lapso
            subj["obs"] = "AP"


def ensure_coef_table(conn: sqlite3.Connection) -> None:
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS coef_students (
            cedula TEXT NOT NULL,
            pensum TEXT NOT NULL,
            nivel TEXT NOT NULL,
            nombre TEXT NOT NULL,
            nucleo TEXT NOT NULL DEFAULT 'Núcleo COEF',
            max_lapso TEXT NOT NULL,
            uc_total INTEGER NOT NULL,
            ira_certificado REAL NOT NULL,
            ira_historico REAL NOT NULL,
            payload_json TEXT NOT NULL,
            PRIMARY KEY (cedula, pensum, nivel)
        )
        """
    )
    conn.commit()


def get_coef_student(
    conn: sqlite3.Connection,
    cedula: str,
    pensum: str,
    nivel: str,
) -> Optional[Dict[str, Any]]:
    ensure_coef_table(conn)
    ced_clean = cedula.strip().upper().replace("-", "").replace(".", "")
    row = conn.execute(
        """
        SELECT payload_json, nucleo
        FROM coef_students
        WHERE UPPER(REPLACE(REPLACE(cedula, '-', ''), '.', '')) = ?
          AND pensum = ? AND nivel = ?
        LIMIT 1
        """,
        (ced_clean, pensum, nivel),
    ).fetchone()
    if not row:
        return None
    data = json.loads(row["payload_json"])
    data["trayectos"] = [(int(t), lst) for t, lst in data["trayectos"]]
    data["trayecto_stats"] = {int(k): v for k, v in data["trayecto_stats"].items()}
    data["nucleo"] = row["nucleo"] or "Núcleo COEF"
    return data


def find_graduates(
    pensum: Optional[str] = None,
    nivel: str = "TSU",
    lapso_filter: Optional[str] = None,
    cedula_query: Optional[str] = None,
    limit: int = 200,
) -> List[Dict[str, Any]]:
    """
    Search and validate students returning only COMPLETO (graduated) records.
    """
    conn = get_conn()
    ensure_coef_table(conn)
    pensums_to_check = [pensum] if pensum and pensum in PNF_CONFIG else list(PNF_CONFIG.keys())
    results: List[Dict[str, Any]] = []
    seen_keys = set()

    # Include COEF students matching filters
    coef_rows = conn.execute(
        "SELECT cedula, nombre, pensum, nivel, nucleo, max_lapso, uc_total, ira_certificado, ira_historico FROM coef_students WHERE nivel = ?",
        (nivel,),
    ).fetchall()
    q_ced_clean = (cedula_query or "").strip().upper().replace("-", "").replace(".", "")
    q_raw_up = (cedula_query or "").strip().upper()
    for cr in coef_rows:
        if cr["pensum"] not in pensums_to_check:
            continue
        if lapso_filter and lapso_filter.strip() and not cr["max_lapso"].startswith(lapso_filter.strip()):
            continue
        if q_ced_clean:
            c_clean = cr["cedula"].upper().replace("-", "").replace(".", "")
            if q_ced_clean not in c_clean and q_raw_up not in cr["nombre"].upper():
                continue
        cfg_c = PNF_CONFIG[cr["pensum"]]
        results.append({
            "cedula": cr["cedula"],
            "nombre": cr["nombre"],
            "pensum": cr["pensum"],
            "pnf_nombre": cfg_c["nombre"],
            "nivel": cr["nivel"],
            "titulo": cfg_c["titulo_tsu_desc"] if nivel == "TSU" else cfg_c["titulo_sup_desc"],
            "max_lapso": cr["max_lapso"],
            "ira_historico": cr["ira_historico"],
            "ira_certificado": cr["ira_certificado"],
            "uc_total": cr["uc_total"],
            "has_full_t0_t4": False,
            "is_transicion_prosecucion": False,
            "has_malla1_txc": False,
            "malla1_txc_saved": {},
            "nucleo": cr["nucleo"] or "Núcleo COEF",
            "mencion_honorifica": "",
        })
        seen_keys.add((cr["cedula"], cr["pensum"], cr["nivel"]))

    for p in pensums_to_check:
        cfg = PNF_CONFIG[p]
        if cfg.get("solo_tsu") and nivel != "TSU":
            continue
        car = cfg["carrera"]
        cache = load_pensum_structure(conn, p)

        # Fast candidate pre-filter via SQL using indexed notas + alumno
        if cedula_query:
            q_raw = f"%{cedula_query.strip().upper()}%"
            q_clean = f"%{cedula_query.strip().upper().replace('-', '').replace('.', '')}%"
            cands = conn.execute(
                """
                SELECT DISTINCT a.cedula
                FROM alumno a
                JOIN notas n ON n.codigo = a.cedula AND n.carrera = ?
                WHERE (UPPER(REPLACE(REPLACE(a.cedula, '-', ''), '.', '')) LIKE ? OR UPPER(a.nombre) LIKE ?)
                LIMIT 500
                """,
                (car, q_clean, q_raw),
            ).fetchall()
        else:
            if cfg.get("tipo") == "PTF":
                sample_keys = [
                    s["cod_mat_raw"] for s in cache["subjects"]
                    if s["semestre"] == 6
                ]
            else:
                # Pre-filter candidates who have at least some subjects in Trayecto 2 (TSU) or Trayecto 4 (SUP)
                target_t = 2 if nivel == "TSU" else 4
                grado_target = "T" if nivel == "TSU" else cfg["grado_sup"]
                sample_keys = [
                    s["cod_mat_raw"] for s in cache["subjects"]
                    if s["trayecto"] == target_t and s["grado"] == grado_target
                ]
            if not sample_keys:
                continue
            anchor_suf = sample_keys[0][2:]
            cands = conn.execute(
                """
                SELECT DISTINCT codigo AS cedula
                FROM notas
                WHERE carrera = ? AND substr(cod_mat, 3) = ?
                """,
                (car, anchor_suf),
            ).fetchall()

        for row in cands:
            if (row["cedula"], p, nivel) in seen_keys:
                continue
            ev = evaluate_student(conn, row["cedula"], p, nivel=nivel, pensum_cache=cache)
            if not ev or ev["condicion"] != "COMPLETO":
                continue
            if lapso_filter and lapso_filter.strip() and not ev["max_lapso"].startswith(lapso_filter.strip()):
                continue
            results.append(
                {
                    "cedula": ev["cedula"],
                    "nombre": ev["nombre"],
                    "pensum": ev["pensum"],
                    "pnf_nombre": cfg["nombre"],
                    "nivel": ev["nivel"],
                    "titulo": cfg["titulo_tsu_desc"] if nivel == "TSU" else cfg["titulo_sup_desc"],
                    "max_lapso": ev["max_lapso"],
                    "ira_historico": ev["ira_historico"],
                    "ira_certificado": ev["ira_certificado"],
                    "uc_total": ev["uc_total"],
                    "has_full_t0_t4": ev.get("has_full_t0_t4", False),
                    "is_transicion_prosecucion": ev.get("is_transicion_prosecucion", False),
                    "has_malla1_txc": ev.get("has_malla1_txc", False),
                    "malla1_txc_saved": ev.get("malla1_txc_saved", {}),
                    "nucleo": ev.get("nucleo", "Núcleo Puerto Cabello"),
                    "mencion_honorifica": ev.get("mencion_honorifica", ""),
                }
            )
            if len(results) >= limit:
                conn.close()
                return results

    conn.close()
    return results


def diagnose_student_search(
    pensum: Optional[str],
    nivel: str,
    cedula_query: str,
) -> List[Dict[str, Any]]:
    """
    When a user searches by cedula/name and no COMPLETO match is found,
    return diagnostic info explaining their INCOMPLETO status and missing subjects.
    """
    conn = get_conn()
    q_clean = cedula_query.strip().upper().replace("-", "").replace(".", "")
    q = f"%{q_clean}%"
    pensums_to_check = [pensum] if pensum and pensum in PNF_CONFIG else list(PNF_CONFIG.keys())
    diags: List[Dict[str, Any]] = []

    for p in pensums_to_check:
        cfg = PNF_CONFIG[p]
        car = cfg["carrera"]
        cands = conn.execute(
            """
            SELECT DISTINCT a.cedula
            FROM alumno a
            JOIN notas n ON n.codigo = a.cedula AND n.carrera = ?
            WHERE (UPPER(REPLACE(REPLACE(a.cedula, '-', ''), '.', '')) LIKE ? OR UPPER(a.nombre) LIKE ?)
            LIMIT 10
            """,
            (car, q, q),
        ).fetchall()
        if not cands:
            continue
        cache = load_pensum_structure(conn, p)
        for row in cands:
            ev = evaluate_student(conn, row["cedula"], p, nivel=nivel, pensum_cache=cache)
            if not ev:
                continue
            other_nivel = "SUP" if nivel == "TSU" else "TSU"
            ev_other = evaluate_student(conn, row["cedula"], p, nivel=other_nivel, pensum_cache=cache)
            other_complete = bool(ev_other and ev_other["condicion"] == "COMPLETO")
            other_missing = [
                f"T{t}: {s['nombre_uc']}"
                for t, lst in (ev_other["trayectos"] if ev_other else [])
                for s in lst
                if not s["approved"]
            ]
            missing = [
                f"T{t}: {s['nombre_uc']}"
                for t, lst in ev["trayectos"]
                for s in lst
                if not s["approved"]
            ]
            has_pre_2017 = any(
                (h.get("lapso") or "") <= "2016-3"
                for h in ev["historial_desglosado"]
                if h.get("lapso")
            )
            missing_keys = {
                s["key"]
                for _, lst in ev["trayectos"]
                for s in lst
                if not s["approved"]
            }
            txc_malla1_eligible = bool(
                p == "TXC"
                and nivel == "TSU"
                and has_pre_2017
                and (missing_keys & set(TXC_MALLA1_SLOTS.keys()) or ev.get("has_malla1_txc"))
            )
            diags.append({
                "cedula": ev["cedula"],
                "nombre": ev["nombre"],
                "pensum": ev["pensum"],
                "pnf_nombre": cfg["nombre"],
                "nivel": ev["nivel"],
                "condicion": ev["condicion"],
                "missing_count": len(missing),
                "missing": missing[:8],
                "other_complete": other_complete,
                "other_nivel": other_nivel,
                "other_titulo": (cfg["titulo_tsu_desc"] if other_nivel == "TSU" else cfg["titulo_sup_desc"]),
                "other_missing_count": len(other_missing),
                "other_missing": other_missing[:8],
                "txc_malla1_eligible": txc_malla1_eligible,
                "txc_malla1_saved": ev.get("malla1_txc_saved", {}),
            })
    conn.close()
    return diags


def ensure_grado_table(conn: sqlite3.Connection) -> None:
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS solicitudes_grado (
            cedula TEXT NOT NULL,
            pensum TEXT NOT NULL,
            nivel TEXT NOT NULL,
            lapso_grado TEXT NOT NULL,
            marcado_en TEXT NOT NULL,
            modalidad TEXT NOT NULL DEFAULT 'Acto de Grado',
            PRIMARY KEY (cedula, pensum, nivel, lapso_grado)
        )
        """
    )
    try:
        conn.execute("ALTER TABLE solicitudes_grado ADD COLUMN modalidad TEXT NOT NULL DEFAULT 'Acto de Grado'")
    except sqlite3.OperationalError:
        pass
    conn.commit()


TXC_MALLA1_SLOTS: Dict[str, Dict[str, str]] = {
    "TAXC": {
        "slot": "TAXC",
        "cod_mat_malla2": "TRAXC",
        "nombre_malla1": "COMPUTACIÓN",
        "nombre_malla2": "COMUNITARIA Y AMBIENTE",
    },
    "TAYC": {
        "slot": "TAYC",
        "cod_mat_malla2": "TRAYC",
        "nombre_malla1": "ESTADÍSTICA",
        "nombre_malla2": "PLANIFICACIÓN Y CONTROL",
    },
    "TBDC": {
        "slot": "TBDC",
        "cod_mat_malla2": "TRBDC",
        "nombre_malla1": "MECANISMO",
        "nombre_malla2": "ARTE Y CULTURA",
    },
}


def ensure_malla1_txc_table(conn: sqlite3.Connection) -> None:
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS malla1_txc_notas (
            cedula TEXT NOT NULL,
            slot TEXT NOT NULL,
            nombre_uc TEXT NOT NULL,
            nota TEXT NOT NULL,
            lapso TEXT NOT NULL,
            seccion TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            PRIMARY KEY (cedula, slot)
        )
        """
    )
    conn.commit()


def get_malla1_txc_notas(conn: sqlite3.Connection, cedula: str) -> Dict[str, Dict[str, str]]:
    ensure_malla1_txc_table(conn)
    rows = conn.execute(
        "SELECT slot, nombre_uc, nota, lapso, seccion FROM malla1_txc_notas WHERE cedula = ?",
        (cedula,),
    ).fetchall()
    return {
        r["slot"]: {
            "nombre_uc": r["nombre_uc"],
            "nota": r["nota"],
            "lapso": r["lapso"],
            "seccion": r["seccion"],
        }
        for r in rows
    }


def save_malla1_txc_notas(cedula: str, items: List[Dict[str, str]]) -> Dict[str, Any]:
    conn = get_conn()
    ensure_malla1_txc_table(conn)
    now_iso = datetime.now().isoformat(timespec="seconds")
    ced_clean = cedula.strip().upper()
    saved = 0
    for it in items:
        slot = (it.get("slot") or "").strip().upper()
        if slot not in TXC_MALLA1_SLOTS:
            continue
        nota = (it.get("nota") or "").strip().upper()
        lapso = (it.get("lapso") or "").strip()
        seccion = (it.get("seccion") or "").strip()
        nombre_uc = TXC_MALLA1_SLOTS[slot]["nombre_malla1"]
        if not nota:
            conn.execute(
                "DELETE FROM malla1_txc_notas WHERE cedula = ? AND slot = ?",
                (ced_clean, slot),
            )
        else:
            conn.execute(
                """
                INSERT OR REPLACE INTO malla1_txc_notas
                (cedula, slot, nombre_uc, nota, lapso, seccion, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (ced_clean, slot, nombre_uc, nota, lapso, seccion, now_iso),
            )
            saved += 1
    conn.commit()
    res = get_malla1_txc_notas(conn, ced_clean)
    conn.close()
    return {"ok": True, "cedula": ced_clean, "saved": saved, "items": res}


def toggle_grado_request(
    cedula: str,
    pensum: str,
    nivel: str,
    lapso_grado: str,
    marcado: bool,
    modalidad: str = "Acto de Grado",
) -> bool:
    from datetime import datetime
    conn = get_conn()
    ensure_grado_table(conn)
    ced = cedula.strip().upper()
    pen = pensum.strip().upper()
    niv = nivel.strip().upper()
    lap = (lapso_grado or "2026-2").strip()
    mod_clean = "Secretaría" if "secre" in (modalidad or "").lower() else "Acto de Grado"
    if marcado:
        conn.execute(
            """
            INSERT OR REPLACE INTO solicitudes_grado (cedula, pensum, nivel, lapso_grado, marcado_en, modalidad)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (ced, pen, niv, lap, datetime.now().isoformat(timespec="seconds"), mod_clean),
        )
    else:
        conn.execute(
            """
            DELETE FROM solicitudes_grado
            WHERE cedula = ? AND pensum = ? AND nivel = ? AND lapso_grado = ?
            """,
            (ced, pen, niv, lap),
        )
    conn.commit()
    conn.close()
    return marcado


def get_grado_keys(conn: sqlite3.Connection, lapso_grado: str = "2026-2") -> set:
    ensure_grado_table(conn)
    rows = conn.execute(
        "SELECT cedula, pensum, nivel FROM solicitudes_grado WHERE lapso_grado = ?",
        ((lapso_grado or "2026-2").strip(),),
    ).fetchall()
    return {(r["cedula"], r["pensum"], r["nivel"]) for r in rows}


def get_grado_modalidades(conn: sqlite3.Connection, lapso_grado: str = "2026-2") -> Dict[Tuple[str, str, str], str]:
    ensure_grado_table(conn)
    rows = conn.execute(
        "SELECT cedula, pensum, nivel, modalidad FROM solicitudes_grado WHERE lapso_grado = ?",
        ((lapso_grado or "2026-2").strip(),),
    ).fetchall()
    return {(r["cedula"], r["pensum"], r["nivel"]): (r["modalidad"] or "Acto de Grado") for r in rows}


def get_grado_report_list(
    lapso_grado: str = "2026-2",
    pensum: Optional[str] = None,
    nivel: Optional[str] = None,
    pensums: Optional[List[str]] = None,
    order_by: str = "nombre",
    modalidad: Optional[str] = None,
) -> List[Dict[str, Any]]:
    conn = get_conn()
    ensure_grado_table(conn)
    sql = "SELECT cedula, pensum, nivel, lapso_grado, marcado_en, COALESCE(modalidad, 'Acto de Grado') AS modalidad FROM solicitudes_grado WHERE lapso_grado = ?"
    params: List[Any] = [(lapso_grado or "2026-2").strip()]
    if pensums:
        valid_p = [p.strip().upper() for p in pensums if p.strip().upper() in PNF_CONFIG]
        if valid_p:
            placeholders = ",".join("?" for _ in valid_p)
            sql += f" AND pensum IN ({placeholders})"
            params.extend(valid_p)
    elif pensum and pensum in PNF_CONFIG:
        sql += " AND pensum = ?"
        params.append(pensum)
    if nivel and nivel in ("TSU", "SUP"):
        sql += " AND nivel = ?"
        params.append(nivel)
    if modalidad and modalidad.strip() and modalidad.strip().upper() != "ALL":
        mod_val = "Secretaría" if "secre" in modalidad.lower() else "Acto de Grado"
        sql += " AND COALESCE(modalidad, 'Acto de Grado') = ?"
        params.append(mod_val)
    sql += " ORDER BY pensum, nivel, cedula"

    marked = conn.execute(sql, params).fetchall()
    caches: Dict[str, Any] = {}
    items: List[Dict[str, Any]] = []
    for m in marked:
        pen = m["pensum"]
        if pen not in PNF_CONFIG:
            continue
        if pen not in caches:
            caches[pen] = load_pensum_structure(conn, pen)
        ev = evaluate_student(conn, m["cedula"], pen, nivel=m["nivel"], pensum_cache=caches[pen])
        if not ev:
            continue
        cfg = PNF_CONFIG[pen]
        items.append({
            "cedula": ev["cedula"],
            "nombre": ev["nombre"],
            "pensum": pen,
            "pnf_nombre": cfg["nombre"],
            "nivel": ev["nivel"],
            "titulo": cfg["titulo_tsu_desc"] if ev["nivel"] == "TSU" else cfg["titulo_sup_desc"],
            "max_lapso": ev["max_lapso"],
            "uc_total": ev["uc_total"],
            "ira_historico": ev["ira_historico"],
            "ira_certificado": ev["ira_certificado"],
            "condicion": ev["condicion"],
            "lapso_grado": m["lapso_grado"],
            "marcado_en": m["marcado_en"],
            "modalidad_grado": m["modalidad"] or "Acto de Grado",
            "nucleo": ev.get("nucleo", "Núcleo Puerto Cabello"),
            "mencion_honorifica": ev.get("mencion_honorifica", ""),
        })
    conn.close()
    if order_by == "ira_carrera":
        items.sort(key=lambda x: (x["pensum"], x["nivel"], -x["ira_certificado"], x["nombre"]))
    elif order_by == "ira_general":
        items.sort(key=lambda x: (-x["ira_certificado"], x["nombre"]))
    else:
        items.sort(key=lambda x: (x["pensum"], x["nivel"], x["nombre"]))
    return items


def get_ubicacion_rango_data(
    cedula: str,
    pensum: str,
    nivel: str,
    lapso_grado: str = "2026-2",
) -> Optional[Dict[str, Any]]:
    """Return rank and promotion averages for the Ubicación y Rango certificate."""
    ced_clean = cedula.strip().upper()
    items = get_grado_report_list(
        lapso_grado=lapso_grado,
        pensum=pensum,
        nivel=nivel,
        order_by="ira_carrera",
    )
    target = next((item for item in items if item["cedula"].upper() == ced_clean), None)

    if not target:
        items = find_graduates(pensum=pensum, nivel=nivel, limit=2000)
        items.sort(key=lambda item: (-item["ira_certificado"], item["nombre"]))
        target = next((item for item in items if item["cedula"].upper() == ced_clean), None)

    if not target or not items:
        return None

    position = next(i for i, item in enumerate(items, 1) if item["cedula"].upper() == ced_clean)
    ira_promotion = round(sum(item["ira_certificado"] for item in items) / len(items), 2)
    return {
        **target,
        "posicion": position,
        "total_promo": len(items),
        "ira_promocion": ira_promotion,
    }


def suggest_ptf_enrollment(
    cedula_query: str,
    pensum: Optional[str] = None,
) -> Optional[Dict[str, Any]]:
    """
    Calculate which subjects a PTF student (AXC/RXC) can enroll in for the next semester:
    - Enforces subject prerequisites (prereqs) and UC thresholds (PTF_MIN_UC, Sem 6 all S1..S5 approved).
    - Max UC = 22, or 24 if ira_historico > 15.0.
    """
    conn = get_conn()
    q_clean = cedula_query.strip().upper().replace("-", "").replace(".", "")
    ptf_pensums = [pensum] if pensum in ("AXC", "RXC") else ["RXC", "AXC"]

    target_ced = None
    target_pen = None
    for p in ptf_pensums:
        car = PNF_CONFIG[p]["carrera"]
        row = conn.execute(
            """
            SELECT DISTINCT a.cedula
            FROM alumno a
            JOIN notas n ON n.codigo = a.cedula AND n.carrera = ?
            WHERE UPPER(REPLACE(REPLACE(a.cedula, '-', ''), '.', '')) LIKE ?
            LIMIT 1
            """,
            (car, f"%{q_clean}%"),
        ).fetchone()
        if row:
            target_ced = row["cedula"]
            target_pen = p
            break

    if not target_ced or not target_pen:
        conn.close()
        return None

    cache = load_pensum_structure(conn, target_pen)
    ev = evaluate_student(conn, target_ced, target_pen, nivel="TSU", pensum_cache=cache)
    conn.close()
    if not ev:
        return None

    # Build lookup of all subjects across Semesters 0..6
    all_subjs: List[Dict[str, Any]] = []
    by_key: Dict[str, Dict[str, Any]] = {}
    for _, lst in ev["trayectos"]:
        for s in lst:
            all_subjs.append(s)
            by_key[s["key"]] = s

    # Also include Semestre 0 subjects if not in trayectos (not yet taken)
    if not any(s["semestre"] == 0 for s in all_subjs):
        pass

    uc_aprobadas = sum(s["creditos"] for s in all_subjs if s["approved"] and s["semestre"] >= 1)
    s1_to_5_ok = all(s["approved"] for s in all_subjs if 1 <= s["semestre"] <= 5)
    max_uc = 24 if ev["ira_historico"] > 15.0 else 22
    min_uc_map = PTF_MIN_UC.get(target_pen, {})

    conn_p = get_conn()
    paralelos = get_ptf_paralelos(conn_p, ev["cedula"], target_pen)
    conn_p.close()

    disponibles = []
    bloqueadas = []
    uc_acum = 0

    for s in sorted(all_subjs, key=lambda x: (x["semestre"], x["id"])):
        if s["approved"]:
            continue
        motivos = []
        # 1. Subject prerequisites
        for pre_k in s.get("prereqs", []):
            pre_s = by_key.get(pre_k)
            if pre_s and not pre_s["approved"]:
                motivos.append(f"Falta {pre_s['cod_mat']} ({pre_s['descrip2']})")
        # 2. UC threshold prerequisite
        req_uc = min_uc_map.get(s["key"], 0)
        if req_uc > 0 and uc_aprobadas < req_uc:
            motivos.append(f"Requiere {req_uc} UC aprobadas (tiene {uc_aprobadas})")
        # 3. Semestre 6 requires all S1..S5 approved
        if s["semestre"] == 6 and not s1_to_5_ok:
            motivos.append("Requiere todas las materias de Semestres 1–5 aprobadas")

        is_paralelo = s["cod_mat"] in paralelos
        entry = {
            "semestre": s["semestre"],
            "cod_rector": s["cod_rector"],
            "cod_mat": s["cod_mat"],
            "nombre_uc": s["nombre_uc"],
            "creditos": s["creditos"],
            "paralelo": is_paralelo,
        }
        if motivos and not is_paralelo:
            entry["motivos"] = motivos
            bloqueadas.append(entry)
        else:
            if motivos and is_paralelo:
                entry["paralelo_motivos"] = motivos
            fits = (uc_acum + s["creditos"]) <= max_uc
            if fits:
                uc_acum += s["credititos"]
            entry["recomendada"] = fits
            disponibles.append(entry)

    return {
        "cedula": ev["cedula"],
        "nombre": ev["nombre"],
        "pensum": target_pen,
        "pnf_nombre": PNF_CONFIG[target_pen]["nombre"],
        "secciones": PNF_CONFIG[target_pen]["secciones"],
        "condicion": ev["condicion"],
        "ira_historico": ev["ira_historico"],
        "excepcion_ira": ev["ira_historico"] > 15.0,
        "max_uc": max_uc,
        "uc_aprobadas": uc_aprobadas,
        "uc_recomendadas": uc_acum,
        "paralelos_count": len(paralelos),
        "disponibles": disponibles,
        "bloqueadas": bloqueadas,
    }


def ensure_paralelos_table(conn: sqlite3.Connection) -> None:
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS paralelos_ptf (
            cedula TEXT NOT NULL,
            pensum TEXT NOT NULL,
            cod_mat TEXT NOT NULL,
            marcado_en TEXT NOT NULL,
            PRIMARY KEY (cedula, pensum, cod_mat)
        )
        """
    )
    conn.commit()


def get_ptf_paralelos(conn: sqlite3.Connection, cedula: str, pensum: str) -> set:
    ensure_paralelos_table(conn)
    rows = conn.execute(
        "SELECT cod_mat FROM paralelos_ptf WHERE cedula = ? AND pensum = ?",
        (cedula.strip().upper(), pensum.strip().upper()),
    ).fetchall()
    return {r["cod_mat"] for r in rows}


def toggle_ptf_paralelo(
    cedula: str,
    pensum: str,
    cod_mat: str,
    marcado: bool,
) -> Tuple[bool, str]:
    """
    Toggle (mark/unmark) a PTF subject as parallel for a student.
    """
    from datetime import datetime
    conn = get_conn()
    ensure_paralelos_table(conn)
    ced = cedula.strip().upper()
    pen = pensum.strip().upper()
    cod = cod_mat.strip().upper()
    if marcado:
        conn.execute(
            """
            INSERT OR REPLACE INTO paralelos_ptf (cedula, pensum, cod_mat, marcado_en)
            VALUES (?, ?, ?, ?)
            """,
            (ced, pen, cod, datetime.now().isoformat(timespec="seconds")),
        )
    else:
        conn.execute(
            """
            DELETE FROM paralelos_ptf
            WHERE cedula = ? AND pensum = ? AND cod_mat = ?
            """,
            (ced, pen, cod),
        )
    conn.commit()
    conn.close()
    return marcado, cod_mat


def get_paralelo_report_list(
    lapso_grado: str = "2026-2",
    pensum: Optional[str] = None,
    nivel: Optional[str] = None,
    pensums: Optional[List[str]] = None,
    order_by: str = "nombre",
) -> List[Dict[str, Any]]:
    conn = get_conn()
    ensure_paralelos_table(conn)
    sql = "SELECT cedula, pensum, cod_mat, marcado_en FROM paralelos_ptf"
    params: List[Any] = []
    if pensums:
        valid_p = [p.strip().upper() for p in pensums if p.strip().upper() in PNF_CONFIG]
        if valid_p:
            placeholders = ",".join("?" for _ in valid_p)
            sql += f" WHERE pensum IN ({placeholders})"
            params.extend(valid_p)
    elif pensum and pensum in PNF_CONFIG:
        sql += " WHERE pensum = ?"
        params.append(pensum)
    if nivel and nivel in ("TSU", "SUP"):
        sql += " AND nivel = ?"
        params.append(nivel)
    sql += " ORDER BY pensum, cedula"

    marked = conn.execute(sql, params).fetchall()
    caches: Dict[str, Any] = {}
    items: List[Dict[str, Any]] = []
    for m in marked:
        pen = m["pensum"]
        if pen not in PNF_CONFIG:
            continue
        if pen not in caches:
            caches[pen] = load_pensum_structure(conn, pen)
        ev = evaluate_student(conn, m["cedula"], pen, nivel=m["nivel"], pensum_cache=caches[pen])
        if not ev:
            continue
        cfg = PNF_CONFIG[pen]
        items.append({
            "cedula": ev["cedula"],
            "nombre": ev["nombre"],
            "pensum": pen,
            "pnf_nombre": cfg["nombre"],
            "nivel": ev["nivel"],
            "titulo": cfg["titulo_tsu_desc"] if ev["nivel"] == "TSU" else cfg["titulo_sup_desc"],
            "max_lapso": ev["max_lapso"],
            "uc_total": ev["uc_total"],
            "ira_historico": ev["ira_historico"],
            "ira_certificado": ev["ira_certificado"],
            "condicion": ev["condicion"],
            "lapso_grado": m["lapso_grado"],
            "marcado_en": m["marcado_en"],
            "nucleo": ev.get("nucleo", "Núcleo Puerto Cabello"),
            "mencion_honorifica": ev.get("mencion_honorifica", ""),
        })
    conn.close()
    if order_by == "ira_carrera":
        items.sort(key=lambda x: (x["pensum"], x["nivel"], -x["ira_certificado"], x["nombre"]))
    elif order_by == "ira_general":
        items.sort(key=lambda x: (-x["ira_certificado"], x["nombre"]))
    else:
        items.sort(key=lambda x: (x["pensum"], x["nivel"], x["nombre"]))
    return items





