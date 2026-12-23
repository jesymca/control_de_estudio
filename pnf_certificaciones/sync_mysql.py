"""
Sync live MariaDB/MySQL 'uptpc' database into local indexed SQLite (data/pnf.db),
preserving local 'solicitudes_grado', 'paralelos_ptf', 'malla1_txc_notas', and 'coef_students' tables.
Trabaja exclusivamente contra la base de datos 'uptpc' (no depende de pnfdiurno).
"""

import os
import sqlite3
import subprocess
import time

import etl

MYSQL_HOST = os.environ.get("MYSQL_HOST", "127.0.0.1")
MYSQL_USER = os.environ.get("MYSQL_USER", "root")
MYSQL_PASS = os.environ.get("MYSQL_PASS", "123456")
MYSQL_DB = os.environ.get("MYSQL_DB", "uptpc")


def _stream_query(sql: str):
    """Ejecuta una consulta en MariaDB sobre uptpc y entrega filas como listas de valores."""
    cmd = [
        "mariadb",
        f"-h{MYSQL_HOST}",
        f"-u{MYSQL_USER}",
        f"-p{MYSQL_PASS}",
        "--default-character-set=utf8mb4",
        "--batch",
        "--skip-column-names",
        "--quick",
        MYSQL_DB,
        "-e",
        sql,
    ]
    proc = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, encoding="utf-8", errors="replace")
    assert proc.stdout is not None
    for line in proc.stdout:
        raw_cols = line.rstrip("\r\n").split("\t")
        yield [None if c == "NULL" else c.replace("\\n", "\n").replace("\\r", "\r").replace("\\t", "\t").replace("\\\\", "\\") for c in raw_cols]
    rc = proc.wait()
    if rc != 0:
        err = proc.stderr.read() if proc.stderr else "Error desconocido en mariadb"
        raise RuntimeError(f"Error consultando {MYSQL_DB}: {err}")


def _bulk_load(conn: sqlite3.Connection, table: str, sql: str, ncols: int, batch_size: int = 5000) -> int:
    placeholders = ",".join(["?"] * ncols)
    insert_sql = f"INSERT INTO {table} VALUES ({placeholders})"
    buf = []
    total = 0
    for row in _stream_query(sql):
        if len(row) < ncols:
            row.extend([None] * (ncols - len(row)))
        elif len(row) > ncols:
            row = row[:ncols]
        buf.append(tuple(row))
        if len(buf) >= batch_size:
            conn.executemany(insert_sql, buf)
            total += len(buf)
            buf.clear()
    if buf:
        conn.executemany(insert_sql, buf)
        total += len(buf)
    return total


