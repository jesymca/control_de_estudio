import { NextRequest, NextResponse } from 'next/server';
import { client } from '@/db';
import { getSession } from '@/lib/auth';

async function requireAdminSession() {
  const session = await getSession();
  if (!session || (!session.roles?.isAdmin && !session.roles?.isSuperUser)) {
    return null;
  }
  return session;
}

async function depurarEstudiantesInactivos(ultimosNPeriodos = 1, soloSimular = true) {
  const n = Math.max(1, Math.min(6, Number(ultimosNPeriodos) || 1));
  const actRes = await client.execute(`SELECT id_periodo FROM periodos_academicos WHERE activo = 1 ORDER BY id_periodo DESC LIMIT 1`);
  const idActivoRef = actRes.rows[0] ? Number(actRes.rows[0].id_periodo) : 0;
  const whereRef = idActivoRef > 0 ? `WHERE id_periodo <= ${idActivoRef}` : '';

  const perRes = await client.execute(`
    SELECT id_periodo, nombre_periodo, activo
    FROM periodos_academicos
    ${whereRef}
    ORDER BY activo DESC, id_periodo DESC
    LIMIT ${n}
  `);
  const periodos = perRes.rows.map((r: any) => ({
    id_periodo: Number(r.id_periodo),
    nombre_periodo: String(r.nombre_periodo || ''),
    activo: Number(r.activo) === 1,
  }));
  if (!periodos.length) {
    return { ok: false, periodos: [], activos_totales: 0, con_actividad: 0, sin_actividad: 0, desactivados: 0 };
  }

  const inPer = periodos.map((p) => p.id_periodo).join(',');
  const whereSoloEst = `
    u.estudiante = 1
    AND COALESCE(u.admin, 0) = 0
    AND COALESCE(u.super_user, 0) = 0
    AND COALESCE(u.docente, 0) = 0
    AND COALESCE(u.gestion_director_carrera, 0) = 0
    AND u.status = 1
  `;
  const condAct = `
    EXISTS (SELECT 1 FROM estudiante_seccion es INNER JOIN secciones s ON s.id_seccion = es.id_seccion WHERE es.id_usuario = u.id AND s.id_periodo IN (${inPer}))
    OR EXISTS (SELECT 1 FROM estudiante_materias em WHERE em.id_usuario = u.id AND em.id_periodo IN (${inPer}))
    OR EXISTS (SELECT 1 FROM notas_definitivas nd WHERE nd.id_usuario = u.id AND nd.id_periodo IN (${inPer}))
  `;

  const [totRes, sinRes] = await Promise.all([
    client.execute(`SELECT COUNT(*) AS c FROM users u WHERE ${whereSoloEst}`),
    client.execute(`SELECT COUNT(*) AS c FROM users u WHERE ${whereSoloEst} AND NOT (${condAct})`),
  ]);

  const activos_totales = Number(totRes.rows[0]?.c || 0);
  const sin_actividad = Number(sinRes.rows[0]?.c || 0);
  let desactivados = 0;

  if (!soloSimular && sin_actividad > 0) {
    const upd = await client.execute(`UPDATE users SET status = 0 WHERE id IN (SELECT u.id FROM users u WHERE ${whereSoloEst} AND NOT (${condAct}))`);
    desactivados = Number(upd.rowsAffected || 0);
  }

  return {
    ok: true,
    periodos,
    activos_totales,
    con_actividad: Math.max(0, activos_totales - sin_actividad),
    sin_actividad,
    desactivados,
  };
}

