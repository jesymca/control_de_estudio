import { sqliteTable, text, integer, real } from 'drizzle-orm/sqlite-core';
import { sql } from 'drizzle-orm';

/**
 * Tabla: users
 * Modelo completo del usuario UPTPC
 */
export const users = sqliteTable('users', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  idusuario: text('idusuario'),
  nombre: text('nombre').notNull(),
  username: text('username').notNull(),
  email: text('email').notNull(),
  tlf: text('tlf').notNull(),
  cel: text('cel').notNull(),
  direccion: text('direccion'),
  ciudad: text('ciudad'),
  estado: text('estado'),
  municipio: text('municipio'),
  parroquia: text('parroquia'),
  etnia: text('etnia').default('Ninguna'),
  casaapto: text('casaapto'),
  punto_referencia: text('punto_referencia'),
  status: integer('status').default(1),
  user_type: text('user_type').default('user'),
  password: text('password'), // Hash bcrypt ($2y$)
  api_key: text('api_key'),
  carrera: integer('carrera'),
  carrera_di: integer('carrera_di'),
  genero: text('genero'),
  foto_perfil: text('foto_perfil'),

  // Flags de permisos
  usuario: text('usuario'),
  estudiante: integer('estudiante').default(0),
  docente: integer('docente').default(0),
  admin: integer('admin').default(0),
  super_user: integer('super_user').default(0),
  editar_user: integer('editar_user').default(0),
  editar_nota: integer('editar_nota').default(0),
  editar_acceso: integer('editar_acceso').default(0),
  editar_valores: integer('editar_valores').default(0),
  editar_estudiante: integer('editar_estudiante').default(0),
  agregar_estudiante: integer('agregar_estudiante').default(0),
  agregar_docente: integer('agregar_docente').default(0),
  editar_docente: integer('editar_docente').default(0),
  secciones: integer('secciones').default(0),
  auditoria: integer('auditoria').default(0),
  grado: integer('grado').default(0),
  gestion_grado: integer('gestion_grado').default(0),
  vocero: integer('vocero').default(0),
  visita: integer('visita').default(0),
  constancias: integer('constancias').default(0),
  preinscripciones: integer('preinscripciones').default(0),

  fecha_nac: text('fecha_nac'),
  turno: text('turno'),
  fecha_graduacion: text('fecha_graduacion'),
  tomo: text('tomo'),
  folio: text('folio'),
  rusnies: text('rusnies'),
  ira_historico: real('ira_historico'),
  mencion: text('mencion'),
  origen_registro: text('origen_registro'),
  fecha_ingreso: text('fecha_ingreso').default(sql`CURRENT_TIMESTAMP`),
  fecha_act: text('fecha_act'),
});

/**
 * Tabla: carreras
 */
export const carreras = sqliteTable('carreras', {
  id_carrera: integer('id_carrera').primaryKey({ autoIncrement: true }),
  nombre_carrera: text('nombre_carrera').notNull(),
  cod_carrera: text('cod_carrera').notNull(),
  cod_pensum: text('cod_pensum'),
  letra_carrera: text('letra_carrera'),
  activa: integer('activa').default(1),
  duracion_semestres: integer('duracion_semestres'),
  titulo_otorga: text('titulo_otorga'),
  otro_titulo: text('otro_titulo'),
  descripcion: text('descripcion'),
  tipo_formacion: text('tipo_formacion'),
});

/**
 * Tabla: materias
 */
export const materias = sqliteTable('materias', {
  id_materia: integer('id_materia').primaryKey({ autoIncrement: true }),
  cod_materia: text('cod_materia').notNull(),
  pnf_ptf: text('pnf_ptf'),
  pensum_origen: text('pensum_origen'),
  nombre_materia: text('nombre_materia').notNull(),
  creditos: integer('creditos').default(3),
  nota_minima_aprobatoria: real('nota_minima_aprobatoria').default(12),
  activa: integer('activa').default(1),
  horas_teoricas: integer('horas_teoricas'),
  horas_practicas: integer('horas_practicas'),
  trayecto: integer('trayecto').default(1),
  semestre_pnf: text('semestre_pnf'),
  divicion_pnf: integer('divicion_pnf'),
  nota_pnf: text('nota_pnf'),
  cod_mat_libro_rector: text('cod_mat_libro_rector'),
  cod_mat_ant: text('cod_mat_ant'),
  grado_pnf: text('grado_pnf'),
  es_electiva: integer('es_electiva').default(0),
  pre1: text('pre1'),
  pre2: text('pre2'),
  pre3: text('pre3'),
  pre4: text('pre4'),
});

/**
 * Tabla: periodos_academicos
 */
