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

const USER_COLS = [
  'id', 'idusuario', 'nombre', 'username', 'email', 'tlf', 'cel', 'direccion',
  'ciudad', 'estado', 'municipio', 'parroquia', 'etnia', 'casaapto', 'punto_referencia',
  'grupo_familiar', 'acargo_usted', 'fuente_ingresos', 'tipo_vivienda', 'tenencia_vivienda',
  'enfermedad', 'discapacidad', 'titulos', 'institutos', 'potencialidades',
  'status', 'user_type', 'password', 'api_key', 'carrera', 'carrera_di', 'genero',
  'embarazada', 'edo_civil', 'num_telf_opc', 'sede', 'pais_titulo', 'legalizado_titulo', 'foto_perfil',
  'usuario', 'estudiante', 'docente', 'admin', 'super_user',
  'editar_user', 'editar_nota', 'editar_acceso', 'editar_valores', 'editar_estudiante',
  'agregar_estudiante', 'agregar_docente', 'editar_docente', 'agregar_carrera', 'agregar_materia',
  'editar_materia', 'pagos', 'auditoria', 'secciones', 'rela_materia_carrera',
  'periodos_academicos', 'asig_secciones', 'asig_cursos', 'horarios', 'gestion_director_carrera',
  'notas_cargadas', 'consultar_notas', 'consultar_notas_pasadas', 'tipos_pago', 'tipos_horario',
  'horario_personal', 'respaldo_bd', 'gestionar_carrera', 'gestion_periodo_academico',
  'gestion_asig_cursos', 'gestion_horario', 'titulos_re_materia', 'grado', 'gestion_grado',
  'vocero', 'visita', 'constancias', 'preinscripciones', 'inscripcion_materias',
  'aprobar_secciones', 'aulas', 'actas_calificacion', 'secretaria', 'ver_estudiantes',
  'ver_docentes', 'mensajeria', 'fecha_nac', 'turno', 'fecha_graduacion', 'tomo', 'folio',
  'rusnies', 'ira_historico', 'mencion', 'origen_registro', 'fecha_ingreso', 'fecha_act',
];

