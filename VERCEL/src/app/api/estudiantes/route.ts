import { NextResponse } from 'next/server';
import { client } from '@/db';
import { getR2PublicUrl } from '@/lib/r2';
import { ensureSecondaryTables, requireSession } from '@/lib/turso-helpers';

export async function GET(request: Request) {
  try {
    const { session, errorRes } = await requireSession();
    if (errorRes || !session) return errorRes!;

    const { searchParams } = new URL(request.url);
    const idParam = Number(searchParams.get('id') || 0);

    // Detalle completo de un estudiante
    if (idParam > 0) {
      await ensureSecondaryTables();
      const [uRes, secRes, ecRes, notasRes] = await Promise.all([
        client.execute({
          sql: `
            SELECT u.*, c.nombre_carrera
            FROM users u
            LEFT JOIN carreras c ON u.carrera = c.id_carrera
            WHERE u.id = ? LIMIT 1;
          `,
          args: [idParam],
        }),
        client.execute({
          sql: `
            SELECT es.*, s.codigo_seccion, s.turno, s.id_trayecto, pa.nombre_periodo, c.nombre_carrera
            FROM estudiante_seccion es
            INNER JOIN secciones s ON s.id_seccion = es.id_seccion
            LEFT JOIN periodos_academicos pa ON pa.id_periodo = s.id_periodo
            LEFT JOIN carreras c ON c.id_carrera = s.id_carrera
            WHERE es.id_usuario = ?
            ORDER BY pa.nombre_periodo DESC, s.id_seccion DESC;
          `,
          args: [idParam],
        }),
        client.execute({
          sql: `
            SELECT ec.*, c.nombre_carrera
            FROM estudiante_carreras ec
            LEFT JOIN carreras c ON c.id_carrera = ec.id_carrera
            WHERE ec.id_usuario = ?
            ORDER BY ec.es_principal DESC, ec.id ASC;
          `,
          args: [idParam],
        }).catch(() => ({ rows: [] as any[] })),
        client.execute({
          sql: `
            SELECT nd.id, m.cod_materia, m.nombre_materia, m.creditos, pa.nombre_periodo,
                   nd.nota_final, nd.nota_texto, nd.tipo_evaluacion, nd.tipo_examen
            FROM notas_definitivas nd
            LEFT JOIN materias m ON m.id_materia = nd.id_materia
            LEFT JOIN periodos_academicos pa ON pa.id_periodo = nd.id_periodo
            WHERE nd.id_usuario = ?
            ORDER BY pa.nombre_periodo DESC, m.trayecto ASC, m.nombre_materia ASC
            LIMIT 120;
          `,
          args: [idParam],
        }),
      ]);

      if (uRes.rows.length === 0) {
        return NextResponse.json({ ok: false, error: 'Estudiante no encontrado' }, { status: 404 });
      }
      const row: any = { ...uRes.rows[0] };
      delete row.password;
      row.fotoUrl = getR2PublicUrl('foto_perfil', row.foto_perfil);

      return NextResponse.json({
        ok: true,
        estudiante: row,
        secciones: secRes.rows,
        carreras: ecRes.rows,
        notas: notasRes.rows,
      });
    }

    const query = searchParams.get('q')?.trim() || '';
    const carreraFiltro = Number(searchParams.get('carrera') || 0);
    const statusFiltro = searchParams.get('status'); // '1', '0', or null
    const page = Math.max(1, Number(searchParams.get('page') || 1));
    const limit = Math.min(200, Math.max(10, Number(searchParams.get('limit') || 50)));
    const offset = (page - 1) * limit;

    const wheres = [`(u.user_type = 'estudiante' OR u.estudiante = 1)`];
    const args: any[] = [];

    if (query) {
      wheres.push(`(u.nombre LIKE ? OR u.username LIKE ? OR u.idusuario LIKE ? OR u.email LIKE ?)`);
      const likeQuery = `%${query}%`;
      args.push(likeQuery, likeQuery, likeQuery, likeQuery);
    }
    if (carreraFiltro > 0) {
      wheres.push(`u.carrera = ?`);
      args.push(carreraFiltro);
    }
    if (statusFiltro === '1' || statusFiltro === '0') {
      wheres.push(`u.status = ?`);
      args.push(Number(statusFiltro));
    }

    const whereSql = `WHERE ${wheres.join(' AND ')}`;

    const [cntRs, statsRs, rs] = await Promise.all([
      client.execute({ sql: `SELECT COUNT(*) AS c FROM users u ${whereSql};`, args }),
      client.execute(`
        SELECT
          COUNT(*) AS total_global,
          SUM(CASE WHEN status = 1 THEN 1 ELSE 0 END) AS activos,
          SUM(CASE WHEN status = 0 THEN 1 ELSE 0 END) AS inactivos
        FROM users WHERE (user_type = 'estudiante' OR estudiante = 1);
      `),
      client.execute({
        sql: `
          SELECT u.id, u.idusuario, u.nombre, u.username, u.email, u.tlf, u.cel, u.num_telf_opc,
                 u.carrera, c.nombre_carrera, u.status, u.foto_perfil, u.fecha_ingreso, u.fecha_nac,
                 u.genero, u.edo_civil, u.direccion, u.turno, u.sede, u.vocero
          FROM \`users\` u
          LEFT JOIN \`carreras\` c ON u.carrera = c.id_carrera
          ${whereSql}
          ORDER BY u.id DESC
          LIMIT ? OFFSET ?;
        `,
        args: [...args, limit, offset],
      }),
    ]);

    const hoy = new Date();
    const calcEdad = (fn: unknown): number | null => {
      const s = String(fn || '').trim();
      if (!s || s === '0000-00-00') return null;
      const d = new Date(s);
      if (Number.isNaN(d.getTime())) return null;
      let edad = hoy.getFullYear() - d.getFullYear();
      const m = hoy.getMonth() - d.getMonth();
      if (m < 0 || (m === 0 && hoy.getDate() < d.getDate())) edad--;
      return edad >= 0 ? edad : null;
    };

    const estudiantes = rs.rows.map((r: any) => ({
      id: Number(r.id),
      idusuario: r.idusuario || r.username,
      cedula: r.idusuario || r.username,
      nombre: r.nombre,
      username: r.username,
      email: r.email || '',
      tlf: r.tlf || '',
      cel: r.cel || '',
      telefono: r.cel || r.tlf || 'No registrado',
      carrera: r.carrera ? Number(r.carrera) : 0,
      carreraId: r.carrera ? Number(r.carrera) : 0,
      carreraNombre: r.nombre_carrera || 'No asignada',
      carrera_nombre: r.nombre_carrera || 'No asignada',
      fechaNac: r.fecha_nac && r.fecha_nac !== '0000-00-00' ? String(r.fecha_nac) : null,
      fecha_nac: r.fecha_nac && r.fecha_nac !== '0000-00-00' ? String(r.fecha_nac) : '',
      edad: calcEdad(r.fecha_nac),
      genero: r.genero || '',
      edo_civil: r.edo_civil || '',
      direccion: r.direccion || '',
      turno: r.turno || '',
      sede: r.sede || '',
      vocero: Number(r.vocero || 0),
      statusNum: Number(r.status ?? 1),
      status: Number(r.status) === 1 ? 'Activo' : 'Inactivo',
      fotoUrl: getR2PublicUrl('foto_perfil', r.foto_perfil as string),
      fechaIngreso: r.fecha_ingreso,
    }));

    return NextResponse.json({
      ok: true,
      total: Number(cntRs.rows[0]?.c || estudiantes.length),
      page,
      limit,
      stats: {
        total: Number(statsRs.rows[0]?.total_global || 0),
        activos: Number(statsRs.rows[0]?.activos || 0),
        inactivos: Number(statsRs.rows[0]?.inactivos || 0),
      },
      estudiantes,
    });
  } catch (error: any) {
    console.error('Error obteniendo estudiantes:', error);
    return NextResponse.json(
      { ok: false, error: 'Error al consultar estudiantes: ' + error.message },
      { status: 500 }
    );
  }
}
