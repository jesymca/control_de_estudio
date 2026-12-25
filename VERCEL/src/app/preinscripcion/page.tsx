'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';

export default function PreinscripcionPage() {
  const [meta, setMeta] = useState<any>({ habilitada: true, carreras: [], estados: [], generos: [], estadosCiviles: [], tiposVivienda: [], tenenciasVivienda: [], ingresos: [] });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [resMsg, setResMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [form, setForm] = useState({
    tipo_cedula: 'V-', numero_cedula: '', nombre: '', email: '', cel: '', tlf: '', num_telf_opc: '',
    fecha_nac: '', genero: '', edo_civil: '', etnia: 'Ninguna',
    estado: '', ciudad: '', municipio: '', parroquia: '', comuna: '', direccion: '', casaapto: '', punto_referencia: '',
    grupo_familiar: 1, acargo_usted: 0, fuente_ingresos: '', tipo_vivienda: '', tenencia_vivienda: '',
    enfermedad: 'Ninguna', discapacidad: 'Ninguna', titulos: 'Bachiller', institutos: '', pais_titulo: 'Venezuela',
    legalizado_titulo: 'Si', carrera: '', turno: 'Diurno', sede: 'Puerto Cabello', potencialidades: '',
  });

  useEffect(() => {
    fetch('/api/public/preinscripcion')
      .then((r) => r.json())
      .then((d) => { if (d.ok) setMeta(d); })
      .finally(() => setLoading(false));
  }, []);

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setResMsg(null);
    const res = await fetch('/api/public/preinscripcion', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
    });
    const d = await res.json();
    setResMsg({ ok: Boolean(d.ok), text: d.ok ? d.message : d.error || 'Error registrando preinscripción' });
    setSaving(false);
  };

  if (loading) return <div className="min-h-screen flex items-center justify-center bg-slate-50 text-sm">Cargando formulario de preinscripción...</div>;

  return (
    <main className="min-h-screen bg-gradient-to-br from-blue-50 via-slate-50 to-indigo-50 py-8 px-4">
      <div className="max-w-4xl mx-auto bg-white border border-slate-200 rounded-2xl shadow-lg overflow-hidden">
        <div className="bg-blue-950 text-white px-6 py-5 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Image src="/img/control_estudios.png" alt="UPTPC" width={46} height={46} className="bg-white rounded-lg p-1 h-auto" />
            <div>
              <h1 className="text-lg font-extrabold">Preinscripción Nuevo Ingreso</h1>
              <p className="text-xs text-blue-200">
                UPTPC • {meta.periodoActivo ? `Período ${meta.periodoActivo.nombre_periodo}` : 'Control de Estudios'}
              </p>
            </div>
          </div>
          <Link href="/" className="px-3 py-1.5 bg-white/10 hover:bg-white/20 rounded-lg text-xs font-semibold">
            Volver al Login
          </Link>
        </div>

        <div className="p-6">
          {!meta.habilitada ? (
            <div className="p-6 text-center bg-amber-50 border border-amber-200 rounded-xl text-amber-900">
              <p className="font-bold">Preinscripción cerrada temporalmente</p>
              <p className="text-xs mt-1">Secretaría no tiene habilitado el módulo de nuevo ingreso en este momento.</p>
            </div>
          ) : resMsg?.ok ? (
            <div className="p-6 bg-emerald-50 border border-emerald-200 rounded-xl text-center space-y-3">
              <p className="text-lg font-bold text-emerald-900">Preinscripción Registrada</p>
              <p className="text-sm text-emerald-800">{resMsg.text}</p>
              <Link href="/" className="inline-block px-4 py-2 bg-emerald-700 text-white text-xs font-bold rounded-lg">Ir a Inicio</Link>
            </div>
          ) : (
            <form onSubmit={enviar} className="space-y-6 text-sm">
              {resMsg && !resMsg.ok && (
                <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg text-xs font-medium">{resMsg.text}</div>
              )}

              <section className="space-y-3">
                <h2 className="font-bold text-slate-900 border-b border-slate-100 pb-1 text-xs uppercase tracking-wider">1. Identificación y Carrera</h2>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Cédula *</label>
                    <div className="flex gap-1">
                      <select value={form.tipo_cedula} onChange={(e) => setForm({ ...form, tipo_cedula: e.target.value })} className="px-2 py-2 border border-slate-300 rounded-lg bg-white">
                        <option value="V-">V-</option>
                        <option value="E-">E-</option>
                      </select>
                      <input type="text" required placeholder="12345678" value={form.numero_cedula} onChange={(e) => setForm({ ...form, numero_cedula: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
                    </div>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Apellidos y Nombres Completos *</label>
                    <input type="text" required value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Carrera a Cursar *</label>
                    <select required value={form.carrera} onChange={(e) => setForm({ ...form, carrera: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                      <option value="">Seleccione carrera...</option>
                      {meta.carreras.map((c: any) => <option key={c.id_carrera} value={c.id_carrera}>{c.nombre_carrera}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Turno</label>
                    <select value={form.turno} onChange={(e) => setForm({ ...form, turno: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                      <option value="Diurno">Diurno</option>
                      <option value="Nocturno">Nocturno</option>
                      <option value="Fin de Semana">Fin de Semana</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Sede</label>
                    <input type="text" value={form.sede} onChange={(e) => setForm({ ...form, sede: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
                  </div>
                </div>
              </section>

              <section className="space-y-3">
                <h2 className="font-bold text-slate-900 border-b border-slate-100 pb-1 text-xs uppercase tracking-wider">2. Datos Personales y Contacto</h2>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Correo *</label>
                    <input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Celular *</label>
                    <input type="text" required value={form.cel} onChange={(e) => setForm({ ...form, cel: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Teléfono Local</label>
                    <input type="text" value={form.tlf} onChange={(e) => setForm({ ...form, tlf: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Fecha Nacimiento</label>
                    <input type="date" value={form.fecha_nac} onChange={(e) => setForm({ ...form, fecha_nac: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Género</label>
                    <select value={form.genero} onChange={(e) => setForm({ ...form, genero: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                      <option value="">Seleccionar...</option>
                      {meta.generos.length > 0 ? meta.generos.map((g: any) => <option key={g.id} value={g.genero}>{g.genero}</option>) : ['Masculino', 'Femenino'].map((g) => <option key={g} value={g}>{g}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Estado Civil</label>
                    <select value={form.edo_civil} onChange={(e) => setForm({ ...form, edo_civil: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                      <option value="">Seleccionar...</option>
                      {meta.estadosCiviles.length > 0 ? meta.estadosCiviles.map((c: any) => <option key={c.id} value={c.estado_civil}>{c.estado_civil}</option>) : ['Soltero', 'Casado'].map((c) => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>
                </div>
              </section>

              <section className="space-y-3">
                <h2 className="font-bold text-slate-900 border-b border-slate-100 pb-1 text-xs uppercase tracking-wider">3. Dirección y Estudios Previos</h2>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Estado</label>
                    <input type="text" value={form.estado} onChange={(e) => setForm({ ...form, estado: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Municipio</label>
                    <input type="text" value={form.municipio} onChange={(e) => setForm({ ...form, municipio: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Ciudad</label>
                    <input type="text" value={form.ciudad} onChange={(e) => setForm({ ...form, ciudad: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Dirección Exacta</label>
                    <input type="text" value={form.direccion} onChange={(e) => setForm({ ...form, direccion: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Institución de Egreso</label>
                    <input type="text" value={form.institutos} onChange={(e) => setForm({ ...form, institutos: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
                  </div>
                </div>
              </section>

              <div className="flex justify-end gap-3 pt-2">
                <Link href="/" className="px-4 py-2.5 border border-slate-300 rounded-lg text-xs font-semibold text-slate-700">Cancelar</Link>
                <button type="submit" disabled={saving} className="px-6 py-2.5 bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold rounded-lg cursor-pointer">
                  {saving ? 'Registrando...' : 'Enviar Preinscripción'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </main>
  );
}
