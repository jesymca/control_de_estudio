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
  grupo_familiar: text('grupo_familiar'),
  acargo_usted: text('acargo_usted'),
  fuente_ingresos: text('fuente_ingresos'),
  tipo_vivienda: text('tipo_vivienda'),
  tenencia_vivienda: text('tenencia_vivienda'),
  enfermedad: text('enfermedad'),
  discapacidad: text('discapacidad'),
  titulos: text('titulos'),
  institutos: text('institutos'),
  potencialidades: text('potencialidades'),
  status: integer('status').default(1),
  user_type: text('user_type').default('user'),
  password: text('password'), // Hash bcrypt ($2y$)
  api_key: text('api_key'),
  carrera: integer('carrera'),
  carrera_di: integer('carrera_di'),
  genero: text('genero'),
  embarazada: integer('embarazada').default(0),
  edo_civil: text('edo_civil'),
  num_telf_opc: text('num_telf_opc'),
  sede: text('sede'),
  pais_titulo: text('pais_titulo'),
  legalizado_titulo: text('legalizado_titulo'),
  foto_perfil: text('foto_perfil'),

  // Flags de roles y permisos (50 permisos)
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
  agregar_carrera: integer('agregar_carrera').default(0),
  agregar_materia: integer('agregar_materia').default(0),
  editar_materia: integer('editar_materia').default(0),
  pagos: integer('pagos').default(0),
  auditoria: integer('auditoria').default(0),
  secciones: integer('secciones').default(0),
  rela_materia_carrera: integer('rela_materia_carrera').default(0),
  periodos_academicos: integer('periodos_academicos').default(0),
  asig_secciones: integer('asig_secciones').default(0),
  asig_cursos: integer('asig_cursos').default(0),
  horarios: integer('horarios').default(0),
  gestion_director_carrera: integer('gestion_director_carrera').default(0),
  notas_cargadas: integer('notas_cargadas').default(0),
  consultar_notas: integer('consultar_notas').default(0),
  consultar_notas_pasadas: integer('consultar_notas_pasadas').default(0),
  tipos_pago: integer('tipos_pago').default(0),
  tipos_horario: integer('tipos_horario').default(0),
  horario_personal: integer('horario_personal').default(0),
  respaldo_bd: integer('respaldo_bd').default(0),
  gestionar_carrera: integer('gestionar_carrera').default(0),
  gestion_periodo_academico: integer('gestion_periodo_academico').default(0),
  gestion_asig_cursos: integer('gestion_asig_cursos').default(0),
  gestion_horario: integer('gestion_horario').default(0),
  titulos_re_materia: integer('titulos_re_materia').default(0),
  grado: integer('grado').default(0),
  gestion_grado: integer('gestion_grado').default(0),
  vocero: integer('vocero').default(0),
  visita: integer('visita').default(0),
  constancias: integer('constancias').default(0),
  preinscripciones: integer('preinscripciones').default(0),
  inscripcion_materias: integer('inscripcion_materias').default(0),
  aprobar_secciones: integer('aprobar_secciones').default(0),
  aulas: integer('aulas').default(0),
  actas_calificacion: integer('actas_calificacion').default(0),
  secretaria: integer('secretaria').default(0),
  ver_estudiantes: integer('ver_estudiantes').default(0),
  ver_docentes: integer('ver_docentes').default(0),
  mensajeria: integer('mensajeria').default(0),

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

/**
 * Tablas operativas adicionales (paridad completa con uptpc.sql)
 */
export const carreraMateria = sqliteTable('carrera_materia', {
  id_relacion: integer('id_relacion').primaryKey({ autoIncrement: true }),
  id_carrera: integer('id_carrera').notNull(),
  id_materia: integer('id_materia').notNull(),
  semestre: integer('semestre').notNull(),
});

export const mallas = sqliteTable('mallas', {
  id_malla: integer('id_malla').primaryKey({ autoIncrement: true }),
  id_carrera: integer('id_carrera').notNull(),
  codigo_malla: text('codigo_malla').notNull(),
  anio: integer('anio').notNull(),
  descripcion: text('descripcion'),
  created_at: text('created_at').default(sql`CURRENT_TIMESTAMP`),
});

export const mallaMateria = sqliteTable('malla_materia', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  id_malla: integer('id_malla').notNull(),
  id_materia: integer('id_materia').notNull(),
  semestre: integer('semestre').notNull(),
});

export const prelaciones = sqliteTable('prelaciones', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  id_carrera: integer('id_carrera').notNull(),
  id_materia: integer('id_materia').notNull(),
  id_prerequisito: integer('id_prerequisito').notNull(),
  tipo: text('tipo'),
  created_at: text('created_at').default(sql`CURRENT_TIMESTAMP`),
});

