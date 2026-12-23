"""
ETL script to stream pnfdiurno.sql (119 MB) into an indexed local SQLite database.
Memory-safe: reads line by line without loading the dump into RAM.
"""

import os
import re
import sqlite3
import time
from typing import List, Optional, Tuple

SQL_DUMP_PATH = "/home/hector/Escritorio/db/pnfdiurno.sql"
DB_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "data")
DB_PATH = os.path.join(DB_DIR, "pnf.db")

TARGET_TABLES = {
    "pensum",
    "directivos",
    "seccion",
    "lapso",
    "tipos_lapso",
    "electivas",
    "lismat",
    "lismat_mod_cxc",
    "alumno",
    "notas",
    "cambio_carrera",
}


def parse_sql_tuple(line: str) -> Optional[Tuple]:
    """Parse a single MySQL VALUES tuple line like `(1, 'abc', NULL, ...),` into a Python tuple."""
    s = line.strip()
    if not s.startswith("("):
        return None
    # Strip trailing comma or semicolon and closing paren
    if s.endswith("),") or s.endswith(");"):
        s = s[1:-2]
    elif s.endswith(")"):
        s = s[1:-1]
    else:
        return None

    values = []
    i = 0
    n = len(s)
    while i < n:
        # Skip whitespace
        while i < n and s[i] in " \t":
            i += 1
        if i >= n:
            break

        if s[i] == "'":
            # Quoted string
            i += 1
            buf = []
            while i < n:
                ch = s[i]
                if ch == "\\":
                    i += 1
                    if i < n:
                        esc = s[i]
                        if esc == "n":
                            buf.append("\n")
                        elif esc == "r":
                            buf.append("\r")
                        elif esc == "t":
                            buf.append("\t")
                        else:
                            buf.append(esc)
                elif ch == "'":
                    # Check doubled quote ''
                    if i + 1 < n and s[i + 1] == "'":
                        buf.append("'")
                        i += 1
                    else:
                        i += 1
                        break
                else:
                    buf.append(ch)
                i += 1
            values.append("".join(buf))
            # Skip to comma
            while i < n and s[i] != ",":
                i += 1
            if i < n and s[i] == ",":
                i += 1
        else:
            # Unquoted token (number or NULL)
            j = i
            while j < n and s[j] != ",":
                j += 1
            tok = s[i:j].strip()
            if tok.upper() == "NULL":
                values.append(None)
            elif re.fullmatch(r"-?\d+", tok):
                values.append(int(tok))
            elif re.fullmatch(r"-?\d+\.\d+", tok):
                values.append(float(tok))
            else:
                values.append(tok)
            i = j + 1 if j < n else j

    return tuple(values)


