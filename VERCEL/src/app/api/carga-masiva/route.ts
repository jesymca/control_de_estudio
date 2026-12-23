import { NextRequest, NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { client } from '@/db';
import { getSession } from '@/lib/auth';

const TEMPLATE_HEADERS = [
  'Cedula', 'Nombre Completo', 'Carrera', 'Seccion', 'Turno', 'Sede',
  'Modalidad', 'Tipo Ingreso', 'Asignado OPSU', 'RUSNIES',
  'Fecha Nacimiento', 'Genero', 'Embarazada', 'Estado Civil',
  'Correo', 'Telefono', 'Telefono Opcional',
  'Estado', 'Ciudad', 'Municipio', 'Parroquia', 'Direccion',
  'Tipo Vivienda', 'Tenencia Vivienda', 'Grupo Familiar', 'Personas a Cargo', 'Fuente Ingresos',
  'Etnia', 'Enfermedad', 'Discapacidad', 'Potencialidades',
  'Titulos', 'Institutos',
];

function normCedula(raw: string) {
  const clean = raw.toUpperCase().replace(/[.\s]/g, '');
  const m = clean.match(/^([VE])?-?(\d{5,10})$/);
  if (!m) return { valida: false, formato: raw.trim(), digits: '' };
  const pref = m[1] || 'V';
  return { valida: true, formato: `${pref}-${m[2]}`, digits: m[2] };
}

function parseFecha(raw: string): string | null {
  const s = (raw || '').trim();
  if (!s || s === '0000-00-00') return null;
  if (/^\d{4,5}(\.\d+)?$/.test(s)) {
    const num = Number(s);
    if (num > 10000 && num < 70000) {
      return new Date(Math.round((num - 25569) * 86400 * 1000)).toISOString().slice(0, 10);
    }
  }
  let m = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  m = s.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})$/);
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  return null;
}

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session || (!session.roles?.isAdmin && !session.roles?.isSuperUser)) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  if (searchParams.get('plantilla') === 'csv') {
    const ejemplo1 = [
      'V-30123456', 'MARIA JOSE PEREZ GOMEZ', 'INFORMATICA', '', 'Diurno', 'Puerto Cabello',
      'Nuevo Ingreso', 'OPSU', 'Si', '2025001234', '15/03/2005', 'Femenino', 'No', 'Soltero',
      'maria.perez@gmail.com', '04141234567', '04121234567',
      'Carabobo', 'Puerto Cabello', 'Puerto Cabello', 'Fraternidad', 'Urb. Cumboto II',
      'Casa', 'Propia', '4', '0', 'Apoyo familiar', 'Ninguna', 'Ninguna', 'Ninguna',
      'Programacion', 'Bachiller en Ciencias', 'Liceo Miguel Pena',
    ];
    const csv = '\uFEFF' + TEMPLATE_HEADERS.join(';') + '\r\n' + ejemplo1.join(';') + '\r\n';
    return new NextResponse(csv, {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="plantilla_estudiantes_uptpc.csv"',
      },
    });
  }

  const [perRs, carRs] = await Promise.all([
    client.execute(`SELECT id_periodo, nombre_periodo FROM periodos_academicos WHERE activo = 1 ORDER BY id_periodo DESC LIMIT 1`),
    client.execute(`SELECT id_carrera, nombre_carrera, cod_carrera, cod_pensum, letra_carrera FROM carreras WHERE id_carrera > 0 AND activa = 1 ORDER BY nombre_carrera ASC`),
  ]);

  const periodoActivo = perRs.rows[0] || null;
  let secciones: any[] = [];
  if (periodoActivo) {
    const secRs = await client.execute({
      sql: `
        SELECT s.id_seccion, s.codigo_seccion, s.id_carrera, s.capacidad_maxima, c.nombre_carrera,
               (SELECT COUNT(*) FROM estudiante_seccion es WHERE es.id_seccion = s.id_seccion AND (es.estatus = 'activo' OR es.estatus IS NULL)) AS inscritos
        FROM secciones s
        INNER JOIN carreras c ON c.id_carrera = s.id_carrera
        WHERE s.id_periodo = ?
        ORDER BY c.nombre_carrera ASC, s.codigo_seccion ASC
      `,
      args: [Number(periodoActivo.id_periodo)],
    });
    secciones = secRs.rows as any[];
  }

  return NextResponse.json({ ok: true, periodoActivo, carreras: carRs.rows, secciones });
}

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session || (!session.roles?.isAdmin && !session.roles?.isSuperUser)) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }

  try {
    const body = await req.json();
    const action = String(body.action || 'preview');
    const rowsInput = Array.isArray(body.rows) ? body.rows : [];
    const modoSeccion = String(body.modo_seccion || 'inteligente');
    const idSeccionFija = Number(body.id_seccion_fija || 0);
    const idCarreraDefecto = Number(body.id_carrera_defecto || 0);

    const [perRs, carRs] = await Promise.all([
      client.execute(`SELECT id_periodo, nombre_periodo FROM periodos_academicos WHERE activo = 1 ORDER BY id_periodo DESC LIMIT 1`),
      client.execute(`SELECT id_carrera, nombre_carrera, cod_carrera, cod_pensum, letra_carrera FROM carreras WHERE id_carrera > 0 AND activa = 1`),
    ]);
    const idPeriodo = perRs.rows[0] ? Number(perRs.rows[0].id_periodo) : 0;
    const carreras = carRs.rows as any[];
    const carById: Record<number, any> = {};
    for (const c of carreras) carById[Number(c.id_carrera)] = c;

    const secRs = idPeriodo > 0
      ? await client.execute({
          sql: `
            SELECT s.id_seccion, s.codigo_seccion, s.id_carrera, s.capacidad_maxima,
                   (SELECT COUNT(*) FROM estudiante_seccion es WHERE es.id_seccion = s.id_seccion AND (es.estatus = 'activo' OR es.estatus IS NULL)) AS inscritos
            FROM secciones s WHERE s.id_periodo = ? ORDER BY s.id_carrera ASC, s.codigo_seccion ASC
          `,
          args: [idPeriodo],
        })
      : { rows: [] as any[] };

    const secciones = (secRs.rows as any[]).map((s) => ({
      id_seccion: Number(s.id_seccion),
      codigo_seccion: String(s.codigo_seccion || ''),
      id_carrera: Number(s.id_carrera),
      capacidad_maxima: Math.max(1, Number(s.capacidad_maxima || 40)),
      inscritos: Number(s.inscritos || 0),
    }));

    const resolverCarrera = (txt: string, fallback: number): number => {
      const t = (txt || '').trim().toUpperCase();
      if (!t) return fallback;
      if (/^\d+$/.test(t) && carById[Number(t)]) return Number(t);
      for (const c of carreras) {
        const nom = String(c.nombre_carrera || '').toUpperCase();
        if (t === nom || t === String(c.cod_carrera || '').toUpperCase() || t === String(c.cod_pensum || '').toUpperCase() || t === String(c.letra_carrera || '').toUpperCase()) {
          return Number(c.id_carrera);
        }
      }
      for (const c of carreras) {
        const nom = String(c.nombre_carrera || '').toUpperCase();
        if (nom.includes(t)) return Number(c.id_carrera);
      }
      return fallback;
    };

    if (action === 'preview') {
      const cupos: Record<number, number> = {};
      const secPorCod: Record<string, number> = {};
      for (const s of secciones) {
        cupos[s.id_seccion] = s.inscritos;
        secPorCod[s.codigo_seccion.toUpperCase()] = s.id_seccion;
      }

      const preview: any[] = [];
      const stats = { total: 0, nuevos: 0, existentes: 0, errores: 0 };
      const vistas = new Set<string>();
      const hoy = new Date();

      for (let i = 0; i < rowsInput.length; i++) {
        const r = rowsInput[i] || {};
        stats.total++;
        const ced = normCedula(String(r.cedula || ''));
        const nombre = String(r.nombre || '').trim().toUpperCase();
        const errores: string[] = [];

        if (!ced.valida) errores.push('Cédula inválida');
        else if (vistas.has(ced.digits)) errores.push('Cédula duplicada en archivo');
        else vistas.add(ced.digits);

        if (nombre.length < 3) errores.push('Nombre vacío o muy corto');

        let existente: any = null;
        if (ced.valida) {
          const exRs = await client.execute({
            sql: `SELECT id, carrera, status FROM users WHERE idusuario = ? OR username = ? OR idusuario = ? LIMIT 1`,
            args: [ced.formato, ced.formato, ced.digits],
          });
          existente = exRs.rows[0] || null;
        }

        let idCarrera = resolverCarrera(String(r.carrera || ''), idCarreraDefecto);
        if (!idCarrera && existente && Number(existente.carrera) > 0) idCarrera = Number(existente.carrera);
        if (!idCarrera) errores.push('Sin carrera');

        let idSeccion = 0;
        let codigoSeccion = 'Sin asignar';
        if (!errores.length && modoSeccion !== 'ninguna') {
          const secTxt = String(r.seccion || '').trim().toUpperCase();
          if (modoSeccion === 'unica' && idSeccionFija > 0) {
            const sf = secciones.find((s) => s.id_seccion === idSeccionFija);
            if (sf) { idSeccion = sf.id_seccion; codigoSeccion = sf.codigo_seccion; cupos[idSeccion] = (cupos[idSeccion] || 0) + 1; }
          } else if (secTxt && secPorCod[secTxt]) {
            idSeccion = secPorCod[secTxt];
            codigoSeccion = secTxt;
            cupos[idSeccion] = (cupos[idSeccion] || 0) + 1;
          } else if (secTxt) {
            codigoSeccion = `${secTxt} (se creará)`;
          } else {
            const disp = secciones.find((s) => s.id_carrera === idCarrera && (cupos[s.id_seccion] || 0) < s.capacidad_maxima);
            if (disp) {
              idSeccion = disp.id_seccion;
              codigoSeccion = disp.codigo_seccion;
              cupos[idSeccion] = (cupos[idSeccion] || 0) + 1;
            }
          }
        }

        const fechaNac = parseFecha(String(r.fecha_nac || ''));
        let edad: number | null = null;
        if (fechaNac) {
          const d = new Date(fechaNac);
          if (!Number.isNaN(d.getTime())) {
            edad = hoy.getFullYear() - d.getFullYear();
            const mDiff = hoy.getMonth() - d.getMonth();
            if (mDiff < 0 || (mDiff === 0 && hoy.getDate() < d.getDate())) edad--;
          }
        }

        const estado = errores.length ? 'error' : existente ? 'existente' : 'nuevo';
        if (estado === 'error') stats.errores++;
        else if (estado === 'existente') stats.existentes++;
        else stats.nuevos++;

        preview.push({
          ...r,
          fila: i + 2,
          estado,
          errores,
          id_usuario_existente: existente ? Number(existente.id) : 0,
          cedula: ced.formato,
          digits: ced.digits,
          nombre,
          id_carrera: idCarrera,
          nombre_carrera: carById[idCarrera]?.nombre_carrera || 'No definida',
          id_seccion: idSeccion,
          codigo_seccion: codigoSeccion,
          fecha_nac: fechaNac,
          edad,
        });
      }

      return NextResponse.json({ ok: true, stats, rows: preview });
    }

    if (action === 'confirm') {
      const hoy = new Date().toISOString().slice(0, 10);
      let creados = 0;
      let actualizados = 0;
      let asignados = 0;

      for (const r of rowsInput) {
        if (r.estado === 'error') continue;
        let userId = Number(r.id_usuario_existente || 0);
        const idCarrera = Number(r.id_carrera || 0);

        if (userId > 0) {
          await client.execute({
            sql: `UPDATE users SET status = 1, carrera = CASE WHEN carrera IS NULL OR carrera = 0 THEN ? ELSE carrera END, fecha_nac = COALESCE(fecha_nac, ?) WHERE id = ?`,
            args: [idCarrera, r.fecha_nac || null, userId],
          });
          actualizados++;
        } else {
          const hash = await bcrypt.hash(String(r.digits || '12345678'), 10);
          const email = String(r.email || '').trim() || `${r.digits}@uptpc.edu.ve`;
          const ins = await client.execute({
            sql: `
              INSERT INTO users (
                idusuario, username, nombre, email, tlf, cel, password,
                carrera, turno, sede, inscrito_por, tipo_ingreso, asignado_opsu, rusnies,
                genero, edo_civil, fecha_nac, estado, ciudad, municipio, parroquia, direccion,
                fecha_ingreso, estudiante, status, user_type
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 1, 'estudiante')
            `,
            args: [
              r.cedula, r.cedula, r.nombre, email, r.telefono || '', r.telefono || '', hash,
              idCarrera, r.turno || 'Diurno', r.sede || '', r.modalidad || 'Nuevo Ingreso',
              r.tipo_ingreso || '', r.asignado_opsu || 'No', r.rusnies || '',
              r.genero || '', r.edo_civil || '', r.fecha_nac || null,
              r.estado_geo || '', r.ciudad || '', r.municipio || '', r.parroquia || '', r.direccion || '',
              hoy,
            ],
          });
          userId = Number(ins.lastInsertRowid || 0);
          creados++;
        }

        if (userId > 0 && idCarrera > 0) {
          await client.execute({
            sql: `INSERT OR IGNORE INTO estudiante_carreras (id_usuario, id_carrera, estado, es_principal, fecha_ingreso) VALUES (?, ?, 'cursando', 1, ?)`,
            args: [userId, idCarrera, hoy],
          });
        }

        const idSeccion = Number(r.id_seccion || 0);
        if (userId > 0 && idSeccion > 0) {
          const sRes = await client.execute({
            sql: `INSERT OR IGNORE INTO estudiante_seccion (id_usuario, id_seccion, fecha_inscripcion, estatus) VALUES (?, ?, ?, 'activo')`,
            args: [userId, idSeccion, hoy],
          });
          if (sRes.rowsAffected > 0) asignados++;
        }
      }

      return NextResponse.json({ ok: true, creados, actualizados, asignados_seccion: asignados });
    }

    return NextResponse.json({ error: 'Acción no válida' }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Error procesando carga masiva' }, { status: 500 });
  }
}
