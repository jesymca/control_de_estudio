import { NextResponse } from 'next/server';
import { client } from '@/db';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const periodoParam = searchParams.get('periodo');

    const perRs = await client.execute({
      sql: `
        SELECT p.id_periodo, p.nombre_periodo, p.activo, COUNT(s.id_seccion) AS total_secciones
        FROM periodos_academicos p
        LEFT JOIN secciones s ON s.id_periodo = p.id_periodo
        GROUP BY p.id_periodo, p.nombre_periodo, p.activo
        HAVING total_secciones > 0 OR p.activo = 1
        ORDER BY p.activo DESC, p.nombre_periodo DESC;
      `,
      args: [],
    });

    const periodos = perRs.rows.map((p: any) => ({
      id_periodo: Number(p.id_periodo),
      nombre_periodo: String(p.nombre_periodo || ''),
      activo: Number(p.activo) === 1,
      total_secciones: Number(p.total_secciones || 0),
    }));

    const activoPeriodo = periodos.find((p) => p.activo)?.id_periodo || 0;
    const periodoFiltro =
      periodoParam === 'all' || periodoParam === '0'
        ? 0
        : periodoParam
        ? Number(periodoParam)
        : activoPeriodo;

    let sql = `
      SELECT s.id_seccion, s.codigo_seccion, s.turno, s.id_trayecto, s.capacidad_maxima,
             s.id_periodo, s.id_carrera, c.nombre_carrera, p.nombre_periodo, p.activo AS periodo_activo,
             (SELECT COUNT(*) FROM estudiante_seccion es WHERE es.id_seccion = s.id_seccion AND (es.estatus = 'activo' OR es.estatus IS NULL)) AS inscritos
      FROM \`secciones\` s
      LEFT JOIN \`carreras\` c ON s.id_carrera = c.id_carrera
      LEFT JOIN \`periodos_academicos\` p ON s.id_periodo = p.id_periodo
    `;
    const args: any[] = [];
    if (periodoFiltro > 0) {
      sql += ` WHERE s.id_periodo = ?`;
      args.push(periodoFiltro);
    }
    sql += ` ORDER BY p.nombre_periodo DESC, s.id_trayecto ASC, s.codigo_seccion ASC;`;

    const rs = await client.execute({ sql, args });

    const secciones = rs.rows.map((r: any) => ({
      id: r.id_seccion,
      codigo: r.codigo_seccion,
      turno: r.turno || 'Diurno',
      trayecto: r.id_trayecto,
      capacidad: r.capacidad_maxima,
      inscritos: Number(r.inscritos || 0),
      carreraId: r.id_carrera,
      carrera: r.nombre_carrera || 'General',
      periodoId: r.id_periodo,
      periodo: r.nombre_periodo || 'Activo',
      periodoActivo: Number(r.periodo_activo) === 1,
    }));

    return NextResponse.json({ ok: true, periodoFiltro, periodos, secciones });
  } catch (error: any) {
    console.error('Error al consultar secciones:', error);
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }
}
