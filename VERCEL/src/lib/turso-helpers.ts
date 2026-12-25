import { NextResponse } from 'next/server';
import { client } from '@/db';
import { AuthUser, getSession } from './auth';

export const PERMISOS_COLS: { key: string; label: string }[] = [
  { key: 'usuario', label: 'Director de Carrera' },
  { key: 'estudiante', label: 'Estudiante' },
  { key: 'docente', label: 'Docente' },
  { key: 'admin', label: 'Admin' },
  { key: 'super_user', label: 'Super User' },
  { key: 'editar_user', label: 'Editar Usuarios' },
  { key: 'editar_nota', label: 'Editar Notas' },
  { key: 'editar_acceso', label: 'Editar Accesos' },
  { key: 'editar_valores', label: 'Editar Valores' },
  { key: 'editar_estudiante', label: 'Editar Estudiantes' },
  { key: 'agregar_estudiante', label: 'Agregar Estudiantes' },
  { key: 'agregar_docente', label: 'Agregar Docentes' },
  { key: 'editar_docente', label: 'Editar Docentes' },
  { key: 'agregar_carrera', label: 'Agregar Carrera' },
  { key: 'agregar_materia', label: 'Agregar Materia' },
  { key: 'editar_materia', label: 'Editar Materia' },
  { key: 'pagos', label: 'Pagos' },
  { key: 'auditoria', label: 'Auditoría' },
  { key: 'secciones', label: 'Secciones' },
  { key: 'rela_materia_carrera', label: 'Relación Materia-Carrera' },
  { key: 'periodos_academicos', label: 'Periodos Académicos' },
  { key: 'asig_secciones', label: 'Asignar Secciones' },
  { key: 'asig_cursos', label: 'Asignar Cursos' },
  { key: 'horarios', label: 'Horarios' },
  { key: 'gestion_director_carrera', label: 'Gestión Director Carrera' },
  { key: 'notas_cargadas', label: 'Notas Cargadas' },
  { key: 'consultar_notas', label: 'Consultar Notas' },
  { key: 'consultar_notas_pasadas', label: 'Consultar Notas Pasadas' },
  { key: 'tipos_pago', label: 'Tipos de Pago' },
  { key: 'tipos_horario', label: 'Tipos de Horario' },
  { key: 'horario_personal', label: 'Horario Personal' },
  { key: 'respaldo_bd', label: 'Respaldo BD' },
  { key: 'gestionar_carrera', label: 'Gestión Carrera' },
  { key: 'gestion_periodo_academico', label: 'Gestión Periodo Académico' },
  { key: 'gestion_asig_cursos', label: 'Gestión Asignar Cursos' },
  { key: 'gestion_horario', label: 'Gestión Horario' },
  { key: 'titulos_re_materia', label: 'Títulos RE Materia' },
  { key: 'grado', label: 'Grado' },
  { key: 'gestion_grado', label: 'Gestión Grado' },
  { key: 'visita', label: 'Visita' },
  { key: 'constancias', label: 'Constancias' },
  { key: 'preinscripciones', label: 'Preinscripciones' },
  { key: 'inscripcion_materias', label: 'Inscripción Materias' },
  { key: 'aprobar_secciones', label: 'Aprobar Secciones' },
  { key: 'aulas', label: 'Aulas' },
  { key: 'actas_calificacion', label: 'Actas Calificación' },
  { key: 'secretaria', label: 'Secretaría' },
  { key: 'ver_estudiantes', label: 'Ver Estudiantes' },
  { key: 'ver_docentes', label: 'Ver Docentes' },
  { key: 'mensajeria', label: 'Mensajería' },
];

export const VALORES_PREDEFINIDOS_TABLES: Record<string, { label: string; col: string }> = {
  status: { label: 'Estatus', col: 'status' },
  estado_civil: { label: 'Estado Civil', col: 'estado_civil' },
  tenencia_vivienda: { label: 'Tenencia Vivienda', col: 'tenencia' },
  tipo_cedula: { label: 'Tipo Cédula', col: 'tipo' },
  tipo_vivienda: { label: 'Tipo Vivienda', col: 'vivienda' },
  ingresos: { label: 'Ingresos', col: 'ingreso' },
  genero: { label: 'Género', col: 'genero' },
  tipo_formacion: { label: 'Tipo Formación', col: 'tipo' },
};