export const horarios = sqliteTable('horarios', {
  id_horario: integer('id_horario').primaryKey({ autoIncrement: true }),
  id_docente_seccion: integer('id_docente_seccion').notNull(),
  dia: integer('dia').notNull(),
  hora_inicio: text('hora_inicio').notNull(),
  hora_fin: text('hora_fin').notNull(),
  aula: text('aula'),
});

export const aulas = sqliteTable('aulas', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  nave: text('nave').notNull(),
  aula: text('aula').notNull(),
});

export const codigosSecciones = sqliteTable('codigos_secciones', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  id_carrera: integer('id_carrera').notNull(),
  codigo_inicio: integer('codigo_inicio').notNull(),
  codigo_fin: integer('codigo_fin').notNull(),
  descripcion: text('descripcion'),
  created_at: text('created_at').default(sql`CURRENT_TIMESTAMP`),
});

export const titulos = sqliteTable('titulos', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  nombre: text('nombre').notNull(),
  descripcion: text('descripcion'),
});

export const tituloMateria = sqliteTable('titulo_materia', {
  id_relacion: integer('id_relacion').primaryKey({ autoIncrement: true }),
  id_titulo: integer('id_titulo').notNull(),
  id_materia: integer('id_materia').notNull(),
  prioridad: integer('prioridad').default(1),
  fecha_creacion: text('fecha_creacion').default(sql`CURRENT_TIMESTAMP`),
});

export const graduados = sqliteTable('graduados', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  id_usuario: integer('id_usuario').notNull(),
  id_carrera: integer('id_carrera'),
  fecha_graduacion: text('fecha_graduacion'),
  titulo_entregado: integer('titulo_entregado').default(0),
  fecha_entrega_titulo: text('fecha_entrega_titulo'),
  acta_entrega: text('acta_entrega'),
  observaciones: text('observaciones'),
  estado: text('estado').default('cumple_requisitos'),
  id_admin_graduacion: integer('id_admin_graduacion'),
  id_admin_entrega_titulo: integer('id_admin_entrega_titulo'),
  fecha_registro: text('fecha_registro').default(sql`CURRENT_TIMESTAMP`),
  fecha_actualizacion: text('fecha_actualizacion'),
});

export const tipoPago = sqliteTable('tipo_pago', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  tipopago: text('tipopago').notNull(),
  precio: real('precio').notNull().default(0),
  status: integer('status').notNull().default(1),
});

export const tiposHorario = sqliteTable('tipos_horario', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  nombre: text('nombre').notNull(),
  horas_academicas: integer('horas_academicas').default(0),
  horas_atendiendo: integer('horas_atendiendo').default(0),
});

export const tipoHorarioPersonal = sqliteTable('tipo_horario_personal', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  id_usuario: integer('id_usuario').notNull(),
  id_tipo_horario: integer('id_tipo_horario').notNull(),
});

export const secretariaConfig = sqliteTable('secretaria_config', {
  clave: text('clave').primaryKey(),
  valor: text('valor'),
});

export const secretariaCupos = sqliteTable('secretaria_cupos', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  id_periodo: integer('id_periodo').default(0),
  carrera_id: integer('carrera_id').notNull(),
  turno: text('turno').notNull(),
  cupos_totales: integer('cupos_totales').notNull().default(0),
  numero_secciones: integer('numero_secciones').notNull().default(1),
  updated_at: text('updated_at').default(sql`CURRENT_TIMESTAMP`),
});

export const secretariaConfiguracionCarga = sqliteTable('secretaria_configuracion_carga', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  id_periodo: integer('id_periodo').default(0),
  trimestre_num: integer('trimestre_num').notNull(),
  fecha_inicio: text('fecha_inicio').notNull(),
  fecha_fin: text('fecha_fin').notNull(),
  activo: integer('activo').default(1),
  created_at: text('created_at').default(sql`CURRENT_TIMESTAMP`),
  updated_at: text('updated_at'),
});