def create_schema(conn: sqlite3.Connection) -> None:
    cur = conn.cursor()
    cur.executescript(
        """
        DROP TABLE IF EXISTS pensum;
        CREATE TABLE pensum (
            id INTEGER PRIMARY KEY,
            pensum TEXT NOT NULL,
            descripcion TEXT NOT NULL,
            descripcion2 TEXT NOT NULL
        );

        DROP TABLE IF EXISTS directivos;
        CREATE TABLE directivos (
            id INTEGER PRIMARY KEY,
            nombre TEXT NOT NULL,
            cedula TEXT NOT NULL,
            cargo TEXT NOT NULL,
            lugar TEXT NOT NULL,
            resolucion TEXT NOT NULL,
            gaceta TEXT NOT NULL,
            numero TEXT NOT NULL
        );

        DROP TABLE IF EXISTS seccion;
        CREATE TABLE seccion (
            id INTEGER PRIMARY KEY,
            seccion TEXT NOT NULL,
            descripcion TEXT NOT NULL
        );

        DROP TABLE IF EXISTS lapso;
        CREATE TABLE lapso (
            id INTEGER PRIMARY KEY,
            lapso TEXT,
            descrip TEXT,
            carrera TEXT NOT NULL
        );

        DROP TABLE IF EXISTS tipos_lapso;
        CREATE TABLE tipos_lapso (
            id INTEGER PRIMARY KEY,
            tiplap TEXT NOT NULL,
            descripcion TEXT NOT NULL
        );

        DROP TABLE IF EXISTS electivas;
        CREATE TABLE electivas (
            id INTEGER PRIMARY KEY,
            cod_ele TEXT NOT NULL,
            descrip2 TEXT NOT NULL,
            pensum TEXT NOT NULL
        );

        DROP TABLE IF EXISTS lismat;
        CREATE TABLE lismat (
            id INTEGER,
            pensum TEXT,
            cod_mat TEXT,
            descrip2 TEXT,
            creditos INTEGER,
            aprobatori INTEGER,
            semestre TEXT,
            trayecto INTEGER,
            divicion INTEGER,
            nota TEXT,
            cod_mat_libro_rector TEXT,
            cod_mat_ant TEXT,
            grado TEXT,
            electiva INTEGER,
            pre1 TEXT,
            pre2 TEXT,
            pre3 TEXT,
            pre4 TEXT
        );

        DROP TABLE IF EXISTS lismat_mod_cxc;
        CREATE TABLE lismat_mod_cxc (
            id INTEGER,
            pensum TEXT,
            cod_mat TEXT,
            descrip2 TEXT,
            creditos INTEGER,
            aprobatori INTEGER,
            semestre TEXT,
            trayecto INTEGER,
            divicion INTEGER,
            nota TEXT,
            cod_mat_libro_rector TEXT,
            cod_mat_ant TEXT,
            grado TEXT,
            electiva INTEGER,
            pre1 TEXT,
            pre2 TEXT,
            pre3 TEXT,
            pre4 TEXT
        );

        DROP TABLE IF EXISTS alumno;
        CREATE TABLE alumno (
            id INTEGER,
            codigo TEXT NOT NULL,
            cedula TEXT NOT NULL,
            nombre TEXT NOT NULL,
            carrera TEXT NOT NULL,
            mencion TEXT,
            plan TEXT,
            actividad INTEGER,
            sexo TEXT,
            edocivil TEXT,
            lugar TEXT,
            municipio TEXT,
            estado TEXT,
            procedenci TEXT,
            fechanac TEXT,
            edad INTEGER,
            direccion TEXT,
            telefonoh TEXT,
            telefonoc TEXT,
            telefonot TEXT,
            email TEXT,
            tipingreso TEXT,
            tipinspro INTEGER,
            ingreso TEXT,
            semestre INTEGER,
            iras TEXT,
            marca TEXT,
            fe_gr_alu TEXT,
            irapromo TEXT,
            egreso TEXT,
            num_est INTEGER,
            ubicacion INTEGER,
            pasantia INTEGER,
            ira REAL,
            turno TEXT,
            trabajo TEXT,
            beca TEXT,
            ireceptor TEXT,
            rusnies TEXT,
            discapacid TEXT,
            tomo TEXT,
            folio TEXT,
            pnf INTEGER,
            trayecto INTEGER,
            fcedula TEXT,
            inscripmilt TEXT,
            ftitulo TEXT,
            fcerfidicado TEXT,
            fnotas TEXT,
            fdosfotos TEXT,
            fpinscrip TEXT,
            fdepbanc TEXT,
            fnacimie TEXT,
            grado TEXT
        );

        DROP TABLE IF EXISTS notas;
        CREATE TABLE notas (
            id INTEGER,
            codigo TEXT NOT NULL,
            cod_mat TEXT NOT NULL,
            carrera TEXT NOT NULL,
            nota TEXT NOT NULL,
            lapso TEXT NOT NULL,
            tiplap TEXT NOT NULL,
            cod_doc INTEGER,
            cod_usu TEXT,
            acu TEXT,
            seccion TEXT NOT NULL,
            electiva TEXT,
            fecha TEXT
        );

        DROP TABLE IF EXISTS cambio_carrera;
        CREATE TABLE cambio_carrera (
            id INTEGER,
            cedula TEXT NOT NULL,
            nombre TEXT NOT NULL,
            sexo TEXT,
            fechanac TEXT,
            edad INTEGER,
            tipingreso TEXT,
            ingreso TEXT,
            turno TEXT,
            fecha TEXT,
            hora TEXT,
            carrera_anterior TEXT,
            carrera_destino TEXT,
            usuario TEXT
        );
        """
    )
    conn.commit()


def create_indexes(conn: sqlite3.Connection) -> None:
    cur = conn.cursor()
    cur.executescript(
        """
        CREATE INDEX idx_alumno_cedula ON alumno(cedula);
        CREATE INDEX idx_alumno_codigo ON alumno(codigo);
        CREATE INDEX idx_alumno_carrera ON alumno(carrera);

        CREATE INDEX idx_notas_codigo ON notas(codigo);
        CREATE INDEX idx_notas_carrera ON notas(carrera);
        CREATE INDEX idx_notas_seccion ON notas(seccion);
        CREATE INDEX idx_notas_lapso ON notas(lapso);
        CREATE INDEX idx_notas_cod_mat ON notas(cod_mat);
        CREATE INDEX idx_notas_codigo_carrera ON notas(codigo, carrera);

        CREATE INDEX idx_lismat_pensum ON lismat(pensum);
        CREATE INDEX idx_lismat_cod_mat ON lismat(cod_mat);
        CREATE INDEX idx_lismat_trayecto ON lismat(trayecto);
        CREATE INDEX idx_lismat_rector ON lismat(cod_mat_libro_rector);

        CREATE INDEX idx_electivas_pensum_cod ON electivas(pensum, cod_ele);
        CREATE INDEX idx_cambio_cedula ON cambio_carrera(cedula);
        """
    )
    conn.commit()


