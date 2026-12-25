import { NextResponse } from 'next/server';
import { client } from '@/db';
import { verifyPassword, createSessionToken, AuthUser } from '@/lib/auth';
import { getIpFromRequest, normalizeCedula, PERMISOS_COLS, registrarAuditoria, registrarVisita } from '@/lib/turso-helpers';

export async function POST(request: Request) {
  try {
    const { identifier, password } = await request.json();

    if (!identifier || !password) {
      return NextResponse.json(
        { ok: false, error: 'Por favor ingrese su usuario, cédula o correo y su contraseña.' },
        { status: 400 }
      );
    }

    const cleanId = String(identifier).trim();
    const norm = normalizeCedula(cleanId);

    let sql = `SELECT * FROM \`users\` WHERE (username = ? OR email = ? OR idusuario = ?) LIMIT 1;`;
    let args: any[] = [cleanId, cleanId, cleanId];

    if (norm.valid && norm.variants.length > 0) {
      const ph = norm.variants.map(() => '?').join(',');
      sql = `SELECT * FROM \`users\` WHERE (email = ? OR username IN (${ph}) OR idusuario IN (${ph})) LIMIT 1;`;
      args = [cleanId, ...norm.variants, ...norm.variants];
    }

    const rs = await client.execute({ sql, args });
    const ip = getIpFromRequest(request);
    const ua = request.headers.get('user-agent') || '';

    if (rs.rows.length === 0) {
      await registrarAuditoria({
        usuario_id: 0,
        accion: 'LOGIN_FAILED',
        tabla_afectada: 'users',
        modulo_sistema: 'Autenticación',
        descripcion: `Usuario no encontrado: ${cleanId}`,
        ip_origen: ip,
        user_agent: ua,
      });
      return NextResponse.json(
        { ok: false, error: 'Usuario o contraseña incorrectos.' },
        { status: 401 }
      );
    }

    const row: any = rs.rows[0];
    const passwordMatch = await verifyPassword(String(password), String(row.password || ''));

    if (!passwordMatch) {
      await registrarAuditoria({
        usuario_id: Number(row.id),
        accion: 'LOGIN_FAILED',
        tabla_afectada: 'users',
        registro_id: Number(row.id),
        modulo_sistema: 'Autenticación',
        descripcion: `Contraseña incorrecta para ${cleanId}`,
        ip_origen: ip,
        user_agent: ua,
      });
      return NextResponse.json(
        { ok: false, error: 'Usuario o contraseña incorrectos.' },
        { status: 401 }
      );
    }

    // Perfiles disponibles (exacto a getAvailableProfiles en PHP)
    const availableProfiles: string[] = [];
    if (Number(row.admin) === 1 || row.user_type === 'admin') availableProfiles.push('admin');
    if (Number(row.super_user) === 1) availableProfiles.push('super_user');
    if (Number(row.docente) === 1 || row.user_type === 'docente') availableProfiles.push('docente');
    if (Number(row.estudiante) === 1 || row.user_type === 'estudiante') availableProfiles.push('estudiante');
    if (
      Number(row.usuario) === 1 ||
      Boolean(row.carrera_di && Number(row.carrera_di) > 0) ||
      row.user_type === 'director_de_carrera'
    ) {
      availableProfiles.push('director_de_carrera');
    }

    if (availableProfiles.length === 0) {
      availableProfiles.push(String(row.user_type || 'estudiante'));
    }

    const isAdmin = availableProfiles.includes('admin') || availableProfiles.includes('super_user');
    const isSuperUser = availableProfiles.includes('super_user');
    const isDocente = availableProfiles.includes('docente');
    const isEstudiante = availableProfiles.includes('estudiante');
    const isDirector = availableProfiles.includes('director_de_carrera');

    // Guardar solo los permisos activos (=1) para mantener la cookie ligera
    const activePerms: Record<string, number> = {};
    for (const p of PERMISOS_COLS) {
      if (Number(row[p.key]) === 1) {
        activePerms[p.key] = 1;
      }
    }

    const defaultRole = availableProfiles[0];

    const authUser: AuthUser = {
      id: Number(row.id),
      idusuario: row.idusuario ? String(row.idusuario) : null,
      nombre: String(row.nombre || ''),
      username: String(row.username || ''),
      email: String(row.email || ''),
      user_type: String(row.user_type || 'user'),
      carrera: row.carrera ? Number(row.carrera) : null,
      carrera_di: row.carrera_di ? Number(row.carrera_di) : null,
      vocero: row.vocero ? Number(row.vocero) : 0,
      foto_perfil: row.foto_perfil ? String(row.foto_perfil) : null,
      status: Number(row.status ?? 1),
      roles: {
        isAdmin,
        isSuperUser,
        isDocente,
        isEstudiante,
        isDirector,
      },
      permissions: activePerms,
      activeRole: defaultRole,
    };

    const token = createSessionToken(authUser);

    await Promise.all([
      registrarAuditoria({
        usuario_id: authUser.id,
        accion: 'LOGIN',
        tabla_afectada: 'users',
        registro_id: authUser.id,
        valores_nuevos: { username: cleanId },
        modulo_sistema: 'Autenticación',
        descripcion: 'Inicio de sesión exitoso',
        ip_origen: ip,
        user_agent: ua,
      }),
      registrarVisita(authUser.id, 'login', ip),
    ]);

    let targetUrl = '/profile-selector';
    if (availableProfiles.length === 1) {
      const single = availableProfiles[0];
      if (single === 'director_de_carrera') targetUrl = '/director-de-carrera';
      else if (single === 'super_user') targetUrl = '/super-user';
      else targetUrl = `/${single}`;
    }

    const response = NextResponse.json({
      ok: true,
      message: `Bienvenido/a ${authUser.nombre}`,
      user: authUser,
      availableProfiles,
      targetUrl,
    });

    response.cookies.set('uptpc_session', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 24 * 7,
    });

    return response;
  } catch (error: any) {
    console.error('Error en API Login:', error);
    return NextResponse.json(
      { ok: false, error: 'Error interno de autenticación: ' + error.message },
      { status: 500 }
    );
  }
}
