import { NextResponse } from 'next/server';
import { client } from '@/db';
import { getR2PublicUrl, uploadFileToR2 } from '@/lib/r2';
import { ensureSecondaryTables, registrarAuditoria, requireSession } from '@/lib/turso-helpers';

export async function GET(request: Request) {
  const { session, errorRes } = await requireSession();
  if (errorRes || !session) return errorRes!;

  try {
    await ensureSecondaryTables();
    const { searchParams } = new URL(request.url);
    const tipo = searchParams.get('tipo') || 'definitivas';

    // 1. Seguimiento Institucional de Notas (admin / director)
    if (tipo === 'seguimiento') {
      const idPerParam = searchParams.get('id_periodo');
      const idCar = Number(searchParams.get('id_carrera') || 0);
      const q = (searchParams.get('q') || '').trim();
      const page = Math.max(1, Number(searchParams.get('page') || 1));
      const limit = Math.min(100, Math.max(10, Number(searchParams.get('limit') || 50)));
      const offset = (page - 1) * limit;

      let idPeriodo = idPerParam === 'all' || idPerParam === '0' ? 0 : Number(idPerParam || 0);
      if (!idPerParam) {
        const actRes = await client.execute(`SELECT id_periodo FROM periodos_academicos WHERE activo = 1 ORDER BY id_periodo DESC LIMIT 1;`);
        idPeriodo = actRes.rows[0] ? Number(actRes.rows[0].id_periodo) : 0;
      }

      const wheres: string[] = [];
      const args: any[] = [];
      if (idPeriodo > 0) { wheres.push('s.id_periodo = ?'); args.push(idPeriodo); }
      if (idCar > 0) { wheres.push('s.id_carrera = ?'); args.push(idCar); }
      if (q) {
        wheres.push('(u.nombre LIKE ? OR u.idusuario LIKE ? OR m.nombre_materia LIKE ? OR s.codigo_seccion LIKE ?)');
        const like = `%${q}%`;
        args.push(like, like, like, like);
      }
      const whereSql = wheres.length ? `WHERE ${wheres.join(' AND ')}` : '';

      const [cntRs, rowsRs] = await Promise.all([
        client.execute({
          sql: `
            SELECT COUNT(*) AS c
            FROM docente_seccion ds
            INNER JOIN users u ON ds.id_usuario = u.id
            INNER JOIN secciones s ON ds.id_seccion = s.id_seccion
            INNER JOIN materias m ON ds.id_materia = m.id_materia
            ${whereSql};
          `,
          args,
        }),
        client.execute({
          sql: `
            SELECT ds.id_docente_seccion, ds.id_usuario AS id_docente,
                   u.nombre AS nombre_docente, u.idusuario AS cedula_docente,
                   s.id_seccion, s.codigo_seccion, COALESCE(NULLIF(s.turno, ''), 'Diurno') AS turno,
                   s.id_periodo, c.nombre_carrera, pa.nombre_periodo,
                   m.id_materia, m.cod_materia, m.nombre_materia,
                   (SELECT COUNT(DISTINCT es.id_usuario) FROM estudiante_seccion es WHERE es.id_seccion = s.id_seccion AND (es.estatus = 'activo' OR es.estatus IS NULL)) AS total_estudiantes,
                   (SELECT COUNT(DISTINCT nd.id_usuario)
                    FROM notas_definitivas nd
                    INNER JOIN estudiante_seccion es2 ON es2.id_usuario = nd.id_usuario AND es2.id_seccion = s.id_seccion
                    WHERE nd.id_periodo = s.id_periodo AND nd.id_docente = ds.id_usuario AND nd.id_materia = m.id_materia
                      AND (nd.nota_final > 0 OR (nd.nota_texto IS NOT NULL AND TRIM(nd.nota_texto) NOT IN ('', '0', '00', '0.0', '0.00')))
                   ) AS estudiantes_con_notas
            FROM docente_seccion ds
            INNER JOIN users u ON ds.id_usuario = u.id
            INNER JOIN secciones s ON ds.id_seccion = s.id_seccion
            INNER JOIN materias m ON ds.id_materia = m.id_materia
            INNER JOIN carreras c ON s.id_carrera = c.id_carrera
            LEFT JOIN periodos_academicos pa ON s.id_periodo = pa.id_periodo
            ${whereSql}
            ORDER BY pa.nombre_periodo DESC, c.nombre_carrera ASC, u.nombre ASC
            LIMIT ? OFFSET ?;
          `,
          args: [...args, limit, offset],
        }),
      ]);

      return NextResponse.json({
        ok: true,
        id_periodo: idPeriodo,
        page,
        limit,
        total: Number(cntRs.rows[0]?.c || 0),
        asignaciones: rowsRs.rows,
      });
    }

    // 2. Notas pendientes por aprobar (admin)
    if (tipo === 'pendientes') {
      const docente_id = searchParams.get('docente_id');
      let sql = `
        SELECT np.id, np.id_usuario, u.nombre AS estudiante_nombre, u.idusuario AS estudiante_cedula,
               np.id_materia, m.nombre_materia, m.cod_materia, np.id_periodo, pa.nombre_periodo,
               np.id_docente, d.nombre AS docente_nombre,
               np.trayecto_0, np.trayecto_1, np.trayecto_2, np.trayecto_3, np.trayecto_4,
               np.estado, np.soporte, np.fecha_envio
        FROM \`notas_pendientes\` np
        LEFT JOIN \`users\` u ON np.id_usuario = u.id
        LEFT JOIN \`materias\` m ON np.id_materia = m.id_materia
        LEFT JOIN \`periodos_academicos\` pa ON np.id_periodo = pa.id_periodo
        LEFT JOIN \`users\` d ON np.id_docente = d.id
        WHERE COALESCE(np.estado, 'pendiente') IN ('pendiente', 'en revision')
      `;
      const args: any[] = [];
      if (docente_id) {
        sql += ' AND np.id_docente = ?';
        args.push(Number(docente_id));
      }
      sql += ' ORDER BY np.id DESC LIMIT 150;';
      const rs = await client.execute({ sql, args });
      const notas = rs.rows.map((r: any) => ({
        ...r,
        soporteUrl: r.soporte ? getR2PublicUrl('soportes', String(r.soporte).replace(/^soportes\//, '')) : null,
      }));
      return NextResponse.json({ ok: true, notas });
    }

    // 3. Historial de cambios de notas (auditoría)
    if (tipo === 'historial_cambios') {
      const rs = await client.execute(`
        SELECT h.*, u.nombre AS estudiante_nombre, u.idusuario AS estudiante_cedula,
               m.nombre_materia, m.cod_materia, adm.nombre AS admin_nombre, pa.nombre_periodo
        FROM historial_cambios_notas h
        LEFT JOIN users u ON h.id_usuario = u.id
        LEFT JOIN materias m ON h.id_materia = m.id_materia
        LEFT JOIN users adm ON h.id_admin = adm.id
        LEFT JOIN periodos_academicos pa ON h.id_periodo = pa.id_periodo
        ORDER BY h.id DESC LIMIT 100;
      `).catch(() => ({ rows: [] as any[] }));
      return NextResponse.json({ ok: true, cambios: rs.rows });
    }

    // 4. Secciones asignadas al docente conectado
    if (tipo === 'docente_secciones') {
      const docId = Number(searchParams.get('id_docente') || session.id);
      const idPer = Number(searchParams.get('id_periodo') || 0);
      const wheres = ['ds.id_usuario = ?'];
      const args: any[] = [docId];
      if (idPer > 0) { wheres.push('s.id_periodo = ?'); args.push(idPer); }

      const rs = await client.execute({
        sql: `
          SELECT ds.id_docente_seccion, ds.id_seccion, ds.id_materia,
                 s.codigo_seccion, s.turno, s.id_trayecto, s.id_periodo,
                 pa.nombre_periodo, pa.activo AS periodo_activo,
                 c.nombre_carrera, m.cod_materia, m.nombre_materia, m.creditos,
                 (SELECT COUNT(*) FROM estudiante_seccion es WHERE es.id_seccion = s.id_seccion AND (es.estatus = 'activo' OR es.estatus IS NULL)) AS total_estudiantes
          FROM docente_seccion ds
          INNER JOIN secciones s ON ds.id_seccion = s.id_seccion
          INNER JOIN materias m ON ds.id_materia = m.id_materia
          LEFT JOIN carreras c ON s.id_carrera = c.id_carrera
          LEFT JOIN periodos_academicos pa ON s.id_periodo = pa.id_periodo
          WHERE ${wheres.join(' AND ')}
          ORDER BY pa.activo DESC, pa.nombre_periodo DESC, s.codigo_seccion ASC;
        `,
        args,
      });
      return NextResponse.json({ ok: true, secciones: rs.rows });
    }

    // 5. Estudiantes + notas de una sección/materia específica (Docente o Acta Admin)
    if (tipo === 'docente_estudiantes' || tipo === 'acta') {
      const idSec = Number(searchParams.get('id_seccion') || 0);
      const idMat = Number(searchParams.get('id_materia') || 0);
      if (!idSec || !idMat) {
        return NextResponse.json({ ok: false, error: 'Sección y materia requeridas.' }, { status: 400 });
      }
      const secRes = await client.execute({
        sql: `
          SELECT s.*, c.nombre_carrera, pa.nombre_periodo
          FROM secciones s
          LEFT JOIN carreras c ON s.id_carrera = c.id_carrera
          LEFT JOIN periodos_academicos pa ON s.id_periodo = pa.id_periodo
          WHERE s.id_seccion = ? LIMIT 1;
        `,
        args: [idSec],
      });
      const matRes = await client.execute({
        sql: `SELECT id_materia, cod_materia, nombre_materia, creditos, trayecto FROM materias WHERE id_materia = ? LIMIT 1;`,
        args: [idMat],
      });
      const sec: any = secRes.rows[0];
      if (!sec) return NextResponse.json({ ok: false, error: 'Sección no encontrada.' }, { status: 404 });

      const estRes = await client.execute({
        sql: `
          SELECT u.id AS id_usuario, u.idusuario AS cedula, u.nombre, u.email,
                 np.trayecto_0 AS p_t0, np.trayecto_1 AS p_t1, np.trayecto_2 AS p_t2, np.trayecto_3 AS p_t3, np.trayecto_4 AS p_t4,
                 np.estado AS estado_pendiente,
                 nd.trayecto_0 AS d_t0, nd.trayecto_1 AS d_t1, nd.trayecto_2 AS d_t2, nd.trayecto_3 AS d_t3, nd.trayecto_4 AS d_t4,
                 nd.nota_final, nd.nota_texto, nd.tipo_examen
          FROM estudiante_seccion es
          INNER JOIN users u ON u.id = es.id_usuario
          LEFT JOIN notas_pendientes np ON np.id_usuario = u.id AND np.id_materia = ? AND np.id_periodo = ?
          LEFT JOIN notas_definitivas nd ON nd.id_usuario = u.id AND nd.id_materia = ? AND nd.id_periodo = ?
          WHERE es.id_seccion = ? AND (es.estatus = 'activo' OR es.estatus IS NULL)
          ORDER BY u.nombre ASC;
        `,
        args: [idMat, Number(sec.id_periodo), idMat, Number(sec.id_periodo), idSec],
      });

      return NextResponse.json({
        ok: true,
        seccion: sec,
        materia: matRes.rows[0] || null,
        estudiantes: estRes.rows,
      });
    }

    // 6. Historial académico completo del estudiante conectado (o consultado)
    if (tipo === 'estudiante_historial') {
      const targetId =
        session.roles.isAdmin || session.roles.isSuperUser
          ? Number(searchParams.get('id_usuario') || session.id)
          : session.id;

      const [estRes, ndRes, penRes] = await Promise.all([
        client.execute({
          sql: `SELECT u.id, u.idusuario, u.nombre, u.carrera, c.nombre_carrera, c.cod_pensum FROM users u LEFT JOIN carreras c ON u.carrera = c.id_carrera WHERE u.id = ? LIMIT 1;`,
          args: [targetId],
        }),
        client.execute({
          sql: `
            SELECT nd.id, nd.id_materia, nd.id_periodo, nd.nota_final, nd.nota_texto,
                   nd.trayecto_1, nd.trayecto_2, nd.trayecto_3, nd.tipo_evaluacion, nd.tipo_examen, nd.codigo_seccion,
                   m.cod_materia, m.nombre_materia, m.creditos, m.trayecto, m.nota_minima_aprobatoria,
                   pa.nombre_periodo
            FROM notas_definitivas nd
            LEFT JOIN materias m ON nd.id_materia = m.id_materia
            LEFT JOIN periodos_academicos pa ON nd.id_periodo = pa.id_periodo
            WHERE nd.id_usuario = ?
            ORDER BY pa.nombre_periodo DESC, m.trayecto ASC, m.nombre_materia ASC;
          `,
          args: [targetId],
        }),
        client.execute({
          sql: `
            SELECT m.id_materia, m.cod_materia, m.nombre_materia, m.creditos, m.trayecto, mm.semestre
            FROM users u
            INNER JOIN mallas ml ON ml.id_carrera = u.carrera
            INNER JOIN malla_materia mm ON mm.id_malla = ml.id_malla
            INNER JOIN materias m ON m.id_materia = mm.id_materia
            WHERE u.id = ?
            ORDER BY m.trayecto ASC, mm.semestre ASC, m.nombre_materia ASC;
          `,
          args: [targetId],
        }).catch(() => ({ rows: [] as any[] })),
      ]);

      return NextResponse.json({
        ok: true,
        estudiante: estRes.rows[0] || null,
        notas: ndRes.rows,
        pensum: penRes.rows,
      });
    }

    // 7. Panel de Vocero (solo compañeros de su sección activa)
    if (tipo === 'vocero_estudiantes' || tipo === 'vocero_notas') {
      const uChk = await client.execute({ sql: `SELECT vocero FROM users WHERE id = ? LIMIT 1;`, args: [session.id] });
      if (!uChk.rows[0] || Number(uChk.rows[0].vocero) !== 1) {
        return NextResponse.json({ ok: false, error: 'Tu usuario no posee privilegios de vocero activo.' }, { status: 403 });
      }
      const secRes = await client.execute({
        sql: `
          SELECT es.id_seccion, s.codigo_seccion, s.id_periodo, c.nombre_carrera
          FROM estudiante_seccion es
          INNER JOIN secciones s ON s.id_seccion = es.id_seccion
          LEFT JOIN carreras c ON c.id_carrera = s.id_carrera
          WHERE es.id_usuario = ? AND (es.estatus = 'activo' OR es.estatus IS NULL)
          ORDER BY es.id_seccion DESC LIMIT 1;
        `,
        args: [session.id],
      });
      const miSec: any = secRes.rows[0];
      if (!miSec) {
        return NextResponse.json({ ok: false, error: 'No estás inscrito en ninguna sección activa.' }, { status: 404 });
      }

      if (tipo === 'vocero_estudiantes') {
        const compRes = await client.execute({
          sql: `
            SELECT u.id, u.idusuario AS cedula, u.nombre, u.email, u.cel
            FROM estudiante_seccion es
            INNER JOIN users u ON u.id = es.id_usuario
            WHERE es.id_seccion = ? AND (es.estatus = 'activo' OR es.estatus IS NULL)
            ORDER BY u.nombre ASC;
          `,
          args: [Number(miSec.id_seccion)],
        });
        return NextResponse.json({ ok: true, seccion: miSec, companeros: compRes.rows });
      }

      const targetEstId = Number(searchParams.get('estudiante_id') || 0);
      const belongs = await client.execute({
        sql: `SELECT 1 FROM estudiante_seccion WHERE id_usuario = ? AND id_seccion = ? LIMIT 1;`,
        args: [targetEstId, Number(miSec.id_seccion)],
      });
      if (belongs.rows.length === 0) {
        return NextResponse.json({ ok: false, error: 'Solo puedes consultar notas de estudiantes de tu misma sección.' }, { status: 403 });
      }
      const notasComp = await client.execute({
        sql: `
          SELECT m.cod_materia, m.nombre_materia, pa.nombre_periodo, nd.nota_final, nd.nota_texto, nd.trayecto_1, nd.trayecto_2, nd.trayecto_3
          FROM notas_definitivas nd
          LEFT JOIN materias m ON m.id_materia = nd.id_materia
          LEFT JOIN periodos_academicos pa ON pa.id_periodo = nd.id_periodo
          WHERE nd.id_usuario = ?
          ORDER BY pa.nombre_periodo DESC, m.nombre_materia ASC;
        `,
        args: [targetEstId],
      });
      return NextResponse.json({ ok: true, notas: notasComp.rows });
    }

    // 8. Consulta general / notas definitivas / pasadas (CORREGIDO: m.cod_materia)
    const q = (searchParams.get('q') || '').trim();
    const idPeriodo = Number(searchParams.get('id_periodo') || 0);
    const idCarrera = Number(searchParams.get('id_carrera') || 0);

    const wheres: string[] = [];
    const args: any[] = [];
    if (idPeriodo > 0) { wheres.push('nd.id_periodo = ?'); args.push(idPeriodo); }
    if (idCarrera > 0) { wheres.push('u.carrera = ?'); args.push(idCarrera); }
    if (q) {
      wheres.push('(u.nombre LIKE ? OR u.idusuario LIKE ? OR m.nombre_materia LIKE ? OR m.cod_materia LIKE ?)');
      const like = `%${q}%`;
      args.push(like, like, like, like);
    }
    const whereSql = wheres.length ? `WHERE ${wheres.join(' AND ')}` : '';

    const rs = await client.execute({
      sql: `
        SELECT nd.id, nd.id_usuario, u.nombre AS estudiante_nombre, u.idusuario AS estudiante_cedula,
               m.id_materia, m.nombre_materia, m.cod_materia, pa.id_periodo, pa.nombre_periodo,
               d.nombre AS docente_nombre,
               nd.trayecto_0, nd.trayecto_1, nd.trayecto_2, nd.trayecto_3, nd.trayecto_4,
               nd.nota_final, nd.nota_texto, nd.tipo_examen, nd.codigo_seccion, nd.fecha_registro
        FROM \`notas_definitivas\` nd
        LEFT JOIN \`users\` u ON nd.id_usuario = u.id
        LEFT JOIN \`materias\` m ON nd.id_materia = m.id_materia
        LEFT JOIN \`periodos_academicos\` pa ON nd.id_periodo = pa.id_periodo
        LEFT JOIN \`users\` d ON nd.id_docente = d.id
        ${whereSql}
        ORDER BY nd.id DESC
        LIMIT 150;
      `,
      args,
    });

    return NextResponse.json({ ok: true, notas: rs.rows });
  } catch (error: any) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const { session, errorRes } = await requireSession();
  if (errorRes || !session) return errorRes!;

  try {
    await ensureSecondaryTables();
    const contentType = request.headers.get('content-type') || '';
    let body: Record<string, any> = {};
    let soporteFilename = '';

    if (contentType.includes('multipart/form-data')) {
      const fd = await request.formData();
      fd.forEach((val, key) => {
        if (typeof val === 'string') {
          if (key === 'items') {
            try { body.items = JSON.parse(val); } catch { body.items = []; }
          } else {
            body[key] = val;
          }
        }
      });
      const file = fd.get('soporte') as File | null;
      if (file && file.size > 0) {
        if (file.size > 5 * 1024 * 1024) {
          return NextResponse.json({ ok: false, error: 'El soporte no debe superar 5 MB.' }, { status: 400 });
        }
        const ext = (file.name.split('.').pop() || 'pdf').toLowerCase();
        const filename = `soporte_${session.id}_${Date.now()}.${ext}`;
        const buf = Buffer.from(await file.arrayBuffer());
        await uploadFileToR2({
          folder: 'soportes',
          filename,
          buffer: buf,
          contentType: file.type || 'application/octet-stream',
        });
        soporteFilename = `soportes/${filename}`;
      }
    } else {
      body = await request.json();
    }

    const action = String(body.action || '');
    const isAdmin = Boolean(session.roles.isAdmin || session.roles.isSuperUser);
    const isDocente = Boolean(session.roles.isDocente || isAdmin);

    // 1. Docente: guardar notas en notas_pendientes
    if (action === 'guardar_notas_docente') {
      if (!isDocente) return NextResponse.json({ ok: false, error: 'No autorizado' }, { status: 403 });
      const idMateria = Number(body.id_materia || 0);
      const idPeriodo = Number(body.id_periodo || 0);
      const items = Array.isArray(body.items) ? body.items : [];
      if (!idMateria || !idPeriodo || items.length === 0) {
        return NextResponse.json({ ok: false, error: 'Materia, período y lista de notas son obligatorios.' }, { status: 400 });
      }

      let guardadas = 0;
      for (const it of items) {
        const idEst = Number(it.id_usuario || 0);
        if (!idEst) continue;
        const t1 = it.t1 !== '' && it.t1 !== null && it.t1 !== undefined ? Number(it.t1) : null;
        const t2 = it.t2 !== '' && it.t2 !== null && it.t2 !== undefined ? Number(it.t2) : null;
        const t3 = it.t3 !== '' && it.t3 !== null && it.t3 !== undefined ? Number(it.t3) : null;
        if (t1 === null && t2 === null && t3 === null) continue;

        const ex = await client.execute({
          sql: `SELECT id FROM notas_pendientes WHERE id_usuario = ? AND id_materia = ? AND id_periodo = ? LIMIT 1;`,
          args: [idEst, idMateria, idPeriodo],
        });
        if (ex.rows[0]) {
          await client.execute({
            sql: `
              UPDATE notas_pendientes
              SET trayecto_1 = COALESCE(?, trayecto_1),
                  trayecto_2 = COALESCE(?, trayecto_2),
                  trayecto_3 = COALESCE(?, trayecto_3),
                  id_docente = ?, estado = 'pendiente',
                  soporte = COALESCE(NULLIF(?, ''), soporte),
                  fecha_envio = datetime('now')
              WHERE id = ?;
            `,
            args: [t1, t2, t3, session.id, soporteFilename, Number(ex.rows[0].id)],
          });
        } else {
          await client.execute({
            sql: `
              INSERT INTO notas_pendientes
              (id_usuario, id_materia, id_periodo, id_docente, trayecto_1, trayecto_2, trayecto_3, estado, soporte, fecha_envio)
              VALUES (?, ?, ?, ?, ?, ?, ?, 'pendiente', ?, datetime('now'));
            `,
            args: [idEst, idMateria, idPeriodo, session.id, t1, t2, t3, soporteFilename || null],
          });
        }
        guardadas++;
      }

      return NextResponse.json({
        ok: true,
        guardadas,
        message: `${guardadas} calificación(es) guardada(s) y enviada(s) para aprobación de Control de Estudios.`,
      });
    }

    if (!isAdmin) {
      return NextResponse.json({ ok: false, error: 'Se requieren permisos de administrador.' }, { status: 403 });
    }

    // 2. Aprobar nota pendiente -> notas_definitivas
    if (action === 'aprobar_pendiente') {
      const nota_id = Number(body.nota_id || 0);
      const r = await client.execute({ sql: `SELECT * FROM \`notas_pendientes\` WHERE id = ?;`, args: [nota_id] });
      if (r.rows.length === 0) {
        return NextResponse.json({ ok: false, error: 'Nota no encontrada' }, { status: 404 });
      }
      const n: any = r.rows[0];
      const vals = [n.trayecto_1, n.trayecto_2, n.trayecto_3].filter((v) => v !== null && v !== undefined && Number(v) > 0).map(Number);
      const prom = vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : Number(n.trayecto_0 || 0);

      await client.execute({
        sql: `
          INSERT INTO \`notas_definitivas\`
          (id_usuario, id_materia, id_periodo, id_docente, trayecto_0, trayecto_1, trayecto_2, trayecto_3, trayecto_4,
           nota_final, nota_texto, soporte, fecha_registro, id_admin_aprobador)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), ?);
        `,
        args: [
          n.id_usuario, n.id_materia, n.id_periodo, n.id_docente,
          n.trayecto_0, n.trayecto_1, n.trayecto_2, n.trayecto_3, n.trayecto_4,
          prom, String(prom), n.soporte, session.id,
        ],
      });

      await client.execute({ sql: `UPDATE \`notas_pendientes\` SET estado = 'aprobada' WHERE id = ?;`, args: [nota_id] });
      await registrarAuditoria({
        usuario_id: session.id,
        accion: 'APPROVE',
        tabla_afectada: 'notas_definitivas',
        registro_id: nota_id,
        modulo_sistema: 'Notas',
        descripcion: `Nota pendiente #${nota_id} aprobada (Nota final: ${prom})`,
      });
      return NextResponse.json({ ok: true, message: 'Nota aprobada y registrada en definitivas.' });
    }

    // 3. Rechazar nota pendiente + notificación por mensajería
    if (action === 'rechazar_pendiente') {
      const nota_id = Number(body.nota_id || 0);
      const motivo = String(body.motivo || 'Revisar acta/soporte y volver a enviar.');
      const r = await client.execute({ sql: `SELECT id_docente, id_materia FROM notas_pendientes WHERE id = ?;`, args: [nota_id] });
      await client.execute({ sql: `UPDATE \`notas_pendientes\` SET estado = 'rechazada' WHERE id = ?;`, args: [nota_id] });
      if (r.rows[0] && Number(r.rows[0].id_docente) > 0) {
        await client.execute({
          sql: `INSERT INTO mensajeria (id_usuario_remitente, id_usuario_destinatario, titulo, mensaje, fecha_envio, leido) VALUES (?, ?, ?, ?, datetime('now'), 0);`,
          args: [session.id, Number(r.rows[0].id_docente), '❌ Calificación Rechazada por Control de Estudios', motivo],
        }).catch(() => {});
      }
      return NextResponse.json({ ok: true, message: 'Nota rechazada y notificación enviada al docente.' });
    }

    // 4. Corrección de nota definitiva (con auditoría en historial_cambios_notas)
    if (action === 'corregir_definitiva') {
      const id_nota = Number(body.id_nota || 0);
      const prevRes = await client.execute({ sql: `SELECT * FROM notas_definitivas WHERE id = ? LIMIT 1;`, args: [id_nota] });
      const prev: any = prevRes.rows[0];
      if (!prev) return NextResponse.json({ ok: false, error: 'Nota definitiva no encontrada.' }, { status: 404 });

      const t1 = body.trayecto_1 !== undefined ? Number(body.trayecto_1) : prev.trayecto_1;
      const t2 = body.trayecto_2 !== undefined ? Number(body.trayecto_2) : prev.trayecto_2;
      const t3 = body.trayecto_3 !== undefined ? Number(body.trayecto_3) : prev.trayecto_3;
      const nf = body.nota_final !== undefined && body.nota_final !== '' ? Number(body.nota_final) : prev.nota_final;
      const nt = body.nota_texto !== undefined && body.nota_texto !== '' ? String(body.nota_texto) : String(nf ?? '');
      const justificacion = String(body.justificacion || 'Corrección administrativa');

      await client.execute({
        sql: `
          UPDATE \`notas_definitivas\`
          SET trayecto_1 = ?, trayecto_2 = ?, trayecto_3 = ?, nota_final = ?, nota_texto = ?
          WHERE id = ?;
        `,
        args: [t1, t2, t3, nf, nt, id_nota],
      });

      await client.execute({
        sql: `
          INSERT INTO historial_cambios_notas
          (id_nota, nota_anterior, nota_nueva, justificacion, id_admin, id_usuario, id_materia, id_periodo,
           trimestre_1_anterior, trimestre_2_anterior, trimestre_3_anterior,
           trimestre_1_nuevo, trimestre_2_nuevo, trimestre_3_nuevo)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);
        `,
        args: [
          id_nota, prev.nota_final, nf, justificacion, session.id, prev.id_usuario, prev.id_materia, prev.id_periodo,
          prev.trayecto_1, prev.trayecto_2, prev.trayecto_3, t1, t2, t3,
        ],
      }).catch(() => {});

      await registrarAuditoria({
        usuario_id: session.id,
        accion: 'UPDATE',
        tabla_afectada: 'notas_definitivas',
        registro_id: id_nota,
        valores_antiguos: { nota_final: prev.nota_final, nota_texto: prev.nota_texto },
        valores_nuevos: { nota_final: nf, nota_texto: nt, justificacion },
        modulo_sistema: 'Corrección de Notas',
        descripcion: `Nota #${id_nota} corregida: ${prev.nota_final} -> ${nf} (${justificacion})`,
      });

      return NextResponse.json({ ok: true, message: 'Nota definitiva corregida y auditada.' });
    }

    // 5. Eliminar nota definitiva
    if (action === 'eliminar_definitiva') {
      const id_nota = Number(body.id_nota || 0);
      await client.execute({ sql: `DELETE FROM notas_definitivas WHERE id = ?;`, args: [id_nota] });
      await registrarAuditoria({
        usuario_id: session.id,
        accion: 'DELETE',
        tabla_afectada: 'notas_definitivas',
        registro_id: id_nota,
        modulo_sistema: 'Notas',
        descripcion: `Nota definitiva #${id_nota} eliminada`,
      });
      return NextResponse.json({ ok: true, message: 'Nota definitiva eliminada.' });
    }

    return NextResponse.json({ ok: false, error: 'Acción no reconocida' }, { status: 400 });
  } catch (error: any) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }
}