const DDL_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY, idusuario TEXT, nombre TEXT NOT NULL, username TEXT NOT NULL,
    email TEXT, tlf TEXT, cel TEXT, direccion TEXT, ciudad TEXT, estado TEXT, municipio TEXT,
    parroquia TEXT, etnia TEXT DEFAULT 'Ninguna', casaapto TEXT, punto_referencia TEXT,
    grupo_familiar TEXT, acargo_usted TEXT, fuente_ingresos TEXT, tipo_vivienda TEXT,
    tenencia_vivienda TEXT, enfermedad TEXT, discapacidad TEXT, titulos TEXT, institutos TEXT,
    potencialidades TEXT, status INTEGER DEFAULT 1, user_type TEXT DEFAULT 'user', password TEXT,
    api_key TEXT, carrera INTEGER, carrera_di INTEGER, genero TEXT, embarazada INTEGER DEFAULT 0,
    edo_civil TEXT, num_telf_opc TEXT, sede TEXT, pais_titulo TEXT, legalizado_titulo TEXT,
    foto_perfil TEXT, usuario TEXT, estudiante INTEGER DEFAULT 0, docente INTEGER DEFAULT 0,
    admin INTEGER DEFAULT 0, super_user INTEGER DEFAULT 0, editar_user INTEGER DEFAULT 0,
    editar_nota INTEGER DEFAULT 0, editar_acceso INTEGER DEFAULT 0, editar_valores INTEGER DEFAULT 0,
    editar_estudiante INTEGER DEFAULT 0, agregar_estudiante INTEGER DEFAULT 0, agregar_docente INTEGER DEFAULT 0,
    editar_docente INTEGER DEFAULT 0, agregar_carrera INTEGER DEFAULT 0, agregar_materia INTEGER DEFAULT 0,
    editar_materia INTEGER DEFAULT 0, pagos INTEGER DEFAULT 0, auditoria INTEGER DEFAULT 0,
    secciones INTEGER DEFAULT 0, rela_materia_carrera INTEGER DEFAULT 0, periodos_academicos INTEGER DEFAULT 0,
    asig_secciones INTEGER DEFAULT 0, asig_cursos INTEGER DEFAULT 0, horarios INTEGER DEFAULT 0,
    gestion_director_carrera INTEGER DEFAULT 0, notas_cargadas INTEGER DEFAULT 0,
    consultar_notas INTEGER DEFAULT 0, consultar_notas_pasadas INTEGER DEFAULT 0,
    tipos_pago INTEGER DEFAULT 0, tipos_horario INTEGER DEFAULT 0, horario_personal INTEGER DEFAULT 0,
    respaldo_bd INTEGER DEFAULT 0, gestionar_carrera INTEGER DEFAULT 0,
    gestion_periodo_academico INTEGER DEFAULT 0, gestion_asig_cursos INTEGER DEFAULT 0,
    gestion_horario INTEGER DEFAULT 0, titulos_re_materia INTEGER DEFAULT 0, grado INTEGER DEFAULT 0,
    gestion_grado INTEGER DEFAULT 0, vocero INTEGER DEFAULT 0, visita INTEGER DEFAULT 0,
    constancias INTEGER DEFAULT 0, preinscripciones INTEGER DEFAULT 0, inscripcion_materias INTEGER DEFAULT 0,
    aprobar_secciones INTEGER DEFAULT 0, aulas INTEGER DEFAULT 0, actas_calificacion INTEGER DEFAULT 0,
    secretaria INTEGER DEFAULT 0, ver_estudiantes INTEGER DEFAULT 0, ver_docentes INTEGER DEFAULT 0,
    mensajeria INTEGER DEFAULT 0, fecha_nac TEXT, turno TEXT, fecha_graduacion TEXT, tomo TEXT,
    folio TEXT, rusnies TEXT, ira_historico REAL, mencion TEXT, origen_registro TEXT,
    fecha_ingreso TEXT DEFAULT CURRENT_TIMESTAMP, fecha_act TEXT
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
    horas_teoricas INTEGER DEFAULT 0, horas_practicas INTEGER DEFAULT 0,
    trayecto INTEGER DEFAULT 0, semestre_pnf TEXT, divicion_pnf INTEGER,
    nota_pnf TEXT, cod_mat_libro_rector TEXT, cod_mat_ant TEXT,
    grado_pnf TEXT, es_electiva INTEGER DEFAULT 0,
    pre1 TEXT, pre2 TEXT, pre3 TEXT, pre4 TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS periodos_academicos (
    id_periodo INTEGER PRIMARY KEY, nombre_periodo TEXT NOT NULL, codigo_lapso TEXT,
    fecha_inicio TEXT, fecha_fin TEXT, activo INTEGER DEFAULT 0, created_at TEXT DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS secciones (
    id_seccion INTEGER PRIMARY KEY, codigo_seccion TEXT NOT NULL, id_carrera INTEGER NOT NULL,
    turno TEXT, numero_seccion INTEGER, id_trayecto INTEGER NOT NULL, id_periodo INTEGER NOT NULL,
    capacidad_maxima INTEGER DEFAULT 35, estatus TEXT DEFAULT 'activa', status TEXT DEFAULT 'Aprobada'
  )`,
  `CREATE TABLE IF NOT EXISTS estudiante_seccion (
    id_usuario INTEGER NOT NULL, id_seccion INTEGER NOT NULL,
    fecha_inscripcion TEXT DEFAULT CURRENT_TIMESTAMP, estatus TEXT DEFAULT 'activo',
    PRIMARY KEY (id_usuario, id_seccion)
  )`,
  `CREATE TABLE IF NOT EXISTS docente_seccion (
    id_docente_seccion INTEGER PRIMARY KEY, id_usuario INTEGER NOT NULL,
    id_seccion INTEGER NOT NULL, id_materia INTEGER NOT NULL,
    fecha_asignacion TEXT DEFAULT CURRENT_TIMESTAMP, estatus INTEGER DEFAULT 1
  )`,
  `CREATE TABLE IF NOT EXISTS docente_materia (
    id INTEGER PRIMARY KEY, id_usuario INTEGER NOT NULL, id_materia INTEGER NOT NULL, fecha_asignacion TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS estudiante_materias (
    id_inscripcion INTEGER PRIMARY KEY, id_usuario INTEGER NOT NULL, id_materia INTEGER NOT NULL,
    id_seccion INTEGER, id_periodo INTEGER NOT NULL, fecha_inscripcion TEXT, estatus TEXT DEFAULT 'activo', nota_final REAL
  )`,
  `CREATE TABLE IF NOT EXISTS notas_definitivas (
    id INTEGER PRIMARY KEY, id_usuario INTEGER, id_materia INTEGER, id_periodo INTEGER,
    id_docente INTEGER, trayecto_0 REAL, trayecto_1 REAL, trayecto_2 REAL,
    trayecto_3 REAL, trayecto_4 REAL, nota_final REAL, nota_texto TEXT,
    tipo_evaluacion TEXT DEFAULT 'regular', tipo_examen TEXT DEFAULT 'T',
    acumulador REAL, codigo_seccion TEXT, electiva TEXT, carrera_letra TEXT,
    origen TEXT DEFAULT 'sistema', fecha_registro TEXT, id_admin_aprobador INTEGER, fecha_carga TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS notas_pendientes (
    id INTEGER PRIMARY KEY, id_usuario INTEGER, id_materia INTEGER, id_periodo INTEGER, id_docente INTEGER,
    trayecto_0 INTEGER, trayecto_1 INTEGER, trayecto_2 INTEGER, trayecto_3 INTEGER, trayecto_4 INTEGER,
    fecha_envio TEXT, estado TEXT DEFAULT 'en revision', soporte TEXT, tipo_archivo TEXT, fecha_subida TEXT,
    estado_aprobacion_trimestre_1 TEXT DEFAULT 'pendiente', estado_aprobacion_trimestre_2 TEXT DEFAULT 'pendiente',
    estado_aprobacion_trimestre_3 TEXT DEFAULT 'pendiente'
  )`,
  `CREATE TABLE IF NOT EXISTS notas_trimestres (
    id INTEGER PRIMARY KEY, id_usuario INTEGER NOT NULL, id_materia INTEGER NOT NULL, id_periodo INTEGER NOT NULL,
    id_docente INTEGER, trimestre_num INTEGER NOT NULL, nota REAL, estado TEXT DEFAULT 'pendiente',
    fecha_registro TEXT DEFAULT CURRENT_TIMESTAMP, id_admin_aprobador INTEGER
  )`,
  `CREATE TABLE IF NOT EXISTS historial_cambios_notas (
    id INTEGER PRIMARY KEY, id_nota INTEGER, trayecto INTEGER, nota_anterior REAL, nota_nueva REAL,
    justificacion TEXT NOT NULL, id_admin INTEGER NOT NULL, fecha_cambio TEXT DEFAULT CURRENT_TIMESTAMP,
    id_nota_trimestre INTEGER, id_usuario INTEGER, id_materia INTEGER, id_periodo INTEGER,
    trimestre_1_anterior REAL, trimestre_2_anterior REAL, trimestre_3_anterior REAL,
    trimestre_1_nuevo REAL, trimestre_2_nuevo REAL, trimestre_3_nuevo REAL
  )`,
  `CREATE TABLE IF NOT EXISTS carrera_materia (id_relacion INTEGER PRIMARY KEY, id_carrera INTEGER NOT NULL, id_materia INTEGER NOT NULL, semestre INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS mallas (id_malla INTEGER PRIMARY KEY, id_carrera INTEGER NOT NULL, codigo_malla TEXT NOT NULL, anio INTEGER NOT NULL, descripcion TEXT, created_at TEXT DEFAULT CURRENT_TIMESTAMP)`,
  `CREATE TABLE IF NOT EXISTS malla_materia (id INTEGER PRIMARY KEY, id_malla INTEGER NOT NULL, id_materia INTEGER NOT NULL, semestre INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS prelaciones (id INTEGER PRIMARY KEY, id_carrera INTEGER NOT NULL, id_materia INTEGER NOT NULL, id_prerequisito INTEGER NOT NULL, tipo TEXT, created_at TEXT DEFAULT CURRENT_TIMESTAMP)`,
  `CREATE TABLE IF NOT EXISTS horarios (id_horario INTEGER PRIMARY KEY, id_docente_seccion INTEGER NOT NULL, dia INTEGER NOT NULL, hora_inicio TEXT NOT NULL, hora_fin TEXT NOT NULL, aula TEXT)`,
  `CREATE TABLE IF NOT EXISTS aulas (id INTEGER PRIMARY KEY, nave TEXT NOT NULL, aula TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS codigos_secciones (id INTEGER PRIMARY KEY, id_carrera INTEGER NOT NULL, codigo_inicio INTEGER NOT NULL, codigo_fin INTEGER NOT NULL, descripcion TEXT, created_at TEXT DEFAULT CURRENT_TIMESTAMP)`,
  `CREATE TABLE IF NOT EXISTS titulos (id INTEGER PRIMARY KEY, nombre TEXT NOT NULL, descripcion TEXT)`,
  `CREATE TABLE IF NOT EXISTS titulo_materia (id_relacion INTEGER PRIMARY KEY, id_titulo INTEGER NOT NULL, id_materia INTEGER NOT NULL, prioridad INTEGER DEFAULT 1, fecha_creacion TEXT DEFAULT CURRENT_TIMESTAMP)`,
  `CREATE TABLE IF NOT EXISTS graduados (id INTEGER PRIMARY KEY, id_usuario INTEGER NOT NULL, id_carrera INTEGER, fecha_graduacion TEXT, titulo_entregado INTEGER DEFAULT 0, fecha_entrega_titulo TEXT, acta_entrega TEXT, observaciones TEXT, estado TEXT DEFAULT 'cumple_requisitos', id_admin_graduacion INTEGER, id_admin_entrega_titulo INTEGER, fecha_registro TEXT DEFAULT CURRENT_TIMESTAMP, fecha_actualizacion TEXT)`,
  `CREATE TABLE IF NOT EXISTS pagos (id INTEGER PRIMARY KEY, estudiante_id INTEGER, tipo_pago TEXT NOT NULL, otro_concepto TEXT, monto REAL NOT NULL, fecha_transaccion TEXT, metodo_pago TEXT DEFAULT 'Transferencia', banco_origen TEXT, banco_destino_id INTEGER, referencia TEXT, comprobante TEXT, status_pago TEXT DEFAULT 'aprobado', motivo_rechazo TEXT, fecha_pago TEXT DEFAULT CURRENT_TIMESTAMP, observaciones TEXT, registrado_por INTEGER)`,
  `CREATE TABLE IF NOT EXISTS tipo_pago (id INTEGER PRIMARY KEY, tipopago TEXT NOT NULL, precio REAL NOT NULL DEFAULT 0, status INTEGER NOT NULL DEFAULT 1)`,
  `CREATE TABLE IF NOT EXISTS bancos (id INTEGER PRIMARY KEY, nombre_banco TEXT NOT NULL, codigo_banco TEXT, tipo_cuenta TEXT, numero_cuenta TEXT, titular TEXT, rif_cedula TEXT, telefono_pago_movil TEXT, status INTEGER NOT NULL DEFAULT 1, status_transferencia INTEGER DEFAULT 1, status_pago_movil INTEGER DEFAULT 1, created_at TEXT DEFAULT CURRENT_TIMESTAMP)`,
  `CREATE TABLE IF NOT EXISTS metodos_pago (id INTEGER PRIMARY KEY, nombre TEXT NOT NULL, codigo TEXT NOT NULL, icono TEXT, descripcion TEXT, requiere_banco INTEGER DEFAULT 1, requiere_comprobante INTEGER DEFAULT 1, status INTEGER DEFAULT 1, created_at TEXT DEFAULT CURRENT_TIMESTAMP)`,
  `CREATE TABLE IF NOT EXISTS tipos_horario (id INTEGER PRIMARY KEY, nombre TEXT NOT NULL, horas_academicas INTEGER DEFAULT 0, horas_atendiendo INTEGER DEFAULT 0)`,
  `CREATE TABLE IF NOT EXISTS tipo_horario_personal (id INTEGER PRIMARY KEY, id_usuario INTEGER NOT NULL, id_tipo_horario INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS secretaria_config (clave TEXT PRIMARY KEY, valor TEXT)`,
  `CREATE TABLE IF NOT EXISTS secretaria_cupos (id INTEGER PRIMARY KEY, id_periodo INTEGER DEFAULT 0, carrera_id INTEGER NOT NULL, turno TEXT NOT NULL, cupos_totales INTEGER NOT NULL DEFAULT 0, numero_secciones INTEGER NOT NULL DEFAULT 1, updated_at TEXT DEFAULT CURRENT_TIMESTAMP)`,
  `CREATE TABLE IF NOT EXISTS secretaria_configuracion_carga (id INTEGER PRIMARY KEY, id_periodo INTEGER DEFAULT 0, trimestre_num INTEGER NOT NULL, fecha_inicio TEXT NOT NULL, fecha_fin TEXT NOT NULL, activo INTEGER DEFAULT 1, created_at TEXT DEFAULT CURRENT_TIMESTAMP, updated_at TEXT)`,
  `CREATE TABLE IF NOT EXISTS preinscripcion (id INTEGER PRIMARY KEY, idusuario TEXT NOT NULL, nombre TEXT NOT NULL, username TEXT NOT NULL, email TEXT, tlf TEXT, cel TEXT, direccion TEXT, ciudad TEXT, estado TEXT, municipio TEXT, parroquia TEXT, comuna TEXT, etnia TEXT, casaapto TEXT, punto_referencia TEXT, grupo_familiar INTEGER DEFAULT 0, acargo_usted INTEGER DEFAULT 0, fuente_ingresos TEXT, tipo_vivienda TEXT, tenencia_vivienda TEXT, enfermedad TEXT, discapacidad TEXT, titulos TEXT, institutos TEXT, pais_titulo TEXT, legalizado_titulo TEXT, turno TEXT, sede TEXT, potencialidades TEXT, carrera INTEGER, genero TEXT, edo_civil TEXT, fecha_nac TEXT, embarazada TEXT, num_telf_opc TEXT, fecha_ingreso TEXT, fecha_act TEXT, status TEXT DEFAULT 'Pendiente', user_type TEXT DEFAULT 'preinscrito', foto_perfil TEXT, aprobado_por INTEGER, fecha_aprobado TEXT, rechazado_por INTEGER, fecha_rechazo TEXT, motivo_rechazo TEXT, created_at TEXT DEFAULT CURRENT_TIMESTAMP, updated_at TEXT)`,
  `CREATE TABLE IF NOT EXISTS solicitudes_academicas (id INTEGER PRIMARY KEY, estudiante_id INTEGER NOT NULL, tipo_solicitud TEXT NOT NULL, accion TEXT, id_periodo INTEGER NOT NULL, id_carrera INTEGER NOT NULL, motivo TEXT NOT NULL, materias_data TEXT, seccion_origen_id INTEGER, seccion_destino_id INTEGER, status TEXT DEFAULT 'pendiente', fecha_solicitud TEXT DEFAULT CURRENT_TIMESTAMP, procesado_por INTEGER, fecha_procesado TEXT, motivo_rechazo TEXT, observacion_admin TEXT)`,
  `CREATE TABLE IF NOT EXISTS mensajeria (id INTEGER PRIMARY KEY, id_usuario_remitente INTEGER NOT NULL, id_usuario_destinatario INTEGER NOT NULL, titulo TEXT NOT NULL, mensaje TEXT NOT NULL, fecha_envio TEXT DEFAULT CURRENT_TIMESTAMP, leido INTEGER DEFAULT 0, archivado_remitente INTEGER DEFAULT 0, archivado_destinatario INTEGER DEFAULT 0, eliminado_remitente INTEGER DEFAULT 0, eliminado_destinatario INTEGER DEFAULT 0)`,
  `CREATE TABLE IF NOT EXISTS auditoria (id INTEGER PRIMARY KEY, usuario_id INTEGER NOT NULL, accion TEXT NOT NULL, tabla_afectada TEXT, registro_id INTEGER, fecha_hora TEXT DEFAULT CURRENT_TIMESTAMP, valores_antiguos TEXT, valores_nuevos TEXT, ip_origen TEXT, user_agent TEXT, modulo_sistema TEXT, descripcion TEXT)`,
  `CREATE TABLE IF NOT EXISTS visitas (id INTEGER PRIMARY KEY, id_usuario INTEGER NOT NULL, ip TEXT NOT NULL, fecha_visita TEXT DEFAULT CURRENT_TIMESTAMP, web TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS password_resets (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, email TEXT NOT NULL, token TEXT NOT NULL, expira TEXT NOT NULL, usado INTEGER DEFAULT 0, creado_en TEXT DEFAULT CURRENT_TIMESTAMP)`,
  `CREATE TABLE IF NOT EXISTS docente_amonestaciones (id INTEGER PRIMARY KEY, id_docente INTEGER NOT NULL, id_seccion INTEGER NOT NULL, id_materia INTEGER NOT NULL, id_periodo INTEGER NOT NULL, trimestre_num INTEGER NOT NULL, fecha_limite TEXT, estado TEXT DEFAULT 'pendiente_presentacion', fecha_alerta TEXT DEFAULT CURRENT_TIMESTAMP, habilitado_hasta TEXT, habilitado_por INTEGER, amonestacion_generada INTEGER DEFAULT 0, fecha_amonestacion TEXT, observaciones TEXT, updated_at TEXT DEFAULT CURRENT_TIMESTAMP, UNIQUE(id_docente, id_seccion, id_materia, id_periodo, trimestre_num))`,
  `CREATE TABLE IF NOT EXISTS prosecuciones (id INTEGER PRIMARY KEY, id_usuario INTEGER NOT NULL, idusuario TEXT, carrera_origen INTEGER, carrera_destino INTEGER, titulo_obtenido TEXT, titulo_solicitado TEXT, turno TEXT, sede TEXT, telefono_contacto TEXT, email_contacto TEXT, direccion_actual TEXT, observaciones TEXT, estatus TEXT DEFAULT 'pendiente', fecha_solicitud TEXT DEFAULT CURRENT_TIMESTAMP)`,
  `CREATE TABLE IF NOT EXISTS status (id INTEGER PRIMARY KEY, status TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS estado_civil (id INTEGER PRIMARY KEY, estado_civil TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS tenencia_vivienda (id INTEGER PRIMARY KEY, tenencia TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS tipo_cedula (id INTEGER PRIMARY KEY, tipo TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS tipo_vivienda (id INTEGER PRIMARY KEY, vivienda TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS ingresos (id INTEGER PRIMARY KEY, ingreso TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS genero (id INTEGER PRIMARY KEY, genero TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS tipo_formacion (id INTEGER PRIMARY KEY, tipo TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS estados (id_estado INTEGER PRIMARY KEY, estado TEXT NOT NULL, iso TEXT)`,
  `CREATE TABLE IF NOT EXISTS municipios (id_municipio INTEGER PRIMARY KEY, id_estado INTEGER NOT NULL, municipio TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS parroquias (id_parroquia INTEGER PRIMARY KEY, id_municipio INTEGER NOT NULL, parroquia TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS ciudades (id_ciudad INTEGER PRIMARY KEY, id_estado INTEGER NOT NULL, ciudad TEXT NOT NULL, capital INTEGER DEFAULT 0)`,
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

async function queryMysqlText(sql) {
  return new Promise((resolve) => {
    const proc = spawn('mariadb', [
      `-h${MYSQL_HOST}`,
      `-u${MYSQL_USER}`,
      `-p${MYSQL_PASS}`,
      '--default-character-set=utf8mb4',
      '--batch',
      '--skip-column-names',
      MYSQL_DB,
      '-e',
      sql,
    ]);
    let out = '';
    proc.stdout.on('data', (d) => { out += d.toString(); });
    proc.on('close', (code) => resolve(code === 0 ? out.trim() : ''));
    proc.on('error', () => resolve(''));
  });
}

async function getMysqlTables() {
  const out = await queryMysqlText('SHOW TABLES');
  return new Set(out ? out.split('\n').map((s) => s.trim()).filter(Boolean) : []);
}

async function getMysqlColumns(table) {
  const out = await queryMysqlText(`SHOW COLUMNS FROM \`${table}\``);
  return new Set(
    out
      ? out.split('\n').map((line) => line.split('\t')[0]?.trim()).filter(Boolean)
      : []
  );
}

async function streamTableAdaptive(mysqlTables, table, targetCols, batchSize = 500) {
  if (!mysqlTables.has(table)) {
    console.log(`⚠️  [${table}] no existe en ${MYSQL_DB}; se omite.`);
    return;
  }
  const existing = await getMysqlColumns(table);
  const selectExpr = targetCols.map((c) => {
    if (typeof c === 'object') return existing.has(c.src) ? `\`${c.src}\`` : `${c.fallback ?? 'NULL'}`;
    return existing.has(c) ? `\`${c}\`` : 'NULL';
  });
  const colNames = targetCols.map((c) => (typeof c === 'object' ? c.dst : c));
  const placeholders = colNames.map(() => '?').join(',');
  await streamMysqlToTurso(
    table,
    `SELECT ${selectExpr.join(', ')} FROM \`${table}\``,
    `INSERT OR REPLACE INTO \`${table}\` (${colNames.join(',')}) VALUES (${placeholders})`,
    colNames.length,
    batchSize
  );
}

async function main() {
  console.log(`=== MIGRACIÓN EN VIVO MySQL (${MYSQL_DB}) -> Turso (${TURSO_URL}) ===`);
  for (const ddl of DDL_STATEMENTS) {
    await client.execute(ddl);
  }
  // Asegurar columnas nuevas en tablas existentes (migraciones incrementales en Turso)
  const extraUserAlters = USER_COLS.slice(1).map((c) => {
    const isInt = !['idusuario', 'nombre', 'username', 'email', 'tlf', 'cel', 'direccion', 'ciudad', 'estado', 'municipio', 'parroquia', 'etnia', 'casaapto', 'punto_referencia', 'grupo_familiar', 'acargo_usted', 'fuente_ingresos', 'tipo_vivienda', 'tenencia_vivienda', 'enfermedad', 'discapacidad', 'titulos', 'institutos', 'potencialidades', 'user_type', 'password', 'api_key', 'genero', 'edo_civil', 'num_telf_opc', 'sede', 'pais_titulo', 'legalizado_titulo', 'foto_perfil', 'usuario', 'fecha_nac', 'turno', 'fecha_graduacion', 'tomo', 'folio', 'rusnies', 'mencion', 'origen_registro', 'fecha_ingreso', 'fecha_act'].includes(c);
    const type = c === 'ira_historico' ? 'REAL' : isInt ? 'INTEGER DEFAULT 0' : 'TEXT';
    return `ALTER TABLE users ADD COLUMN ${c} ${type}`;
  });
  for (const alt of [...extraUserAlters, 'ALTER TABLE secciones ADD COLUMN turno TEXT', 'ALTER TABLE secciones ADD COLUMN numero_seccion INTEGER', 'ALTER TABLE materias ADD COLUMN horas_teoricas INTEGER DEFAULT 0', 'ALTER TABLE materias ADD COLUMN horas_practicas INTEGER DEFAULT 0']) {
    await client.execute(alt).catch(() => {});
  }
  console.log('✅ Tablas base, operativas y PNF creadas/actualizadas en Turso.');

  const mysqlTables = await getMysqlTables();

  await streamTableAdaptive(mysqlTables, 'carreras', ['id_carrera', 'nombre_carrera', 'cod_carrera', 'cod_pensum', 'letra_carrera', 'activa', 'duracion_semestres', 'titulo_otorga', 'otro_titulo', 'descripcion', 'tipo_formacion']);
  await streamTableAdaptive(mysqlTables, 'periodos_academicos', ['id_periodo', 'nombre_periodo', 'codigo_lapso', 'fecha_inicio', 'fecha_fin', 'activo', 'created_at']);
  await streamTableAdaptive(mysqlTables, 'materias', ['id_materia', 'cod_materia', 'pnf_ptf', 'pensum_origen', 'nombre_materia', 'creditos', 'nota_minima_aprobatoria', 'activa', 'horas_teoricas', 'horas_practicas', 'trayecto', 'semestre_pnf', 'divicion_pnf', 'nota_pnf', 'cod_mat_libro_rector', 'cod_mat_ant', 'grado_pnf', 'es_electiva', 'pre1', 'pre2', 'pre3', 'pre4']);
  await streamTableAdaptive(mysqlTables, 'secciones', ['id_seccion', 'codigo_seccion', 'id_carrera', 'turno', 'numero_seccion', 'id_trayecto', 'id_periodo', 'capacidad_maxima', 'estatus', 'status']);
  await streamTableAdaptive(mysqlTables, 'users', USER_COLS, 400);
  await streamTableAdaptive(mysqlTables, 'estudiante_seccion', ['id_usuario', 'id_seccion', 'fecha_inscripcion', 'estatus'], 800);
  await streamTableAdaptive(mysqlTables, 'docente_seccion', ['id_docente_seccion', 'id_usuario', 'id_seccion', 'id_materia', 'fecha_asignacion', 'estatus'], 800);
  await streamTableAdaptive(mysqlTables, 'docente_materia', ['id', 'id_usuario', 'id_materia', 'fecha_asignacion']);
  await streamTableAdaptive(mysqlTables, 'estudiante_materias', ['id_inscripcion', 'id_usuario', 'id_materia', 'id_seccion', 'id_periodo', 'fecha_inscripcion', 'estatus', 'nota_final']);
  await streamTableAdaptive(mysqlTables, 'notas_definitivas', ['id', 'id_usuario', 'id_materia', 'id_periodo', 'id_docente', 'trayecto_0', 'trayecto_1', 'trayecto_2', 'trayecto_3', 'trayecto_4', 'nota_final', 'nota_texto', 'tipo_evaluacion', 'tipo_examen', 'acumulador', 'codigo_seccion', 'electiva', 'carrera_letra', 'origen', 'fecha_registro', 'id_admin_aprobador', 'fecha_carga'], 1000);
  await streamTableAdaptive(mysqlTables, 'notas_pendientes', ['id', 'id_usuario', 'id_materia', 'id_periodo', 'id_docente', 'trayecto_0', 'trayecto_1', 'trayecto_2', 'trayecto_3', 'trayecto_4', 'fecha_envio', 'estado', 'soporte', 'tipo_archivo', 'fecha_subida', 'estado_aprobacion_trimestre_1', 'estado_aprobacion_trimestre_2', 'estado_aprobacion_trimestre_3']);
  await streamTableAdaptive(mysqlTables, 'notas_trimestres', ['id', 'id_usuario', 'id_materia', 'id_periodo', 'id_docente', 'trimestre_num', 'nota', 'estado', 'fecha_registro', 'id_admin_aprobador']);
  await streamTableAdaptive(mysqlTables, 'historial_cambios_notas', ['id', 'id_nota', 'trayecto', 'nota_anterior', 'nota_nueva', 'justificacion', 'id_admin', 'fecha_cambio', 'id_nota_trimestre', 'id_usuario', 'id_materia', 'id_periodo', 'trimestre_1_anterior', 'trimestre_2_anterior', 'trimestre_3_anterior', 'trimestre_1_nuevo', 'trimestre_2_nuevo', 'trimestre_3_nuevo']);
  await streamTableAdaptive(mysqlTables, 'carrera_materia', ['id_relacion', 'id_carrera', 'id_materia', 'semestre']);
  await streamTableAdaptive(mysqlTables, 'mallas', ['id_malla', 'id_carrera', 'codigo_malla', 'anio', 'descripcion', 'created_at']);
  await streamTableAdaptive(mysqlTables, 'malla_materia', ['id', 'id_malla', 'id_materia', 'semestre']);
  await streamTableAdaptive(mysqlTables, 'prelaciones', ['id', 'id_carrera', 'id_materia', 'id_prerequisito', 'tipo', 'created_at']);
  await streamTableAdaptive(mysqlTables, 'horarios', ['id_horario', 'id_docente_seccion', 'dia', 'hora_inicio', 'hora_fin', 'aula']);
  await streamTableAdaptive(mysqlTables, 'aulas', ['id', 'nave', 'aula']);
  await streamTableAdaptive(mysqlTables, 'codigos_secciones', ['id', 'id_carrera', 'codigo_inicio', 'codigo_fin', 'descripcion', 'created_at']);
  await streamTableAdaptive(mysqlTables, 'titulos', ['id', 'nombre', 'descripcion']);
  await streamTableAdaptive(mysqlTables, 'titulo_materia', ['id_relacion', 'id_titulo', 'id_materia', 'prioridad', 'fecha_creacion']);
  await streamTableAdaptive(mysqlTables, 'graduados', ['id', 'id_usuario', 'id_carrera', 'fecha_graduacion', 'titulo_entregado', 'fecha_entrega_titulo', 'acta_entrega', 'observaciones', 'estado', 'id_admin_graduacion', 'id_admin_entrega_titulo', 'fecha_registro', 'fecha_actualizacion']);
  await streamTableAdaptive(mysqlTables, 'pagos', ['id', 'estudiante_id', 'tipo_pago', 'otro_concepto', 'monto', 'fecha_transaccion', 'metodo_pago', 'banco_origen', 'banco_destino_id', 'referencia', 'comprobante', 'status_pago', 'motivo_rechazo', 'fecha_pago', 'observaciones', 'registrado_por']);
  await streamTableAdaptive(mysqlTables, 'tipo_pago', ['id', 'tipopago', 'precio', 'status']);
  await streamTableAdaptive(mysqlTables, 'bancos', ['id', 'nombre_banco', 'codigo_banco', 'tipo_cuenta', 'numero_cuenta', 'titular', 'rif_cedula', 'telefono_pago_movil', 'status', 'status_transferencia', 'status_pago_movil', 'created_at']);
  await streamTableAdaptive(mysqlTables, 'metodos_pago', ['id', 'nombre', 'codigo', 'icono', 'descripcion', 'requiere_banco', 'requiere_comprobante', 'status', 'created_at']);
  await streamTableAdaptive(mysqlTables, 'tipos_horario', ['id', 'nombre', 'horas_academicas', 'horas_atendiendo']);
  await streamTableAdaptive(mysqlTables, 'tipo_horario_personal', ['id', 'id_usuario', 'id_tipo_horario']);
  await streamTableAdaptive(mysqlTables, 'secretaria_config', ['clave', 'valor']);
  await streamTableAdaptive(mysqlTables, 'secretaria_cupos', ['id', 'id_periodo', 'carrera_id', 'turno', 'cupos_totales', 'numero_secciones', 'updated_at']);
  await streamTableAdaptive(mysqlTables, 'secretaria_configuracion_carga', ['id', 'id_periodo', 'trimestre_num', 'fecha_inicio', 'fecha_fin', 'activo', 'created_at', 'updated_at']);
  await streamTableAdaptive(mysqlTables, 'preinscripcion', ['id', 'idusuario', 'nombre', 'username', 'email', 'tlf', 'cel', 'direccion', 'ciudad', 'estado', 'municipio', 'parroquia', 'comuna', 'etnia', 'casaapto', 'punto_referencia', 'grupo_familiar', 'acargo_usted', 'fuente_ingresos', 'tipo_vivienda', 'tenencia_vivienda', 'enfermedad', 'discapacidad', 'titulos', 'institutos', 'pais_titulo', 'legalizado_titulo', 'turno', 'sede', 'potencialidades', 'carrera', 'genero', 'edo_civil', 'fecha_nac', 'embarazada', 'num_telf_opc', 'fecha_ingreso', 'fecha_act', 'status', 'user_type', 'foto_perfil', 'aprobado_por', 'fecha_aprobado', 'rechazado_por', 'fecha_rechazo', 'motivo_rechazo', 'created_at', 'updated_at']);
  await streamTableAdaptive(mysqlTables, 'solicitudes_academicas', ['id', 'estudiante_id', 'tipo_solicitud', 'accion', 'id_periodo', 'id_carrera', 'motivo', 'materias_data', 'seccion_origen_id', 'seccion_destino_id', 'status', 'fecha_solicitud', 'procesado_por', 'fecha_procesado', 'motivo_rechazo', 'observacion_admin']);
  await streamTableAdaptive(mysqlTables, 'mensajeria', ['id', 'id_usuario_remitente', 'id_usuario_destinatario', 'titulo', 'mensaje', 'fecha_envio', 'leido', 'archivado_remitente', 'archivado_destinatario', 'eliminado_remitente', 'eliminado_destinatario']);
  await streamTableAdaptive(mysqlTables, 'auditoria', ['id', 'usuario_id', 'accion', 'tabla_afectada', 'registro_id', 'fecha_hora', 'valores_antiguos', 'valores_nuevos', 'ip_origen', 'user_agent', 'modulo_sistema', 'descripcion']);
  await streamTableAdaptive(mysqlTables, 'visitas', ['id', 'id_usuario', 'ip', 'fecha_visita', 'web']);
  await streamTableAdaptive(mysqlTables, 'password_resets', ['id', 'user_id', 'email', 'token', 'expira', 'usado', 'creado_en']);
  await streamTableAdaptive(mysqlTables, 'docente_amonestaciones', ['id', 'id_docente', 'id_seccion', 'id_materia', 'id_periodo', 'trimestre_num', 'fecha_limite', 'estado', 'fecha_alerta', 'habilitado_hasta', 'habilitado_por', 'amonestacion_generada', 'fecha_amonestacion', 'observaciones', 'updated_at']);
  await streamTableAdaptive(mysqlTables, 'prosecuciones', ['id', 'id_usuario', 'idusuario', 'carrera_origen', 'carrera_destino', 'titulo_obtenido', 'titulo_solicitado', 'turno', 'sede', 'telefono_contacto', 'email_contacto', 'direccion_actual', 'observaciones', 'estatus', 'fecha_solicitud']);
  await streamTableAdaptive(mysqlTables, 'status', ['id', 'status']);
  await streamTableAdaptive(mysqlTables, 'estado_civil', ['id', 'estado_civil']);
  await streamTableAdaptive(mysqlTables, 'tenencia_vivienda', ['id', 'tenencia']);
  await streamTableAdaptive(mysqlTables, 'tipo_cedula', ['id', 'tipo']);
  await streamTableAdaptive(mysqlTables, 'tipo_vivienda', ['id', 'vivienda']);
  await streamTableAdaptive(mysqlTables, 'ingresos', ['id', 'ingreso']);
  await streamTableAdaptive(mysqlTables, 'genero', ['id', 'genero']);
  await streamTableAdaptive(mysqlTables, 'tipo_formacion', ['id', 'tipo']);
  await streamTableAdaptive(mysqlTables, 'estados', ['id_estado', 'estado', { src: 'iso_3166-2', dst: 'iso', fallback: "''" }]);
  await streamTableAdaptive(mysqlTables, 'municipios', ['id_municipio', 'id_estado', 'municipio']);
  await streamTableAdaptive(mysqlTables, 'parroquias', ['id_parroquia', 'id_municipio', 'parroquia']);
  await streamTableAdaptive(mysqlTables, 'ciudades', ['id_ciudad', 'id_estado', 'ciudad', 'capital']);

  // Tablas de catálogo PNF y Multi-Carrera
  await streamTableAdaptive(mysqlTables, 'pnf_pensum', ['id', 'pensum', 'descripcion', 'descripcion2']);
  await streamTableAdaptive(mysqlTables, 'pnf_directivos', ['id', 'nombre', 'cedula', 'cargo', 'lugar', 'resolucion', 'gaceta', 'numero']);
  await streamTableAdaptive(mysqlTables, 'pnf_seccion', ['id', 'seccion', 'descripcion']);
  await streamTableAdaptive(mysqlTables, 'pnf_lapso', ['id', 'lapso', 'descrip', 'carrera']);
  await streamTableAdaptive(mysqlTables, 'pnf_tipos_lapso', ['id', 'tiplap', 'descripcion']);
  await streamTableAdaptive(mysqlTables, 'pnf_electivas', ['id', 'cod_ele', 'descrip2', 'pensum']);
  await streamTableAdaptive(mysqlTables, 'pnf_lismat_mod_cxc', ['id', 'pensum', 'cod_mat', 'descrip2', 'creditos', 'aprobatori', 'semestre', 'trayecto', 'divicion', 'nota', 'cod_mat_libro_rector', 'cod_mat_ant', 'grado', 'electiva', 'pre1', 'pre2', 'pre3', 'pre4']);
  await streamTableAdaptive(mysqlTables, 'pnf_cambio_carrera', ['id', 'cedula', 'nombre', 'sexo', 'fechanac', 'edad', 'tipingreso', 'ingreso', 'turno', 'fecha', 'hora', 'carrera_anterior', 'carrera_destino', 'usuario']);
  await streamTableAdaptive(mysqlTables, 'estudiante_carreras', ['id', 'id_usuario', 'id_carrera', 'estado', 'es_principal', 'fecha_ingreso', 'fecha_egreso', 'observaciones']);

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
