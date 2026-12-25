import { NextResponse } from 'next/server';
import { client } from '@/db';
import { hashPassword } from '@/lib/auth';
import {
  ensureSecondaryTables,
  normalizeCedula,
  PERMISOS_COLS,
  reactivarEstudiantes,
  registrarAuditoria,
  requireSession,
} from '@/lib/turso-helpers';

export async function GET(request: Request) {
  const { session, errorRes } = await requireSession();
  if (errorRes || !session) return errorRes!;

  try {
    await ensureSecondaryTables();
    const { searchParams } = new URL(request.url);
    const tipo = searchParams.get('tipo') || '';

    // Estudiantes inscritos en una sección (ver_seccion.php)
    if (tipo === 'seccion_estudiantes') {
      const idSeccion = Number(searchParams.get('id_seccion') || 0);
      if (!idSeccion) return NextResponse.json({ ok: false, error: 'id_seccion requerido' }, { status: 400 });
      const rs = await client.execute({
        sql: `
          SELECT es.id_usuario, es.id_seccion, es.fecha_inscripcion, es.estatus,
                 u.idusuario AS cedula, u.nombre, u.email, u.cel, u.status
          FROM estudiante_seccion es
          INNER JOIN users u ON u.id = es.id_usuario
          WHERE es.id_seccion = ?
          ORDER BY u.nombre ASC;
        `,
        args: [idSeccion],
      });
      return NextResponse.json({ ok: true, estudiantes: rs.rows });
    }

    // Inscripción de materias: info estudiante + inscritas + disponibles
    if (tipo === 'inscripcion_estudiante') {
      const cedula = (searchParams.get('cedula') || '').trim();
      if (!cedula) return NextResponse.json({ ok: false, error: 'Cédula requerida' }, { status: 400 });
      const norm = normalizeCedula(cedula);
      const ph = norm.variants.map(() => '?').join(',');
      const estRs = await client.execute({
        sql: `
          SELECT u.id, u.idusuario, u.nombre, u.carrera, u.status, c.nombre_carrera
          FROM users u LEFT JOIN carreras c ON u.carrera = c.id_carrera
          WHERE u.estudiante = 1 AND (u.idusuario IN (${ph}) OR u.username IN (${ph}))
          LIMIT 1;
        `,
        args: [...norm.variants, ...norm.variants],
      });
      const est: any = estRs.rows[0];
      if (!est) return NextResponse.json({ ok: false, error: 'Estudiante no encontrado.' }, { status: 404 });

      const [insRs, secRs, matRs, perRs] = await Promise.all([
        client.execute({
          sql: `
            SELECT em.*, m.cod_materia, m.nombre_materia, m.creditos, m.trayecto,
                   s.codigo_seccion, pa.nombre_periodo
            FROM estudiante_materias em
            INNER JOIN materias m ON m.id_materia = em.id_materia
            LEFT JOIN secciones s ON s.id_seccion = em.id_seccion
            LEFT JOIN periodos_academicos pa ON pa.id_periodo = em.id_periodo
            WHERE em.id_usuario = ?
            ORDER BY em.id_inscripcion DESC;
          `,
          args: [Number(est.id)],
        }),
        client.execute({
          sql: `
            SELECT es.id_seccion, s.codigo_seccion, s.id_trayecto, pa.nombre_periodo, es.estatus
            FROM estudiante_seccion es
            INNER JOIN secciones s ON s.id_seccion = es.id_seccion
            LEFT JOIN periodos_academicos pa ON pa.id_periodo = s.id_periodo
            WHERE es.id_usuario = ?
            ORDER BY es.id_seccion DESC;
          `,
          args: [Number(est.id)],
        }),
        client.execute({
          sql: `
            SELECT m.id_materia, m.cod_materia, m.nombre_materia, m.creditos, m.trayecto
            FROM materias m
            WHERE m.activa = 1
            ORDER BY m.trayecto ASC, m.nombre_materia ASC LIMIT 300;
          `,
          args: [],
        }),
        client.execute(`SELECT id_periodo, nombre_periodo FROM periodos_academicos WHERE activo = 1 ORDER BY id_periodo DESC LIMIT 1;`),
      ]);

      return NextResponse.json({
        ok: true,
        estudiante: est,
        inscritas: insRs.rows,
        secciones: secRs.rows,
        materias: matRs.rows,
        periodoActivo: perRs.rows[0] || null,
      });
    }

    return NextResponse.json({ ok: false, error: 'Tipo de consulta académica no soportado' }, { status: 400 });
  } catch (error: any) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const { session, errorRes } = await requireSession();
  if (errorRes || !session) return errorRes!;

  try {
    await ensureSecondaryTables();
    const body = await request.json();
    const { action } = body;
    const isAdmin = Boolean(session.roles.isAdmin || session.roles.isSuperUser);
    const isDirector = Boolean(session.roles.isDirector || isAdmin);
    const isEstudiante = Boolean(session.roles.isEstudiante || isAdmin);

    // =====================================================
    // ACCIONES DE ESTUDIANTE
    // =====================================================
    if (action === 'solicitar_evaluacion') {
      if (!isEstudiante) return NextResponse.json({ ok: false, error: 'No autorizado' }, { status: 403 });
      const tipo = String(body.tipo_solicitud || '').trim();
      const ids = Array.isArray(body.id_materias) ? body.id_materias.map(Number) : [];
      const motivo = String(body.motivo || '').trim();
      if (!tipo || ids.length === 0) {
        return NextResponse.json({ ok: false, error: 'Debe seleccionar modalidad y al menos una asignatura.' }, { status: 400 });
      }
      const perRs = await client.execute(`SELECT id_periodo FROM periodos_academicos WHERE activo = 1 ORDER BY id_periodo DESC LIMIT 1;`);
      const idPer = perRs.rows[0] ? Number(perRs.rows[0].id_periodo) : 1;
      const uRs = await client.execute({ sql: `SELECT carrera FROM users WHERE id = ? LIMIT 1;`, args: [session.id] });
      const idCar = Number(uRs.rows[0]?.carrera || session.carrera || 1);

      await client.execute({
        sql: `
          INSERT INTO solicitudes_academicas (estudiante_id, tipo_solicitud, id_periodo, id_carrera, motivo, materias_data, status, fecha_solicitud)
          VALUES (?, ?, ?, ?, ?, ?, 'pendiente', datetime('now'));
        `,
        args: [session.id, tipo, idPer, idCar, motivo, JSON.stringify(ids)],
      });
      return NextResponse.json({ ok: true, message: 'Solicitud de evaluación especial enviada correctamente.' });
    }

    if (action === 'solicitar_constancia') {
      if (!isEstudiante) return NextResponse.json({ ok: false, error: 'No autorizado' }, { status: 403 });
      const tipo = String(body.tipo_solicitud || 'constancia_estudios');
      const motivo = String(body.motivo || 'Solicitud de trámite estudiantil');
      const perRs = await client.execute(`SELECT id_periodo FROM periodos_academicos WHERE activo = 1 ORDER BY id_periodo DESC LIMIT 1;`);
      const idPer = perRs.rows[0] ? Number(perRs.rows[0].id_periodo) : 1;
      const uRs = await client.execute({ sql: `SELECT carrera FROM users WHERE id = ? LIMIT 1;`, args: [session.id] });
      const idCar = Number(uRs.rows[0]?.carrera || session.carrera || 1);

      await client.execute({
        sql: `
          INSERT INTO solicitudes_academicas (estudiante_id, tipo_solicitud, id_periodo, id_carrera, motivo, status, fecha_solicitud)
          VALUES (?, ?, ?, ?, ?, 'pendiente', datetime('now'));
        `,
        args: [session.id, tipo, idPer, idCar, motivo],
      });
      return NextResponse.json({ ok: true, message: 'Solicitud de constancia registrada.' });
    }

    if (action === 'solicitar_prosecucion') {
      if (!isEstudiante) return NextResponse.json({ ok: false, error: 'No autorizado' }, { status: 403 });
      const uRs = await client.execute({
        sql: `SELECT idusuario, carrera, cel, email, direccion, turno, sede FROM users WHERE id = ? LIMIT 1;`,
        args: [session.id],
      });
      const u: any = uRs.rows[0];
      if (!u) return NextResponse.json({ ok: false, error: 'Estudiante no encontrado.' }, { status: 404 });

      await client.execute({
        sql: `
          INSERT INTO prosecuciones (
            id_usuario, idusuario, carrera_origen, carrera_destino, titulo_obtenido, titulo_solicitado,
            turno, sede, telefono_contacto, email_contacto, direccion_actual, observaciones, estatus, fecha_solicitud
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pendiente', datetime('now'));
        `,
        args: [
          session.id,
          String(u.idusuario || ''),
          Number(u.carrera || 1),
          Number(body.carrera_destino || u.carrera || 1),
          String(body.titulo_obtenido || 'TSU'),
          String(body.titulo_solicitado || 'Ingeniería / Licenciatura'),
          String(body.turno || u.turno || 'Diurno'),
          String(body.sede || u.sede || 'Puerto Cabello'),
          String(body.telefono_contacto || u.cel || ''),
          String(body.email_contacto || u.email || ''),
          String(body.direccion_actual || u.direccion || ''),
          String(body.observaciones || ''),
        ],
      });
      return NextResponse.json({ ok: true, message: 'Solicitud de prosecución académica registrada.' });
    }

    // =====================================================
    // ACCIONES DE DIRECTOR DE CARRERA (+ ADMIN)
    // =====================================================
    if (action === 'crear_seccion_director') {
      if (!isDirector) return NextResponse.json({ ok: false, error: 'No autorizado' }, { status: 403 });
      const ins = await client.execute({
        sql: `
          INSERT INTO secciones (codigo_seccion, id_carrera, turno, id_trayecto, id_periodo, capacidad_maxima, estatus, status, created_by)
          VALUES (?, ?, ?, ?, ?, ?, 'activa', ?, ?);
        `,
        args: [
          String(body.codigo_seccion || ''),
          Number(body.id_carrera || session.carrera_di || 1),
          String(body.turno || 'Diurno'),
          Number(body.id_trayecto || 1),
          Number(body.id_periodo || 1),
          Number(body.capacidad_maxima || 35),
          isAdmin ? 'Aprobada' : 'Pendiente',
          session.id,
        ],
      });
      return NextResponse.json({
        ok: true,
        id: Number(ins.lastInsertRowid || 0),
        message: isAdmin ? 'Sección creada y aprobada.' : 'Sección creada (pendiente por aprobación de Control de Estudios).',
      });
    }

    if (action === 'asignar_curso_docente') {
      if (!isDirector) return NextResponse.json({ ok: false, error: 'No autorizado' }, { status: 403 });
      const idUsuario = Number(body.id_usuario || 0);
      const idMateria = Number(body.id_materia || 0);
      if (!idUsuario || !idMateria) return NextResponse.json({ ok: false, error: 'Docente y materia requeridos.' }, { status: 400 });
      await client.execute({
        sql: `INSERT INTO docente_materia (id_usuario, id_materia, fecha_asignacion) VALUES (?, ?, datetime('now'));`,
        args: [idUsuario, idMateria],
      });
      return NextResponse.json({ ok: true, message: 'Asignatura asignada al docente.' });
    }

    if (action === 'eliminar_curso_docente') {
      if (!isDirector) return NextResponse.json({ ok: false, error: 'No autorizado' }, { status: 403 });
      await client.execute({ sql: `DELETE FROM docente_materia WHERE id = ?;`, args: [Number(body.id)] });
      return NextResponse.json({ ok: true, message: 'Asignación docente-materia removida.' });
    }

    if (action === 'asignar_docente_seccion') {
      if (!isDirector) return NextResponse.json({ ok: false, error: 'No autorizado' }, { status: 403 });
      const idUsuario = Number(body.id_usuario || body.id_docente || 0);
      const idSeccion = Number(body.id_seccion || 0);
      const idMateria = Number(body.id_materia || 0);
      if (!idUsuario || !idSeccion || !idMateria) {
        return NextResponse.json({ ok: false, error: 'Docente, sección y materia son obligatorios.' }, { status: 400 });
      }
      await client.execute({
        sql: `INSERT INTO docente_seccion (id_usuario, id_seccion, id_materia, fecha_asignacion, estatus) VALUES (?, ?, ?, datetime('now'), 1);`,
        args: [idUsuario, idSeccion, idMateria],
      });
      return NextResponse.json({ ok: true, message: 'Sección y asignatura asignadas al docente.' });
    }

    if (action === 'eliminar_docente_seccion') {
      if (!isDirector) return NextResponse.json({ ok: false, error: 'No autorizado' }, { status: 403 });
      await client.execute({ sql: `DELETE FROM docente_seccion WHERE id_docente_seccion = ?;`, args: [Number(body.id_docente_seccion)] });
      return NextResponse.json({ ok: true, message: 'Asignación eliminada.' });
    }

    if (action === 'agregar_horario') {
      if (!isDirector) return NextResponse.json({ ok: false, error: 'No autorizado' }, { status: 403 });
      await client.execute({
        sql: `INSERT INTO horarios (id_docente_seccion, dia, hora_inicio, hora_fin, aula) VALUES (?, ?, ?, ?, ?);`,
        args: [
          Number(body.id_docente_seccion),
          Number(body.dia ?? 0),
          String(body.hora_inicio || '08:00:00'),
          String(body.hora_fin || '10:00:00'),
          String(body.aula || ''),
        ],
      });
      return NextResponse.json({ ok: true, message: 'Bloque horario registrado.' });
    }

    if (action === 'eliminar_horario') {
      if (!isDirector) return NextResponse.json({ ok: false, error: 'No autorizado' }, { status: 403 });
      await client.execute({ sql: `DELETE FROM horarios WHERE id_horario = ?;`, args: [Number(body.id_horario)] });
      return NextResponse.json({ ok: true, message: 'Bloque horario eliminado.' });
    }

    if (action === 'toggle_vocero') {
      if (!isDirector) return NextResponse.json({ ok: false, error: 'No autorizado' }, { status: 403 });
      const userId = Number(body.user_id || 0);
      const val = Number(body.value) ? 1 : 0;
      await client.execute({ sql: `UPDATE users SET vocero = ? WHERE id = ? AND estudiante = 1;`, args: [val, userId] });
      await registrarAuditoria({
        usuario_id: session.id,
        accion: 'UPDATE',
        tabla_afectada: 'users',
        registro_id: userId,
        valores_nuevos: { vocero: val },
        modulo_sistema: 'Voceros',
        descripcion: `Estudiante #${userId} vocero=${val}`,
      });
      return NextResponse.json({ ok: true, message: val ? 'Vocero asignado.' : 'Vocero removido.' });
    }

    // =====================================================
    // ACCIONES EXCLUSIVAS DE ADMIN / SUPER USUARIO
    // =====================================================
    if (!isAdmin) {
      return NextResponse.json({ ok: false, error: 'Se requieren privilegios de Administrador.' }, { status: 403 });
    }

    // Inscribir materia a estudiante (columna real: id_usuario, id_periodo)
    if (action === 'inscribir_materia') {
      const idUsuario = Number(body.id_usuario || body.estudiante_id || 0);
      const idMateria = Number(body.id_materia || body.materia_id || 0);
      const idSeccion = body.id_seccion || body.seccion_id ? Number(body.id_seccion || body.seccion_id) : null;
      let idPeriodo = Number(body.id_periodo || 0);
      if (!idPeriodo) {
        const pRs = await client.execute(`SELECT id_periodo FROM periodos_academicos WHERE activo = 1 ORDER BY id_periodo DESC LIMIT 1;`);
        idPeriodo = pRs.rows[0] ? Number(pRs.rows[0].id_periodo) : 1;
      }
      if (!idUsuario || !idMateria) return NextResponse.json({ ok: false, error: 'Estudiante y materia requeridos.' }, { status: 400 });

      await client.execute({
        sql: `INSERT INTO estudiante_materias (id_usuario, id_materia, id_seccion, id_periodo, fecha_inscripcion, estatus) VALUES (?, ?, ?, ?, datetime('now'), 'activo');`,
        args: [idUsuario, idMateria, idSeccion, idPeriodo],
      });
      await reactivarEstudiantes([idUsuario]);
      return NextResponse.json({ ok: true, message: 'Materia inscrita y estudiante reactivado automáticamente.' });
    }

    if (action === 'retirar_materia_estudiante') {
      await client.execute({
        sql: `DELETE FROM estudiante_materias WHERE id_inscripcion = ?;`,
        args: [Number(body.id_inscripcion)],
      });
      return NextResponse.json({ ok: true, message: 'Inscripción de materia retirada.' });
    }

    if (action === 'asignar_estudiante_seccion') {
      const idUsuario = Number(body.id_usuario || 0);
      const idSeccion = Number(body.id_seccion || 0);
      if (!idUsuario || !idSeccion) return NextResponse.json({ ok: false, error: 'Estudiante y sección requeridos.' }, { status: 400 });
      const hoy = new Date().toISOString().slice(0, 10);
      await client.execute({
        sql: `INSERT OR REPLACE INTO estudiante_seccion (id_usuario, id_seccion, fecha_inscripcion, estatus) VALUES (?, ?, ?, 'activo');`,
        args: [idUsuario, idSeccion, hoy],
      });
      await reactivarEstudiantes([idUsuario]);
      return NextResponse.json({ ok: true, message: 'Estudiante asignado a la sección.' });
    }

    if (action === 'mover_estudiante_seccion') {
      const idUsuario = Number(body.id_usuario || 0);
      const origen = Number(body.id_seccion_origen || 0);
      const destino = Number(body.id_seccion_destino || 0);
      await client.execute({
        sql: `UPDATE estudiante_seccion SET id_seccion = ? WHERE id_usuario = ? AND id_seccion = ?;`,
        args: [destino, idUsuario, origen],
      });
      return NextResponse.json({ ok: true, message: 'Estudiante movido de sección.' });
    }

    if (action === 'retirar_estudiante_seccion') {
      await client.execute({
        sql: `DELETE FROM estudiante_seccion WHERE id_usuario = ? AND id_seccion = ?;`,
        args: [Number(body.id_usuario), Number(body.id_seccion)],
      });
      return NextResponse.json({ ok: true, message: 'Estudiante retirado de la sección.' });
    }

    // Carreras - Materias & Mallas
    if (action === 'asignar_carrera_materia') {
      await client.execute({
        sql: `INSERT INTO carrera_materia (id_carrera, id_materia, semestre) VALUES (?, ?, ?);`,
        args: [Number(body.id_carrera), Number(body.id_materia), Number(body.semestre || 1)],
      });
      return NextResponse.json({ ok: true, message: 'Materia vinculada a carrera.' });
    }
    if (action === 'eliminar_carrera_materia') {
      await client.execute({ sql: `DELETE FROM carrera_materia WHERE id_relacion = ?;`, args: [Number(body.id_relacion)] });
      return NextResponse.json({ ok: true, message: 'Relación eliminada.' });
    }
    if (action === 'crear_malla') {
      await client.execute({
        sql: `INSERT INTO mallas (id_carrera, codigo_malla, anio, descripcion) VALUES (?, ?, ?, ?);`,
        args: [Number(body.id_carrera), String(body.codigo_malla || ''), Number(body.anio || new Date().getFullYear()), String(body.descripcion || '')],
      });
      return NextResponse.json({ ok: true, message: 'Malla curricular creada.' });
    }
    if (action === 'asignar_malla_materia') {
      await client.execute({
        sql: `INSERT INTO malla_materia (id_malla, id_materia, semestre) VALUES (?, ?, ?);`,
        args: [Number(body.id_malla), Number(body.id_materia), Number(body.semestre || 1)],
      });
      return NextResponse.json({ ok: true, message: 'Materia agregada a la malla.' });
    }
    if (action === 'eliminar_malla_materia') {
      await client.execute({ sql: `DELETE FROM malla_materia WHERE id = ?;`, args: [Number(body.id)] });
      return NextResponse.json({ ok: true, message: 'Materia removida de la malla.' });
    }

    // Directores de carrera
    if (action === 'asignar_director') {
      const idUsuario = Number(body.id_usuario || 0);
      const idCarrera = Number(body.id_carrera || 0);
      await client.execute({
        sql: `UPDATE users SET carrera_di = ?, usuario = 1 WHERE id = ?;`,
        args: [idCarrera > 0 ? idCarrera : null, idUsuario],
      });
      await registrarAuditoria({
        usuario_id: session.id,
        accion: 'UPDATE',
        tabla_afectada: 'users',
        registro_id: idUsuario,
        valores_nuevos: { carrera_di: idCarrera, usuario: 1 },
        modulo_sistema: 'Directores',
        descripcion: `Director asignado: Usuario #${idUsuario} -> Carrera #${idCarrera}`,
      });
      return NextResponse.json({ ok: true, message: 'Director de carrera asignado.' });
    }
    if (action === 'remover_director') {
      const idUsuario = Number(body.id_usuario || 0);
      await client.execute({ sql: `UPDATE users SET carrera_di = NULL, usuario = 0 WHERE id = ?;`, args: [idUsuario] });
      return NextResponse.json({ ok: true, message: 'Rol de director removido.' });
    }

    // Horario personal docente/admin
    if (action === 'asignar_horario_personal') {
      await client.execute({
        sql: `INSERT INTO tipo_horario_personal (id_usuario, id_tipo_horario) VALUES (?, ?);`,
        args: [Number(body.id_usuario), Number(body.id_tipo_horario)],
      });
      return NextResponse.json({ ok: true, message: 'Dedicación horaria asignada al personal.' });
    }
    if (action === 'eliminar_horario_personal') {
      await client.execute({ sql: `DELETE FROM tipo_horario_personal WHERE id = ?;`, args: [Number(body.id)] });
      return NextResponse.json({ ok: true, message: 'Asignación horaria eliminada.' });
    }

    // Editar accesos granulares (50 columnas exactas)
    if (action === 'editar_accesos') {
      const updates: { usuario_id: number; perms: Record<string, number> }[] = Array.isArray(body.updates)
        ? body.updates
        : [{ usuario_id: Number(body.usuario_id || 0), perms: body.perms || body }];

      const validKeys = new Set(PERMISOS_COLS.map((p) => p.key));
      for (const u of updates) {
        if (!u.usuario_id) continue;
        const setParts: string[] = [];
        const args: any[] = [];
        for (const [k, v] of Object.entries(u.perms || {})) {
          if (validKeys.has(k)) {
            setParts.push(`\`${k}\` = ?`);
            args.push(Number(v) ? 1 : 0);
          }
        }
        if (setParts.length > 0) {
          args.push(u.usuario_id);
          await client.execute({ sql: `UPDATE users SET ${setParts.join(', ')} WHERE id = ?;`, args });
          await registrarAuditoria({
            usuario_id: session.id,
            accion: 'UPDATE',
            tabla_afectada: 'users',
            registro_id: u.usuario_id,
            valores_nuevos: u.perms,
            modulo_sistema: 'Niveles de Acceso',
            descripcion: `Permisos actualizados para usuario #${u.usuario_id}`,
          });
        }
      }
      return NextResponse.json({ ok: true, message: 'Permisos guardados exitosamente en Turso.' });
    }

    // Preinscripciones: aprobar / rechazar
    if (action === 'aprobar_preinscripcion') {
      const id = Number(body.id || 0);
      const pRs = await client.execute({ sql: `SELECT * FROM preinscripcion WHERE id = ? LIMIT 1;`, args: [id] });
      const p: any = pRs.rows[0];
      if (!p) return NextResponse.json({ ok: false, error: 'Preinscripción no encontrada.' }, { status: 404 });

      const norm = normalizeCedula(String(p.idusuario || p.username));
      const pwdHash = await hashPassword(norm.digits || '12345678');

      // Verificar si ya existe en users
      const exRs = await client.execute({
        sql: `SELECT id FROM users WHERE idusuario = ? OR username = ? LIMIT 1;`,
        args: [p.idusuario, p.username],
      });
      let userId = exRs.rows[0] ? Number(exRs.rows[0].id) : 0;

      if (!userId) {
        const ins = await client.execute({
          sql: `
            INSERT INTO users (
              idusuario, username, nombre, email, tlf, cel, direccion, ciudad, estado, municipio, parroquia,
              carrera, genero, edo_civil, fecha_nac, turno, sede, password, user_type, estudiante, status, fecha_ingreso
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'estudiante', 1, 1, datetime('now'));
          `,
          args: [
            p.idusuario, p.username, p.nombre, p.email || `${norm.digits}@uptpc.edu.ve`,
            p.tlf || '', p.cel || '', p.direccion || '', p.ciudad || '', p.estado || '',
            p.municipio || '', p.parroquia || '', p.carrera || 1, p.genero || '', p.edo_civil || '',
            p.fecha_nac || null, p.turno || 'Diurno', p.sede || 'Puerto Cabello', pwdHash,
          ],
        });
        userId = Number(ins.lastInsertRowid || 0);
      } else {
        await client.execute({ sql: `UPDATE users SET estudiante = 1, status = 1 WHERE id = ?;`, args: [userId] });
      }

      if (userId > 0 && Number(p.carrera) > 0) {
        await client.execute({
          sql: `INSERT OR IGNORE INTO estudiante_carreras (id_usuario, id_carrera, estado, es_principal, fecha_ingreso) VALUES (?, ?, 'cursando', 1, date('now'));`,
          args: [userId, Number(p.carrera)],
        }).catch(() => {});
      }

      await client.execute({
        sql: `UPDATE preinscripcion SET status = 'Aprobada', aprobado_por = ?, fecha_aprobado = datetime('now') WHERE id = ?;`,
        args: [session.id, id],
      });
      return NextResponse.json({ ok: true, message: `Preinscripción #${id} aprobada y estudiante activado.` });
    }

    if (action === 'rechazar_preinscripcion') {
      await client.execute({
        sql: `UPDATE preinscripcion SET status = 'Rechazada', rechazado_por = ?, fecha_rechazo = datetime('now'), motivo_rechazo = ? WHERE id = ?;`,
        args: [session.id, String(body.motivo || 'Rechazada por Secretaría'), Number(body.id)],
      });
      return NextResponse.json({ ok: true, message: 'Preinscripción rechazada.' });
    }

    // Secretaría: cupos, visibilidad, fechas trimestre
    if (action === 'guardar_secretaria') {
      const idPeriodo = Number(body.id_periodo || 0);
      const mostrarPre = body.mostrar_preinscripcion ? '1' : '0';
      await client.execute({
        sql: `INSERT INTO secretaria_config (clave, valor) VALUES ('mostrar_preinscripcion', ?) ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor;`,
        args: [mostrarPre],
      });

      if (Array.isArray(body.cupos) && idPeriodo > 0) {
        for (const c of body.cupos) {
          const ex = await client.execute({
            sql: `SELECT id FROM secretaria_cupos WHERE id_periodo = ? AND carrera_id = ? AND turno = ? LIMIT 1;`,
            args: [idPeriodo, Number(c.carrera_id), String(c.turno)],
          });
          if (ex.rows[0]) {
            await client.execute({
              sql: `UPDATE secretaria_cupos SET cupos_totales = ?, numero_secciones = ?, updated_at = datetime('now') WHERE id = ?;`,
              args: [Number(c.cupos_totales || 0), Math.max(1, Number(c.numero_secciones || 1)), Number(ex.rows[0].id)],
            });
          } else {
            await client.execute({
              sql: `INSERT INTO secretaria_cupos (id_periodo, carrera_id, turno, cupos_totales, numero_secciones) VALUES (?, ?, ?, ?, ?);`,
              args: [idPeriodo, Number(c.carrera_id), String(c.turno), Number(c.cupos_totales || 0), Math.max(1, Number(c.numero_secciones || 1))],
            });
          }
        }
      }

      if (Array.isArray(body.trimestres) && idPeriodo > 0) {
        for (const t of body.trimestres) {
          if (!t.fecha_inicio || !t.fecha_fin) continue;
          const ex = await client.execute({
            sql: `SELECT id FROM secretaria_configuracion_carga WHERE id_periodo = ? AND trimestre_num = ? LIMIT 1;`,
            args: [idPeriodo, Number(t.trimestre_num)],
          });
          if (ex.rows[0]) {
            await client.execute({
              sql: `UPDATE secretaria_configuracion_carga SET fecha_inicio = ?, fecha_fin = ?, activo = 1 WHERE id = ?;`,
              args: [String(t.fecha_inicio), String(t.fecha_fin), Number(ex.rows[0].id)],
            });
          } else {
            await client.execute({
              sql: `INSERT INTO secretaria_configuracion_carga (id_periodo, trimestre_num, fecha_inicio, fecha_fin, activo) VALUES (?, ?, ?, ?, 1);`,
              args: [idPeriodo, Number(t.trimestre_num), String(t.fecha_inicio), String(t.fecha_fin)],
            });
          }
        }
      }
      return NextResponse.json({ ok: true, message: 'Configuración de Secretaría guardada correctamente.' });
    }

    // Solicitudes académicas / evaluaciones especiales / prosecuciones
    if (action === 'actualizar_solicitud') {
      await client.execute({
        sql: `UPDATE solicitudes_academicas SET status = ?, motivo_rechazo = ?, observacion_admin = ?, procesado_por = ?, fecha_procesado = datetime('now') WHERE id = ?;`,
        args: [
          String(body.status || 'aprobada'),
          body.motivo_rechazo ? String(body.motivo_rechazo) : null,
          body.observacion_admin ? String(body.observacion_admin) : null,
          session.id,
          Number(body.id),
        ],
      });
      return NextResponse.json({ ok: true, message: `Solicitud #${body.id} actualizada a ${body.status}.` });
    }

    if (action === 'actualizar_prosecucion') {
      await client.execute({
        sql: `UPDATE prosecuciones SET estatus = ?, observaciones = ? WHERE id = ?;`,
        args: [String(body.estatus || 'aprobada'), String(body.observaciones || ''), Number(body.id)],
      });
      return NextResponse.json({ ok: true, message: 'Prosecución actualizada.' });
    }

    // Amonestaciones docentes
    if (action === 'escanear_amonestaciones') {
      const hoy = new Date().toISOString().slice(0, 10);
      const vencidas = await client.execute({
        sql: `
          SELECT scc.id_periodo, scc.trimestre_num, scc.fecha_fin,
                 ds.id_usuario AS id_docente, ds.id_seccion, ds.id_materia
          FROM secretaria_configuracion_carga scc
          INNER JOIN secciones s ON s.id_periodo = scc.id_periodo
          INNER JOIN docente_seccion ds ON ds.id_seccion = s.id_seccion
          WHERE scc.activo = 1 AND scc.fecha_fin < ?
          LIMIT 100;
        `,
        args: [hoy],
      });
      let creadas = 0;
      for (const r of vencidas.rows as any[]) {
        const res = await client.execute({
          sql: `
            INSERT OR IGNORE INTO docente_amonestaciones (id_docente, id_seccion, id_materia, id_periodo, trimestre_num, fecha_limite, estado)
            VALUES (?, ?, ?, ?, ?, ?, 'pendiente_presentacion');
          `,
          args: [r.id_docente, r.id_seccion, r.id_materia, r.id_periodo, r.trimestre_num, r.fecha_fin],
        });
        if (res.rowsAffected > 0) creadas++;
      }
      return NextResponse.json({ ok: true, nuevas: creadas, message: `Escaneo completado. Nuevas alertas registradas: ${creadas}.` });
    }

    if (action === 'habilitar_24h') {
      const id = Number(body.id || 0);
      const hasta = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 19).replace('T', ' ');
      await client.execute({
        sql: `UPDATE docente_amonestaciones SET estado = 'habilitado_24h', habilitado_hasta = ?, habilitado_por = ?, updated_at = datetime('now') WHERE id = ?;`,
        args: [hasta, session.id, id],
      });
      return NextResponse.json({ ok: true, message: `Prórroga de 24 horas habilitada hasta ${hasta}.` });
    }

    return NextResponse.json({ ok: false, error: 'Acción académica no reconocida' }, { status: 400 });
  } catch (error: any) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }
}
