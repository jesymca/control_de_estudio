'use client';

import { useEffect, useState } from 'react';
import { academicoPost, apiGet, crudPost } from './api';

export default function SeccionesTab({
  subMode,
  carreras,
  onNotify,
}: {
  subMode: 'secciones' | 'aprobar_secciones';
  carreras: any[];
  onNotify: (msg: string, isErr?: boolean) => void;
}) {
  const [periodo, setPeriodo] = useState('');
  const [periodos, setPeriodos] = useState<any[]>([]);
  const [secciones, setSecciones] = useState<any[]>([]);
  const [pendientes, setPendientes] = useState<any[]>([]);
  const [q, setQ] = useState('');

  const [modalSec, setModalSec] = useState(false);
  const [editId, setEditId] = useState<number | null>(null);
  const [secForm, setSecForm] = useState<any>({
    codigo_seccion: '', id_carrera: '', id_trayecto: 1, id_periodo: '', capacidad_maxima: 35, estatus: 'activa', status: 'Aprobada',
  });

  const [secSelected, setSecSelected] = useState<any | null>(null);
  const [secEstudiantes, setSecEstudiantes] = useState<any[]>([]);
  const [estCedula, setEstCedula] = useState('');
  const [destinoMove, setDestinoMove] = useState('');

  const cargarSecciones = async (per = periodo) => {
    try {
      const sp = per ? `?periodo=${encodeURIComponent(per)}` : '';
      const d = await apiGet(`/api/secciones${sp}`);
      setSecciones(d.secciones || []);
      setPeriodos(d.periodos || []);
      if (!per && d.periodoFiltro) setPeriodo(String(d.periodoFiltro));
    } catch (e: any) {
      onNotify(e.message, true);
    }
  };

  const cargarPendientes = async () => {
    try {
      const d = await apiGet('/api/configuracion?tipo=secciones_pendientes');
      setPendientes(d.datos || []);
    } catch (e: any) {
      onNotify(e.message, true);
    }
  };

  useEffect(() => {
    if (subMode === 'aprobar_secciones') cargarPendientes();
    else cargarSecciones('');
  }, [subMode]);

  const abrirNueva = () => {
    setEditId(null);
    setSecForm({
      codigo_seccion: '',
      id_carrera: carreras[0]?.id_carrera || '',
      id_trayecto: 1,
      id_periodo: periodos.find((p) => Number(p.activo) === 1)?.id_periodo || periodos[0]?.id_periodo || '',
      capacidad_maxima: 35,
      estatus: 'activa',
      status: 'Aprobada',
    });
    setModalSec(true);
  };

  const guardarSeccion = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const d = await crudPost('seccion', editId ? 'update' : 'create', { ...secForm, id_seccion: editId || undefined });
      onNotify(d.message);
      setModalSec(false);
      cargarSecciones(periodo);
    } catch (e: any) {
      onNotify(e.message, true);
    }
  };

  const eliminarSeccion = async (idSec: number) => {
    if (!confirm('¿Eliminar esta sección?')) return;
    try {
      const d = await crudPost('seccion', 'delete', { id_seccion: idSec });
      onNotify(d.message);
      cargarSecciones(periodo);
    } catch (e: any) {
      onNotify(e.message, true);
    }
  };

  const abrirEstudiantes = async (sec: any) => {
    setSecSelected(sec);
    try {
      const d = await apiGet(`/api/academico?tipo=seccion_estudiantes&id_seccion=${sec.id_seccion}`);
      setSecEstudiantes(d.estudiantes || []);
    } catch (e: any) {
      onNotify(e.message, true);
    }
  };

  const agregarPorCedula = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!secSelected || !estCedula.trim()) return;
    try {
      const resEst = await apiGet(`/api/estudiantes?q=${encodeURIComponent(estCedula.trim())}&limit=5`);
      const est = (resEst.estudiantes || [])[0];
      if (!est) {
        onNotify('Estudiante no encontrado por esa cédula.', true);
        return;
      }
      const res = await academicoPost('asignar_estudiante_seccion', { id_usuario: est.id, id_seccion: secSelected.id_seccion });
      onNotify(res.message);
      setEstCedula('');
      abrirEstudiantes(secSelected);
      cargarSecciones(periodo);
    } catch (e: any) {
      onNotify(e.message, true);
    }
  };

  if (subMode === 'aprobar_secciones') {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
        <div className="flex justify-between items-center">
          <div>
            <h2 className="text-lg font-extrabold text-slate-900">Aprobación de Secciones Solicitadas</h2>
            <p className="text-xs text-slate-500">Secciones propuestas por Directores de Carrera pendientes de revisión de Control de Estudios.</p>
          </div>
          <button onClick={cargarPendientes} className="px-3 py-1.5 bg-slate-100 rounded-lg text-xs font-semibold cursor-pointer">Actualizar</button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="p-2.5 text-left">Código</th>
                <th className="p-2.5 text-left">Carrera</th>
                <th className="p-2.5 text-left">Período</th>
                <th className="p-2.5 text-center">Trayecto / Cupo</th>
                <th className="p-2.5 text-right">Decisión</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pendientes.length === 0 ? (
                <tr><td colSpan={5} className="p-6 text-center text-slate-400">No hay secciones pendientes por aprobar.</td></tr>
              ) : (
                pendientes.map((s) => (
                  <tr key={s.id_seccion}>
                    <td className="p-2.5 font-mono font-bold">{s.codigo_seccion}</td>
                    <td className="p-2.5">{s.nombre_carrera}</td>
                    <td className="p-2.5">{s.nombre_periodo}</td>
                    <td className="p-2.5 text-center">T{s.id_trayecto} • Máx {s.capacidad_maxima}</td>
                    <td className="p-2.5 text-right space-x-1">
                      <button onClick={async () => { const d = await crudPost('seccion', 'aprobar', { id_seccion: s.id_seccion }); onNotify(d.message); cargarPendientes(); }} className="px-2.5 py-1 bg-emerald-600 text-white rounded font-bold cursor-pointer">Aprobar</button>
                      <button onClick={async () => { const d = await crudPost('seccion', 'rechazar', { id_seccion: s.id_seccion }); onNotify(d.message); cargarPendientes(); }} className="px-2.5 py-1 bg-red-600 text-white rounded font-bold cursor-pointer">Rechazar</button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  const filtered = secciones.filter((s) => !q || String(s.codigo_seccion).toLowerCase().includes(q.toLowerCase()) || String(s.nombre_carrera || '').toLowerCase().includes(q.toLowerCase()));

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap justify-between items-center gap-3">
          <div className="flex flex-wrap gap-2 text-xs items-center">
            <select value={periodo} onChange={(e) => { setPeriodo(e.target.value); cargarSecciones(e.target.value); }} className="px-3 py-2 border border-slate-300 rounded-lg bg-white font-semibold">
              <option value="todos">Todos los períodos</option>
              {periodos.map((p) => (
                <option key={p.id_periodo} value={p.id_periodo}>
                  {p.nombre_periodo} {Number(p.activo) === 1 ? '(ACTIVO)' : ''} ({p.total_secciones})
                </option>
              ))}
            </select>
            <input type="text" placeholder="Filtrar código o carrera..." value={q} onChange={(e) => setQ(e.target.value)} className="px-3 py-2 border border-slate-300 rounded-lg" />
          </div>
          <button onClick={abrirNueva} className="px-4 py-2 bg-blue-700 text-white text-xs font-bold rounded-lg cursor-pointer">
            + Crear Sección
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="p-2.5 text-left">Sección</th>
                <th className="p-2.5 text-left">Carrera</th>
                <th className="p-2.5 text-left">Período</th>
                <th className="p-2.5 text-center">Trayecto</th>
                <th className="p-2.5 text-center">Inscritos / Cupo</th>
                <th className="p-2.5 text-center">Estatus</th>
                <th className="p-2.5 text-right">Acciones CRUD</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((s) => (
                <tr key={s.id_seccion} className="hover:bg-slate-50">
                  <td className="p-2.5 font-mono font-extrabold text-blue-950">{s.codigo_seccion}</td>
                  <td className="p-2.5">{s.nombre_carrera || '-'}</td>
                  <td className="p-2.5">{s.nombre_periodo || '-'}</td>
                  <td className="p-2.5 text-center">T{s.id_trayecto}</td>
                  <td className="p-2.5 text-center font-bold">{s.total_estudiantes ?? 0} / {s.capacidad_maxima}</td>
                  <td className="p-2.5 text-center">
                    <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 rounded-full text-[10px] font-bold">{s.estatus} • {s.status}</span>
                  </td>
                  <td className="p-2.5 text-right space-x-1 whitespace-nowrap">
                    <button onClick={() => abrirEstudiantes(s)} className="px-2 py-1 bg-indigo-50 text-indigo-800 border border-indigo-200 rounded font-semibold cursor-pointer">Estudiantes</button>
                    <button onClick={() => { setEditId(s.id_seccion); setSecForm(s); setModalSec(true); }} className="px-2 py-1 bg-blue-50 text-blue-700 border border-blue-200 rounded font-semibold cursor-pointer">Editar</button>
                    <button onClick={() => eliminarSeccion(s.id_seccion)} className="px-2 py-1 bg-red-50 text-red-700 border border-red-200 rounded font-semibold cursor-pointer">Eliminar</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {modalSec && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <form onSubmit={guardarSeccion} className="bg-white rounded-2xl max-w-md w-full p-5 space-y-3 text-xs">
            <h4 className="font-extrabold text-sm">{editId ? 'Editar Sección' : 'Nueva Sección'}</h4>
            <div><label className="font-bold block mb-1">Código Sección *</label><input required value={secForm.codigo_seccion} onChange={(e) => setSecForm({ ...secForm, codigo_seccion: e.target.value })} className="w-full px-3 py-2 border rounded-lg" /></div>
            <div>
              <label className="font-bold block mb-1">Carrera *</label>
              <select value={secForm.id_carrera} onChange={(e) => setSecForm({ ...secForm, id_carrera: Number(e.target.value) })} className="w-full px-3 py-2 border rounded-lg bg-white">
                {carreras.map((c) => <option key={c.id_carrera} value={c.id_carrera}>{c.nombre_carrera}</option>)}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div><label className="font-bold block mb-1">Trayecto</label><input type="number" min={0} max={5} value={secForm.id_trayecto} onChange={(e) => setSecForm({ ...secForm, id_trayecto: Number(e.target.value) })} className="w-full px-3 py-2 border rounded-lg" /></div>
              <div><label className="font-bold block mb-1">Cupo Máximo</label><input type="number" value={secForm.capacidad_maxima} onChange={(e) => setSecForm({ ...secForm, capacidad_maxima: Number(e.target.value) })} className="w-full px-3 py-2 border rounded-lg" /></div>
            </div>
            <div>
              <label className="font-bold block mb-1">Período</label>
              <select value={secForm.id_periodo} onChange={(e) => setSecForm({ ...secForm, id_periodo: Number(e.target.value) })} className="w-full px-3 py-2 border rounded-lg bg-white">
                {periodos.map((p) => <option key={p.id_periodo} value={p.id_periodo}>{p.nombre_periodo}</option>)}
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setModalSec(false)} className="px-3 py-1.5 border rounded-lg cursor-pointer">Cancelar</button>
              <button type="submit" className="px-4 py-1.5 bg-blue-700 text-white font-bold rounded-lg cursor-pointer">Guardar</button>
            </div>
          </form>
        </div>
      )}

      {secSelected && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-5 max-h-[85vh] overflow-y-auto space-y-4 text-xs">
            <div className="flex justify-between items-center border-b border-slate-100 pb-2">
              <h4 className="font-extrabold text-sm">Estudiantes en Sección {secSelected.codigo_seccion}</h4>
              <button onClick={() => setSecSelected(null)} className="font-bold text-slate-500 cursor-pointer">✕</button>
            </div>
            <form onSubmit={agregarPorCedula} className="flex gap-2">
              <input placeholder="Cédula del estudiante a agregar..." value={estCedula} onChange={(e) => setEstCedula(e.target.value)} className="flex-1 px-3 py-2 border rounded-lg" />
              <button type="submit" className="px-4 py-2 bg-emerald-600 text-white font-bold rounded-lg cursor-pointer">+ Agregar</button>
            </form>
            <div className="flex items-center gap-2 bg-slate-50 p-2 rounded-lg">
              <span>Mover estudiante a sección destino:</span>
              <select value={destinoMove} onChange={(e) => setDestinoMove(e.target.value)} className="flex-1 px-2 py-1 border rounded bg-white">
                <option value="">Seleccionar sección destino...</option>
                {secciones.filter((x) => x.id_seccion !== secSelected.id_seccion).slice(0, 120).map((x) => (
                  <option key={x.id_seccion} value={x.id_seccion}>{x.codigo_seccion} ({x.nombre_periodo})</option>
                ))}
              </select>
            </div>
            <table className="w-full text-xs border border-slate-200">
              <thead className="bg-slate-100"><tr><th className="p-2 text-left">Cédula</th><th className="p-2 text-left">Nombre</th><th className="p-2 text-right">Acción</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {secEstudiantes.map((st) => (
                  <tr key={st.id}>
                    <td className="p-2 font-mono">{st.idusuario}</td>
                    <td className="p-2">{st.nombre}</td>
                    <td className="p-2 text-right space-x-1">
                      {destinoMove && (
                        <button onClick={async () => { const d = await academicoPost('mover_estudiante_seccion', { id_usuario: st.id, id_seccion_origen: secSelected.id_seccion, id_seccion_destino: Number(destinoMove) }); onNotify(d.message); abrirEstudiantes(secSelected); }} className="px-2 py-0.5 bg-blue-50 text-blue-700 border border-blue-200 rounded cursor-pointer">Mover</button>
                      )}
                      <button onClick={async () => { const d = await academicoPost('retirar_estudiante_seccion', { id_usuario: st.id, id_seccion: secSelected.id_seccion }); onNotify(d.message); abrirEstudiantes(secSelected); cargarSecciones(periodo); }} className="px-2 py-0.5 bg-red-50 text-red-700 border border-red-200 rounded cursor-pointer">Retirar</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
