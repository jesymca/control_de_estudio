import { NextResponse } from 'next/server';
import { client } from '@/db';
import {
  ensureSecondaryTables,
  PERMISOS_COLS,
  requireAdminSession,
  requireSession,
  VALORES_PREDEFINIDOS_TABLES,
} from '@/lib/turso-helpers';

export async function GET(request: Request) {
  const { session, errorRes } = await requireSession();
  if (errorRes || !session) return errorRes!;

  try {
    await ensureSecondaryTables();
    const { searchParams } = new URL(request.url);
    const tipo = searchParams.get('tipo') || '';
    const isAdminOrDir = Boolean(session.roles.isAdmin || session.roles.isSuperUser || session.roles.isDirector);

    // Catálogos públicos para roles autenticados (estudiante/docente/director/admin)
    if (tipo === 'tipos_pago') {
      const rs = await client.execute(`SELECT * FROM \`tipo_pago\` ORDER BY id ASC;`);
      return NextResponse.json({ ok: true, datos: rs.rows });
    }

    if (tipo === 'tipos_horario') {
      const rs = await client.execute(`SELECT * FROM \`tipos_horario\` ORDER BY id ASC;`);
      return NextResponse.json({ ok: true, datos: rs.rows });
    }

    if (tipo === 'periodos') {
      const rs = await client.execute(`SELECT * FROM \`periodos_academicos\` ORDER BY activo DESC, id_periodo DESC;`);
      return NextResponse.json({ ok: true, datos: rs.rows });
    }

    if (tipo === 'materias') {
      const q = (searchParams.get('q') || '').trim();
      const trayecto = searchParams.get('trayecto');
      const pensum = (searchParams.get('pensum') || '').trim();
      const wheres: string[] = [];
      const args: any[] = [];
      if (q) {
        wheres.push('(cod_materia LIKE ? OR nombre_materia LIKE ?)');
        args.push(`%${q}%`, `%${q}%`);
      }
      if (trayecto && trayecto !== '') {
        wheres.push('trayecto = ?');
        args.push(Number(trayecto));
      }
      if (pensum) {
        wheres.push('pensum_origen = ?');
        args.push(pensum);
      }
      const w = wheres.length ? `WHERE ${wheres.join(' AND ')}` : '';
      const rs = await client.execute({
        sql: `SELECT * FROM \`materias\` ${w} ORDER BY trayecto ASC, nombre_materia ASC LIMIT 500;`,
        args,
      });
      return NextResponse.json({ ok: true, datos: rs.rows });
    }

    if (tipo === 'aulas') {
      const rs = await client.execute(`SELECT * FROM aulas ORDER BY nave ASC, aula ASC;`);
      return NextResponse.json({ ok: true, datos: rs.rows });
    }

    if (tipo === 'horarios') {
      const idSeccion = Number(searchParams.get('id_seccion') || 0);
      const idDocente = Number(searchParams.get('id_docente') || 0);
      const wheres: string[] = [];
      const args: any[] = [];
      if (idSeccion > 0) { wheres.push('s.id_seccion = ?'); args.push(idSeccion); }
      if (idDocente > 0) { wheres.push('ds.id_usuario = ?'); args.push(idDocente); }
      const w = wheres.length ? `WHERE ${wheres.join(' AND ')}` : '';
      const rs = await client.execute({
        sql: `
          SELECT h.id_horario, h.id_docente_seccion, h.dia, h.hora_inicio, h.hora_fin, h.aula,
                 ds.id_usuario AS id_docente, ds.id_seccion, ds.id_materia,
                 u.nombre AS docente_nombre, s.codigo_seccion, s.turno,
                 m.cod_materia, m.nombre_materia, c.nombre_carrera
          FROM horarios h
          INNER JOIN docente_seccion ds ON ds.id_docente_seccion = h.id_docente_seccion
          LEFT JOIN users u ON u.id = ds.id_usuario
          LEFT JOIN secciones s ON s.id_seccion = ds.id_seccion
          LEFT JOIN materias m ON m.id_materia = ds.id_materia
          LEFT JOIN carreras c ON c.id_carrera = s.id_carrera
          ${w}
          ORDER BY h.dia ASC, h.hora_inicio ASC;
        `,
        args,
      }).catch(() => ({ rows: [] as any[] }));
      return NextResponse.json({ ok: true, datos: rs.rows });
    }

    if (tipo === 'mi_horario_estudiante') {
      const uid = Number(searchParams.get('id_usuario') || session.id);
      const [secRs, horRs] = await Promise.all([
        client.execute({
          sql: `
            SELECT s.id_seccion, s.codigo_seccion, s.turno, s.id_trayecto, s.aula_asignada,
                   c.nombre_carrera, pa.nombre_periodo, es.estatus
            FROM estudiante_seccion es
            INNER JOIN secciones s ON s.id_seccion = es.id_seccion
            LEFT JOIN carreras c ON c.id_carrera = s.id_carrera
            LEFT JOIN periodos_academicos pa ON pa.id_periodo = s.id_periodo
            WHERE es.id_usuario = ? AND (es.estatus = 'activo' OR es.estatus IS NULL)
            ORDER BY pa.activo DESC, s.id_seccion DESC;
          `,
          args: [uid],
        }),
        client.execute({
          sql: `
            SELECT h.id_horario, h.dia, h.hora_inicio, h.hora_fin, h.aula,
                   s.codigo_seccion, m.cod_materia, m.nombre_materia, u.nombre AS docente_nombre
            FROM estudiante_seccion es
            INNER JOIN secciones s ON s.id_seccion = es.id_seccion
            INNER JOIN docente_seccion ds ON ds.id_seccion = s.id_seccion
            INNER JOIN horarios h ON h.id_docente_seccion = ds.id_docente_seccion
            LEFT JOIN materias m ON m.id_materia = ds.id_materia
            LEFT JOIN users u ON u.id = ds.id_usuario
            WHERE es.id_usuario = ? AND (es.estatus = 'activo' OR es.estatus IS NULL)
            ORDER BY h.dia ASC, h.hora_inicio ASC;
          `,
          args: [uid],
        }).catch(() => ({ rows: [] as any[] })),
      ]);
      return NextResponse.json({ ok: true, secciones: secRs.rows, horarios: horRs.rows });
    }

    if (tipo === 'solicitudes_estudiante') {
      const [solRs, prosRs] = await Promise.all([
        client.execute({
          sql: `
            SELECT s.*, c.nombre_carrera, pa.nombre_periodo
            FROM solicitudes_academicas s
            LEFT JOIN carreras c ON s.id_carrera = c.id_carrera
            LEFT JOIN periodos_academicos pa ON s.id_periodo = pa.id_periodo
            WHERE s.estudiante_id = ?
            ORDER BY s.id DESC;
          `,
          args: [session.id],
        }).catch(() => ({ rows: [] as any[] })),
        client.execute({
          sql: `
            SELECT p.*, co.nombre_carrera AS carrera_origen_nombre, cd.nombre_carrera AS carrera_destino_nombre
            FROM prosecuciones p
            LEFT JOIN carreras co ON p.carrera_origen = co.id_carrera
            LEFT JOIN carreras cd ON p.carrera_destino = cd.id_carrera
            WHERE p.id_usuario = ?
            ORDER BY p.id DESC;
          `,
          args: [session.id],
        }).catch(() => ({ rows: [] as any[] })),
      ]);
      return NextResponse.json({ ok: true, solicitudes: solRs.rows, prosecuciones: prosRs.rows });
    }

    // Desde aquí requiere Admin, SuperUser o Director de Carrera
    if (!isAdminOrDir) {
      return NextResponse.json({ ok: false, error: 'No autorizado' }, { status: 403 });
    }

    if (tipo === 'docentes') {
      const rs = await client.execute(`
        SELECT id, idusuario, nombre, username, email, tlf, cel, status
        FROM \`users\`
        WHERE docente = 1 OR user_type = 'docente'
        ORDER BY nombre ASC;
      `);
      return NextResponse.json({ ok: true, datos: rs.rows });
    }

    if (tipo === 'docente_secciones') {
      const idCarrera = Number(searchParams.get('id_carrera') || 0);
      const idPeriodo = Number(searchParams.get('id_periodo') || 0);
      const wheres: string[] = [];
      const args: any[] = [];
      if (idCarrera > 0) { wheres.push('s.id_carrera = ?'); args.push(idCarrera); }
      if (idPeriodo > 0) { wheres.push('s.id_periodo = ?'); args.push(idPeriodo); }
      const w = wheres.length ? `WHERE ${wheres.join(' AND ')}` : '';
      const rs = await client.execute({
        sql: `
          SELECT ds.id_docente_seccion, ds.id_usuario, ds.id_seccion, ds.id_materia, ds.estatus, ds.fecha_asignacion,
                 u.nombre AS docente_nombre, u.idusuario AS docente_cedula,
                 s.codigo_seccion, s.turno, s.id_carrera, s.id_periodo,
                 c.nombre_carrera, pa.nombre_periodo, m.cod_materia, m.nombre_materia
          FROM docente_seccion ds
          INNER JOIN users u ON u.id = ds.id_usuario
          INNER JOIN secciones s ON s.id_seccion = ds.id_seccion
          INNER JOIN materias m ON m.id_materia = ds.id_materia
          LEFT JOIN carreras c ON c.id_carrera = s.id_carrera
          LEFT JOIN periodos_academicos pa ON pa.id_periodo = s.id_periodo
          ${w}
          ORDER BY pa.activo DESC, pa.nombre_periodo DESC, s.codigo_seccion ASC, m.nombre_materia ASC
          LIMIT 300;
        `,
        args,
      });
      return NextResponse.json({ ok: true, datos: rs.rows });
    }

    if (tipo === 'docente_cursos') {
      const rs = await client.execute(`
        SELECT dm.id, dm.id_usuario, dm.id_materia, dm.fecha_asignacion,
               u.nombre AS docente_nombre, u.idusuario AS docente_cedula,
               m.cod_materia, m.nombre_materia, m.trayecto
        FROM docente_materia dm
        INNER JOIN users u ON u.id = dm.id_usuario
        INNER JOIN materias m ON m.id_materia = dm.id_materia
        ORDER BY u.nombre ASC, m.nombre_materia ASC
        LIMIT 300;
      `).catch(() => ({ rows: [] as any[] }));
      return NextResponse.json({ ok: true, datos: rs.rows });
    }

    if (tipo === 'voceros') {
      const q = (searchParams.get('q') || '').trim();
      const idCar = Number(searchParams.get('id_carrera') || 0);
      const soloVoceros = searchParams.get('solo_voceros') === '1';
      const wheres = ['u.estudiante = 1'];
      const args: any[] = [];
      if (idCar > 0) { wheres.push('u.carrera = ?'); args.push(idCar); }
      if (soloVoceros) { wheres.push('u.vocero = 1'); }
      if (q) {
        wheres.push('(u.nombre LIKE ? OR u.idusuario LIKE ?)');
        args.push(`%${q}%`, `%${q}%`);
      }
      const rs = await client.execute({
        sql: `
          SELECT u.id, u.idusuario, u.nombre, u.email, u.cel, u.vocero, u.carrera, c.nombre_carrera,
                 (SELECT GROUP_CONCAT(s.codigo_seccion, ', ')
                  FROM estudiante_seccion es INNER JOIN secciones s ON s.id_seccion = es.id_seccion
                  WHERE es.id_usuario = u.id AND (es.estatus = 'activo' OR es.estatus IS NULL)) AS secciones
          FROM users u
          LEFT JOIN carreras c ON c.id_carrera = u.carrera
          WHERE ${wheres.join(' AND ')}
          ORDER BY COALESCE(u.vocero, 0) DESC, u.nombre ASC
          LIMIT 100;
        `,
        args,
      });
      return NextResponse.json({ ok: true, datos: rs.rows });
    }

    // Desde aquí estricto Admin/SuperUser (asistencia también en algunos director)
    if (tipo === 'prelaciones') {
      const rs = await client.execute(`
        SELECT p.id, p.id_carrera, p.id_materia, p.id_prerequisito, p.tipo,
               c.nombre_carrera,
               m1.cod_materia AS materia_cod, m1.nombre_materia AS materia_nombre,
               m2.cod_materia AS prelacion_cod, m2.nombre_materia AS prelacion_nombre
        FROM \`prelaciones\` p
        LEFT JOIN \`carreras\` c ON p.id_carrera = c.id_carrera
        LEFT JOIN \`materias\` m1 ON p.id_materia = m1.id_materia
        LEFT JOIN \`materias\` m2 ON p.id_prerequisito = m2.id_materia
        ORDER BY c.nombre_carrera ASC, m1.nombre_materia ASC
        LIMIT 300;
      `);
      return NextResponse.json({ ok: true, datos: rs.rows });
    }

    if (tipo === 'directores') {
      const rs = await client.execute(`
        SELECT u.id, u.nombre, u.email, u.idusuario, u.usuario, u.carrera_di, c.nombre_carrera
        FROM \`users\` u
        LEFT JOIN \`carreras\` c ON u.carrera_di = c.id_carrera
        WHERE u.usuario = 1 OR (u.carrera_di IS NOT NULL AND u.carrera_di > 0)
        ORDER BY u.nombre ASC;
      `);
      return NextResponse.json({ ok: true, datos: rs.rows });
    }

    if (tipo === 'titulos') {
      const [titRs, relRs] = await Promise.all([
        client.execute(`SELECT * FROM \`titulos\` ORDER BY id ASC;`),
        client.execute(`
          SELECT tm.id_relacion, tm.id_titulo, tm.id_materia, tm.prioridad,
                 t.nombre AS titulo_nombre, m.cod_materia, m.nombre_materia
          FROM titulo_materia tm
          INNER JOIN titulos t ON t.id = tm.id_titulo
          INNER JOIN materias m ON m.id_materia = tm.id_materia
          ORDER BY t.nombre ASC, tm.prioridad ASC, m.nombre_materia ASC
          LIMIT 300;
        `).catch(() => ({ rows: [] as any[] })),
      ]);
      return NextResponse.json({ ok: true, datos: titRs.rows, relaciones: relRs.rows });
    }

    if (tipo === 'graduados') {
      const rs = await client.execute(`
        SELECT g.*, u.idusuario, u.nombre AS estudiante_nombre, u.email, c.nombre_carrera
        FROM graduados g
        INNER JOIN users u ON u.id = g.id_usuario
        LEFT JOIN carreras c ON c.id_carrera = COALESCE(g.id_carrera, u.carrera)
        ORDER BY g.id DESC LIMIT 200;
      `);
      return NextResponse.json({ ok: true, datos: rs.rows });
    }

    if (tipo === 'solicitudes') {
      const rs = await client.execute(`
        SELECT s.*, u.nombre AS estudiante_nombre, u.idusuario AS estudiante_cedula, c.nombre_carrera, pa.nombre_periodo
        FROM \`solicitudes_academicas\` s
        LEFT JOIN \`users\` u ON s.estudiante_id = u.id
        LEFT JOIN \`carreras\` c ON s.id_carrera = c.id_carrera
        LEFT JOIN \`periodos_academicos\` pa ON s.id_periodo = pa.id_periodo
        ORDER BY s.id DESC LIMIT 200;
      `);
      return NextResponse.json({ ok: true, datos: rs.rows });
    }

    if (tipo === 'mallas_carreras') {
      const [mallasRs, cmRs, mmRs] = await Promise.all([
        client.execute(`
          SELECT ml.*, c.nombre_carrera,
                 (SELECT COUNT(*) FROM malla_materia mm WHERE mm.id_malla = ml.id_malla) AS total_materias
          FROM mallas ml
          LEFT JOIN carreras c ON c.id_carrera = ml.id_carrera
          ORDER BY ml.id_carrera ASC, ml.anio DESC;
        `).catch(() => ({ rows: [] as any[] })),
        client.execute(`
          SELECT cm.id_relacion, cm.id_carrera, cm.id_materia, cm.semestre,
                 c.nombre_carrera, m.cod_materia, m.nombre_materia, m.trayecto, m.creditos
          FROM carrera_materia cm
          INNER JOIN carreras c ON c.id_carrera = cm.id_carrera
          INNER JOIN materias m ON m.id_materia = cm.id_materia
          ORDER BY c.nombre_carrera ASC, cm.semestre ASC, m.nombre_materia ASC
          LIMIT 400;
        `).catch(() => ({ rows: [] as any[] })),
        client.execute(`
          SELECT mm.id, mm.id_malla, mm.id_materia, mm.semestre,
                 ml.codigo_malla, c.nombre_carrera, m.cod_materia, m.nombre_materia, m.creditos, m.trayecto
          FROM malla_materia mm
          INNER JOIN mallas ml ON ml.id_malla = mm.id_malla
          INNER JOIN carreras c ON c.id_carrera = ml.id_carrera
          INNER JOIN materias m ON m.id_materia = mm.id_materia
          ORDER BY ml.codigo_malla ASC, m.trayecto ASC, mm.semestre ASC, m.nombre_materia ASC
          LIMIT 600;
        `).catch(() => ({ rows: [] as any[] })),
      ]);
      return NextResponse.json({ ok: true, mallas: mallasRs.rows, carreraMaterias: cmRs.rows, mallaMaterias: mmRs.rows });
    }

    const { errorRes: adminErr } = await requireAdminSession();
    if (adminErr) return adminErr;

    if (tipo === 'cod_secciones') {
      const rs = await client.execute(`
        SELECT cs.*, c.nombre_carrera
        FROM codigos_secciones cs
        LEFT JOIN carreras c ON c.id_carrera = cs.id_carrera
        ORDER BY c.nombre_carrera ASC, cs.codigo_inicio ASC;
      `);
      return NextResponse.json({ ok: true, datos: rs.rows });
    }

    if (tipo === 'valores_predefinidos') {
      const result: Record<string, { label: string; col: string; rows: any[] }> = {};
      for (const [tabla, info] of Object.entries(VALORES_PREDEFINIDOS_TABLES)) {
        const rs = await client
          .execute(`SELECT id, \`${info.col}\` AS valor FROM \`${tabla}\` ORDER BY id ASC;`)
          .catch(() => ({ rows: [] as any[] }));
        result[tabla] = { label: info.label, col: info.col, rows: rs.rows };
      }
      return NextResponse.json({ ok: true, tablas: result });
    }

    if (tipo === 'horario_personal') {
      const rs = await client.execute(`
        SELECT thp.id, thp.id_usuario, thp.id_tipo_horario,
               u.nombre AS usuario_nombre, u.idusuario, u.docente, u.admin,
               th.nombre AS tipo_horario_nombre, th.horas_academicas, th.horas_atendiendo
        FROM tipo_horario_personal thp
        INNER JOIN users u ON u.id = thp.id_usuario
        INNER JOIN tipos_horario th ON th.id = thp.id_tipo_horario
        ORDER BY u.nombre ASC
        LIMIT 300;
      `).catch(() => ({ rows: [] as any[] }));
      return NextResponse.json({ ok: true, datos: rs.rows });
    }

    if (tipo === 'accesos') {
      const q = (searchParams.get('q') || '').trim();
      const page = Math.max(1, Number(searchParams.get('page') || 1));
      const limit = 20;
      const offset = (page - 1) * limit;
      const w = q ? `WHERE (nombre LIKE ? OR username LIKE ? OR idusuario LIKE ? OR email LIKE ?)` : '';
      const args = q ? [`%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`] : [];
      const permColsSql = PERMISOS_COLS.map((p) => p.key).join(', ');
      const [cnt, rows] = await Promise.all([
        client.execute({ sql: `SELECT COUNT(*) AS c FROM users ${w};`, args }),
        client.execute({
          sql: `SELECT id, idusuario, username, nombre, email, user_type, status, ${permColsSql}
                FROM users ${w}
                ORDER BY (admin = 1 OR super_user = 1 OR docente = 1 OR usuario = 1) DESC, id ASC
                LIMIT ? OFFSET ?;`,
          args: [...args, limit, offset],
        }),
      ]);
      return NextResponse.json({
        ok: true,
        permisosCols: PERMISOS_COLS,
        total: Number(cnt.rows[0]?.c || 0),
        page,
        limit,
        usuarios: rows.rows,
      });
    }

    if (tipo === 'preinscripciones') {
      const status = searchParams.get('status') || '';
      const q = (searchParams.get('q') || '').trim();
      const wheres: string[] = [];
      const args: any[] = [];
      if (status && status !== 'todas') { wheres.push('p.status = ?'); args.push(status); }
      if (q) { wheres.push('(p.nombre LIKE ? OR p.idusuario LIKE ? OR p.email LIKE ?)'); args.push(`%${q}%`, `%${q}%`, `%${q}%`); }
      const w = wheres.length ? `WHERE ${wheres.join(' AND ')}` : '';
      const rs = await client.execute({
        sql: `
          SELECT p.*, c.nombre_carrera
          FROM preinscripcion p
          LEFT JOIN carreras c ON c.id_carrera = p.carrera
          ${w}
          ORDER BY p.id DESC LIMIT 200;
        `,
        args,
      });
      return NextResponse.json({ ok: true, datos: rs.rows });
    }

    if (tipo === 'secretaria') {
      const idPer = Number(searchParams.get('id_periodo') || 0);
      const [perRs, carRs, cfgRs, cupRs, cargaRs] = await Promise.all([
        client.execute(`SELECT * FROM periodos_academicos ORDER BY activo DESC, id_periodo DESC;`),
        client.execute(`SELECT id_carrera, nombre_carrera, cod_carrera FROM carreras WHERE id_carrera > 0 ORDER BY nombre_carrera ASC;`),
        client.execute(`SELECT * FROM secretaria_config;`).catch(() => ({ rows: [] as any[] })),
        idPer > 0
          ? client.execute({ sql: `SELECT * FROM secretaria_cupos WHERE id_periodo = ?;`, args: [idPer] }).catch(() => ({ rows: [] as any[] }))
          : client.execute(`SELECT * FROM secretaria_cupos;`).catch(() => ({ rows: [] as any[] })),
        idPer > 0
          ? client.execute({ sql: `SELECT * FROM secretaria_configuracion_carga WHERE id_periodo = ? ORDER BY trimestre_num ASC;`, args: [idPer] }).catch(() => ({ rows: [] as any[] }))
          : client.execute(`SELECT * FROM secretaria_configuracion_carga ORDER BY trimestre_num ASC;`).catch(() => ({ rows: [] as any[] })),
      ]);
      return NextResponse.json({
        ok: true,
        periodos: perRs.rows,
        carreras: carRs.rows,
        config: cfgRs.rows,
        cupos: cupRs.rows,
        cargaTrimestres: cargaRs.rows,
      });
    }

    if (tipo === 'amonestaciones') {
      const rs = await client.execute(`
        SELECT da.*, u.nombre AS docente_nombre, u.idusuario AS docente_cedula, u.email AS docente_email,
               m.cod_materia, m.nombre_materia, s.codigo_seccion, pa.nombre_periodo, adm.nombre AS habilitado_por_nombre
        FROM docente_amonestaciones da
        INNER JOIN users u ON u.id = da.id_docente
        INNER JOIN secciones s ON s.id_seccion = da.id_seccion
        INNER JOIN materias m ON m.id_materia = da.id_materia
        INNER JOIN periodos_academicos pa ON pa.id_periodo = da.id_periodo
        LEFT JOIN users adm ON adm.id = da.habilitado_por
        ORDER BY da.id DESC LIMIT 200;
      `).catch(() => ({ rows: [] as any[] }));
      return NextResponse.json({ ok: true, datos: rs.rows });
    }

    if (tipo === 'prosecuciones') {
      const rs = await client.execute(`
        SELECT p.*, u.nombre AS estudiante_nombre, co.nombre_carrera AS carrera_origen_nombre, cd.nombre_carrera AS carrera_destino_nombre
        FROM prosecuciones p
        LEFT JOIN users u ON u.id = p.id_usuario
        LEFT JOIN carreras co ON co.id_carrera = p.carrera_origen
        LEFT JOIN carreras cd ON cd.id_carrera = p.carrera_destino
        ORDER BY p.id DESC LIMIT 200;
      `).catch(() => ({ rows: [] as any[] }));
      return NextResponse.json({ ok: true, datos: rs.rows });
    }

    if (tipo === 'secciones_pendientes') {
      const rs = await client.execute(`
        SELECT s.*, c.nombre_carrera, pa.nombre_periodo
        FROM secciones s
        LEFT JOIN carreras c ON c.id_carrera = s.id_carrera
        LEFT JOIN periodos_academicos pa ON pa.id_periodo = s.id_periodo
        WHERE s.status = 'Pendiente'
        ORDER BY s.id_seccion DESC;
      `);
      return NextResponse.json({ ok: true, datos: rs.rows });
    }

    if (tipo === 'asistente') {
      const [pa, secAct, docAsig, hor, pre, estAct, multiCar, np, nd, grad] = await Promise.all([
        client.execute(`SELECT nombre_periodo FROM periodos_academicos WHERE activo = 1 ORDER BY id_periodo DESC LIMIT 1;`),
        client.execute(`SELECT COUNT(*) AS c FROM secciones WHERE estatus = 'activa';`),
        client.execute(`SELECT COUNT(*) AS c FROM docente_seccion WHERE COALESCE(estatus, 1) = 1;`),
        client.execute(`SELECT COUNT(*) AS c FROM horarios;`).catch(() => ({ rows: [{ c: 0 }] })),
        client.execute(`SELECT COUNT(*) AS c FROM preinscripcion WHERE status = 'Pendiente';`).catch(() => ({ rows: [{ c: 0 }] })),
        client.execute(`SELECT COUNT(*) AS c FROM users WHERE estudiante = 1 AND status = 1;`),
        client.execute(`SELECT COUNT(*) AS c FROM (SELECT id_usuario FROM estudiante_carreras GROUP BY id_usuario HAVING COUNT(*) > 1);`).catch(() => ({ rows: [{ c: 0 }] })),
        client.execute(`SELECT COUNT(*) AS c FROM notas_pendientes WHERE COALESCE(estado,'pendiente') IN ('pendiente','en revision');`).catch(() => ({ rows: [{ c: 0 }] })),
        client.execute(`SELECT COUNT(*) AS c FROM notas_definitivas;`),
        client.execute(`SELECT COUNT(*) AS c FROM graduados;`).catch(() => ({ rows: [{ c: 0 }] })),
      ]);
      return NextResponse.json({
        ok: true,
        metricas: {
          periodoActual: pa.rows[0]?.nombre_periodo || 'Ninguno activo',
          seccionesActivas: Number(secAct.rows[0]?.c || 0),
          docentesAsignados: Number(docAsig.rows[0]?.c || 0),
          horariosActivos: Number(hor.rows[0]?.c || 0),
          preinscripcionesPend: Number(pre.rows[0]?.c || 0),
          estudiantesActivos: Number(estAct.rows[0]?.c || 0),
          multiCarrera: Number(multiCar.rows[0]?.c || 0),
          notasPendientes: Number(np.rows[0]?.c || 0),
          notasDefinitivas: Number(nd.rows[0]?.c || 0),
          graduadosTotal: Number(grad.rows[0]?.c || 0),
        },
      });
    }

    if (tipo === 'respaldo') {
      const tablesRs = await client.execute(`SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name;`);
      const summary: { tabla: string; registros: number }[] = [];
      for (const r of tablesRs.rows) {
        const name = String(r.name);
        const cRs = await client.execute(`SELECT COUNT(*) AS c FROM \`${name}\`;`).catch(() => ({ rows: [{ c: 0 }] }));
        summary.push({ tabla: name, registros: Number(cRs.rows[0]?.c || 0) });
      }
      return NextResponse.json({ ok: true, tablas: summary });
    }

    if (tipo === 'respaldo_exportar') {
      const tabla = String(searchParams.get('tabla') || '').replace(/[^a-zA-Z0-9_]/g, '');
      if (!tabla) return NextResponse.json({ ok: false, error: 'Tabla inválida' }, { status: 400 });
      const dataRs = await client.execute(`SELECT * FROM \`${tabla}\` LIMIT 5000;`);
      return NextResponse.json({ ok: true, tabla, filas: dataRs.rows });
    }

    return NextResponse.json({ ok: false, error: 'Tipo de configuración no especificado' }, { status: 400 });
  } catch (error: any) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const { session, errorRes } = await requireAdminSession();
  if (errorRes || !session) return errorRes!;

  try {
    const body = await request.json();
    const { tipo, action } = body;

    if (tipo === 'tipo_pago' && action === 'crear') {
      await client.execute({
        sql: `INSERT INTO \`tipo_pago\` (tipopago, precio, status) VALUES (?, ?, 1);`,
        args: [body.tipopago, body.precio || 0],
      });
      return NextResponse.json({ ok: true, message: 'Tipo de pago creado.' });
    }
    if (tipo === 'tipo_horario' && action === 'crear') {
      await client.execute({
        sql: `INSERT INTO \`tipos_horario\` (nombre, horas_academicas, horas_atendiendo) VALUES (?, ?, ?);`,
        args: [body.nombre, body.horas_academicas || 0, body.horas_atendiendo || 0],
      });
      return NextResponse.json({ ok: true, message: 'Tipo de horario creado.' });
    }
    if (tipo === 'periodo' && action === 'crear') {
      await client.execute({
        sql: `INSERT INTO \`periodos_academicos\` (nombre_periodo, fecha_inicio, fecha_fin, activo) VALUES (?, ?, ?, ?);`,
        args: [body.nombre_periodo, body.fecha_inicio, body.fecha_fin, body.activo ? 1 : 0],
      });
      return NextResponse.json({ ok: true, message: 'Período académico creado.' });
    }

    return NextResponse.json({ ok: false, error: 'Use /api/crud para mutaciones CRUD.' }, { status: 400 });
  } catch (error: any) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }
}