export async function requireSession(): Promise<{ session: AuthUser | null; errorRes: NextResponse | null }> {
  const session = await getSession();
  if (!session) {
    return {
      session: null,
      errorRes: NextResponse.json({ ok: false, error: 'Sesión expirada o no autenticado.' }, { status: 401 }),
    };
  }
  return { session, errorRes: null };
}

export async function requireAdminSession(): Promise<{ session: AuthUser | null; errorRes: NextResponse | null }> {
  const { session, errorRes } = await requireSession();
  if (errorRes || !session) return { session: null, errorRes };
  if (!session.roles?.isAdmin && !session.roles?.isSuperUser) {
    return {
      session: null,
      errorRes: NextResponse.json({ ok: false, error: 'Se requieren privilegios de Administrador o Super Usuario.' }, { status: 403 }),
    };
  }
  return { session, errorRes: null };
}

export function normalizeCedula(raw: string): { valid: boolean; formatted: string; digits: string; variants: string[] } {
  const clean = (raw || '').trim().toUpperCase().replace(/[.\s]/g, '');
  const m = clean.match(/^([VE])?-?(\d{5,10})$/);
  if (!m) {
    return { valid: false, formatted: raw.trim(), digits: '', variants: raw.trim() ? [raw.trim()] : [] };
  }
  const pref = m[1] || 'V';
  const digits = m[2];
  const dClean = digits.replace(/^0+/, '') || digits;
  const dPad8 = dClean.padStart(8, '0');
  const variants = Array.from(
    new Set([
      raw.trim(),
      `${pref}-${digits}`,
      `${pref}${digits}`,
      `V-${digits}`,
      `V${digits}`,
      `E-${digits}`,
      `E${digits}`,
      digits,
      `V-${dClean}`,
      `V${dClean}`,
      `E-${dClean}`,
      `E${dClean}`,
      dClean,
      `V-${dPad8}`,
      `V${dPad8}`,
      `E-${dPad8}`,
      `E${dPad8}`,
    ])
  );
  return { valid: true, formatted: `${pref}-${digits}`, digits, variants };
}

export async function registrarAuditoria(params: {
  usuario_id: number;
  accion: string;
  tabla_afectada: string;
  registro_id?: number | null;
  valores_antiguos?: unknown;
  valores_nuevos?: unknown;
  modulo_sistema: string;
  descripcion: string;
  ip_origen?: string;
  user_agent?: string;
}) {
  try {
    await client.execute({
      sql: `
        INSERT INTO auditoria (
          usuario_id, accion, tabla_afectada, registro_id, fecha_hora,
          valores_antiguos, valores_nuevos, ip_origen, user_agent, modulo_sistema, descripcion
        ) VALUES (?, ?, ?, ?, datetime('now'), ?, ?, ?, ?, ?, ?);
      `,
      args: [
        params.usuario_id,
        params.accion,
        params.tabla_afectada,
        params.registro_id ?? null,
        params.valores_antiguos != null ? JSON.stringify(params.valores_antiguos) : null,
        params.valores_nuevos != null ? JSON.stringify(params.valores_nuevos) : null,
        params.ip_origen || 'vercel',
        params.user_agent || 'nextjs',
        params.modulo_sistema,
        params.descripcion,
      ],
    });
  } catch (err) {
    console.warn('No se pudo registrar auditoria:', err);
  }
}

export async function registrarVisita(usuario_id: number, web: string, ip = '0.0.0.0') {
  try {
    await client.execute({
      sql: `INSERT INTO visitas (id_usuario, ip, fecha_visita, web) VALUES (?, ?, datetime('now'), ?);`,
      args: [usuario_id, ip.slice(0, 15), web.slice(0, 100)],
    });
  } catch {
    // Non-fatal
  }
}