export async function GET(req: NextRequest) {
  const session = await requireAdminSession();
  if (!session) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const cedula = (searchParams.get('cedula') || '').trim();
  const ultimosPeriodos = Math.max(1, Math.min(6, Number(searchParams.get('ultimos_periodos') || 1)));

  try {
    const [seccionesRes, periodosRes, carrerasRes, previewDepuracion] = await Promise.all([
      client.execute(`
        SELECT s.id_seccion, s.codigo_seccion, c.nombre_carrera, p.nombre_periodo,
               (SELECT COUNT(*) FROM estudiante_seccion es WHERE es.id_seccion = s.id_seccion) AS total_est
        FROM secciones s
        LEFT JOIN carreras c ON s.id_carrera = c.id_carrera
        LEFT JOIN periodos_academicos p ON s.id_periodo = p.id_periodo
        ORDER BY p.nombre_periodo DESC, s.codigo_seccion ASC
        LIMIT 300
      `),
      client.execute(`SELECT id_periodo, nombre_periodo, activo FROM periodos_academicos ORDER BY nombre_periodo DESC LIMIT 100`),
      client.execute(`SELECT id_carrera, nombre_carrera, cod_pensum FROM carreras WHERE id_carrera > 0 AND activa = 1 ORDER BY nombre_carrera ASC`),
      depurarEstudiantesInactivos(ultimosPeriodos, true),
    ]);

    let estudiante = null;
    if (cedula) {
      const digits = cedula.replace(/[^0-9]/g, '');
      if (digits) {
        const estRes = await client.execute({
          sql: `
            SELECT u.id, u.idusuario, u.username, u.nombre, u.carrera, u.status, u.genero, u.fecha_nac, u.turno,
                   c.nombre_carrera, c.letra_carrera
            FROM users u
            LEFT JOIN carreras c ON (u.carrera = c.id_carrera OR u.carrera = c.cod_carrera)
            WHERE u.estudiante = 1
              AND (u.idusuario = ? OR u.username = ? OR u.username = ? OR u.idusuario = ?)
            LIMIT 1
          `,
          args: [cedula, `V-${digits}`, `E-${digits}`, digits],
        });
        estudiante = estRes.rows[0] || null;
      }
    }

    return NextResponse.json({
      estudiante,
      secciones: seccionesRes.rows,
      periodos: periodosRes.rows,
      carreras: carrerasRes.rows,
      previewDepuracion,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Error interno';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const session = await requireAdminSession();
  if (!session) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }

  try {
    const body = await req.json();
    const accion = String(body.accion || '');

    if (accion === 'copiar_seccion') {
      const idSeccionOrigen = Number(body.id_seccion_origen || 0);
      const idPeriodoDestino = Number(body.id_periodo_destino || 0);
      const nuevoCodigo = String(body.nuevo_codigo || '').trim();

      if (!idSeccionOrigen || !idPeriodoDestino) {
        return NextResponse.json({ error: 'Debe seleccionar sección origen y período destino' }, { status: 400 });
      }

      const origRes = await client.execute({
        sql: `SELECT * FROM secciones WHERE id_seccion = ? LIMIT 1`,
        args: [idSeccionOrigen],
      });
      const secOrig = origRes.rows[0];
      if (!secOrig) {
        return NextResponse.json({ error: 'Sección origen no encontrada' }, { status: 404 });
      }

      const codDestino = nuevoCodigo || String(secOrig.codigo_seccion);
      const idCarrera = Number(secOrig.id_carrera);
      const idTrayecto = Number(secOrig.id_trayecto);
      const capMax = Number(secOrig.capacidad_maxima || 35);

      const chkDest = await client.execute({
        sql: `SELECT id_seccion FROM secciones WHERE codigo_seccion = ? AND id_carrera = ? AND id_periodo = ? LIMIT 1`,
        args: [codDestino, idCarrera, idPeriodoDestino],
      });

      let idSeccionDestino = chkDest.rows[0] ? Number(chkDest.rows[0].id_seccion) : 0;
      if (!idSeccionDestino) {
        const insDest = await client.execute({
          sql: `INSERT INTO secciones (codigo_seccion, id_carrera, id_trayecto, id_periodo, capacidad_maxima, estatus, status) VALUES (?, ?, ?, ?, ?, 'activa', 'Aprobada')`,
          args: [codDestino, idCarrera, idTrayecto, idPeriodoDestino, capMax],
        });
        idSeccionDestino = Number(insDest.lastInsertRowid || 0);
      }

      const hoy = new Date().toISOString().slice(0, 10);
      const copyRes = await client.execute({
        sql: `
          INSERT OR IGNORE INTO estudiante_seccion (id_usuario, id_seccion, fecha_inscripcion, estatus)
          SELECT id_usuario, ?, ?, 'activo'
          FROM estudiante_seccion
          WHERE id_seccion = ? AND (estatus = 'activo' OR estatus IS NULL)
        `,
        args: [idSeccionDestino, hoy, idSeccionOrigen],
      });

      const reactRes = await client.execute({
        sql: `UPDATE users SET status = 1 WHERE id IN (SELECT id_usuario FROM estudiante_seccion WHERE id_seccion = ?) AND estudiante = 1 AND status = 0`,
        args: [idSeccionDestino],
      });

      return NextResponse.json({
        ok: true,
        message: `Sección ${codDestino} lista en el período destino. Estudiantes copiados: ${copyRes.rowsAffected}${reactRes.rowsAffected > 0 ? ` (reactivados automáticamente: ${reactRes.rowsAffected})` : ''}.`,
        copiados: copyRes.rowsAffected,
        reactivados: reactRes.rowsAffected,
      });
    }

    if (accion === 'depurar_inactivos') {
      const nPer = Math.max(1, Math.min(6, Number(body.ultimos_periodos || 1)));
      const resDep = await depurarEstudiantesInactivos(nPer, false);
      const listaP = resDep.periodos.map((p) => p.nombre_periodo).join(', ');
      return NextResponse.json({
        ok: true,
        message: `Depuración completada (${listaP}). Desactivados: ${resDep.desactivados}. Permanecen activos: ${resDep.con_actividad}.`,
        ...resDep,
      });
    }

    if (accion === 'cambiar_carrera') {
      const idEstudiante = Number(body.id_estudiante || 0);
      const nuevaCarrera = Number(body.nueva_carrera || 0);
      if (!idEstudiante || !nuevaCarrera) {
        return NextResponse.json({ error: 'Datos incompletos' }, { status: 400 });
      }

      const estRes = await client.execute({
        sql: `
          SELECT u.id, u.idusuario, u.nombre, u.genero, u.fecha_nac, u.turno, c.letra_carrera AS letra_ant
          FROM users u
          LEFT JOIN carreras c ON u.carrera = c.id_carrera
          WHERE u.id = ? LIMIT 1
        `,
        args: [idEstudiante],
      });
      const est = estRes.rows[0];
      const carRes = await client.execute({
        sql: `SELECT id_carrera, nombre_carrera, letra_carrera FROM carreras WHERE id_carrera = ? LIMIT 1`,
        args: [nuevaCarrera],
      });
      const newCar = carRes.rows[0];
      if (!est || !newCar) {
        return NextResponse.json({ error: 'Estudiante o carrera no encontrados' }, { status: 404 });
      }

      await client.execute({
        sql: `UPDATE users SET carrera = ? WHERE id = ?`,
        args: [nuevaCarrera, idEstudiante],
      });

      const cedDig = String(est.idusuario || '').replace(/[^0-9]/g, '');
      const sexo = String(est.genero || '').toLowerCase().startsWith('fem') ? '2' : '1';
      const now = new Date();
      await client.execute({
        sql: `
          INSERT INTO pnf_cambio_carrera (cedula, nombre, sexo, fechanac, edad, tipingreso, ingreso, turno, fecha, hora, carrera_anterior, carrera_destino, usuario)
          VALUES (?, ?, ?, ?, 0, '', '', ?, ?, ?, ?, ?, ?)
        `,
        args: [
          cedDig,
          String(est.nombre || ''),
          sexo,
          String(est.fecha_nac || ''),
          String(est.turno || 'Diurno'),
          now.toISOString().slice(0, 10),
          now.toTimeString().slice(0, 8),
          String(est.letra_ant || ''),
          String(newCar.letra_carrera || ''),
          session.username,
        ],
      }).catch(() => {});

      return NextResponse.json({
        ok: true,
        message: `Carrera actualizada a ${String(newCar.nombre_carrera)}.`,
      });
    }

    if (accion === 'agregar_segunda_carrera') {
      const idEstudiante = Number(body.id_estudiante || 0);
      const segundaCarrera = Number(body.segunda_carrera || 0);
      const hacerPrincipal = body.hacer_principal ? 1 : 0;
      const obs = String(body.observaciones || 'Segunda carrera / Simultánea');
      if (!idEstudiante || !segundaCarrera) {
        return NextResponse.json({ error: 'Datos incompletos' }, { status: 400 });
      }
      if (hacerPrincipal) {
        await client.execute({ sql: `UPDATE estudiante_carreras SET es_principal = 0 WHERE id_usuario = ?`, args: [idEstudiante] });
        await client.execute({ sql: `UPDATE users SET carrera = ?, status = 1 WHERE id = ?`, args: [segundaCarrera, idEstudiante] });
      }
      const hoy = new Date().toISOString().slice(0, 10);
      await client.execute({
        sql: `INSERT INTO estudiante_carreras (id_usuario, id_carrera, estado, es_principal, fecha_ingreso, observaciones)
              VALUES (?, ?, 'cursando', ?, ?, ?)
              ON CONFLICT(id_usuario, id_carrera) DO UPDATE SET estado='cursando', es_principal=MAX(es_principal, excluded.es_principal), observaciones=excluded.observaciones`,
        args: [idEstudiante, segundaCarrera, hacerPrincipal, hoy, obs],
      });
      return NextResponse.json({ ok: true, message: 'Segunda carrera registrada preservando el historial anterior.' });
    }

    if (accion === 'registrar_equivalencia') {
      const idEstudiante = Number(body.id_estudiante || 0);
      const idMateria = Number(body.id_materia || 0);
      const idPeriodo = Number(body.id_periodo || 0);
      const nota = Math.max(12, Math.min(20, Number(body.nota_equivalencia || 16)));
      if (!idEstudiante || !idMateria || !idPeriodo) {
        return NextResponse.json({ error: 'Datos de equivalencia incompletos' }, { status: 400 });
      }
      const mRes = await client.execute({
        sql: `SELECT c.letra_carrera FROM materias m LEFT JOIN carreras c ON m.pensum_origen = c.cod_pensum WHERE m.id_materia = ? LIMIT 1`,
        args: [idMateria],
      });
      const carLetra = String(mRes.rows[0]?.letra_carrera || '');
      const notaTxt = String(Math.round(nota));
      const nowIso = new Date().toISOString().slice(0, 19).replace('T', ' ');
      await client.execute({
        sql: `INSERT INTO notas_definitivas (id_usuario, id_materia, id_periodo, id_docente, trayecto_0, trayecto_1, trayecto_2, trayecto_3, trayecto_4, nota_final, nota_texto, tipo_evaluacion, tipo_examen, acumulador, codigo_seccion, carrera_letra, origen, fecha_registro, id_admin_aprobador)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'equivalencia', 'E', ?, 'EQ', ?, 'sistema', ?, ?)`,
        args: [idEstudiante, idMateria, idPeriodo, session.id, nota, nota, nota, nota, nota, nota, notaTxt, nota, carLetra, nowIso, session.id],
      });
      return NextResponse.json({ ok: true, message: `Equivalencia acreditada con nota ${notaTxt}.` });
    }

    if (accion === 'toggle_status') {
      const idEstudiante = Number(body.id_estudiante || 0);
      const nuevoStatus = Number(body.nuevo_status) === 1 ? 1 : 0;
      if (!idEstudiante) {
        return NextResponse.json({ error: 'ID de estudiante requerido' }, { status: 400 });
      }
      await client.execute({
        sql: `UPDATE users SET status = ? WHERE id = ? AND estudiante = 1`,
        args: [nuevoStatus, idEstudiante],
      });
      return NextResponse.json({
        ok: true,
        message: nuevoStatus ? 'Estudiante ACTIVADO correctamente.' : 'Estudiante DESACTIVADO correctamente.',
      });
    }

    return NextResponse.json({ error: 'Acción no válida' }, { status: 400 });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Error interno';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