export const preinscripcion = sqliteTable('preinscripcion', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  idusuario: text('idusuario').notNull(),
  nombre: text('nombre').notNull(),
  username: text('username').notNull(),
  email: text('email'),
  tlf: text('tlf'),
  cel: text('cel'),
  direccion: text('direccion'),
  ciudad: text('ciudad'),
  estado: text('estado'),
  municipio: text('municipio'),
  parroquia: text('parroquia'),
  comuna: text('comuna'),
  etnia: text('etnia'),
  casaapto: text('casaapto'),
  punto_referencia: text('punto_referencia'),
  grupo_familiar: integer('grupo_familiar').default(0),
  acargo_usted: integer('acargo_usted').default(0),
  fuente_ingresos: text('fuente_ingresos'),
  tipo_vivienda: text('tipo_vivienda'),
  tenencia_vivienda: text('tenencia_vivienda'),
  enfermedad: text('enfermedad'),
  discapacidad: text('discapacidad'),
  titulos: text('titulos'),
  institutos: text('institutos'),
  pais_titulo: text('pais_titulo'),
  legalizado_titulo: text('legalizado_titulo'),
  turno: text('turno'),
  sede: text('sede'),
  potencialidades: text('potencialidades'),
  carrera: integer('carrera'),
  genero: text('genero'),
  edo_civil: text('edo_civil'),
  fecha_nac: text('fecha_nac'),
  embarazada: text('embarazada'),
  num_telf_opc: text('num_telf_opc'),
  fecha_ingreso: text('fecha_ingreso'),
  fecha_act: text('fecha_act'),
  status: text('status').default('Pendiente'),
  user_type: text('user_type').default('preinscrito'),
  foto_perfil: text('foto_perfil'),
  aprobado_por: integer('aprobado_por'),
  fecha_aprobado: text('fecha_aprobado'),
  rechazado_por: integer('rechazado_por'),
  fecha_rechazo: text('fecha_rechazo'),
  motivo_rechazo: text('motivo_rechazo'),
  created_at: text('created_at').default(sql`CURRENT_TIMESTAMP`),
  updated_at: text('updated_at'),
});

export const solicitudesAcademicas = sqliteTable('solicitudes_academicas', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  estudiante_id: integer('estudiante_id').notNull(),
  tipo_solicitud: text('tipo_solicitud').notNull(),
  accion: text('accion'),
  id_periodo: integer('id_periodo').notNull(),
  id_carrera: integer('id_carrera').notNull(),
  motivo: text('motivo').notNull(),
  materias_data: text('materias_data'),
  seccion_origen_id: integer('seccion_origen_id'),
  seccion_destino_id: integer('seccion_destino_id'),
  status: text('status').default('pendiente'),
  fecha_solicitud: text('fecha_solicitud').default(sql`CURRENT_TIMESTAMP`),
  procesado_por: integer('procesado_por'),
  fecha_procesado: text('fecha_procesado'),
  motivo_rechazo: text('motivo_rechazo'),
  observacion_admin: text('observacion_admin'),
});

export const mensajeria = sqliteTable('mensajeria', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  id_usuario_remitente: integer('id_usuario_remitente').notNull(),
  id_usuario_destinatario: integer('id_usuario_destinatario').notNull(),
  titulo: text('titulo').notNull(),
  mensaje: text('mensaje').notNull(),
  fecha_envio: text('fecha_envio').default(sql`CURRENT_TIMESTAMP`),
  leido: integer('leido').default(0),
  archivado_remitente: integer('archivado_remitente').default(0),
  archivado_destinatario: integer('archivado_destinatario').default(0),
  eliminado_remitente: integer('eliminado_remitente').default(0),
  eliminado_destinatario: integer('eliminado_destinatario').default(0),
});

export const visitas = sqliteTable('visitas', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  id_usuario: integer('id_usuario').notNull(),
  ip: text('ip').notNull(),
  fecha_visita: text('fecha_visita').default(sql`CURRENT_TIMESTAMP`),
  web: text('web').notNull(),
});

export const notasPendientes = sqliteTable('notas_pendientes', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  id_usuario: integer('id_usuario'),
  id_materia: integer('id_materia'),
  id_periodo: integer('id_periodo'),
  id_docente: integer('id_docente'),
  trayecto_0: integer('trayecto_0'),
  trayecto_1: integer('trayecto_1'),
  trayecto_2: integer('trayecto_2'),
  trayecto_3: integer('trayecto_3'),
  trayecto_4: integer('trayecto_4'),
  fecha_envio: text('fecha_envio'),
  estado: text('estado').default('en revision'),
  soporte: text('soporte'),
  tipo_archivo: text('tipo_archivo'),
  fecha_subida: text('fecha_subida'),
  estado_aprobacion_trimestre_1: text('estado_aprobacion_trimestre_1').default('pendiente'),
  estado_aprobacion_trimestre_2: text('estado_aprobacion_trimestre_2').default('pendiente'),
  estado_aprobacion_trimestre_3: text('estado_aprobacion_trimestre_3').default('pendiente'),
});

export const notasTrimestres = sqliteTable('notas_trimestres', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  id_usuario: integer('id_usuario').notNull(),
  id_materia: integer('id_materia').notNull(),
  id_periodo: integer('id_periodo').notNull(),
  id_docente: integer('id_docente'),
  trimestre_num: integer('trimestre_num').notNull(),
  nota: real('nota'),
  estado: text('estado').default('pendiente'),
  fecha_registro: text('fecha_registro').default(sql`CURRENT_TIMESTAMP`),
  id_admin_aprobador: integer('id_admin_aprobador'),
});

