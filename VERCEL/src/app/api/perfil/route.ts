import { NextResponse } from 'next/server';
import { client } from '@/db';
import { hashPassword, verifyPassword } from '@/lib/auth';
import { getR2PublicUrl, uploadFileToR2 } from '@/lib/r2';
import { registrarAuditoria, requireSession } from '@/lib/turso-helpers';

export async function GET() {
  const { session, errorRes } = await requireSession();
  if (errorRes || !session) return errorRes!;

  try {
    const [uRes, estRes, genRes, ecRes] = await Promise.all([
      client.execute({
        sql: `
          SELECT u.id, u.idusuario, u.nombre, u.username, u.email, u.tlf, u.cel, u.num_telf_opc,
                 u.fecha_nac, u.genero, u.edo_civil, u.direccion, u.estado, u.ciudad, u.municipio,
                 u.parroquia, u.casaapto, u.punto_referencia, u.foto_perfil, u.carrera, u.turno, u.sede,
                 c.nombre_carrera
          FROM users u
          LEFT JOIN carreras c ON u.carrera = c.id_carrera
          WHERE u.id = ? LIMIT 1;
        `,
        args: [session.id],
      }),
      client.execute(`SELECT id_estado, estado FROM estados ORDER BY estado ASC;`).catch(() => ({ rows: [] as any[] })),
      client.execute(`SELECT id, genero FROM genero ORDER BY id ASC;`).catch(() => ({ rows: [] as any[] })),
      client.execute(`SELECT id, estado_civil FROM estado_civil ORDER BY id ASC;`).catch(() => ({ rows: [] as any[] })),
    ]);

    if (uRes.rows.length === 0) {
      return NextResponse.json({ ok: false, error: 'Usuario no encontrado.' }, { status: 404 });
    }

    const u: any = uRes.rows[0];
    return NextResponse.json({
      ok: true,
      perfil: {
        ...u,
        fotoUrl: getR2PublicUrl('foto_perfil', u.foto_perfil ? String(u.foto_perfil) : null),
      },
      catalogos: {
        estados: estRes.rows,
        generos: genRes.rows,
        estadosCiviles: ecRes.rows,
      },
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

    // Subida de foto de perfil a Cloudflare R2
    if (contentType.includes('multipart/form-data')) {
      const formData = await request.formData();
      const file = formData.get('foto') as File | null;
      if (!file || file.size === 0) {
        return NextResponse.json({ ok: false, error: 'Debe seleccionar una imagen válida.' }, { status: 400 });
      }
      if (file.size > 4 * 1024 * 1024) {
        return NextResponse.json({ ok: false, error: 'La imagen no debe superar los 4 MB.' }, { status: 400 });
      }

      const ext = (file.name.split('.').pop() || 'jpg').toLowerCase();
      if (!['jpg', 'jpeg', 'png', 'webp'].includes(ext)) {
        return NextResponse.json({ ok: false, error: 'Formato permitido: JPG, PNG o WEBP.' }, { status: 400 });
      }

      const filename = `perfil_${session.id}_${Date.now()}.${ext}`;
      const buffer = Buffer.from(await file.arrayBuffer());
      const uploaded = await uploadFileToR2({
        folder: 'foto_perfil',
        filename,
        buffer,
        contentType: file.type || 'image/jpeg',
      });

      await client.execute({
        sql: `UPDATE users SET foto_perfil = ? WHERE id = ?;`,
        args: [filename, session.id],
      });

      await registrarAuditoria({
        usuario_id: session.id,
        accion: 'UPDATE',
        tabla_afectada: 'users',
        registro_id: session.id,
        valores_nuevos: { foto_perfil: filename },
        modulo_sistema: 'Mi Perfil',
        descripcion: 'Actualización de foto de perfil en Cloudflare R2',
      });

      return NextResponse.json({ ok: true, foto_perfil: filename, fotoUrl: uploaded.url, message: 'Foto actualizada en Cloudflare R2.' });
    }

    const body = await request.json();
    const accion = String(body.accion || '');

    if (accion === 'actualizar_datos') {
      const email = String(body.email || '').trim();
      const tlf = String(body.tlf || '').trim();
      const cel = String(body.cel || '').trim();
      const num_telf_opc = String(body.num_telf_opc || '').trim();
      const fecha_nac = String(body.fecha_nac || '').trim() || null;
      const genero = String(body.genero || '').trim();
      const edo_civil = String(body.edo_civil || '').trim();

      if (email) {
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          return NextResponse.json({ ok: false, error: 'Formato de correo inválido.' }, { status: 400 });
        }
        const dup = await client.execute({
          sql: `SELECT id FROM users WHERE email = ? AND id != ? LIMIT 1;`,
          args: [email, session.id],
        });
        if (dup.rows.length > 0) {
          return NextResponse.json({ ok: false, error: 'Ese correo ya está registrado por otro usuario.' }, { status: 409 });
        }
      }

      await client.execute({
        sql: `UPDATE users SET email = ?, tlf = ?, cel = ?, num_telf_opc = ?, fecha_nac = ?, genero = ?, edo_civil = ? WHERE id = ?;`,
        args: [email || '', tlf, cel, num_telf_opc, fecha_nac, genero, edo_civil, session.id],
      });

      await registrarAuditoria({
        usuario_id: session.id,
        accion: 'UPDATE',
        tabla_afectada: 'users',
        registro_id: session.id,
        valores_nuevos: { email, cel, tlf },
        modulo_sistema: 'Mi Perfil',
        descripcion: 'Actualización de datos personales',
      });

      return NextResponse.json({ ok: true, message: 'Datos personales y correo actualizados.' });
    }

    if (accion === 'actualizar_ubicacion') {
      await client.execute({
        sql: `UPDATE users SET estado = ?, ciudad = ?, municipio = ?, parroquia = ?, direccion = ?, casaapto = ?, punto_referencia = ? WHERE id = ?;`,
        args: [
          String(body.estado || ''),
          String(body.ciudad || ''),
          String(body.municipio || ''),
          String(body.parroquia || ''),
          String(body.direccion || ''),
          String(body.casaapto || ''),
          String(body.punto_referencia || ''),
          session.id,
        ],
      });

      await registrarAuditoria({
        usuario_id: session.id,
        accion: 'UPDATE',
        tabla_afectada: 'users',
        registro_id: session.id,
        modulo_sistema: 'Mi Perfil',
        descripcion: 'Actualización de ubicación y dirección',
      });

      return NextResponse.json({ ok: true, message: 'Ubicación y dirección actualizadas.' });
    }

    if (accion === 'cambiar_password') {
      const actual = String(body.password_actual || '');
      const nueva = String(body.password_nueva || '');
      if (nueva.length < 6) {
        return NextResponse.json({ ok: false, error: 'La nueva contraseña debe tener al menos 6 caracteres.' }, { status: 400 });
      }

      const rs = await client.execute({ sql: `SELECT password FROM users WHERE id = ? LIMIT 1;`, args: [session.id] });
      const stored = String(rs.rows[0]?.password || '');
      const okActual = await verifyPassword(actual, stored);
      if (!okActual) {
        return NextResponse.json({ ok: false, error: 'La contraseña actual no es correcta.' }, { status: 400 });
      }

      const hash = await hashPassword(nueva);
      await client.execute({ sql: `UPDATE users SET password = ? WHERE id = ?;`, args: [hash, session.id] });

      await registrarAuditoria({
        usuario_id: session.id,
        accion: 'UPDATE',
        tabla_afectada: 'users',
        registro_id: session.id,
        modulo_sistema: 'Mi Perfil',
        descripcion: 'Cambio de contraseña desde Mi Perfil',
      });

      return NextResponse.json({ ok: true, message: 'Contraseña actualizada exitosamente.' });
    }

    return NextResponse.json({ ok: false, error: 'Acción no válida' }, { status: 400 });
  } catch (error: any) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }
}