export async function reactivarEstudiantes(ids: number[]) {
  const cleanIds = ids.map((n) => Number(n)).filter((n) => Number.isFinite(n) && n > 0);
  if (cleanIds.length === 0) return;
  const placeholders = cleanIds.map(() => '?').join(',');
  await client
    .execute({
      sql: `UPDATE users SET status = 1 WHERE id IN (${placeholders}) AND estudiante = 1 AND status = 0;`,
      args: cleanIds,
    })
    .catch(() => {});
}

let ensuredRuntimeTables = false;

/**
 * Garantiza que tablas operativas opcionales (agregadas en diciembre en PHP o de soporte)
 * existan en Turso sin fallar por SQLite missing table.
 */
export async function ensureSecondaryTables() {
  if (ensuredRuntimeTables) return;
  const stmts = [
    `CREATE TABLE IF NOT EXISTS docente_amonestaciones (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      id_docente INTEGER NOT NULL,
      id_seccion INTEGER NOT NULL,
      id_materia INTEGER NOT NULL,
      id_periodo INTEGER NOT NULL,
      trimestre_num INTEGER NOT NULL,
      fecha_limite TEXT,
      estado TEXT DEFAULT 'pendiente_presentacion',
      fecha_alerta TEXT DEFAULT CURRENT_TIMESTAMP,
      habilitado_hasta TEXT,
      habilitado_por INTEGER,
      amonestacion_generada INTEGER DEFAULT 0,
      fecha_amonestacion TEXT,
      observaciones TEXT,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(id_docente, id_seccion, id_materia, id_periodo, trimestre_num)
    )`,
    `CREATE TABLE IF NOT EXISTS prosecuciones (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      id_usuario INTEGER NOT NULL,
      idusuario TEXT,
      carrera_origen INTEGER,
      carrera_destino INTEGER,
      titulo_obtenido TEXT,
      titulo_solicitado TEXT,
      turno TEXT,
      sede TEXT,
      telefono_contacto TEXT,
      email_contacto TEXT,
      direccion_actual TEXT,
      observaciones TEXT,
      estatus TEXT DEFAULT 'pendiente',
      fecha_solicitud TEXT DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS secretaria_config (
      clave TEXT PRIMARY KEY,
      valor TEXT
    )`,
    `CREATE TABLE IF NOT EXISTS secretaria_cupos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      id_periodo INTEGER DEFAULT 0,
      carrera_id INTEGER NOT NULL,
      turno TEXT NOT NULL,
      cupos_totales INTEGER NOT NULL DEFAULT 0,
      numero_secciones INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS secretaria_configuracion_carga (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      id_periodo INTEGER DEFAULT 0,
      trimestre_num INTEGER NOT NULL,
      fecha_inicio TEXT NOT NULL,
      fecha_fin TEXT NOT NULL,
      activo INTEGER DEFAULT 1,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS aulas (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nave TEXT NOT NULL,
      aula TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS codigos_secciones (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      id_carrera INTEGER NOT NULL,
      codigo_inicio INTEGER NOT NULL,
      codigo_fin INTEGER NOT NULL,
      descripcion TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS password_resets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      email TEXT NOT NULL,
      token TEXT NOT NULL,
      expira TEXT NOT NULL,
      usado INTEGER DEFAULT 0,
      creado_en TEXT DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS graduados (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      id_usuario INTEGER NOT NULL,
      id_carrera INTEGER,
      fecha_graduacion TEXT,
      titulo_entregado INTEGER DEFAULT 0,
      fecha_entrega_titulo TEXT,
      acta_entrega TEXT,
      observaciones TEXT,
      estado TEXT DEFAULT 'cumple_requisitos',
      id_admin_graduacion INTEGER,
      id_admin_entrega_titulo INTEGER,
      fecha_registro TEXT DEFAULT CURRENT_TIMESTAMP,
      fecha_actualizacion TEXT DEFAULT CURRENT_TIMESTAMP
    )`,
  ];

  for (const sql of stmts) {
    await client.execute(sql).catch(() => {});
  }
  ensuredRuntimeTables = true;
}

export function getIpFromRequest(req: Request): string {
  const fwd = req.headers.get('x-forwarded-for');
  if (fwd) return fwd.split(',')[0].trim();
  return req.headers.get('x-real-ip') || '127.0.0.1';
}