def sync_from_mysql() -> dict:
    t0 = time.time()
    os.makedirs(os.path.dirname(etl.DB_PATH), exist_ok=True)

    # 1. Respaldar tablas gestionadas localmente en SQLite
    saved_grado = []
    saved_paralelos = []
    saved_malla1 = []
    saved_coef = []
    if os.path.exists(etl.DB_PATH):
        conn = sqlite3.connect(etl.DB_PATH)
        for stmt, target in [
            ("SELECT cedula, pensum, nivel, lapso_grado, marcado_en, COALESCE(modalidad, 'Acto de Grado') FROM solicitudes_grado", saved_grado),
            ("SELECT cedula, pensum, cod_mat, marcado_en FROM paralelos_ptf", saved_paralelos),
            ("SELECT cedula, slot, nombre_uc, nota, lapso, seccion, updated_at FROM malla1_txc_notas", saved_malla1),
            ("SELECT cedula, pensum, nivel, nombre, nucleo, max_lapso, uc_total, ira_certificado, ira_historico, payload_json FROM coef_students", saved_coef),
        ]:
            try:
                target.extend(conn.execute(stmt).fetchall())
            except sqlite3.OperationalError:
                pass
        conn.close()

    # 2. Reconstruir SQLite temporalmente y reemplazar de forma atómica
    tmp_db = etl.DB_PATH + ".tmp"
    if os.path.exists(tmp_db):
        os.remove(tmp_db)

    conn = sqlite3.connect(tmp_db)
    conn.execute("PRAGMA synchronous = OFF;")
    conn.execute("PRAGMA journal_mode = MEMORY;")
    etl.create_schema(conn)

    # Tablas de catálogo sincronizadas en uptpc (pnf_*)
    _bulk_load(conn, "pensum", "SELECT id, pensum, descripcion, descripcion2 FROM pnf_pensum", 4)
    _bulk_load(conn, "directivos", "SELECT id, nombre, cedula, cargo, lugar, resolucion, gaceta, numero FROM pnf_directivos", 8)
    _bulk_load(conn, "seccion", "SELECT id, seccion, descripcion FROM pnf_seccion", 3)
    _bulk_load(conn, "lapso", "SELECT id, lapso, descrip, carrera FROM pnf_lapso", 4)
    _bulk_load(conn, "tipos_lapso", "SELECT id, tiplap, descripcion FROM pnf_tipos_lapso", 3)
    _bulk_load(conn, "electivas", "SELECT id, cod_ele, descrip2, pensum FROM pnf_electivas", 4)
    _bulk_load(conn, "lismat_mod_cxc", "SELECT id, pensum, cod_mat, descrip2, creditos, aprobatori, semestre, trayecto, divicion, nota, cod_mat_libro_rector, cod_mat_ant, grado, electiva, pre1, pre2, pre3, pre4 FROM pnf_lismat_mod_cxc", 18)
    _bulk_load(conn, "cambio_carrera", "SELECT id, cedula, nombre, sexo, fechanac, edad, tipingreso, ingreso, turno, fecha, hora, carrera_anterior, carrera_destino, usuario FROM pnf_cambio_carrera", 14)

    # Materias vivas desde uptpc.materias
    _bulk_load(
        conn,
        "lismat",
        """
        SELECT
            id_materia,
            COALESCE(pensum_origen, '') AS pensum,
            COALESCE(cod_materia, '') AS cod_mat,
            COALESCE(nombre_materia, '') AS descrip2,
            COALESCE(creditos, 0) AS creditos,
            COALESCE(ROUND(nota_minima_aprobatoria), 12) AS aprobatori,
            COALESCE(semestre_pnf, '') AS semestre,
            COALESCE(trayecto, 0) AS trayecto,
            COALESCE(divicion_pnf, 0) AS divicion,
            COALESCE(nota_pnf, '') AS nota,
            COALESCE(cod_mat_libro_rector, '') AS cod_mat_libro_rector,
            COALESCE(cod_mat_ant, '') AS cod_mat_ant,
            COALESCE(grado_pnf, '') AS grado,
            COALESCE(es_electiva, 0) AS electiva,
            COALESCE(pre1, '') AS pre1,
            COALESCE(pre2, '') AS pre2,
            COALESCE(pre3, '') AS pre3,
            COALESCE(pre4, '') AS pre4
        FROM materias
        WHERE cod_materia IS NOT NULL AND cod_materia != ''
        """,
        18,
    )

    # Alumnos vivos desde uptpc.users + uptpc.carreras
    alu_cnt = _bulk_load(
        conn,
        "alumno",
        """
        SELECT
            u.id,
            CASE
                WHEN u.idusuario REGEXP '^[0-9]+$' THEN u.idusuario
                ELSE REGEXP_REPLACE(COALESCE(u.idusuario, u.username, ''), '[^0-9]', '')
            END AS codigo,
            CASE
                WHEN u.idusuario REGEXP '^[0-9]+$' THEN u.idusuario
                ELSE REGEXP_REPLACE(COALESCE(u.idusuario, u.username, ''), '[^0-9]', '')
            END AS cedula,
            COALESCE(u.nombre, '') AS nombre,
            COALESCE(c.letra_carrera, '') AS carrera,
            COALESCE(u.mencion, '') AS mencion,
            '' AS plan,
            COALESCE(u.status, 1) AS actividad,
            CASE WHEN LOWER(COALESCE(u.genero, '')) LIKE 'fem%' THEN '2' ELSE '1' END AS sexo,
            '' AS edocivil,
            '' AS lugar,
            '' AS municipio,
            '' AS estado,
            '' AS procedenci,
            COALESCE(u.fecha_nac, '') AS fechanac,
            0 AS edad,
            COALESCE(u.direccion, '') AS direccion,
            COALESCE(u.tlf, '') AS telefonoh,
            COALESCE(u.cel, '') AS telefonoc,
            '' AS telefonot,
            COALESCE(u.email, '') AS email,
            '' AS tipingreso,
            0 AS tipinspro,
            '' AS ingreso,
            0 AS semestre,
            '' AS iras,
            '' AS marca,
            COALESCE(u.fecha_graduacion, '') AS fe_gr_alu,
            '' AS irapromo,
            '' AS egreso,
            0 AS num_est,
            0 AS ubicacion,
            0 AS pasantia,
            COALESCE(u.ira_historico, 0) AS ira,
            COALESCE(u.turno, 'Diurno') AS turno,
            '' AS trabajo,
            '' AS beca,
            '' AS ireceptor,
            COALESCE(u.rusnies, '') AS rusnies,
            '' AS discapacid,
            COALESCE(u.tomo, '') AS tomo,
            COALESCE(u.folio, '') AS folio,
            1 AS pnf,
            0 AS trayecto,
            '' AS fcedula,
            '' AS inscripmilt,
            '' AS ftitulo,
            '' AS fcerfidicado,
            '' AS fnotas,
            '' AS fdosfotos,
            '' AS fpinscrip,
            '' AS fdepbanc,
            '' AS fnacimie,
            '' AS grado
        FROM users u
        LEFT JOIN carreras c ON (u.carrera = c.id_carrera OR u.carrera = c.cod_carrera)
        WHERE u.estudiante = 1
        """,
        54,
    )

    # Notas vivas desde uptpc.notas_definitivas
    notas_cnt = _bulk_load(
        conn,
        "notas",
        """
        SELECT
            nd.id,
            CASE
                WHEN u.idusuario REGEXP '^[0-9]+$' THEN CONVERT(u.idusuario USING utf8mb4)
                ELSE REGEXP_REPLACE(COALESCE(CONVERT(u.idusuario USING utf8mb4), CONVERT(u.username USING utf8mb4), ''), '[^0-9]', '')
            END AS codigo,
            COALESCE(CONVERT(m.cod_materia USING utf8mb4), '') AS cod_mat,
            COALESCE(NULLIF(CONVERT(nd.carrera_letra USING utf8mb4), ''), CONVERT(c.letra_carrera USING utf8mb4), '') AS carrera,
            COALESCE(NULLIF(CONVERT(nd.nota_texto USING utf8mb4), ''), CAST(ROUND(COALESCE(nd.nota_final, 0)) AS CHAR)) AS nota,
            COALESCE(NULLIF(CONVERT(pa.codigo_lapso USING utf8mb4), ''), CONVERT(pa.nombre_periodo USING utf8mb4), '') AS lapso,
            COALESCE(NULLIF(CONVERT(nd.tipo_examen USING utf8mb4), ''), 'T') AS tiplap,
            COALESCE(nd.id_docente, 0) AS cod_doc,
            '' AS cod_usu,
            COALESCE(CAST(ROUND(nd.acumulador) AS CHAR), '') AS acu,
            COALESCE(NULLIF(CONVERT(nd.codigo_seccion USING utf8mb4), ''), '01') AS seccion,
            COALESCE(CONVERT(nd.electiva USING utf8mb4), '') AS electiva,
            COALESCE(DATE_FORMAT(nd.fecha_registro, '%d-%m-%Y'), '') AS fecha
        FROM notas_definitivas nd
        INNER JOIN users u ON nd.id_usuario = u.id
        LEFT JOIN materias m ON nd.id_materia = m.id_materia
        LEFT JOIN periodos_academicos pa ON nd.id_periodo = pa.id_periodo
        LEFT JOIN carreras c ON (u.carrera = c.id_carrera OR u.carrera = c.cod_carrera)
        """,
        13,
    )

    etl.create_indexes(conn)

    # 3. Restaurar tablas gestionadas localmente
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
    if saved_grado:
        conn.executemany("INSERT OR REPLACE INTO solicitudes_grado VALUES (?,?,?,?,?,?)", saved_grado)
    if saved_paralelos:
        conn.executemany("INSERT OR REPLACE INTO paralelos_ptf VALUES (?,?,?,?)", saved_paralelos)
    if saved_malla1:
        conn.executemany("INSERT OR REPLACE INTO malla1_txc_notas VALUES (?,?,?,?,?,?,?)", saved_malla1)
    if saved_coef:
        conn.executemany("INSERT OR REPLACE INTO coef_students VALUES (?,?,?,?,?,?,?,?,?,?)", saved_coef)

    conn.commit()
    conn.close()

    os.replace(tmp_db, etl.DB_PATH)
    os.chmod(etl.DB_PATH, 0o666)

    return {
        "ok": True,
        "source_db": MYSQL_DB,
        "elapsed_s": round(time.time() - t0, 2),
        "alumno": alu_cnt,
        "notas": notas_cnt,
        "restored_grado": len(saved_grado),
        "restored_paralelos": len(saved_paralelos),
    }


if __name__ == "__main__":
    print(sync_from_mysql())