export const historialCambiosNotas = sqliteTable('historial_cambios_notas', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  id_nota: integer('id_nota'),
  trayecto: integer('trayecto'),
  nota_anterior: real('nota_anterior'),
  nota_nueva: real('nota_nueva'),
  justificacion: text('justificacion').notNull(),
  id_admin: integer('id_admin').notNull(),
  fecha_cambio: text('fecha_cambio').default(sql`CURRENT_TIMESTAMP`),
  id_nota_trimestre: integer('id_nota_trimestre'),
  id_usuario: integer('id_usuario'),
  id_materia: integer('id_materia'),
  id_periodo: integer('id_periodo'),
  trimestre_1_anterior: real('trimestre_1_anterior'),
  trimestre_2_anterior: real('trimestre_2_anterior'),
  trimestre_3_anterior: real('trimestre_3_anterior'),
  trimestre_1_nuevo: real('trimestre_1_nuevo'),
  trimestre_2_nuevo: real('trimestre_2_nuevo'),
  trimestre_3_nuevo: real('trimestre_3_nuevo'),
});

export const docenteAmonestaciones = sqliteTable('docente_amonestaciones', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  id_docente: integer('id_docente').notNull(),
  id_seccion: integer('id_seccion').notNull(),
  id_materia: integer('id_materia').notNull(),
  id_periodo: integer('id_periodo').notNull(),
  trimestre_num: integer('trimestre_num').notNull(),
  fecha_limite: text('fecha_limite'),
  estado: text('estado').default('pendiente_presentacion'),
  fecha_alerta: text('fecha_alerta').default(sql`CURRENT_TIMESTAMP`),
  habilitado_hasta: text('habilitado_hasta'),
  habilitado_por: integer('habilitado_por'),
  amonestacion_generada: integer('amonestacion_generada').default(0),
  fecha_amonestacion: text('fecha_amonestacion'),
  observaciones: text('observaciones'),
  updated_at: text('updated_at').default(sql`CURRENT_TIMESTAMP`),
});

export const prosecuciones = sqliteTable('prosecuciones', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  id_usuario: integer('id_usuario').notNull(),
  idusuario: text('idusuario'),
  carrera_origen: integer('carrera_origen'),
  carrera_destino: integer('carrera_destino'),
  titulo_obtenido: text('titulo_obtenido'),
  titulo_solicitado: text('titulo_solicitado'),
  turno: text('turno'),
  sede: text('sede'),
  telefono_contacto: text('telefono_contacto'),
  email_contacto: text('email_contacto'),
  direccion_actual: text('direccion_actual'),
  observaciones: text('observaciones'),
  estatus: text('estatus').default('pendiente'),
  fecha_solicitud: text('fecha_solicitud').default(sql`CURRENT_TIMESTAMP`),
});

export const passwordResets = sqliteTable('password_resets', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  user_id: integer('user_id').notNull(),
  email: text('email').notNull(),
  token: text('token').notNull(),
  expira: text('expira').notNull(),
  usado: integer('usado').default(0),
  creado_en: text('creado_en').default(sql`CURRENT_TIMESTAMP`),
});

export const bancos = sqliteTable('bancos', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  nombre_banco: text('nombre_banco').notNull(),
  codigo_banco: text('codigo_banco'),
  tipo_cuenta: text('tipo_cuenta'),
  numero_cuenta: text('numero_cuenta'),
  titular: text('titular'),
  rif_cedula: text('rif_cedula'),
  telefono_pago_movil: text('telefono_pago_movil'),
  status: integer('status').notNull().default(1),
  status_transferencia: integer('status_transferencia').default(1),
  status_pago_movil: integer('status_pago_movil').default(1),
  created_at: text('created_at').default(sql`CURRENT_TIMESTAMP`),
});

export const metodosPago = sqliteTable('metodos_pago', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  nombre: text('nombre').notNull(),
  codigo: text('codigo').notNull(),
  icono: text('icono'),
  descripcion: text('descripcion'),
  requiere_banco: integer('requiere_banco').default(1),
  requiere_comprobante: integer('requiere_comprobante').default(1),
  status: integer('status').default(1),
  created_at: text('created_at').default(sql`CURRENT_TIMESTAMP`),
});

export const docenteMateria = sqliteTable('docente_materia', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  id_usuario: integer('id_usuario').notNull(),
  id_materia: integer('id_materia').notNull(),
  fecha_asignacion: text('fecha_asignacion').notNull(),
});

export const estudianteMaterias = sqliteTable('estudiante_materias', {
  id_inscripcion: integer('id_inscripcion').primaryKey({ autoIncrement: true }),
  id_usuario: integer('id_usuario').notNull(),
  id_materia: integer('id_materia').notNull(),
  id_seccion: integer('id_seccion'),
  id_periodo: integer('id_periodo').notNull(),
  fecha_inscripcion: text('fecha_inscripcion'),
  estatus: text('estatus').default('activo'),
  nota_final: real('nota_final'),
});
