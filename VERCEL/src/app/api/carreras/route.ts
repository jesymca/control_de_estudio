import { NextResponse } from 'next/server';
import { client } from '@/db';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const idMallaParam = Number(searchParams.get('id_malla') || 0);

    if (idMallaParam > 0) {
      const matRs = await client.execute({
        sql: `
          SELECT m.id_materia, m.cod_materia, m.nombre_materia, m.creditos, m.trayecto, mm.semestre
          FROM malla_materia mm
          INNER JOIN materias m ON m.id_materia = mm.id_materia
          WHERE mm.id_malla = ?
          ORDER BY m.trayecto ASC, mm.semestre ASC, m.nombre_materia ASC;
        `,
        args: [idMallaParam],
      });
      return NextResponse.json({ ok: true, id_malla: idMallaParam, materias: matRs.rows });
    }

    const [rs, mallasRs] = await Promise.all([
      client.execute({
        sql: `SELECT id_carrera, nombre_carrera, cod_carrera, cod_pensum, activa, duracion_semestres, titulo_otorga FROM \`carreras\` WHERE id_carrera > 0 ORDER BY id_carrera ASC;`,
        args: [],
      }),
      client.execute({
        sql: `
          SELECT ml.id_malla, ml.id_carrera, ml.codigo_malla, ml.anio, ml.descripcion,
                 COUNT(mm.id) AS total_materias
          FROM mallas ml
          LEFT JOIN malla_materia mm ON mm.id_malla = ml.id_malla
          GROUP BY ml.id_malla, ml.id_carrera, ml.codigo_malla, ml.anio, ml.descripcion
          ORDER BY (ml.codigo_malla LIKE '%-PNF') DESC, total_materias DESC, ml.anio DESC;
        `,
        args: [],
      }),
    ]);

    const mallasMap: Record<number, any[]> = {};
    for (const m of mallasRs.rows as any[]) {
      const cid = Number(m.id_carrera);
      if (!mallasMap[cid]) mallasMap[cid] = [];
      mallasMap[cid].push({
        id_malla: Number(m.id_malla),
        codigo_malla: String(m.codigo_malla || ''),
        anio: Number(m.anio || 0),
        descripcion: String(m.descripcion || ''),
        total_materias: Number(m.total_materias || 0),
      });
    }

    const carreras = rs.rows.map((r: any) => ({
      id: r.id_carrera,
      nombre: r.nombre_carrera,
      codigo: r.cod_carrera,
      cod_pensum: r.cod_pensum || null,
      activa: Number(r.activa) === 1,
      duracion: r.duracion_semestres,
      titulo: r.titulo_otorga,
      mallas: mallasMap[Number(r.id_carrera)] || [],
    }));

    return NextResponse.json({ ok: true, carreras });
  } catch (error: any) {
    console.error('Error al consultar carreras:', error);
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }
}
