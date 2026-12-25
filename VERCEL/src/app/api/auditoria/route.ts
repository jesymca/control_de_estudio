import { NextResponse } from 'next/server';
import { client } from '@/db';
import { requireAdminSession } from '@/lib/turso-helpers';

export async function GET(request: Request) {
  const { errorRes } = await requireAdminSession();
  if (errorRes) return errorRes;

  try {
    const { searchParams } = new URL(request.url);
    const tipo = searchParams.get('tipo') || 'auditoria';
    const q = (searchParams.get('q') || '').trim();
    const accion = (searchParams.get('accion') || '').trim();

    if (tipo === 'visitas') {
      const wheres: string[] = [];
      const args: any[] = [];
      if (q) {
        wheres.push('(u.nombre LIKE ? OR u.username LIKE ? OR v.web LIKE ? OR v.ip LIKE ?)');
        const like = `%${q}%`;
        args.push(like, like, like, like);
      }
      const w = wheres.length ? `WHERE ${wheres.join(' AND ')}` : '';
      const rs = await client.execute({
        sql: `
          SELECT v.*, u.nombre AS usuario_nombre, u.username
          FROM \`visitas\` v
          LEFT JOIN \`users\` u ON v.id_usuario = u.id
          ${w}
          ORDER BY v.id DESC LIMIT 150;
        `,
        args,
      });
      return NextResponse.json({ ok: true, registros: rs.rows });
    }

    const wheres: string[] = [];
    const args: any[] = [];
    if (q) {
      wheres.push('(u.nombre LIKE ? OR u.username LIKE ? OR a.tabla_afectada LIKE ? OR a.descripcion LIKE ?)');
      const like = `%${q}%`;
      args.push(like, like, like, like);
    }
    if (accion) {
      wheres.push('a.accion = ?');
      args.push(accion);
    }
    const w = wheres.length ? `WHERE ${wheres.join(' AND ')}` : '';

    const rs = await client.execute({
      sql: `
        SELECT a.*, u.nombre AS usuario_nombre, u.username
        FROM \`auditoria\` a
        LEFT JOIN \`users\` u ON a.usuario_id = u.id
        ${w}
        ORDER BY a.id DESC LIMIT 150;
      `,
      args,
    });

    return NextResponse.json({ ok: true, registros: rs.rows });
  } catch (error: any) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }
}
