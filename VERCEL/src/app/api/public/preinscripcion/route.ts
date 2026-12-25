import { NextResponse } from 'next/server';
import { client } from '@/db';
import { ensureSecondaryTables, normalizeCedula } from '@/lib/turso-helpers';

export async function GET() {
  try {
    await ensureSecondaryTables();
    const [cfgRs, carRs, perRs, estRs, genRs, ecRs, vivRs, tenRs, ingRs, tcRs] = await Promise.all([
      client.execute(`SELECT valor FROM secretaria_config WHERE clave = 'mostrar_preinscripcion' LIMIT 1;`).catch(() => ({ rows: [] as any[] })),
      client.execute(`SELECT id_carrera, nombre_carrera, cod_carrera FROM carreras WHERE id_carrera > 0 AND activa = 1 ORDER BY nombre_carrera ASC;`),
      client.execute(`SELECT id_periodo, nombre_periodo FROM periodos_academicos WHERE activo = 1 ORDER BY id_periodo DESC LIMIT 1;`),
      client.execute(`SELECT id_estado, estado FROM estados ORDER BY estado ASC;`).catch(() => ({ rows: [] as any[] })),
      client.execute(`SELECT id, genero FROM genero ORDER BY id ASC;`).catch(() => ({ rows: [] as any[] })),
      client.execute(`SELECT id, estado_civil FROM estado_civil ORDER BY id ASC;`).catch(() => ({ rows: [] as any[] })),
      client.execute(`SELECT id, vivienda FROM tipo_vivienda ORDER BY id ASC;`).catch(() => ({ rows: [] as any[] })),
      client.execute(`SELECT id, tenencia FROM tenencia_vivienda ORDER BY id ASC;`).catch(() => ({ rows: [] as any[] })),
      client.execute(`SELECT id, ingreso FROM ingresos ORDER BY id ASC;`).catch(() => ({ rows: [] as any[] })),
      client.execute(`SELECT id, tipo FROM tipo_cedula ORDER BY id ASC;`).catch(() => ({ rows: [] as any[] })),
    ]);

    const habilitada = cfgRs.rows[0] ? String(cfgRs.rows[0].valor) !== '0' : true;

    return NextResponse.json({
      ok: true,
      habilitada,
      periodoActivo: perRs.rows[0] || null,
      carreras: carRs.rows,
      estados: estRs.rows,
      generos: genRs.rows,
      estadosCiviles: ecRs.rows,
      tiposVivienda: vivRs.rows,
      tenenciasVivienda: tenRs.rows,
      ingresos: ingRs.rows,
      tiposCedula: tcRs.rows,
    });
  } catch (error: any) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    await ensureSecondaryTables();
    const body = await request.json();

    const cfgRs = await client
      .execute(`SELECT valor FROM secretaria_config WHERE clave = 'mostrar_preinscripcion' LIMIT 1;`)
      .catch(() => ({ rows: [] as any[] }));
    if (cfgRs.rows[0] && String(cfgRs.rows[0].valor) === '0') {
      return NextResponse.json(
        { ok: false, error: 'La preinscripción está temporalmente deshabilitada por Secretaría.' },
        { status: 403 }
      );
    }

    const tipoCedula = String(body.tipo_cedula || 'V-').trim();
    const numCedula = String(body.numero_cedula || '').replace(/[^0-9]/g, '');
    const idusuario = numCedula ? `${tipoCedula}${numCedula}`.replace(/^([VE])(\d)/, '$1-$2') : String(body.idusuario || '').trim();
    const nombre = String(body.nombre || '').trim().toUpperCase();
    const email = String(body.email || '').trim();
    const carrera = Number(body.carrera || 0);

    if (!idusuario || !nombre || !carrera) {
      return NextResponse.json({ ok: false, error: 'Cédula, nombre completo y carrera son obligatorios.' }, { status: 400 });
    }

    const norm = normalizeCedula(idusuario);
    if (!norm.valid) {
      return NextResponse.json({ ok: false, error: 'Formato de cédula inválido.' }, { status: 400 });
    }

    const ph = norm.variants.map(() => '?').join(',');
    const dupRes = await client.execute({
      sql: `SELECT id FROM preinscripcion WHERE (idusuario IN (${ph}) OR username IN (${ph})) AND status = 'Pendiente' LIMIT 1;`,
      args: [...norm.variants, ...norm.variants],
    });
    if (dupRes.rows.length > 0) {
      return NextResponse.json(
        { ok: false, error: 'Ya existe una preinscripción pendiente registrada con esta cédula.' },
        { status: 409 }
      );
    }

    const hoy = new Date().toISOString().slice(0, 10);
    const ins = await client.execute({
      sql: `
        INSERT INTO preinscripcion (
          idusuario, nombre, username, email, tlf, cel, direccion,
          ciudad, estado, municipio, parroquia, comuna, etnia, casaapto, punto_referencia,
          grupo_familiar, acargo_usted, fuente_ingresos, tipo_vivienda, tenencia_vivienda,
          enfermedad, discapacidad, titulos, institutos, pais_titulo, legalizado_titulo,
          turno, sede, potencialidades, carrera, genero, edo_civil, fecha_nac, num_telf_opc,
          fecha_ingreso, status, user_type
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pendiente', 'preinscrito');
      `,
      args: [
        norm.formatted,
        nombre,
        norm.formatted,
        email,
        String(body.tlf || ''),
        String(body.cel || ''),
        String(body.direccion || ''),
        String(body.ciudad || ''),
        String(body.estado || ''),
        String(body.municipio || ''),
        String(body.parroquia || ''),
        String(body.comuna || ''),
        String(body.etnia || 'Ninguna'),
        String(body.casaapto || ''),
        String(body.punto_referencia || ''),
        Number(body.grupo_familiar || 0),
        Number(body.acargo_usted || 0),
        String(body.fuente_ingresos || ''),
        String(body.tipo_vivienda || ''),
        String(body.tenencia_vivienda || ''),
        String(body.enfermedad || ''),
        String(body.discapacidad || ''),
        String(body.titulos || 'Bachiller'),
        String(body.institutos || ''),
        String(body.pais_titulo || 'Venezuela'),
        String(body.legalizado_titulo || ''),
        String(body.turno || 'Diurno'),
        String(body.sede || 'Puerto Cabello'),
        String(body.potencialidades || ''),
        carrera,
        String(body.genero || ''),
        String(body.edo_civil || ''),
        body.fecha_nac ? String(body.fecha_nac) : null,
        String(body.num_telf_opc || ''),
        hoy,
      ],
    });

    return NextResponse.json({
      ok: true,
      id: Number(ins.lastInsertRowid || 0),
      message: 'Preinscripción registrada exitosamente. Presente sus documentos en Control de Estudios para formalizar.',
    });
  } catch (error: any) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }
}
