/**
 * Migrador Masivo en Vivo: MySQL (uptpc) -> Turso (libSQL)
 * - Crea el esquema completo actualizado + índices + vistas en tiempo real para api/pnf.py (engine.py).
 * - Migra en lotes rápidos (client.batch) todos los usuarios (25k+), materias (2.7k+),
 *   periodos, carreras, secciones, notas definitivas (234k+), tablas pnf_* y solicitudes_grado.
 *
 * Uso:
 *   cd VERCEL && npm run migrate-turso
 *   (Requiere TURSO_DATABASE_URL y TURSO_AUTH_TOKEN en VERCEL/.env.local)
 */
import 'dotenv/config';
import dotenv from 'dotenv';
import path from 'node:path';
import { spawn } from 'node:child_process';
import readline from 'node:readline';
import { createClient } from '@libsql/client';

dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });

const TURSO_URL = process.env.TURSO_DATABASE_URL;
const TURSO_TOKEN = process.env.TURSO_AUTH_TOKEN;

if (!TURSO_URL || !TURSO_TOKEN) {
  console.error('❌ Falta TURSO_DATABASE_URL o TURSO_AUTH_TOKEN en VERCEL/.env.local');
  process.exit(1);
}

const MYSQL_HOST = process.env.MYSQL_HOST || '127.0.0.1';
const MYSQL_USER = process.env.MYSQL_USER || 'root';
const MYSQL_PASS = process.env.MYSQL_PASS || '123456';
const MYSQL_DB = process.env.MYSQL_DB || 'uptpc';

const client = createClient({ url: TURSO_URL, authToken: TURSO_TOKEN });

