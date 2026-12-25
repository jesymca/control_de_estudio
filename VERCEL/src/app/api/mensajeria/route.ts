import { NextResponse } from 'next/server';
import { client } from '@/db';
import { requireSession } from '@/lib/turso-helpers';

export async function GET(request: Request) {
  const { session, errorRes } = await requireSession();
  if (errorRes || !session) return errorRes!;

  try {
    const { searchParams } = new URL(request.url);
    const tipo = searchParams.get('tipo') || 'inbox';

    if (tipo === 'destinatarios') {
      const q = (searchParams.get('q') || '').trim();
      let sql = `SELECT id, idusuario, nombre, email, user_type, admin, docente, usuario FROM users WHERE status = 1 AND id != ?`;
      const args: any[] = [session.id];
      if (q) {
        sql += ` AND (nombre LIKE ? OR idusuario LIKE ? OR email LIKE ?)`;
        const like = `%${q}%`;
        args.push(like, like, like);
      } else {
        sql += ` AND (admin = 1 OR super_user = 1 OR docente = 1 OR usuario = 1)`;
      }
      sql += ` ORDER BY nombre ASC LIMIT 50;`;
      const rs = await client.execute({ sql, args });
      return NextResponse.json({ ok: true, usuarios: rs.rows });
    }

    if (tipo === 'enviados') {
      const rs = await client.execute({
        sql: `
          SELECT m.*, u.nombre AS destinatario_nombre, u.email AS destinatario_email, u.idusuario AS destinatario_cedula
          FROM \`mensajeria\` m
          LEFT JOIN \`users\` u ON m.id_usuario_destinatario = u.id
          WHERE m.id_usuario_remitente = ? AND COALESCE(m.eliminado_remitente, 0) = 0
          ORDER BY m.fecha_envio DESC LIMIT 80;
        `,
        args: [session.id],
      });
      return NextResponse.json({ ok: true, mensajes: rs.rows });
    }

    const rs = await client.execute({
      sql: `
        SELECT m.*, u.nombre AS remitente_nombre, u.email AS remitente_email, u.idusuario AS remitente_cedula
        FROM \`mensajeria\` m
        LEFT JOIN \`users\` u ON m.id_usuario_remitente = u.id
        WHERE m.id_usuario_destinatario = ? AND COALESCE(m.eliminado_destinatario, 0) = 0
        ORDER BY m.fecha_envio DESC LIMIT 80;
      `,
      args: [session.id],
    });

    return NextResponse.json({ ok: true, mensajes: rs.rows });
  } catch (error: any) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const { session, errorRes } = await requireSession();
  if (errorRes || !session) return errorRes!;

  try {
    const body = await request.json();
    const { action } = body;

    if (action === 'enviar') {
      const id_destinatario = Number(body.id_destinatario || 0);
      const titulo = String(body.titulo || '').trim();
      const mensaje = String(body.mensaje || '').trim();
      if (!id_destinatario || !titulo || !mensaje) {
        return NextResponse.json({ ok: false, error: 'Destinatario, asunto y mensaje son obligatorios.' }, { status: 400 });
      }
      await client.execute({
        sql: `
          INSERT INTO \`mensajeria\`
          (id_usuario_remitente, id_usuario_destinatario, titulo, mensaje, fecha_envio, leido, eliminado_remitente, eliminado_destinatario)
          VALUES (?, ?, ?, ?, datetime('now'), 0, 0, 0);
        `,
        args: [session.id, id_destinatario, titulo, mensaje],
      });
      return NextResponse.json({ ok: true, message: 'Mensaje enviado correctamente.' });
    }

    if (action === 'marcar_leido') {
      await client.execute({
        sql: `UPDATE \`mensajeria\` SET leido = 1 WHERE id = ? AND id_usuario_destinatario = ?;`,
        args: [Number(body.id_mensaje), session.id],
      });
      return NextResponse.json({ ok: true });
    }

    if (action === 'eliminar') {
      const id = Number(body.id_mensaje || 0);
      const bandeja = String(body.bandeja || 'inbox');
      if (bandeja === 'enviados') {
        await client.execute({
          sql: `UPDATE \`mensajeria\` SET eliminado_remitente = 1 WHERE id = ? AND id_usuario_remitente = ?;`,
          args: [id, session.id],
        });
      } else {
        await client.execute({
          sql: `UPDATE \`mensajeria\` SET eliminado_destinatario = 1 WHERE id = ? AND id_usuario_destinatario = ?;`,
          args: [id, session.id],
        });
      }
      return NextResponse.json({ ok: true, message: 'Mensaje eliminado.' });
    }

    return NextResponse.json({ ok: false, error: 'Acción no válida' }, { status: 400 });
  } catch (error: any) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }
}
