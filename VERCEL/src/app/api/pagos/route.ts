import { NextResponse } from 'next/server';
import { client } from '@/db';
import { getR2PublicUrl, uploadFileToR2 } from '@/lib/r2';
import { registrarAuditoria, requireSession } from '@/lib/turso-helpers';

export async function GET(request: Request) {
  const { session, errorRes } = await requireSession();
  if (errorRes || !session) return errorRes!;

  try {
    const { searchParams } = new URL(request.url);
    const estado = searchParams.get('estado');
    const desde = searchParams.get('desde');
    const hasta = searchParams.get('hasta');
    const q = (searchParams.get('q') || '').trim();
    const soloMios = searchParams.get('mios') === '1' || (!session.roles.isAdmin && !session.roles.isSuperUser);

    let sql = `
      SELECT 
        p.id, p.estudiante_id,
        u.nombre AS estudiante_nombre, u.idusuario AS estudiante_cedula,
        c.nombre_carrera AS carrera,
        p.tipo_pago, p.otro_concepto, p.monto, p.metodo_pago,
        p.banco_origen, p.banco_destino_id, b.nombre_banco AS banco_destino,
        p.referencia, p.comprobante, p.status_pago, p.motivo_rechazo,
        p.fecha_pago, p.fecha_transaccion, p.observaciones
      FROM \`pagos\` p
      LEFT JOIN \`users\` u ON p.estudiante_id = u.id
      LEFT JOIN \`carreras\` c ON u.carrera = c.id_carrera
      LEFT JOIN \`bancos\` b ON p.banco_destino_id = b.id
    `;

    const conditions: string[] = [];
    const args: any[] = [];

    if (soloMios) {
      conditions.push('p.estudiante_id = ?');
      args.push(session.id);
    }
    if (estado && estado !== 'todos') {
      conditions.push('p.status_pago = ?');
      args.push(estado);
    }
    if (desde) {
      conditions.push('date(COALESCE(p.fecha_transaccion, p.fecha_pago)) >= ?');
      args.push(desde);
    }
    if (hasta) {
      conditions.push('date(COALESCE(p.fecha_transaccion, p.fecha_pago)) <= ?');
      args.push(hasta);
    }
    if (q) {
      conditions.push('(u.nombre LIKE ? OR u.idusuario LIKE ? OR p.referencia LIKE ? OR p.tipo_pago LIKE ?)');
      const like = `%${q}%`;
      args.push(like, like, like, like);
    }

    if (conditions.length > 0) {
      sql += ' WHERE ' + conditions.join(' AND ');
    }
    sql += ' ORDER BY p.id DESC LIMIT 200;';

    const [rs, bancosRs, metodosRs, tiposRs] = await Promise.all([
      client.execute({ sql, args }),
      client.execute(`SELECT * FROM bancos WHERE status = 1 ORDER BY nombre_banco ASC;`).catch(() => ({ rows: [] as any[] })),
      client.execute(`SELECT * FROM metodos_pago WHERE status = 1 ORDER BY id ASC;`).catch(() => ({ rows: [] as any[] })),
      client.execute(`SELECT * FROM tipo_pago WHERE status = 1 ORDER BY tipopago ASC;`).catch(() => ({ rows: [] as any[] })),
    ]);

    const pagos = rs.rows.map((p: any) => ({
      ...p,
      comprobanteUrl: p.comprobante
        ? getR2PublicUrl(
            String(p.comprobante).includes('soportes') ? 'soportes' : 'uploads',
            String(p.comprobante).replace(/^uploads\/comprobantes_pagos\//, '').replace(/^soportes\//, '')
          )
        : null,
    }));

    return NextResponse.json({
      ok: true,
      pagos,
      bancos: bancosRs.rows,
      metodos: metodosRs.rows,
      tiposPago: tiposRs.rows,
    });
  } catch (error: any) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const { session, errorRes } = await requireSession();
  if (errorRes || !session) return errorRes!;

  try {
    const contentType = request.headers.get('content-type') || '';
    let body: Record<string, any> = {};
    let comprobanteFilename = '';

    if (contentType.includes('multipart/form-data')) {
      const fd = await request.formData();
      fd.forEach((val, key) => {
        if (typeof val === 'string') body[key] = val;
      });
      const file = fd.get('comprobante') as File | null;
      if (file && file.size > 0) {
        if (file.size > 5 * 1024 * 1024) {
          return NextResponse.json({ ok: false, error: 'El comprobante no debe superar los 5 MB.' }, { status: 400 });
        }
        const ext = (file.name.split('.').pop() || 'jpg').toLowerCase();
        const filename = `pago_${session.id}_${Date.now()}.${ext}`;
        const buf = Buffer.from(await file.arrayBuffer());
        await uploadFileToR2({
          folder: 'uploads',
          filename: `comprobantes_pagos/${filename}`,
          buffer: buf,
          contentType: file.type || 'image/jpeg',
        });
        comprobanteFilename = `uploads/comprobantes_pagos/${filename}`;
      }
    } else {
      body = await request.json();
    }

    const action = String(body.action || '');
    const isAdmin = Boolean(session.roles.isAdmin || session.roles.isSuperUser);

    // 1. Declarar pago (Estudiante)
    if (action === 'declarar') {
      const monto = Number(body.monto || 0);
      if (monto <= 0) {
        return NextResponse.json({ ok: false, error: 'El monto debe ser mayor a cero.' }, { status: 400 });
      }
      await client.execute({
        sql: `
          INSERT INTO \`pagos\` (
            estudiante_id, tipo_pago, otro_concepto, monto, fecha_transaccion,
            metodo_pago, banco_origen, banco_destino_id, referencia, comprobante,
            status_pago, observaciones, registrado_por, fecha_pago
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pendiente', ?, ?, datetime('now'));
        `,
        args: [
          session.id,
          String(body.tipo_pago || 'Arancel General'),
          String(body.otro_concepto || ''),
          monto,
          String(body.fecha_transaccion || new Date().toISOString().slice(0, 10)),
          String(body.metodo_pago || 'Pago Móvil'),
          String(body.banco_origen || ''),
          body.banco_destino_id ? Number(body.banco_destino_id) : null,
          String(body.referencia || ''),
          comprobanteFilename || null,
          String(body.observaciones || ''),
          session.id,
        ],
      });
      return NextResponse.json({ ok: true, message: 'Pago declarado exitosamente. Pendiente por verificación de Control de Estudios.' });
    }

    if (!isAdmin) {
      return NextResponse.json({ ok: false, error: 'No autorizado.' }, { status: 403 });
    }

    // 2. Aprobar o rechazar
    if (action === 'cambiar_estado') {
      const pago_id = Number(body.pago_id || 0);
      const nuevo_estado = String(body.nuevo_estado || '');
      if (!pago_id || !['aprobado', 'rechazado', 'pendiente'].includes(nuevo_estado)) {
        return NextResponse.json({ ok: false, error: 'Parámetros inválidos.' }, { status: 400 });
      }
      await client.execute({
        sql: `UPDATE \`pagos\` SET status_pago = ?, motivo_rechazo = ? WHERE id = ?;`,
        args: [nuevo_estado, body.motivo_rechazo ? String(body.motivo_rechazo) : null, pago_id],
      });
      await registrarAuditoria({
        usuario_id: session.id,
        accion: 'UPDATE',
        tabla_afectada: 'pagos',
        registro_id: pago_id,
        valores_nuevos: { status_pago: nuevo_estado, motivo_rechazo: body.motivo_rechazo },
        modulo_sistema: 'Pagos',
        descripcion: `Pago #${pago_id} cambiado a estado ${nuevo_estado}`,
      });
      return NextResponse.json({ ok: true, message: `Pago #${pago_id} actualizado a ${nuevo_estado}.` });
    }

    // 3. Registrar pago manual admin
    if (action === 'registrar') {
      const estudiante_id = Number(body.estudiante_id || 0);
      const monto = Number(body.monto || 0);
      if (!estudiante_id || monto <= 0) {
        return NextResponse.json({ ok: false, error: 'Estudiante y monto mayor a cero son obligatorios.' }, { status: 400 });
      }
      await client.execute({
        sql: `
          INSERT INTO \`pagos\` (
            estudiante_id, tipo_pago, otro_concepto, monto, fecha_transaccion,
            metodo_pago, banco_origen, banco_destino_id, referencia, comprobante,
            observaciones, status_pago, registrado_por, fecha_pago
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'aprobado', ?, datetime('now'));
        `,
        args: [
          estudiante_id,
          String(body.tipo_pago || 'Inscripción'),
          String(body.otro_concepto || ''),
          monto,
          String(body.fecha_transaccion || new Date().toISOString().slice(0, 10)),
          String(body.metodo_pago || 'Transferencia'),
          String(body.banco_origen || ''),
          body.banco_destino_id ? Number(body.banco_destino_id) : null,
          String(body.referencia || ''),
          comprobanteFilename || null,
          String(body.observaciones || ''),
          session.id,
        ],
      });
      return NextResponse.json({ ok: true, message: 'Pago registrado y aprobado exitosamente.' });
    }

    // 4. Editar pago existente (CRUD)
    if (action === 'editar') {
      const pago_id = Number(body.id || body.pago_id || 0);
      await client.execute({
        sql: `
          UPDATE \`pagos\`
          SET tipo_pago = ?, monto = ?, metodo_pago = ?, banco_origen = ?, referencia = ?,
              fecha_transaccion = ?, observaciones = ?, status_pago = ?
          WHERE id = ?;
        `,
        args: [
          String(body.tipo_pago || ''),
          Number(body.monto || 0),
          String(body.metodo_pago || 'Transferencia'),
          String(body.banco_origen || ''),
          String(body.referencia || ''),
          body.fecha_transaccion ? String(body.fecha_transaccion) : null,
          String(body.observaciones || ''),
          String(body.status_pago || 'aprobado'),
          pago_id,
        ],
      });
      return NextResponse.json({ ok: true, message: `Pago #${pago_id} actualizado.` });
    }

    // 5. Eliminar pago
    if (action === 'eliminar') {
      const pago_id = Number(body.pago_id || body.id || 0);
      await client.execute({ sql: `DELETE FROM \`pagos\` WHERE id = ?;`, args: [pago_id] });
      await registrarAuditoria({
        usuario_id: session.id,
        accion: 'DELETE',
        tabla_afectada: 'pagos',
        registro_id: pago_id,
        modulo_sistema: 'Pagos',
        descripcion: `Pago #${pago_id} eliminado`,
      });
      return NextResponse.json({ ok: true, message: 'Pago eliminado.' });
    }

    return NextResponse.json({ ok: false, error: 'Acción no reconocida' }, { status: 400 });
  } catch (error: any) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }
}