const DDL_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY, idusuario TEXT, nombre TEXT NOT NULL, username TEXT NOT NULL,
    email TEXT, tlf TEXT, cel TEXT, direccion TEXT, status INTEGER DEFAULT 1,
    user_type TEXT DEFAULT 'user', password TEXT, carrera INTEGER, genero TEXT,
    foto_perfil TEXT, estudiante INTEGER DEFAULT 0, docente INTEGER DEFAULT 0,
    admin INTEGER DEFAULT 0, super_user INTEGER DEFAULT 0, grado INTEGER DEFAULT 0,
    constancias INTEGER DEFAULT 0, secciones INTEGER DEFAULT 0, auditoria INTEGER DEFAULT 0,
    fecha_nac TEXT, turno TEXT, fecha_graduacion TEXT, tomo TEXT, folio TEXT,
    rusnies TEXT, ira_historico REAL, mencion TEXT, origen_registro TEXT,
    fecha_ingreso TEXT DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS carreras (
    id_carrera INTEGER PRIMARY KEY, nombre_carrera TEXT NOT NULL, cod_carrera TEXT NOT NULL,
    cod_pensum TEXT, letra_carrera TEXT, activa INTEGER DEFAULT 1,
    duracion_semestres INTEGER, titulo_otorga TEXT, otro_titulo TEXT,
    descripcion TEXT, tipo_formacion TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS materias (
    id_materia INTEGER PRIMARY KEY, cod_materia TEXT NOT NULL, pnf_ptf TEXT,
    pensum_origen TEXT, nombre_materia TEXT NOT NULL, creditos INTEGER DEFAULT 3,
    nota_minima_aprobatoria REAL DEFAULT 12, activa INTEGER DEFAULT 1,
    trayecto INTEGER DEFAULT 0, semestre_pnf TEXT, divicion_pnf INTEGER,
    nota_pnf TEXT, cod_mat_libro_rector TEXT, cod_mat_ant TEXT,
    grado_pnf TEXT, es_electiva INTEGER DEFAULT 0,
    pre1 TEXT, pre2 TEXT, pre3 TEXT, pre4 TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS periodos_academicos (
    id_periodo INTEGER PRIMARY KEY, nombre_periodo TEXT NOT NULL, codigo_lapso TEXT,
    fecha_inicio TEXT, fecha_fin TEXT, activo INTEGER DEFAULT 0
  )`,
  `CREATE TABLE IF NOT EXISTS secciones (
    id_seccion INTEGER PRIMARY KEY, codigo_seccion TEXT NOT NULL, id_carrera INTEGER NOT NULL,
    id_trayecto INTEGER NOT NULL, id_periodo INTEGER NOT NULL,
    capacidad_maxima INTEGER DEFAULT 35, estatus TEXT DEFAULT 'activa', status TEXT DEFAULT 'Aprobada'
  )`,
  `CREATE TABLE IF NOT EXISTS estudiante_seccion (
    id_usuario INTEGER NOT NULL, id_seccion INTEGER NOT NULL,
    fecha_inscripcion TEXT DEFAULT CURRENT_TIMESTAMP, estatus TEXT DEFAULT 'activo',
    PRIMARY KEY (id_usuario, id_seccion)
  )`,
  `CREATE TABLE IF NOT EXISTS notas_definitivas (
    id INTEGER PRIMARY KEY, id_usuario INTEGER, id_materia INTEGER, id_periodo INTEGER,
    id_docente INTEGER, trayecto_0 REAL, trayecto_1 REAL, trayecto_2 REAL,
    trayecto_3 REAL, trayecto_4 REAL, nota_final REAL, nota_texto TEXT,
    tipo_evaluacion TEXT DEFAULT 'regular', tipo_examen TEXT DEFAULT 'T',
    acumulador REAL, codigo_seccion TEXT, electiva TEXT, carrera_letra TEXT,
    origen TEXT DEFAULT 'sistema', fecha_registro TEXT, id_admin_aprobador INTEGER
  )`,
  `CREATE TABLE IF NOT EXISTS pnf_pensum (id INTEGER PRIMARY KEY, pensum TEXT NOT NULL, descripcion TEXT NOT NULL, descripcion2 TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS pnf_directivos (id INTEGER PRIMARY KEY, nombre TEXT NOT NULL, cedula TEXT NOT NULL, cargo TEXT NOT NULL, lugar TEXT NOT NULL, resolucion TEXT NOT NULL, gaceta TEXT NOT NULL, numero TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS pnf_seccion (id INTEGER PRIMARY KEY, seccion TEXT NOT NULL, descripcion TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS pnf_lapso (id INTEGER PRIMARY KEY, lapso TEXT, descrip TEXT, carrera TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS pnf_tipos_lapso (id INTEGER PRIMARY KEY, tiplap TEXT NOT NULL, descripcion TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS pnf_electivas (id INTEGER PRIMARY KEY, cod_ele TEXT NOT NULL, descrip2 TEXT NOT NULL, pensum TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS pnf_lismat_mod_cxc (id INTEGER, pensum TEXT, cod_mat TEXT, descrip2 TEXT, creditos INTEGER, aprobatori INTEGER, semestre TEXT, trayecto INTEGER, divicion INTEGER, nota TEXT, cod_mat_libro_rector TEXT, cod_mat_ant TEXT, grado TEXT, electiva INTEGER, pre1 TEXT, pre2 TEXT, pre3 TEXT, pre4 TEXT)`,
  `CREATE TABLE IF NOT EXISTS pnf_cambio_carrera (id INTEGER PRIMARY KEY, cedula TEXT NOT NULL, nombre TEXT NOT NULL, sexo TEXT, fechanac TEXT, edad INTEGER, tipingreso TEXT, ingreso TEXT, turno TEXT, fecha TEXT, hora TEXT, carrera_anterior TEXT, carrera_destino TEXT, usuario TEXT)`,
  `CREATE TABLE IF NOT EXISTS solicitudes_grado (cedula TEXT NOT NULL, pensum TEXT NOT NULL, nivel TEXT NOT NULL, lapso_grado TEXT NOT NULL, marcado_en TEXT NOT NULL, modalidad TEXT NOT NULL DEFAULT 'Acto de Grado', PRIMARY KEY (cedula, pensum, nivel, lapso_grado))`,
  `CREATE TABLE IF NOT EXISTS paralelos_ptf (cedula TEXT NOT NULL, pensum TEXT NOT NULL, cod_mat TEXT NOT NULL, marcado_en TEXT NOT NULL, PRIMARY KEY (cedula, pensum, cod_mat))`,
  `CREATE TABLE IF NOT EXISTS malla1_txc_notas (cedula TEXT NOT NULL, slot TEXT NOT NULL, nombre_uc TEXT NOT NULL, nota TEXT NOT NULL, lapso TEXT NOT NULL, seccion TEXT NOT NULL, updated_at TEXT NOT NULL, PRIMARY KEY (cedula, slot))`,
  `CREATE TABLE IF NOT EXISTS coef_students (cedula TEXT NOT NULL, pensum TEXT NOT NULL, nivel TEXT NOT NULL, nombre TEXT NOT NULL, nucleo TEXT NOT NULL DEFAULT 'Núcleo COEF', max_lapso TEXT NOT NULL, uc_total INTEGER NOT NULL, ira_certificado REAL NOT NULL, ira_historico REAL NOT NULL, payload_json TEXT NOT NULL, PRIMARY KEY (cedula, pensum, nivel))`,
  `CREATE TABLE IF NOT EXISTS estudiante_carreras (id INTEGER PRIMARY KEY, id_usuario INTEGER NOT NULL, id_carrera INTEGER NOT NULL, estado TEXT NOT NULL DEFAULT 'cursando', es_principal INTEGER NOT NULL DEFAULT 1, fecha_ingreso TEXT, fecha_egreso TEXT, observaciones TEXT, UNIQUE(id_usuario, id_carrera))`,
];

const VIEW_AND_INDEX_STATEMENTS = [
  `CREATE INDEX IF NOT EXISTS idx_users_est ON users(estudiante)`,
  `CREATE INDEX IF NOT EXISTS idx_users_idusuario ON users(idusuario)`,
  `CREATE INDEX IF NOT EXISTS idx_nd_usuario ON notas_definitivas(id_usuario)`,
  `CREATE INDEX IF NOT EXISTS idx_nd_materia ON notas_definitivas(id_materia)`,
  `CREATE INDEX IF NOT EXISTS idx_nd_periodo ON notas_definitivas(id_periodo)`,
  `CREATE INDEX IF NOT EXISTS idx_mat_pensum ON materias(pensum_origen, cod_materia)`,
  `DROP VIEW IF EXISTS pensum`,
  `CREATE VIEW pensum AS SELECT * FROM pnf_pensum`,
  `DROP VIEW IF EXISTS directivos`,
  `CREATE VIEW directivos AS SELECT * FROM pnf_directivos`,
  `DROP VIEW IF EXISTS seccion`,
  `CREATE VIEW seccion AS SELECT * FROM pnf_seccion`,
  `DROP VIEW IF EXISTS lapso`,
  `CREATE VIEW lapso AS SELECT * FROM pnf_lapso`,
  `DROP VIEW IF EXISTS tipos_lapso`,
  `CREATE VIEW tipos_lapso AS SELECT * FROM pnf_tipos_lapso`,
  `DROP VIEW IF EXISTS electivas`,
  `CREATE VIEW electivas AS SELECT * FROM pnf_electivas`,
  `DROP VIEW IF EXISTS lismat_mod_cxc`,
  `CREATE VIEW lismat_mod_cxc AS SELECT * FROM pnf_lismat_mod_cxc`,
  `DROP VIEW IF EXISTS cambio_carrera`,
  `CREATE VIEW cambio_carrera AS SELECT * FROM pnf_cambio_carrera`,
  `DROP VIEW IF EXISTS lismat`,
  `CREATE VIEW lismat AS SELECT id_materia AS id, COALESCE(pensum_origen,'') AS pensum, cod_materia AS cod_mat, nombre_materia AS descrip2, COALESCE(creditos,0) AS creditos, COALESCE(CAST(ROUND(nota_minima_aprobatoria) AS INTEGER),12) AS aprobatori, COALESCE(semestre_pnf,'') AS semestre, COALESCE(trayecto,0) AS trayecto, COALESCE(divicion_pnf,0) AS divicion, COALESCE(nota_pnf,'') AS nota, COALESCE(cod_mat_libro_rector,'') AS cod_mat_libro_rector, COALESCE(cod_mat_ant,'') AS cod_mat_ant, COALESCE(grado_pnf,'') AS grado, COALESCE(es_electiva,0) AS electiva, COALESCE(pre1,'') AS pre1, COALESCE(pre2,'') AS pre2, COALESCE(pre3,'') AS pre3, COALESCE(pre4,'') AS pre4 FROM materias`,
  `DROP VIEW IF EXISTS alumno`,
  `CREATE VIEW alumno AS SELECT u.id, REPLACE(REPLACE(COALESCE(u.idusuario, u.username, ''), 'V-', ''), 'E-', '') AS codigo, REPLACE(REPLACE(COALESCE(u.idusuario, u.username, ''), 'V-', ''), 'E-', '') AS cedula, u.nombre, COALESCE(c.letra_carrera,'') AS carrera, COALESCE(u.mencion,'') AS mencion, '' AS plan, COALESCE(u.status,1) AS actividad, CASE WHEN LOWER(COALESCE(u.genero,'')) LIKE 'fem%' THEN '2' ELSE '1' END AS sexo, '' AS edocivil, '' AS lugar, '' AS municipio, '' AS estado, '' AS procedenci, COALESCE(u.fecha_nac,'') AS fechanac, 0 AS edad, COALESCE(u.direccion,'') AS direccion, COALESCE(u.tlf,'') AS telefonoh, COALESCE(u.cel,'') AS telefonoc, '' AS telefonot, COALESCE(u.email,'') AS email, '' AS tipingreso, 0 AS tipinspro, '' AS ingreso, 0 AS semestre, '' AS iras, '' AS marca, COALESCE(u.fecha_graduacion,'') AS fe_gr_alu, '' AS irapromo, '' AS egreso, 0 AS num_est, 0 AS ubicacion, 0 AS pasantia, COALESCE(u.ira_historico,0) AS ira, COALESCE(u.turno,'Diurno') AS turno, '' AS trabajo, '' AS beca, '' AS ireceptor, COALESCE(u.rusnies,'') AS rusnies, '' AS discapacid, COALESCE(u.tomo,'') AS tomo, COALESCE(u.folio,'') AS folio, 1 AS pnf, 0 AS trayecto, '' AS fcedula, '' AS inscripmilt, '' AS ftitulo, '' AS fcerfidicado, '' AS fnotas, '' AS fdosfotos, '' AS fpinscrip, '' AS fdepbanc, '' AS fnacimie, '' AS grado FROM users u LEFT JOIN carreras c ON u.carrera = c.id_carrera WHERE u.estudiante = 1`,
  `DROP VIEW IF EXISTS notas`,
  `CREATE VIEW notas AS SELECT nd.id, REPLACE(REPLACE(COALESCE(u.idusuario, u.username, ''), 'V-', ''), 'E-', '') AS codigo, COALESCE(m.cod_materia,'') AS cod_mat, COALESCE(NULLIF(nd.carrera_letra,''), c.letra_carrera, '') AS carrera, COALESCE(NULLIF(nd.nota_texto,''), CAST(CAST(ROUND(COALESCE(nd.nota_final,0)) AS INTEGER) AS TEXT)) AS nota, COALESCE(NULLIF(pa.codigo_lapso,''), pa.nombre_periodo, '') AS lapso, COALESCE(NULLIF(nd.tipo_examen,''), 'T') AS tiplap, COALESCE(nd.id_docente,0) AS cod_doc, '' AS cod_usu, COALESCE(CAST(CAST(ROUND(nd.acumulador) AS INTEGER) AS TEXT),'') AS acu, COALESCE(NULLIF(nd.codigo_seccion,''), '01') AS seccion, COALESCE(nd.electiva,'') AS electiva, COALESCE(nd.fecha_registro,'') AS fecha FROM notas_definitivas nd INNER JOIN users u ON nd.id_usuario = u.id LEFT JOIN materias m ON nd.id_materia = m.id_materia LEFT JOIN periodos_academicos pa ON nd.id_periodo = pa.id_periodo LEFT JOIN carreras c ON u.carrera = c.id_carrera`,
];

async function streamMysqlToTurso(label, mysqlSql, tursoInsertSql, ncols, batchSize = 500) {
  const proc = spawn('mariadb', [
    `-h${MYSQL_HOST}`,
    `-u${MYSQL_USER}`,
    `-p${MYSQL_PASS}`,
    '--default-character-set=utf8mb4',
    '--batch',
    '--skip-column-names',
    '--quick',
    MYSQL_DB,
    '-e',
    mysqlSql,
  ]);

  const rl = readline.createInterface({ input: proc.stdout, crlfDelay: Infinity });
  let batch = [];
  let total = 0;

  for await (const line of rl) {
    const raw = line.split('\t').map((c) => (c === 'NULL' ? null : c.replace(/\\n/g, '\n').replace(/\\t/g, '\t').replace(/\\\\/g, '\\')));
    while (raw.length < ncols) raw.push(null);
    batch.push({ sql: tursoInsertSql, args: raw.slice(0, ncols) });
    if (batch.length >= batchSize) {
      await client.batch(batch, 'write');
      total += batch.length;
      batch = [];
      if (total % 10000 === 0) console.log(`  [${label}] ${total} filas...`);
    }
  }
  if (batch.length > 0) {
    await client.batch(batch, 'write');
    total += batch.length;
  }
  console.log(`✅ ${label}: ${total} filas migradas a Turso.`);
}

async function main() {
  console.log(`=== MIGRACIÓN EN VIVO MySQL (${MYSQL_DB}) -> Turso (${TURSO_URL}) ===`);
  for (const ddl of DDL_STATEMENTS) {
    await client.execute(ddl);
  }
  console.log('✅ Tablas base y PNF creadas/verificadas en Turso.');

  await streamMysqlToTurso(
    'carreras',
    `SELECT id_carrera, nombre_carrera, cod_carrera, cod_pensum, letra_carrera, activa, duracion_semestres, titulo_otorga, otro_titulo, descripcion, tipo_formacion FROM carreras`,
    `INSERT OR REPLACE INTO carreras VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
    11
  );

  await streamMysqlToTurso(
    'periodos_academicos',
    `SELECT id_periodo, nombre_periodo, codigo_lapso, fecha_inicio, fecha_fin, activo FROM periodos_academicos`,
    `INSERT OR REPLACE INTO periodos_academicos VALUES (?,?,?,?,?,?)`,
    6
  );

  await streamMysqlToTurso(
    'materias',
    `SELECT id_materia, cod_materia, pnf_ptf, pensum_origen, nombre_materia, creditos, nota_minima_aprobatoria, activa, trayecto, semestre_pnf, divicion_pnf, nota_pnf, cod_mat_libro_rector, cod_mat_ant, grado_pnf, es_electiva, pre1, pre2, pre3, pre4 FROM materias`,
    `INSERT OR REPLACE INTO materias VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    20
  );

  await streamMysqlToTurso(
    'secciones',
    `SELECT id_seccion, codigo_seccion, id_carrera, id_trayecto, id_periodo, capacidad_maxima, estatus, status FROM secciones`,
    `INSERT OR REPLACE INTO secciones VALUES (?,?,?,?,?,?,?,?)`,
    8
  );

  await streamMysqlToTurso(
    'users',
    `SELECT id, idusuario, nombre, username, email, tlf, cel, direccion, status, user_type, password, carrera, genero, foto_perfil, estudiante, docente, admin, super_user, grado, constancias, secciones, auditoria, fecha_nac, turno, fecha_graduacion, tomo, folio, rusnies, ira_historico, mencion, origen_registro, fecha_ingreso FROM users`,
    `INSERT OR REPLACE INTO users VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    32
  );

  await streamMysqlToTurso(
    'notas_definitivas',
    `SELECT id, id_usuario, id_materia, id_periodo, id_docente, trayecto_0, trayecto_1, trayecto_2, trayecto_3, trayecto_4, nota_final, nota_texto, tipo_evaluacion, tipo_examen, acumulador, codigo_seccion, electiva, carrera_letra, origen, fecha_registro, id_admin_aprobador FROM notas_definitivas`,
    `INSERT OR REPLACE INTO notas_definitivas VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    21,
    1000
  );

  // Tablas de catálogo PNF
  await streamMysqlToTurso('pnf_pensum', 'SELECT id, pensum, descripcion, descripcion2 FROM pnf_pensum', 'INSERT OR REPLACE INTO pnf_pensum VALUES (?,?,?,?)', 4);
  await streamMysqlToTurso('pnf_directivos', 'SELECT id, nombre, cedula, cargo, lugar, resolucion, gaceta, numero FROM pnf_directivos', 'INSERT OR REPLACE INTO pnf_directivos VALUES (?,?,?,?,?,?,?,?)', 8);
  await streamMysqlToTurso('pnf_seccion', 'SELECT id, seccion, descripcion FROM pnf_seccion', 'INSERT OR REPLACE INTO pnf_seccion VALUES (?,?,?)', 3);
  await streamMysqlToTurso('pnf_lapso', 'SELECT id, lapso, descrip, carrera FROM pnf_lapso', 'INSERT OR REPLACE INTO pnf_lapso VALUES (?,?,?,?)', 4);
  await streamMysqlToTurso('pnf_tipos_lapso', 'SELECT id, tiplap, descripcion FROM pnf_tipos_lapso', 'INSERT OR REPLACE INTO pnf_tipos_lapso VALUES (?,?,?)', 3);
  await streamMysqlToTurso('pnf_electivas', 'SELECT id, cod_ele, descrip2, pensum FROM pnf_electivas', 'INSERT OR REPLACE INTO pnf_electivas VALUES (?,?,?,?)', 4);
  await streamMysqlToTurso('pnf_lismat_mod_cxc', 'SELECT id, pensum, cod_mat, descrip2, creditos, aprobatori, semestre, trayecto, divicion, nota, cod_mat_libro_rector, cod_mat_ant, grado, electiva, pre1, pre2, pre3, pre4 FROM pnf_lismat_mod_cxc', 'INSERT OR REPLACE INTO pnf_lismat_mod_cxc VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)', 18);
  await streamMysqlToTurso('pnf_cambio_carrera', 'SELECT id, cedula, nombre, sexo, fechanac, edad, tipingreso, ingreso, turno, fecha, hora, carrera_anterior, carrera_destino, usuario FROM pnf_cambio_carrera', 'INSERT OR REPLACE INTO pnf_cambio_carrera VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)', 14);
  await streamMysqlToTurso('estudiante_carreras', 'SELECT id, id_usuario, id_carrera, estado, es_principal, fecha_ingreso, fecha_egreso, observaciones FROM estudiante_carreras', 'INSERT OR REPLACE INTO estudiante_carreras VALUES (?,?,?,?,?,?,?,?)', 8);

  for (const stmt of VIEW_AND_INDEX_STATEMENTS) {
    await client.execute(stmt);
  }
  console.log('✅ Índices y vistas en tiempo real para api/pnf.py creados en Turso.');
  console.log('🎉 Migración completa a Turso finalizada con éxito.');
}

main().catch((err) => {
  console.error('❌ Error en migración a Turso:', err);
  process.exit(1);
});
