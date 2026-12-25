import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { client } from '@/db';
import { hashPassword } from '@/lib/auth';
import { ensureSecondaryTables, getIpFromRequest, normalizeCedula, registrarAuditoria } from '@/lib/turso-helpers';

export async function POST(request: Request) {
  try {
    await ensureSecondaryTables();
    const body = await request.json();
    const action = String(body.action || 'request');
    const ip = getIpFromRequest(request);

    if (action === 'request') {
      const identifier = String(body.identifier || body.email || '').trim();
      if (!identifier) {
        return NextResponse.json({ ok: false, error: 'Ingrese su correo o cédula registrada.' }, { status: 400 });
      }

      const norm = normalizeCedula(identifier);
      let sql = `SELECT id, nombre, email, status FROM users WHERE (email = ? OR username = ? OR idusuario = ?) LIMIT 1;`;
      let args: any[] = [identifier, identifier, identifier];
      if (norm.valid) {
        const ph = norm.variants.map(() => '?').join(',');
        sql = `SELECT id, nombre, email, status FROM users WHERE (email = ? OR username IN (${ph}) OR idusuario IN (${ph})) LIMIT 1;`;
        args = [identifier, ...norm.variants, ...norm.variants];
      }

      const rs = await client.execute({ sql, args });
      if (rs.rows.length === 0) {
        return NextResponse.json({ ok: false, error: 'No se encontró ningún usuario con ese correo o cédula.' }, { status: 404 });
      }

      const u: any = rs.rows[0];
      const email = String(u.email || '').trim();
      if (!email) {
        return NextResponse.json(
          { ok: false, error: 'Tu usuario no tiene correo registrado. Contacta a Control de Estudios para actualizarlo.' },
          { status: 400 }
        );
      }

      const token = crypto.randomBytes(24).toString('hex');
      const expira = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString().slice(0, 19).replace('T', ' ');

      await client.execute({
        sql: `INSERT INTO password_resets (user_id, email, token, expira, usado) VALUES (?, ?, ?, ?, 0);`,
        args: [Number(u.id), email, token, expira],
      });

      const appUrl = (process.env.NEXT_PUBLIC_APP_URL || '').replace(/\/$/, '');
      const resetLink = `${appUrl}/recuperar-password?token=${token}`;

      let emailSent = false;
      const resendKey = process.env.RESEND_API_KEY;
      if (resendKey) {
        try {
          const mailRes = await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${resendKey}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              from: process.env.EMAIL_FROM || 'Control de Estudios UPTPC <no-reply@uptpc.edu.ve>',
              to: [email],
              subject: 'Recuperación de Contraseña - Control de Estudios UPTPC',
              html: `<p>Hola <strong>${String(u.nombre)}</strong>,</p><p>Haz clic en el siguiente enlace para restablecer tu contraseña (válido por 2 horas):</p><p><a href="${resetLink}">${resetLink}</a></p>`,
            }),
          });
          emailSent = mailRes.ok;
        } catch {
          emailSent = false;
        }
      }

      await registrarAuditoria({
        usuario_id: Number(u.id),
        accion: 'PASSWORD_RESET_REQUEST',
        tabla_afectada: 'password_resets',
        registro_id: Number(u.id),
        modulo_sistema: 'Seguridad',
        descripcion: `Solicitud de recuperación de contraseña (${emailSent ? 'email enviado' : 'sin proveedor SMTP/Resend'})`,
        ip_origen: ip,
      });

      return NextResponse.json({
        ok: true,
        emailSent,
        maskedEmail: email.replace(/^(.{2})(.*)(@.*)$/, (_, a, b, c) => `${a}${'*'.repeat(Math.min(6, b.length))}${c}`),
        message: emailSent
          ? 'Se ha enviado un enlace de recuperación a tu correo electrónico.'
          : 'Token de recuperación generado en base de datos, pero no hay proveedor de correo configurado en Vercel (RESEND_API_KEY). Solicite a Control de Estudios la validación o configure RESEND_API_KEY.',
      });
    }

    if (action === 'reset') {
      const token = String(body.token || '').trim();
      const password = String(body.password || '');
      if (!token || password.length < 6) {
        return NextResponse.json(
          { ok: false, error: 'Token válido y contraseña de al menos 6 caracteres son obligatorios.' },
          { status: 400 }
        );
      }

      const rs = await client.execute({
        sql: `SELECT id, user_id, expira, usado FROM password_resets WHERE token = ? LIMIT 1;`,
        args: [token],
      });
      if (rs.rows.length === 0) {
        return NextResponse.json({ ok: false, error: 'Token de recuperación inválido.' }, { status: 400 });
      }
      const r: any = rs.rows[0];
      if (Number(r.usado) === 1) {
        return NextResponse.json({ ok: false, error: 'Este enlace ya fue utilizado.' }, { status: 400 });
      }
      const expDate = new Date(String(r.expira).replace(' ', 'T') + 'Z');
      if (Number.isNaN(expDate.getTime()) || Date.now() > expDate.getTime()) {
        return NextResponse.json({ ok: false, error: 'El token de recuperación ha expirado.' }, { status: 400 });
      }

      const hash = await hashPassword(password);
      await client.execute({
        sql: `UPDATE users SET password = ? WHERE id = ?;`,
        args: [hash, Number(r.user_id)],
      });
      await client.execute({
        sql: `UPDATE password_resets SET usado = 1 WHERE id = ?;`,
        args: [Number(r.id)],
      });

      await registrarAuditoria({
        usuario_id: Number(r.user_id),
        accion: 'PASSWORD_RESET',
        tabla_afectada: 'users',
        registro_id: Number(r.user_id),
        modulo_sistema: 'Seguridad',
        descripcion: 'Contraseña restablecida mediante token de recuperación',
        ip_origen: ip,
      });

      return NextResponse.json({ ok: true, message: 'Contraseña actualizada correctamente. Ya puedes iniciar sesión.' });
    }

    return NextResponse.json({ ok: false, error: 'Acción no válida' }, { status: 400 });
  } catch (error: any) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }
}
