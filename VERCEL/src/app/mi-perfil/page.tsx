'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import RoleNavbar from '@/components/RoleNavbar';

export default function MiPerfilPage() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [perfil, setPerfil] = useState<any>(null);
  const [catalogos, setCatalogos] = useState<any>({ estados: [], generos: [], estadosCiviles: [] });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [datosForm, setDatosForm] = useState({
    email: '', tlf: '', cel: '', num_telf_opc: '', fecha_nac: '', genero: '', edo_civil: '',
  });
  const [ubicacionForm, setUbicacionForm] = useState({
    estado: '', ciudad: '', municipio: '', parroquia: '', direccion: '', casaapto: '', punto_referencia: '',
  });
  const [passForm, setPassForm] = useState({
    password_actual: '', password_nueva: '', confirmar: '',
  });

  const cargar = async () => {
    setLoading(true);
    try {
      const [meRes, perfRes] = await Promise.all([fetch('/api/auth/me'), fetch('/api/perfil')]);
      const meData = await meRes.json();
      if (!meRes.ok || !meData.ok) {
        router.push('/');
        return;
      }
      setUser(meData.user);
      const pData = await perfRes.json();
      if (pData.ok && pData.perfil) {
        const p = pData.perfil;
        setPerfil(p);
        setCatalogos(pData.catalogos || { estados: [], generos: [], estadosCiviles: [] });
        setDatosForm({
          email: p.email || '',
          tlf: p.tlf || '',
          cel: p.cel || '',
          num_telf_opc: p.num_telf_opc || '',
          fecha_nac: p.fecha_nac ? String(p.fecha_nac).slice(0, 10) : '',
          genero: p.genero || '',
          edo_civil: p.edo_civil || '',
        });
        setUbicacionForm({
          estado: p.estado || '',
          ciudad: p.ciudad || '',
          municipio: p.municipio || '',
          parroquia: p.parroquia || '',
          direccion: p.direccion || '',
          casaapto: p.casaapto || '',
          punto_referencia: p.punto_referencia || '',
        });
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { cargar(); }, []);

  const guardarDatos = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    const res = await fetch('/api/perfil', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accion: 'actualizar_datos', ...datosForm }),
    });
    const d = await res.json();
    setMsg(d.ok ? { type: 'ok', text: d.message } : { type: 'err', text: d.error });
    setSaving(false);
  };

  const guardarUbicacion = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    const res = await fetch('/api/perfil', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accion: 'actualizar_ubicacion', ...ubicacionForm }),
    });
    const d = await res.json();
    setMsg(d.ok ? { type: 'ok', text: d.message } : { type: 'err', text: d.error });
    setSaving(false);
  };

  const cambiarPass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (passForm.password_nueva !== passForm.confirmar) {
      setMsg({ type: 'err', text: 'La nueva contraseña y la confirmación no coinciden.' });
      return;
    }
    setSaving(true);
    setMsg(null);
    const res = await fetch('/api/perfil', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        accion: 'cambiar_password',
        password_actual: passForm.password_actual,
        password_nueva: passForm.password_nueva,
      }),
    });
    const d = await res.json();
    setMsg(d.ok ? { type: 'ok', text: d.message } : { type: 'err', text: d.error });
    if (d.ok) setPassForm({ password_actual: '', password_nueva: '', confirmar: '' });
    setSaving(false);
  };

  const subirFoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSaving(true);
    setMsg(null);
    const fd = new FormData();
    fd.append('foto', file);
    const res = await fetch('/api/perfil', { method: 'POST', body: fd });
    const d = await res.json();
    if (d.ok) {
      setPerfil((prev: any) => ({ ...prev, fotoUrl: d.fotoUrl, foto_perfil: d.foto_perfil }));
      setMsg({ type: 'ok', text: d.message || 'Foto actualizada' });
    } else {
      setMsg({ type: 'err', text: d.error || 'Error subiendo foto' });
    }
    setSaving(false);
  };

  if (loading) return <div className="min-h-screen flex items-center justify-center bg-slate-50 text-sm text-slate-600">Cargando Mi Perfil...</div>;
  if (!user) return null;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800">
      <RoleNavbar user={user} activeModule="mi-perfil" />

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs flex flex-col sm:flex-row items-center gap-6">
          <div className="relative">
            <img
              src={perfil?.fotoUrl || '/img/control_estudios.png'}
              alt={perfil?.nombre || user.nombre}
              className="w-24 h-24 rounded-full object-cover border-4 border-blue-100 bg-slate-100"
            />
            <label className="mt-2 block text-center text-xs font-semibold text-blue-700 hover:underline cursor-pointer">
              Cambiar foto (R2)
              <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={subirFoto} />
            </label>
          </div>
          <div className="flex-1 text-center sm:text-left">
            <h1 className="text-2xl font-extrabold text-slate-900">{perfil?.nombre || user.nombre}</h1>
            <p className="text-sm text-slate-500 mt-1">
              Cédula / Usuario: <strong className="text-slate-700">{perfil?.idusuario || perfil?.username}</strong>
              {perfil?.nombre_carrera && <> • Carrera: <strong className="text-blue-800">{perfil.nombre_carrera}</strong></>}
            </p>
            <div className="flex flex-wrap gap-2 mt-3 justify-center sm:justify-start text-xs">
              {perfil?.turno && <span className="px-2.5 py-1 bg-slate-100 rounded-full">Turno: {perfil.turno}</span>}
              {perfil?.sede && <span className="px-2.5 py-1 bg-slate-100 rounded-full">Sede: {perfil.sede}</span>}
              <span className="px-2.5 py-1 bg-blue-50 text-blue-800 rounded-full">Perfil activo: {user.activeRole}</span>
            </div>
          </div>
        </div>

        {msg && (
          <div className={`p-3.5 rounded-xl border text-sm font-medium ${msg.type === 'ok' ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-red-50 border-red-200 text-red-700'}`}>
            {msg.text}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Datos Personales */}
          <form onSubmit={guardarDatos} className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-4">
            <h2 className="text-base font-bold text-slate-900 border-b border-slate-100 pb-2">Datos Personales y Contacto</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-600 mb-1">Correo Electrónico</label>
                <input type="email" value={datosForm.email} onChange={(e) => setDatosForm({ ...datosForm, email: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Teléfono Celular</label>
                <input type="text" value={datosForm.cel} onChange={(e) => setDatosForm({ ...datosForm, cel: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Teléfono Local</label>
                <input type="text" value={datosForm.tlf} onChange={(e) => setDatosForm({ ...datosForm, tlf: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Teléfono Opcional</label>
                <input type="text" value={datosForm.num_telf_opc} onChange={(e) => setDatosForm({ ...datosForm, num_telf_opc: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Fecha de Nacimiento</label>
                <input type="date" value={datosForm.fecha_nac} onChange={(e) => setDatosForm({ ...datosForm, fecha_nac: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Género</label>
                <select value={datosForm.genero} onChange={(e) => setDatosForm({ ...datosForm, genero: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                  <option value="">Seleccionar...</option>
                  {(catalogos.generos || []).length > 0
                    ? catalogos.generos.map((g: any) => <option key={g.id} value={g.genero}>{g.genero}</option>)
                    : ['Masculino', 'Femenino'].map((g) => <option key={g} value={g}>{g}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Estado Civil</label>
                <select value={datosForm.edo_civil} onChange={(e) => setDatosForm({ ...datosForm, edo_civil: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                  <option value="">Seleccionar...</option>
                  {(catalogos.estadosCiviles || []).length > 0
                    ? catalogos.estadosCiviles.map((c: any) => <option key={c.id} value={c.estado_civil}>{c.estado_civil}</option>)
                    : ['Soltero/a', 'Casado/a', 'Divorciado/a', 'Viudo/a'].map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
            </div>
            <button type="submit" disabled={saving} className="px-4 py-2 bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold rounded-lg cursor-pointer">
              Guardar Datos Personales
            </button>
          </form>

          {/* Ubicación */}
          <form onSubmit={guardarUbicacion} className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-4">
            <h2 className="text-base font-bold text-slate-900 border-b border-slate-100 pb-2">Ubicación y Dirección</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Estado</label>
                {(catalogos.estados || []).length > 0 ? (
                  <select value={ubicacionForm.estado} onChange={(e) => setUbicacionForm({ ...ubicacionForm, estado: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                    <option value="">Seleccionar estado...</option>
                    {catalogos.estados.map((e: any) => <option key={e.id_estado} value={e.estado}>{e.estado}</option>)}
                  </select>
                ) : (
                  <input type="text" value={ubicacionForm.estado} onChange={(e) => setUbicacionForm({ ...ubicacionForm, estado: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
                )}
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Ciudad</label>
                <input type="text" value={ubicacionForm.ciudad} onChange={(e) => setUbicacionForm({ ...ubicacionForm, ciudad: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Municipio</label>
                <input type="text" value={ubicacionForm.municipio} onChange={(e) => setUbicacionForm({ ...ubicacionForm, municipio: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Parroquia</label>
                <input type="text" value={ubicacionForm.parroquia} onChange={(e) => setUbicacionForm({ ...ubicacionForm, parroquia: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-600 mb-1">Dirección de Habitación</label>
                <input type="text" value={ubicacionForm.direccion} onChange={(e) => setUbicacionForm({ ...ubicacionForm, direccion: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Casa / Apto</label>
                <input type="text" value={ubicacionForm.casaapto} onChange={(e) => setUbicacionForm({ ...ubicacionForm, casaapto: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Punto de Referencia</label>
                <input type="text" value={ubicacionForm.punto_referencia} onChange={(e) => setUbicacionForm({ ...ubicacionForm, punto_referencia: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              </div>
            </div>
            <button type="submit" disabled={saving} className="px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold rounded-lg cursor-pointer">
              Guardar Ubicación
            </button>
          </form>

          {/* Seguridad / Contraseña */}
          <form onSubmit={cambiarPass} className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-4 lg:col-span-2">
            <h2 className="text-base font-bold text-slate-900 border-b border-slate-100 pb-2">Seguridad y Cambio de Contraseña</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Contraseña Actual</label>
                <input type="password" required value={passForm.password_actual} onChange={(e) => setPassForm({ ...passForm, password_actual: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Nueva Contraseña (mín. 6)</label>
                <input type="password" required minLength={6} value={passForm.password_nueva} onChange={(e) => setPassForm({ ...passForm, password_nueva: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Confirmar Nueva Contraseña</label>
                <input type="password" required minLength={6} value={passForm.confirmar} onChange={(e) => setPassForm({ ...passForm, confirmar: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              </div>
            </div>
            <button type="submit" disabled={saving} className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold rounded-lg cursor-pointer">
              Actualizar Contraseña
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