def run_etl() -> None:
    t0 = time.time()
    os.makedirs(DB_DIR, exist_ok=True)
    if os.path.exists(DB_PATH):
        os.remove(DB_PATH)

    conn = sqlite3.connect(DB_PATH)
    conn.execute("PRAGMA journal_mode = OFF;")
    conn.execute("PRAGMA synchronous = OFF;")
    conn.execute("PRAGMA temp_store = MEMORY;")
    conn.execute("PRAGMA cache_size = -64000;")

    create_schema(conn)

    insert_sqls = {
        "pensum": "INSERT INTO pensum VALUES (?,?,?,?)",
        "directivos": "INSERT INTO directivos VALUES (?,?,?,?,?,?,?,?)",
        "seccion": "INSERT INTO seccion VALUES (?,?,?)",
        "lapso": "INSERT INTO lapso VALUES (?,?,?,?)",
        "tipos_lapso": "INSERT INTO tipos_lapso VALUES (?,?,?)",
        "electivas": "INSERT INTO electivas VALUES (?,?,?,?)",
        "lismat": "INSERT INTO lismat VALUES (" + ",".join(["?"] * 18) + ")",
        "lismat_mod_cxc": "INSERT INTO lismat_mod_cxc VALUES (" + ",".join(["?"] * 18) + ")",
        "alumno": "INSERT INTO alumno VALUES (" + ",".join(["?"] * 54) + ")",
        "notas": "INSERT INTO notas VALUES (" + ",".join(["?"] * 13) + ")",
        "cambio_carrera": "INSERT INTO cambio_carrera VALUES (" + ",".join(["?"] * 14) + ")",
    }

    counts = {t: 0 for t in TARGET_TABLES}
    batch: List[Tuple] = []
    BATCH_SIZE = 5000
    current_table: Optional[str] = None
    cur = conn.cursor()

    def flush_batch(tbl: Optional[str]) -> None:
        if tbl and batch:
            cur.executemany(insert_sqls[tbl], batch)
            counts[tbl] += len(batch)
            batch.clear()

    with open(SQL_DUMP_PATH, "r", encoding="utf-8", errors="replace") as f:
        for line in f:
            s = line.strip()
            if not s:
                continue

            if s.upper().startswith("INSERT INTO"):
                flush_batch(current_table)
                m = re.search(r"INSERT INTO\s+`?([a-zA-Z0-9_]+)`?", s, re.IGNORECASE)
                tname = m.group(1) if m else ""
                current_table = tname if tname in TARGET_TABLES else None
                continue

            if current_table and s.startswith("("):
                row = parse_sql_tuple(s)
                if row is not None:
                    if current_table == "notas":
                        # Normalize tiplap (index 6) to uppercase, trim cod_mat/carrera/lapso/seccion
                        row_list = list(row)
                        row_list[1] = str(row_list[1]).strip()
                        row_list[2] = str(row_list[2]).strip()
                        row_list[3] = str(row_list[3]).strip().upper()
                        row_list[4] = str(row_list[4]).strip()
                        row_list[5] = str(row_list[5]).strip()
                        row_list[6] = str(row_list[6]).strip().upper()
                        row_list[10] = str(row_list[10]).strip()
                        row = tuple(row_list)
                    elif current_table == "alumno":
                        row_list = list(row)
                        row_list[1] = str(row_list[1]).strip()
                        row_list[2] = str(row_list[2]).strip()
                        row_list[4] = str(row_list[4]).strip().upper()
                        row = tuple(row_list)
                    batch.append(row)
                    if len(batch) >= BATCH_SIZE:
                        flush_batch(current_table)

                if s.endswith(";"):
                    flush_batch(current_table)
                    current_table = None
            elif current_table and s.endswith(";"):
                flush_batch(current_table)
                current_table = None

    flush_batch(current_table)
    conn.commit()

    print("Creating indexes...")
    create_indexes(conn)
    conn.execute("ANALYZE;")
    conn.commit()
    conn.close()

    elapsed = time.time() - t0
    db_size_mb = os.path.getsize(DB_PATH) / (1024 * 1024)
    print(f"\nETL completed in {elapsed:.2f}s | SQLite DB: {DB_PATH} ({db_size_mb:.2f} MB)")
    print("Row counts:")
    for t in sorted(counts):
        print(f"  {t:18s}: {counts[t]}")


if __name__ == "__main__":
    run_etl()