export const periodosAcademicos = sqliteTable('periodos_academicos', {
  id_periodo: integer('id_periodo').primaryKey({ autoIncrement: true }),
  nombre_periodo: text('nombre_periodo').notNull(),
  codigo_lapso: text('codigo_lapso'),
  fecha_inicio: text('fecha_inicio').notNull(),
  fecha_fin: text('fecha_fin').notNull(),
  activo: integer('activo').default(0),
  created_at: text('created_at').default(sql`CURRENT_TIMESTAMP`),
});

/**
 * Tabla: secciones
 */
export const secciones = sqliteTable('secciones', {
  id_seccion: integer('id_seccion').primaryKey({ autoIncrement: true }),
  codigo_seccion: text('codigo_seccion').notNull(),
  id_carrera: integer('id_carrera').notNull(),
  turno: text('turno'),
  numero_seccion: integer('numero_seccion'),
  id_trayecto: integer('id_trayecto').notNull(),
  id_periodo: integer('id_periodo').notNull(),
  capacidad_maxima: integer('capacidad_maxima').default(35),
  estatus: text('estatus').default('activa'),
  status: text('status').default('Aprobada'),
});

/**
 * Tabla: estudiante_seccion
 */
export const estudianteSeccion = sqliteTable('estudiante_seccion', {
  id_usuario: integer('id_usuario').notNull(),
  id_seccion: integer('id_seccion').notNull(),
  fecha_inscripcion: text('fecha_inscripcion').notNull(),
  estatus: text('estatus').default('activo'),
});

/**
 * Tabla: docente_seccion
 */
export const docenteSeccion = sqliteTable('docente_seccion', {
  id_docente_seccion: integer('id_docente_seccion').primaryKey({ autoIncrement: true }),
  id_usuario: integer('id_usuario').notNull(),
  id_seccion: integer('id_seccion').notNull(),
  id_materia: integer('id_materia').notNull(),
  fecha_asignacion: text('fecha_asignacion').default(sql`CURRENT_TIMESTAMP`),
  estatus: integer('estatus').default(1),
});

/**
 * Tabla: notas_definitivas
 */
export const notasDefinitivas = sqliteTable('notas_definitivas', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  id_usuario: integer('id_usuario'),
  id_materia: integer('id_materia'),
  id_periodo: integer('id_periodo'),
  id_docente: integer('id_docente'),
  trayecto_0: real('trayecto_0'),
  trayecto_1: real('trayecto_1'),
  trayecto_2: real('trayecto_2'),
  trayecto_3: real('trayecto_3'),
  trayecto_4: real('trayecto_4'),
  nota_final: real('nota_final'),
  nota_texto: text('nota_texto'),
  tipo_evaluacion: text('tipo_evaluacion').default('regular'),
  tipo_examen: text('tipo_examen').default('T'),
  acumulador: real('acumulador'),
  codigo_seccion: text('codigo_seccion'),
  electiva: text('electiva'),
  carrera_letra: text('carrera_letra'),
  origen: text('origen').default('sistema'),
  fecha_registro: text('fecha_registro').default(sql`CURRENT_TIMESTAMP`),
  id_admin_aprobador: integer('id_admin_aprobador'),
  fecha_carga: text('fecha_carga').default(sql`CURRENT_TIMESTAMP`),
});

/**
 * Tabla: pagos
 */
export const pagos = sqliteTable('pagos', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  estudiante_id: integer('estudiante_id'),
  tipo_pago: text('tipo_pago').notNull(),
  otro_concepto: text('otro_concepto'),
  monto: real('monto').notNull(),
  fecha_transaccion: text('fecha_transaccion'),
  metodo_pago: text('metodo_pago').default('Transferencia'),
  banco_origen: text('banco_origen'),
  banco_destino_id: integer('banco_destino_id'),
  referencia: text('referencia'),
  comprobante: text('comprobante'),
  status_pago: text('status_pago').default('aprobado'),
  motivo_rechazo: text('motivo_rechazo'),
  fecha_pago: text('fecha_pago').default(sql`CURRENT_TIMESTAMP`),
  observaciones: text('observaciones'),
  registrado_por: integer('registrado_por'),
});

/**
 * Tabla: auditoria
 */
export const auditoria = sqliteTable('auditoria', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  usuario_id: integer('usuario_id').notNull(),
  accion: text('accion').notNull(),
  tabla_afectada: text('tabla_afectada'),
  registro_id: integer('registro_id'),
  fecha_hora: text('fecha_hora').default(sql`CURRENT_TIMESTAMP`),
  valores_antiguos: text('valores_antiguos'),
  valores_nuevos: text('valores_nuevos'),
  ip_origen: text('ip_origen'),
  user_agent: text('user_agent'),
  modulo_sistema: text('modulo_sistema'),
  descripcion: text('descripcion'),
});

