import { NextResponse } from 'next/server';
import { client } from '@/db';
import { hashPassword } from '@/lib/auth';
import {
  ensureSecondaryTables,
  getIpFromRequest,
  normalizeCedula,
  registrarAuditoria,
  requireAdminSession,
  VALORES_PREDEFINIDOS_TABLES,
} from '@/lib/turso-helpers';

/**
 * Endpoint centralizado CRUD del Super Administrador / Administrador:
 * Todas las columnas coinciden exactamente con uptpc.sql / Turso.
 */
export async function POST(request: Request) {
  const { session, errorRes } = await requireAdminSession();
  if (errorRes || !session) return errorRes!;

  try {
    await ensureSecondaryTables();
    const body = await request.json();
    const { entity, action, data = {} } = body;
    const ip = getIpFromRequest(request);

    if (!entity || !action) {
      return NextResponse.json({ ok: false, error: 'Entidad y Acción requeridas.' }, { status: 400 });
    }

    // ==========================================
    // 1. ESTUDIANTES (users)
    // ==========================================
    if (entity === 'estudiante') {
      if (action === 'create') {
        const norm = normalizeCedula(String(data.idusuario || ''));
        const idusuario = norm.valid ? norm.formatted : String(data.idusuario || '').trim();
        const nombre = String(data.nombre || '').trim();
        if (!idusuario || !nombre) {
          return NextResponse.json({ ok: false, error: 'Cédula y nombre son obligatorios.' }, { status: 400 });
        }

        const rawPwd = String(data.password || '').trim() || norm.digits || '12345678';
        const hash = await hashPassword(rawPwd);

        const ins = await client.execute({
          sql: `
            INSERT INTO users (
              idusuario, username, nombre, email, tlf, cel, carrera, genero, edo_civil,
              fecha_nac, direccion, turno, sede, password, user_type, estudiante, status, fecha_ingreso
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'estudiante', 1, ?, datetime('now'));
          `,
          args: [
            idusuario,
            idusuario,
            nombre,
            String(data.email || `${norm.digits || idusuario}@uptpc.edu.ve`).trim(),
            String(data.tlf || ''),
            String(data.cel || ''),
            data.carrera ? Number(data.carrera) : 1,
            String(data.genero || 'Masculino'),
            String(data.edo_civil || 'Soltero/a'),
            data.fecha_nac ? String(data.fecha_nac) : null,
            String(data.direccion || ''),
            String(data.turno || 'Diurno'),
            String(data.sede || 'Puerto Cabello'),
            hash,
            data.status !== undefined ? Number(data.status) : 1,
          ],
        });
        const newId = Number(ins.lastInsertRowid || 0);
        if (newId > 0 && Number(data.carrera) > 0) {
          await client
            .execute({
              sql: `INSERT OR IGNORE INTO estudiante_carreras (id_usuario, id_carrera, estado, es_principal, fecha_ingreso) VALUES (?, ?, 'cursando', 1, date('now'));`,
              args: [newId, Number(data.carrera)],
            })
            .catch(() => {});
        }
        await registrarAuditoria({
          usuario_id: session.id,
          accion: 'CREATE',
          tabla_afectada: 'users',
          registro_id: newId,
          valores_nuevos: { idusuario, nombre },
          modulo_sistema: 'Estudiantes',
          descripcion: `Estudiante creado: ${nombre} (${idusuario})`,
          ip_origen: ip,
        });
        return NextResponse.json({ ok: true, id: newId, message: 'Estudiante creado exitosamente.' });
      }

      if (action === 'update') {
        const id = Number(data.id || 0);
        if (!id) return NextResponse.json({ ok: false, error: 'ID inválido' }, { status: 400 });
        await client.execute({
          sql: `
            UPDATE users
            SET idusuario = ?, nombre = ?, email = ?, tlf = ?, cel = ?, carrera = ?,
                genero = ?, edo_civil = ?, fecha_nac = ?, status = ?, direccion = ?, turno = ?, sede = ?
            WHERE id = ?;
          `,
          args: [
            String(data.idusuario || '').trim(),
            String(data.nombre || '').trim(),
            String(data.email || '').trim(),
            String(data.tlf || ''),
            String(data.cel || ''),
            data.carrera ? Number(data.carrera) : null,
            String(data.genero || ''),
            String(data.edo_civil || ''),
            data.fecha_nac ? String(data.fecha_nac) : null,
            Number(data.status ?? 1),
            String(data.direccion || ''),
            String(data.turno || 'Diurno'),
            String(data.sede || 'Puerto Cabello'),
            id,
          ],
        });
        if (data.password && String(data.password).trim().length >= 4) {
          const hash = await hashPassword(String(data.password).trim());
          await client.execute({ sql: `UPDATE users SET password = ? WHERE id = ?;`, args: [hash, id] });
        }
        await registrarAuditoria({
          usuario_id: session.id,
          accion: 'UPDATE',
          tabla_afectada: 'users',
          registro_id: id,
          valores_nuevos: { nombre: data.nombre, idusuario: data.idusuario, status: data.status },
          modulo_sistema: 'Estudiantes',
          descripcion: `Estudiante actualizado: ${data.nombre}`,
          ip_origen: ip,
        });
        return NextResponse.json({ ok: true, message: 'Estudiante actualizado exitosamente.' });
      }

      if (action === 'delete') {
        const id = Number(data.id || 0);
        await client.execute({ sql: `DELETE FROM users WHERE id = ?;`, args: [id] });
        await registrarAuditoria({
          usuario_id: session.id,
          accion: 'DELETE',
          tabla_afectada: 'users',
          registro_id: id,
          modulo_sistema: 'Estudiantes',
          descripcion: `Estudiante eliminado ID ${id}`,
          ip_origen: ip,
        });
        return NextResponse.json({ ok: true, message: 'Estudiante eliminado exitosamente.' });
      }
    }

    // ==========================================
    // 2. DOCENTES (users WHERE docente = 1)
    // ==========================================
    if (entity === 'docente') {
      if (action === 'create') {
        const norm = normalizeCedula(String(data.idusuario || ''));
        const idusuario = norm.valid ? norm.formatted : String(data.idusuario || '').trim();
        const nombre = String(data.nombre || '').trim();
        if (!idusuario || !nombre) {
          return NextResponse.json({ ok: false, error: 'Cédula y nombre son obligatorios.' }, { status: 400 });
        }
        const rawPwd = String(data.password || '').trim() || norm.digits || '12345678';
        const hash = await hashPassword(rawPwd);

        const ins = await client.execute({
          sql: `
            INSERT INTO users (idusuario, username, nombre, email, tlf, cel, password, user_type, docente, status, fecha_ingreso)
            VALUES (?, ?, ?, ?, ?, ?, ?, 'docente', 1, 1, datetime('now'));
          `,
          args: [
            idusuario,
            idusuario,
            nombre,
            String(data.email || `${norm.digits || idusuario}@docente.uptpc.edu.ve`).trim(),
            String(data.tlf || ''),
            String(data.cel || ''),
            hash,
          ],
        });
        await registrarAuditoria({
          usuario_id: session.id,
          accion: 'CREATE',
          tabla_afectada: 'users',
          registro_id: Number(ins.lastInsertRowid || 0),
          modulo_sistema: 'Docentes',
          descripcion: `Docente registrado: ${nombre} (${idusuario})`,
          ip_origen: ip,
        });
        return NextResponse.json({ ok: true, message: 'Docente registrado exitosamente.' });
      }

      if (action === 'update') {
        const id = Number(data.id || 0);
        await client.execute({
          sql: `UPDATE users SET idusuario = ?, nombre = ?, email = ?, tlf = ?, cel = ?, status = ? WHERE id = ?;`,
          args: [
            String(data.idusuario || '').trim(),
            String(data.nombre || '').trim(),
            String(data.email || '').trim(),
            String(data.tlf || ''),
            String(data.cel || ''),
            Number(data.status ?? 1),
            id,
          ],
        });
        if (data.password && String(data.password).trim().length >= 4) {
          const hash = await hashPassword(String(data.password).trim());
          await client.execute({ sql: `UPDATE users SET password = ? WHERE id = ?;`, args: [hash, id] });
        }
        await registrarAuditoria({
          usuario_id: session.id,
          accion: 'UPDATE',
          tabla_afectada: 'users',
          registro_id: id,
          modulo_sistema: 'Docentes',
          descripcion: `Docente actualizado: ${data.nombre}`,
          ip_origen: ip,
        });
        return NextResponse.json({ ok: true, message: 'Docente actualizado exitosamente.' });
      }

      if (action === 'delete') {
        const id = Number(data.id || 0);
        await client.execute({ sql: `UPDATE users SET docente = 0 WHERE id = ?;`, args: [id] });
        await registrarAuditoria({
          usuario_id: session.id,
          accion: 'DELETE',
          tabla_afectada: 'users',
          registro_id: id,
          modulo_sistema: 'Docentes',
          descripcion: `Privilegio docente removido al usuario ID ${id}`,
          ip_origen: ip,
        });
        return NextResponse.json({ ok: true, message: 'Docente retirado del rol docente.' });
      }
    }

    // ==========================================
    // 3. CARRERAS (columnas reales: duracion_semestres, titulo_otorga, etc.)
    // ==========================================
    if (entity === 'carrera') {
      if (action === 'create') {
        const duracionSem =
          data.duracion_semestres !== undefined
            ? Number(data.duracion_semestres)
            : Number(data.duracion_anios || 4) * 2;
        const tituloOtorga = String(data.titulo_otorga || data.titulo_obtenido || 'Ingeniero / Licenciado');
        const ins = await client.execute({
          sql: `
            INSERT INTO carreras (cod_carrera, nombre_carrera, cod_pensum, letra_carrera, duracion_semestres, titulo_otorga, otro_titulo, tipo_formacion, descripcion, activa)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1);
          `,
          args: [
            String(data.cod_carrera || ''),
            String(data.nombre_carrera || ''),
            String(data.cod_pensum || ''),
            String(data.letra_carrera || ''),
            duracionSem,
            tituloOtorga,
            String(data.otro_titulo || ''),
            String(data.tipo_formacion || 'PNF'),
            String(data.descripcion || ''),
          ],
        });
        await registrarAuditoria({
          usuario_id: session.id,
          accion: 'CREATE',
          tabla_afectada: 'carreras',
          registro_id: Number(ins.lastInsertRowid || 0),
          modulo_sistema: 'Carreras',
          descripcion: `Carrera creada: ${data.nombre_carrera}`,
          ip_origen: ip,
        });
        return NextResponse.json({ ok: true, message: 'Carrera creada exitosamente.' });
      }

      if (action === 'update') {
        const id_carrera = Number(data.id_carrera || data.id || 0);
        const duracionSem =
          data.duracion_semestres !== undefined
            ? Number(data.duracion_semestres)
            : Number(data.duracion_anios || 4) * 2;
        const tituloOtorga = String(data.titulo_otorga || data.titulo_obtenido || '');
        await client.execute({
          sql: `
            UPDATE carreras
            SET cod_carrera = ?, nombre_carrera = ?, cod_pensum = ?, letra_carrera = ?,
                duracion_semestres = ?, titulo_otorga = ?, otro_titulo = ?, tipo_formacion = ?,
                descripcion = ?, activa = ?
            WHERE id_carrera = ?;
          `,
          args: [
            String(data.cod_carrera || ''),
            String(data.nombre_carrera || ''),
            String(data.cod_pensum || ''),
            String(data.letra_carrera || ''),
            duracionSem,
            tituloOtorga,
            String(data.otro_titulo || ''),
            String(data.tipo_formacion || 'PNF'),
            String(data.descripcion || ''),
            data.activa ? 1 : 0,
            id_carrera,
          ],
        });
        await registrarAuditoria({
          usuario_id: session.id,
          accion: 'UPDATE',
          tabla_afectada: 'carreras',
          registro_id: id_carrera,
          modulo_sistema: 'Carreras',
          descripcion: `Carrera actualizada: ${data.nombre_carrera}`,
          ip_origen: ip,
        });
        return NextResponse.json({ ok: true, message: 'Carrera actualizada exitosamente.' });
      }

      if (action === 'delete') {
        const id_carrera = Number(data.id_carrera || data.id || 0);
        await client.execute({ sql: `DELETE FROM carreras WHERE id_carrera = ?;`, args: [id_carrera] });
        await registrarAuditoria({
          usuario_id: session.id,
          accion: 'DELETE',
          tabla_afectada: 'carreras',
          registro_id: id_carrera,
          modulo_sistema: 'Carreras',
          descripcion: `Carrera eliminada ID ${id_carrera}`,
          ip_origen: ip,
        });
        return NextResponse.json({ ok: true, message: 'Carrera eliminada.' });
      }
    }

    // ==========================================
    // 4. MATERIAS (columnas reales: cod_materia, trayecto, etc.)
    // ==========================================
    if (entity === 'materia') {
      if (action === 'create') {
        const cod = String(data.cod_materia || data.codigo_materia || '').trim();
        const tray = Number(data.trayecto ?? data.id_trayecto ?? 1);
        const ins = await client.execute({
          sql: `
            INSERT INTO materias (
              cod_materia, pnf_ptf, pensum_origen, nombre_materia, creditos,
              nota_minima_aprobatoria, activa, trayecto, es_electiva
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?);
          `,
          args: [
            cod,
            String(data.pnf_ptf || 'PNF'),
            String(data.pensum_origen || ''),
            String(data.nombre_materia || '').trim(),
            Number(data.creditos ?? 3),
            Number(data.nota_minima_aprobatoria ?? 12),
            data.activa !== undefined ? Number(data.activa) : 1,
            tray,
            Number(data.es_electiva ?? 0),
          ],
        });
        await registrarAuditoria({
          usuario_id: session.id,
          accion: 'CREATE',
          tabla_afectada: 'materias',
          registro_id: Number(ins.lastInsertRowid || 0),
          modulo_sistema: 'Asignaturas',
          descripcion: `Asignatura creada: ${data.nombre_materia} (${cod})`,
          ip_origen: ip,
        });
        return NextResponse.json({ ok: true, message: 'Asignatura registrada exitosamente.' });
      }

      if (action === 'update') {
        const id_materia = Number(data.id_materia || 0);
        const cod = String(data.cod_materia || data.codigo_materia || '').trim();
        const tray = Number(data.trayecto ?? data.id_trayecto ?? 1);
        await client.execute({
          sql: `
            UPDATE materias
            SET cod_materia = ?, pnf_ptf = ?, pensum_origen = ?, nombre_materia = ?,
                creditos = ?, nota_minima_aprobatoria = ?, activa = ?, trayecto = ?, es_electiva = ?
            WHERE id_materia = ?;
          `,
          args: [
            cod,
            String(data.pnf_ptf || 'PNF'),
            String(data.pensum_origen || ''),
            String(data.nombre_materia || '').trim(),
            Number(data.creditos ?? 3),
            Number(data.nota_minima_aprobatoria ?? 12),
            data.activa !== undefined ? Number(data.activa) : 1,
            tray,
            Number(data.es_electiva ?? 0),
            id_materia,
          ],
        });
        await registrarAuditoria({
          usuario_id: session.id,
          accion: 'UPDATE',
          tabla_afectada: 'materias',
          registro_id: id_materia,
          modulo_sistema: 'Asignaturas',
          descripcion: `Asignatura actualizada: ${data.nombre_materia}`,
          ip_origen: ip,
        });
        return NextResponse.json({ ok: true, message: 'Asignatura actualizada exitosamente.' });
      }

      if (action === 'delete') {
        const id_materia = Number(data.id_materia || 0);
        await client.execute({ sql: `DELETE FROM materias WHERE id_materia = ?;`, args: [id_materia] });
        await registrarAuditoria({
          usuario_id: session.id,
          accion: 'DELETE',
          tabla_afectada: 'materias',
          registro_id: id_materia,
          modulo_sistema: 'Asignaturas',
          descripcion: `Asignatura eliminada ID ${id_materia}`,
          ip_origen: ip,
        });
        return NextResponse.json({ ok: true, message: 'Asignatura eliminada.' });
      }
    }

    // ==========================================
    // 5. SECCIONES (incluyendo aprobar/rechazar)
    // ==========================================
    if (entity === 'seccion') {
      if (action === 'create') {
        const ins = await client.execute({
          sql: `
            INSERT INTO secciones (codigo_seccion, id_carrera, turno, id_trayecto, id_periodo, capacidad_maxima, estatus, status)
            VALUES (?, ?, ?, ?, ?, ?, 'activa', ?);
          `,
          args: [
            String(data.codigo_seccion || '').trim(),
            Number(data.id_carrera || 1),
            String(data.turno || 'Diurno'),
            Number(data.id_trayecto ?? 1),
            Number(data.id_periodo || 1),
            Number(data.capacidad_maxima || 35),
            String(data.status || 'Aprobada'),
          ],
        });
        await registrarAuditoria({
          usuario_id: session.id,
          accion: 'CREATE',
          tabla_afectada: 'secciones',
          registro_id: Number(ins.lastInsertRowid || 0),
          modulo_sistema: 'Secciones',
          descripcion: `Sección creada: ${data.codigo_seccion}`,
          ip_origen: ip,
        });
        return NextResponse.json({ ok: true, message: 'Sección creada exitosamente.' });
      }

      if (action === 'update') {
        const id_seccion = Number(data.id_seccion || 0);
        await client.execute({
          sql: `
            UPDATE secciones
            SET codigo_seccion = ?, id_carrera = ?, id_trayecto = ?, id_periodo = ?,
                capacidad_maxima = ?, turno = ?, estatus = ?
            WHERE id_seccion = ?;
          `,
          args: [
            String(data.codigo_seccion || '').trim(),
            Number(data.id_carrera || 1),
            Number(data.id_trayecto ?? 1),
            Number(data.id_periodo || 1),
            Number(data.capacidad_maxima || 35),
            String(data.turno || 'Diurno'),
            String(data.estatus || 'activa'),
            id_seccion,
          ],
        });
        await registrarAuditoria({
          usuario_id: session.id,
          accion: 'UPDATE',
          tabla_afectada: 'secciones',
          registro_id: id_seccion,
          modulo_sistema: 'Secciones',
          descripcion: `Sección actualizada: ${data.codigo_seccion}`,
          ip_origen: ip,
        });
        return NextResponse.json({ ok: true, message: 'Sección actualizada exitosamente.' });
      }

      if (action === 'aprobar') {
        const id_seccion = Number(data.id_seccion || 0);
        await client.execute({
          sql: `UPDATE secciones SET status = 'Aprobada', estatus = 'activa' WHERE id_seccion = ?;`,
          args: [id_seccion],
        });
        return NextResponse.json({ ok: true, message: 'Sección aprobada.' });
      }

      if (action === 'rechazar' || action === 'delete') {
        const id_seccion = Number(data.id_seccion || 0);
        await client.execute({ sql: `DELETE FROM secciones WHERE id_seccion = ?;`, args: [id_seccion] });
        await registrarAuditoria({
          usuario_id: session.id,
          accion: 'DELETE',
          tabla_afectada: 'secciones',
          registro_id: id_seccion,
          modulo_sistema: 'Secciones',
          descripcion: `Sección eliminada ID ${id_seccion}`,
          ip_origen: ip,
        });
        return NextResponse.json({ ok: true, message: 'Sección eliminada.' });
      }
    }

    // ==========================================
    // 6. TIPOS DE PAGO (tipo_pago)
    // ==========================================
    if (entity === 'tipo_pago') {
      if (action === 'create') {
        await client.execute({
          sql: `INSERT INTO tipo_pago (tipopago, precio, status) VALUES (?, ?, ?);`,
          args: [String(data.tipopago || ''), Number(data.precio || 0), data.status !== undefined ? Number(data.status) : 1],
        });
        return NextResponse.json({ ok: true, message: 'Tipo de pago creado.' });
      }
      if (action === 'update') {
        await client.execute({
          sql: `UPDATE tipo_pago SET tipopago = ?, precio = ?, status = ? WHERE id = ?;`,
          args: [String(data.tipopago || ''), Number(data.precio || 0), data.status ? 1 : 0, Number(data.id)],
        });
        return NextResponse.json({ ok: true, message: 'Tipo de pago modificado.' });
      }
      if (action === 'delete') {
        await client.execute({ sql: `DELETE FROM tipo_pago WHERE id = ?;`, args: [Number(data.id)] });
        return NextResponse.json({ ok: true, message: 'Tipo de pago eliminado.' });
      }
    }

    // ==========================================
    // 7. TIPOS DE HORARIO (tipos_horario)
    // ==========================================
    if (entity === 'tipo_horario') {
      if (action === 'create') {
        await client.execute({
          sql: `INSERT INTO tipos_horario (nombre, horas_academicas, horas_atendiendo) VALUES (?, ?, ?);`,
          args: [String(data.nombre || ''), Number(data.horas_academicas || 0), Number(data.horas_atendiendo || 0)],
        });
        return NextResponse.json({ ok: true, message: 'Tipo de horario creado.' });
      }
      if (action === 'update') {
        await client.execute({
          sql: `UPDATE tipos_horario SET nombre = ?, horas_academicas = ?, horas_atendiendo = ? WHERE id = ?;`,
          args: [String(data.nombre || ''), Number(data.horas_academicas || 0), Number(data.horas_atendiendo || 0), Number(data.id)],
        });
        return NextResponse.json({ ok: true, message: 'Tipo de horario actualizado.' });
      }
      if (action === 'delete') {
        await client.execute({ sql: `DELETE FROM tipos_horario WHERE id = ?;`, args: [Number(data.id)] });
        return NextResponse.json({ ok: true, message: 'Tipo de horario eliminado.' });
      }
    }

    // ==========================================
    // 8. PERIODOS ACADÉMICOS
    // ==========================================
    if (entity === 'periodo') {
      if (action === 'create') {
        if (data.activo) {
          await client.execute(`UPDATE periodos_academicos SET activo = 0;`);
        }
        await client.execute({
          sql: `INSERT INTO periodos_academicos (nombre_periodo, codigo_lapso, fecha_inicio, fecha_fin, activo) VALUES (?, ?, ?, ?, ?);`,
          args: [
            String(data.nombre_periodo || ''),
            String(data.codigo_lapso || data.nombre_periodo || ''),
            String(data.fecha_inicio || ''),
            String(data.fecha_fin || ''),
            data.activo ? 1 : 0,
          ],
        });
        return NextResponse.json({ ok: true, message: 'Período académico creado.' });
      }
      if (action === 'update') {
        if (data.activo) {
          await client.execute({ sql: `UPDATE periodos_academicos SET activo = 0 WHERE id_periodo != ?;`, args: [Number(data.id_periodo)] });
        }
        await client.execute({
          sql: `UPDATE periodos_academicos SET nombre_periodo = ?, codigo_lapso = ?, fecha_inicio = ?, fecha_fin = ?, activo = ? WHERE id_periodo = ?;`,
          args: [
            String(data.nombre_periodo || ''),
            String(data.codigo_lapso || data.nombre_periodo || ''),
            String(data.fecha_inicio || ''),
            String(data.fecha_fin || ''),
            data.activo ? 1 : 0,
            Number(data.id_periodo),
          ],
        });
        return NextResponse.json({ ok: true, message: 'Período académico modificado.' });
      }
      if (action === 'delete') {
        await client.execute({ sql: `DELETE FROM periodos_academicos WHERE id_periodo = ?;`, args: [Number(data.id_periodo)] });
        return NextResponse.json({ ok: true, message: 'Período académico eliminado.' });
      }
    }

    // ==========================================
    // 9. PRELACIONES (columna real: id_prerequisito)
    // ==========================================
    if (entity === 'prelacion') {
      if (action === 'create') {
        const idCar = Number(data.id_carrera || 0);
        const idMat = Number(data.id_materia || 0);
        const idPre = Number(data.id_prerequisito ?? data.id_prelacion ?? 0);
        if (!idCar || !idMat || !idPre || idMat === idPre) {
          return NextResponse.json({ ok: false, error: 'Carrera, materia y prerrequisito distintos son obligatorios.' }, { status: 400 });
        }
        await client.execute({
          sql: `INSERT INTO prelaciones (id_carrera, id_materia, id_prerequisito, tipo, created_at) VALUES (?, ?, ?, ?, datetime('now'));`,
          args: [idCar, idMat, idPre, data.tipo ? String(data.tipo) : 'obligatoria'],
        });
        return NextResponse.json({ ok: true, message: 'Prelación registrada.' });
      }
      if (action === 'delete') {
        await client.execute({ sql: `DELETE FROM prelaciones WHERE id = ?;`, args: [Number(data.id)] });
        return NextResponse.json({ ok: true, message: 'Prelación eliminada.' });
      }
    }

    // ==========================================
    // 10. TÍTULOS & RELACIONES CON MATERIAS
    // ==========================================
    if (entity === 'titulo') {
      if (action === 'create') {
        await client.execute({
          sql: `INSERT INTO titulos (nombre, descripcion) VALUES (?, ?);`,
          args: [String(data.nombre || ''), String(data.descripcion || '')],
        });
        return NextResponse.json({ ok: true, message: 'Título registrado.' });
      }
      if (action === 'update') {
        await client.execute({
          sql: `UPDATE titulos SET nombre = ?, descripcion = ? WHERE id = ?;`,
          args: [String(data.nombre || ''), String(data.descripcion || ''), Number(data.id)],
        });
        return NextResponse.json({ ok: true, message: 'Título modificado.' });
      }
      if (action === 'delete') {
        await client.execute({ sql: `DELETE FROM titulos WHERE id = ?;`, args: [Number(data.id)] });
        return NextResponse.json({ ok: true, message: 'Título eliminado.' });
      }
    }

    if (entity === 'titulo_materia') {
      if (action === 'create') {
        await client.execute({
          sql: `INSERT INTO titulo_materia (id_titulo, id_materia, prioridad, fecha_creacion) VALUES (?, ?, ?, datetime('now'));`,
          args: [Number(data.id_titulo), Number(data.id_materia), Number(data.prioridad || 1)],
        });
        return NextResponse.json({ ok: true, message: 'Relación título-materia agregada.' });
      }
      if (action === 'delete') {
        await client.execute({ sql: `DELETE FROM titulo_materia WHERE id_relacion = ?;`, args: [Number(data.id_relacion)] });
        return NextResponse.json({ ok: true, message: 'Relación título-materia eliminada.' });
      }
    }

    // ==========================================
    // 11. AULAS (aulas.php)
    // ==========================================
    if (entity === 'aula') {
      if (action === 'create') {
        await client.execute({
          sql: `INSERT INTO aulas (nave, aula) VALUES (?, ?);`,
          args: [String(data.nave || ''), String(data.aula || '')],
        });
        return NextResponse.json({ ok: true, message: 'Aula creada correctamente.' });
      }
      if (action === 'update') {
        await client.execute({
          sql: `UPDATE aulas SET nave = ?, aula = ? WHERE id = ?;`,
          args: [String(data.nave || ''), String(data.aula || ''), Number(data.id)],
        });
        return NextResponse.json({ ok: true, message: 'Aula actualizada correctamente.' });
      }
      if (action === 'delete') {
        await client.execute({ sql: `DELETE FROM aulas WHERE id = ?;`, args: [Number(data.id)] });
        return NextResponse.json({ ok: true, message: 'Aula eliminada.' });
      }
    }

    // ==========================================
    // 12. CÓDIGOS DE SECCIONES (cod_secciones.php)
    // ==========================================
    if (entity === 'cod_seccion') {
      if (action === 'create') {
        await client.execute({
          sql: `INSERT INTO codigos_secciones (id_carrera, codigo_inicio, codigo_fin, descripcion) VALUES (?, ?, ?, ?);`,
          args: [Number(data.id_carrera), Number(data.codigo_inicio), Number(data.codigo_fin), String(data.descripcion || '')],
        });
        return NextResponse.json({ ok: true, message: 'Rango de código agregado.' });
      }
      if (action === 'update') {
        await client.execute({
          sql: `UPDATE codigos_secciones SET id_carrera = ?, codigo_inicio = ?, codigo_fin = ?, descripcion = ? WHERE id = ?;`,
          args: [Number(data.id_carrera), Number(data.codigo_inicio), Number(data.codigo_fin), String(data.descripcion || ''), Number(data.id)],
        });
        return NextResponse.json({ ok: true, message: 'Rango de código actualizado.' });
      }
      if (action === 'delete') {
        await client.execute({ sql: `DELETE FROM codigos_secciones WHERE id = ?;`, args: [Number(data.id)] });
        return NextResponse.json({ ok: true, message: 'Rango eliminado.' });
      }
    }

    // ==========================================
    // 13. VALORES PREDEFINIDOS (8 tablas PHP)
    // ==========================================
    if (entity === 'valor_predefinido') {
      const tabla = String(data.tabla || '');
      const spec = VALORES_PREDEFINIDOS_TABLES[tabla];
      if (!spec) {
        return NextResponse.json({ ok: false, error: 'Tabla de catálogo inválida.' }, { status: 400 });
      }
      const col = spec.col;
      if (action === 'create') {
        const valor = String(data.valor || '').trim();
        if (!valor) return NextResponse.json({ ok: false, error: 'Valor vacío.' }, { status: 400 });
        if (data.nuevo_id && Number(data.nuevo_id) > 0) {
          await client.execute({ sql: `INSERT INTO \`${tabla}\` (id, \`${col}\`) VALUES (?, ?);`, args: [Number(data.nuevo_id), valor] });
        } else {
          await client.execute({ sql: `INSERT INTO \`${tabla}\` (\`${col}\`) VALUES (?);`, args: [valor] });
        }
        return NextResponse.json({ ok: true, message: `Valor agregado a ${spec.label}.` });
      }
      if (action === 'update') {
        await client.execute({
          sql: `UPDATE \`${tabla}\` SET \`${col}\` = ? WHERE id = ?;`,
          args: [String(data.valor || '').trim(), Number(data.id)],
        });
        return NextResponse.json({ ok: true, message: `Valor actualizado en ${spec.label}.` });
      }
      if (action === 'delete') {
        await client.execute({ sql: `DELETE FROM \`${tabla}\` WHERE id = ?;`, args: [Number(data.id)] });
        return NextResponse.json({ ok: true, message: `Valor eliminado de ${spec.label}.` });
      }
    }

    // ==========================================
    // 14. BANCOS & GRADOS
    // ==========================================
    if (entity === 'banco') {
      if (action === 'create') {
        await client.execute({
          sql: `INSERT INTO bancos (nombre_banco, codigo_banco, tipo_cuenta, numero_cuenta, titular, rif_cedula, telefono_pago_movil, status) VALUES (?, ?, ?, ?, ?, ?, ?, 1);`,
          args: [
            String(data.nombre_banco || ''),
            String(data.codigo_banco || ''),
            String(data.tipo_cuenta || ''),
            String(data.numero_cuenta || ''),
            String(data.titular || ''),
            String(data.rif_cedula || ''),
            String(data.telefono_pago_movil || ''),
          ],
        });
        return NextResponse.json({ ok: true, message: 'Banco agregado.' });
      }
      if (action === 'update') {
        await client.execute({
          sql: `UPDATE bancos SET nombre_banco = ?, codigo_banco = ?, numero_cuenta = ?, titular = ?, rif_cedula = ?, telefono_pago_movil = ?, status = ? WHERE id = ?;`,
          args: [
            String(data.nombre_banco || ''),
            String(data.codigo_banco || ''),
            String(data.numero_cuenta || ''),
            String(data.titular || ''),
            String(data.rif_cedula || ''),
            String(data.telefono_pago_movil || ''),
            data.status ? 1 : 0,
            Number(data.id),
          ],
        });
        return NextResponse.json({ ok: true, message: 'Banco actualizado.' });
      }
      if (action === 'delete') {
        await client.execute({ sql: `DELETE FROM bancos WHERE id = ?;`, args: [Number(data.id)] });
        return NextResponse.json({ ok: true, message: 'Banco eliminado.' });
      }
    }

    if (entity === 'graduado') {
      if (action === 'create') {
        await client.execute({
          sql: `INSERT INTO graduados (id_usuario, id_carrera, fecha_graduacion, estado, observaciones, id_admin_graduacion) VALUES (?, ?, ?, ?, ?, ?);`,
          args: [
            Number(data.id_usuario),
            data.id_carrera ? Number(data.id_carrera) : null,
            String(data.fecha_graduacion || new Date().toISOString().slice(0, 10)),
            String(data.estado || 'graduado'),
            String(data.observaciones || ''),
            session.id,
          ],
        });
        return NextResponse.json({ ok: true, message: 'Registro de graduación creado.' });
      }
      if (action === 'update') {
        await client.execute({
          sql: `UPDATE graduados SET estado = ?, titulo_entregado = ?, fecha_entrega_titulo = ?, acta_entrega = ?, observaciones = ? WHERE id = ?;`,
          args: [
            String(data.estado || 'graduado'),
            data.titulo_entregado ? 1 : 0,
            data.fecha_entrega_titulo ? String(data.fecha_entrega_titulo) : null,
            String(data.acta_entrega || ''),
            String(data.observaciones || ''),
            Number(data.id),
          ],
        });
        return NextResponse.json({ ok: true, message: 'Registro de graduado actualizado.' });
      }
      if (action === 'delete') {
        await client.execute({ sql: `DELETE FROM graduados WHERE id = ?;`, args: [Number(data.id)] });
        return NextResponse.json({ ok: true, message: 'Registro eliminado.' });
      }
    }

    return NextResponse.json({ ok: false, error: 'Operación CRUD no soportada.' }, { status: 400 });
  } catch (error: any) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }
}
