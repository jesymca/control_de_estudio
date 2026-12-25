'use client';

import { useEffect, useState } from 'react';

export default function MensajeriaPanel() {
  const [tab, setTab] = useState<'inbox' | 'enviados' | 'nuevo'>('inbox');
  const [mensajes, setMensajes] = useState<any[]>([]);
  const [destinatarios, setDestinatarios] = useState<any[]>([]);
  const [destQuery, setDestQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState<any | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [form, setForm] = useState({ id_destinatario: '', titulo: '', mensaje: '' });

  const cargarMensajes = async (t: 'inbox' | 'enviados' = tab === 'enviados' ? 'enviados' : 'inbox') => {
    setLoading(true);
    try {
      const res = await fetch(`/api/mensajeria?tipo=${t}`);
      const d = await res.json();
      if (d.ok) setMensajes(d.mensajes || []);
    } finally {
      setLoading(false);
    }
  };

  const buscarDestinatarios = async (q = destQuery) => {
    const res = await fetch(`/api/mensajeria?tipo=destinatarios&q=${encodeURIComponent(q)}`);
    const d = await res.json();
    if (d.ok) setDestinatarios(d.usuarios || []);
  };

  useEffect(() => {
    if (tab === 'inbox' || tab === 'enviados') cargarMensajes(tab);
    if (tab === 'nuevo') buscarDestinatarios('');
  }, [tab]);

  const abrirMensaje = async (m: any) => {
    setSelected(m);
    if (tab === 'inbox' && Number(m.leido) === 0) {
      await fetch('/api/mensajeria', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'marcar_leido', id_mensaje: m.id }),
      });
      setMensajes((prev) => prev.map((x) => (x.id === m.id ? { ...x, leido: 1 } : x)));
    }
  };

  const eliminar = async (id: number) => {
    await fetch('/api/mensajeria', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'eliminar', id_mensaje: id, bandeja: tab === 'enviados' ? 'enviados' : 'inbox' }),
    });
    if (selected?.id === id) setSelected(null);
    cargarMensajes(tab === 'enviados' ? 'enviados' : 'inbox');
  };

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    const res = await fetch('/api/mensajeria', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'enviar', ...form }),
    });
    const d = await res.json();
    if (d.ok) {
      setMsg(d.message || 'Mensaje enviado');
      setForm({ id_destinatario: '', titulo: '', mensaje: '' });
      setTab('enviados');
    } else {
      setMsg(d.error || 'Error enviando mensaje');
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
      <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 bg-slate-50/70">
        <h3 className="font-bold text-slate-900 text-sm">Mensajería Interna Institucional</h3>
        <div className="flex gap-2 text-xs">
          <button onClick={() => { setSelected(null); setTab('inbox'); }} className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${tab === 'inbox' ? 'bg-blue-700 text-white' : 'bg-white border border-slate-200 text-slate-700'}`}>
            Recibidos
          </button>
          <button onClick={() => { setSelected(null); setTab('enviados'); }} className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${tab === 'enviados' ? 'bg-blue-700 text-white' : 'bg-white border border-slate-200 text-slate-700'}`}>
            Enviados
          </button>
          <button onClick={() => { setSelected(null); setTab('nuevo'); }} className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${tab === 'nuevo' ? 'bg-emerald-600 text-white' : 'bg-emerald-50 border border-emerald-200 text-emerald-800'}`}>
            + Nuevo Mensaje
          </button>
        </div>
      </div>

      {msg && <div className="m-4 p-2.5 bg-blue-50 border border-blue-200 text-blue-800 text-xs rounded-lg">{msg}</div>}

      {tab === 'nuevo' ? (
        <form onSubmit={enviar} className="p-5 space-y-4 text-sm">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Filtrar Destinatario (Nombre / Cédula)</label>
              <div className="flex gap-1.5">
                <input type="text" value={destQuery} onChange={(e) => setDestQuery(e.target.value)} placeholder="Buscar usuario..." className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs" />
                <button type="button" onClick={() => buscarDestinatarios(destQuery)} className="px-3 py-2 bg-slate-800 text-white rounded-lg text-xs font-semibold cursor-pointer">Buscar</button>
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Seleccionar Destinatario *</label>
              <select required value={form.id_destinatario} onChange={(e) => setForm({ ...form, id_destinatario: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white">
                <option value="">Seleccione un destinatario...</option>
                {destinatarios.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.nombre} ({u.idusuario || u.user_type})
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Asunto *</label>
            <input type="text" required value={form.titulo} onChange={(e) => setForm({ ...form, titulo: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Mensaje *</label>
            <textarea required rows={4} value={form.mensaje} onChange={(e) => setForm({ ...form, mensaje: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
          </div>
          <button type="submit" className="px-5 py-2 bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold rounded-lg cursor-pointer">Enviar Mensaje</button>
        </form>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-slate-200 min-h-[300px]">
          <div className="divide-y divide-slate-100 max-h-[420px] overflow-y-auto">
            {loading ? (
              <div className="p-4 text-xs text-slate-500">Cargando mensajes...</div>
            ) : mensajes.length === 0 ? (
              <div className="p-6 text-xs text-slate-500 text-center">No hay mensajes en esta bandeja.</div>
            ) : (
              mensajes.map((m) => (
                <div
                  key={m.id}
                  onClick={() => abrirMensaje(m)}
                  className={`p-3 cursor-pointer hover:bg-blue-50/50 transition ${selected?.id === m.id ? 'bg-blue-50' : ''} ${tab === 'inbox' && Number(m.leido) === 0 ? 'font-bold bg-slate-50' : ''}`}
                >
                  <div className="flex justify-between text-[11px] text-slate-500">
                    <span>{tab === 'enviados' ? m.destinatario_nombre : m.remitente_nombre}</span>
                    <span>{String(m.fecha_envio || '').slice(0, 10)}</span>
                  </div>
                  <div className="text-xs text-slate-900 truncate mt-0.5">{m.titulo}</div>
                </div>
              ))
            )}
          </div>
          <div className="md:col-span-2 p-5">
            {!selected ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">Seleccione un mensaje para leer su contenido.</div>
            ) : (
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
                  <div>
                    <h4 className="font-bold text-slate-900 text-base">{selected.titulo}</h4>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {tab === 'enviados' ? `Para: ${selected.destinatario_nombre}` : `De: ${selected.remitente_nombre}`} • {selected.fecha_envio}
                    </p>
                  </div>
                  <button onClick={() => eliminar(selected.id)} className="px-2.5 py-1 text-xs bg-red-50 text-red-700 border border-red-200 rounded-lg cursor-pointer">Eliminar</button>
                </div>
                <div className="text-sm text-slate-700 whitespace-pre-wrap leading-relaxed">{selected.mensaje}</div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