/**
 * Tablas de catálogo y operación PNF / Certificaciones (Turso)
 */
export const pnfPensum = sqliteTable('pnf_pensum', {
  id: integer('id').primaryKey(),
  pensum: text('pensum').notNull(),
  descripcion: text('descripcion').notNull(),
  descripcion2: text('descripcion2').notNull(),
});

export const pnfDirectivos = sqliteTable('pnf_directivos', {
  id: integer('id').primaryKey(),
  nombre: text('nombre').notNull(),
  cedula: text('cedula').notNull(),
  cargo: text('cargo').notNull(),
  lugar: text('lugar').notNull(),
  resolucion: text('resolucion').notNull(),
  gaceta: text('gaceta').notNull(),
  numero: text('numero').notNull(),
});

export const pnfSeccion = sqliteTable('pnf_seccion', {
  id: integer('id').primaryKey(),
  seccion: text('seccion').notNull(),
  descripcion: text('descripcion').notNull(),
});

export const pnfLapso = sqliteTable('pnf_lapso', {
  id: integer('id').primaryKey(),
  lapso: text('lapso'),
  descrip: text('descrip'),
  carrera: text('carrera').notNull(),
});

export const pnfTiposLapso = sqliteTable('pnf_tipos_lapso', {
  id: integer('id').primaryKey(),
  tiplap: text('tiplap').notNull(),
  descripcion: text('descripcion').notNull(),
});

export const pnfElectivas = sqliteTable('pnf_electivas', {
  id: integer('id').primaryKey(),
  cod_ele: text('cod_ele').notNull(),
  descrip2: text('descrip2').notNull(),
  pensum: text('pensum').notNull(),
});

export const pnfCambioCarrera = sqliteTable('pnf_cambio_carrera', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  cedula: text('cedula').notNull(),
  nombre: text('nombre').notNull(),
  sexo: text('sexo'),
  fechanac: text('fechanac'),
  edad: integer('edad'),
  tipingreso: text('tipingreso'),
  ingreso: text('ingreso'),
  turno: text('turno'),
  fecha: text('fecha'),
  hora: text('hora'),
  carrera_anterior: text('carrera_anterior'),
  carrera_destino: text('carrera_destino'),
  usuario: text('usuario'),
});

export const solicitudesGrado = sqliteTable('solicitudes_grado', {
  cedula: text('cedula').notNull(),
  pensum: text('pensum').notNull(),
  nivel: text('nivel').notNull(),
  lapso_grado: text('lapso_grado').notNull(),
  marcado_en: text('marcado_en').notNull(),
  modalidad: text('modalidad').notNull().default('Acto de Grado'),
});

export const paralelosPtf = sqliteTable('paralelos_ptf', {
  cedula: text('cedula').notNull(),
  pensum: text('pensum').notNull(),
  cod_mat: text('cod_mat').notNull(),
  marcado_en: text('marcado_en').notNull(),
});

export const malla1TxcNotas = sqliteTable('malla1_txc_notas', {
  cedula: text('cedula').notNull(),
  slot: text('slot').notNull(),
  nombre_uc: text('nombre_uc').notNull(),
  nota: text('nota').notNull(),
  lapso: text('lapso').notNull(),
  seccion: text('seccion').notNull(),
  updated_at: text('updated_at').notNull(),
});

export const coefStudents = sqliteTable('coef_students', {
  cedula: text('cedula').notNull(),
  pensum: text('pensum').notNull(),
  nivel: text('nivel').notNull(),
  nombre: text('nombre').notNull(),
  nucleo: text('nucleo').notNull().default('Núcleo COEF'),
  max_lapso: text('max_lapso').notNull(),
  uc_total: integer('uc_total').notNull(),
  ira_certificado: real('ira_certificado').notNull(),
  ira_historico: real('ira_historico').notNull(),
  payload_json: text('payload_json').notNull(),
});

/**
 * Tabla: estudiante_carreras (Soporte Multi-Carrera / Segunda Carrera)
 */
export const estudianteCarreras = sqliteTable('estudiante_carreras', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  id_usuario: integer('id_usuario').notNull(),
  id_carrera: integer('id_carrera').notNull(),
  estado: text('estado').notNull().default('cursando'), // cursando | egresado_tsu | egresado_ing | retirado | cambiado
  es_principal: integer('es_principal').notNull().default(1),
  fecha_ingreso: text('fecha_ingreso'),
  fecha_egreso: text('fecha_egreso'),
  observaciones: text('observaciones'),
});
