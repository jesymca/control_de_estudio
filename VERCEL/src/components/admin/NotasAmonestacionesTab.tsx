'use client';

import { useEffect, useState } from 'react';
import { academicoPost, apiGet, apiPost, printDocumentHtml } from './api';

export default function NotasAmonestacionesTab({
  subMode,
  carreras,
  onNotify,
}: {
  subMode: 'notas_pendientes' | 'seguimiento_notas' | 'consulta_notas' | 'notas_pasadas' | 'correccion_notas' | 'actas_calificacion' | 'amonestaciones_docentes';
  carreras: any[];
  onNotify: (msg: string, isErr?: boolean) => void;
}) {
  const [periodos, setPeriodos] = useState<any[]>([]);
  const [secciones, setSecciones] = useState<any[]>([]);
  const [materias, setMaterias] = useState<any[]>([]);
  const [idPeriodo, setIdPeriodo] = useState('');
  const [idCarrera, setIdCarrera] = useState('');
  const [q, setQ] = useState('');

  const [pendientes, setPendientes] = useState<any[]>([]);
  const [seguimiento, setSeguimiento] = useState<any[]>([]);
  const [notas, setNotas] = useState<any[]>([]);
  const [cambios, setCambios] = useState<any[]>([]);
  const [amonestaciones, setAmonestaciones] = useState<any[]>([]);
  const [editNota, setEditNota] = useState<any | null>(null);

  const [actaForm, setActaForm] = useState({ id_seccion: '', id_materia: '' });
  const [actaData, setActaData] = useState<any | null>(null);

  useEffect(() => {
    apiGet('/api/configuracion?tipo=periodos').then((d) => setPeriodos(d.datos || [])).catch(() => {});
  }, []);

  const cargar = async () => {
    try {
      if (subMode === 'notas_pendientes') {
        const d = await apiGet('/api/notas?tipo=pendientes');
        setPendientes(d.notas || []);
      } else if (subMode === 'seguimiento_notas') {
        const sp = new URLSearchParams();
        if (idPeriodo) sp.set('id_periodo', idPeriodo);
        if (idCarrera) sp.set('id_carrera', idCarrera);
        if (q) sp.set('q', q);
        const d = await apiGet(`/api/notas?tipo=seguimiento&${sp.toString()}`);
        setSeguimiento(d.asignaciones || []);
      } else if (subMode === 'amonestaciones_docentes') {
        const d = await apiGet('/api/configuracion?tipo=amonestaciones');
        setAmonestaciones(d.datos || []);
      } else if (subMode === 'actas_calificacion') {
        const [sRes, mRes] = await Promise.all([apiGet('/api/secciones'), apiGet('/api/configuracion?tipo=materias')]);
        setSecciones(sRes.secciones || []);
        setMaterias(mRes.datos || []);
      } else {
        const sp = new URLSearchParams();
        if (q) sp.set('q', q);
        if (idPeriodo) sp.set('id_periodo', idPeriodo);
        if (idCarrera) sp.set('id_carrera', idCarrera);
        const d = await apiGet(`/api/notas?${sp.toString()}`);
        setNotas(d.notas || []);
        if (subMode === 'correccion_notas') {
          const ch = await apiGet('/api/notas?tipo=historial_cambios');
          setCambios(ch.cambios || []);
        }
      }
    } catch (e: any) {
      onNotify(e.message, true);
    }
  };

  useEffect(() => { cargar(); }, [subMode]);

  if (subMode === 'notas_pendientes') {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4 text-xs">
        <div className="flex justify-between items-center">
          <h2 className="text-lg font-extrabold text-slate-900">Bandeja de Notas Pendientes por Aprobación</h2>
          <button onClick={cargar} className="px-3 py-1.5 bg-slate-100 rounded-lg font-semibold cursor-pointer">Actualizar</button>
        </div>
        <table className="w-full text-xs border">
          <thead className="bg-slate-50"><tr><th className="p-2 text-left">Estudiante</th><th className="p-2 text-left">Materia / Período</th><th className="p-2 text-left">Docente</th><th className="p-2 text-center">Notas T1/T2/T3</th><th className="p-2 text-center">Soporte</th><th className="p-2 text-right">Decisión</th></tr></thead>
          <tbody className="divide-y">
            {pendientes.length === 0 ? (
              <tr><td colSpan={6} className="p-6 text-center text-slate-400">No hay actas pendientes por aprobar.</td></tr>
            ) : pendientes.map((n) => (
              <tr key={n.id}>
                <td className="p-2"><strong>{n.estudiante_nombre}</strong><div className="text-[11px] text-slate-500">{n.estudiante_cedula}</div></td>
                <td className="p-2">{n.cod_materia} {n.nombre_materia}<div className="text-[11px] text-slate-500">{n.nombre_periodo}</div></td>
                <td className="p-2">{n.docente_nombre}</td>
                <td className="p-2 text-center font-mono font-bold">{n.trayecto_1 ?? '-'} / {n.trayecto_2 ?? '-'} / {n.trayecto_3 ?? '-'}</td>
                <td className="p-2 text-center">{n.soporteUrl ? <a href={n.soporteUrl} target="_blank" className="text-blue-600 underline font-semibold">Ver R2</a> : '-'}</td>
                <td className="p-2 text-right space-x-1">
                  <button onClick={async () => { const r = await apiPost('/api/notas', { action: 'aprobar_pendiente', nota_id: n.id }); onNotify(r.message); cargar(); }} className="px-2.5 py-1 bg-emerald-600 text-white rounded font-bold cursor-pointer">Aprobar</button>
                  <button onClick={async () => { const motivo = prompt('Motivo del rechazo:'); if (!motivo) return; const r = await apiPost('/api/notas', { action: 'rechazar_pendiente', nota_id: n.id, motivo }); onNotify(r.message); cargar(); }} className="px-2.5 py-1 bg-red-600 text-white rounded font-bold cursor-pointer">Rechazar</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  if (subMode === 'seguimiento_notas') {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4 text-xs">
        <div className="flex flex-wrap justify-between items-center gap-2">
          <h2 className="text-lg font-extrabold text-slate-900">Seguimiento Institucional de Carga de Notas</h2>
          <div className="flex flex-wrap gap-2">
            <select value={idPeriodo} onChange={(e) => setIdPeriodo(e.target.value)} className="px-2.5 py-2 border rounded bg-white">
              <option value="">Período Activo</option>
              <option value="all">Todos los períodos</option>
              {periodos.map((p) => <option key={p.id_periodo} value={p.id_periodo}>{p.nombre_periodo}</option>)}
            </select>
            <select value={idCarrera} onChange={(e) => setIdCarrera(e.target.value)} className="px-2.5 py-2 border rounded bg-white">
              <option value="">Todas las carreras</option>
              {carreras.map((c) => <option key={c.id_carrera} value={c.id_carrera}>{c.nombre}</option>)}
            </select>
            <input placeholder="Docente, sección o materia..." value={q} onChange={(e) => setQ(e.target.value)} className="px-3 py-2 border rounded" />
            <button onClick={cargar} className="px-4 py-2 bg-slate-800 text-white font-bold rounded cursor-pointer">Consultar</button>
          </div>
        </div>
        <div className="overflow-x-auto max-h-[520px] overflow-y-auto">
          <table className="w-full text-xs border">
            <thead className="bg-slate-50 sticky top-0"><tr><th className="p-2 text-left">Período</th><th className="p-2 text-left">Sección</th><th className="p-2 text-left">Carrera</th><th className="p-2 text-left">Asignatura</th><th className="p-2 text-left">Docente</th><th className="p-2 text-center">Notas / Alumnos</th></tr></thead>
            <tbody className="divide-y">
              {seguimiento.map((a) => (
                <tr key={a.id_docente_seccion}>
                  <td className="p-2">{a.nombre_periodo}</td>
                  <td className="p-2 font-mono font-bold">{a.codigo_seccion}</td>
                  <td className="p-2">{a.nombre_carrera}</td>
                  <td className="p-2">{a.cod_materia} {a.nombre_materia}</td>
                  <td className="p-2 font-semibold">{a.nombre_docente}</td>
                  <td className="p-2 text-center">
                    <span className={`px-2 py-0.5 rounded-full font-bold ${Number(a.estudiantes_con_notas) >= Number(a.total_estudiantes) && Number(a.total_estudiantes) > 0 ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                      {a.estudiantes_con_notas} / {a.total_estudiantes}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (subMode === 'actas_calificacion') {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4 text-xs">
        <h2 className="text-lg font-extrabold text-slate-900">Generador de Actas de Calificación Oficiales</h2>
        <form onSubmit={async (e) => { e.preventDefault(); const d = await apiGet(`/api/notas?tipo=acta&id_seccion=${actaForm.id_seccion}&id_materia=${actaForm.id_materia}`); setActaData(d); }} className="grid grid-cols-1 sm:grid-cols-3 gap-2 bg-slate-50 p-4 rounded-xl border">
          <select required value={actaForm.id_seccion} onChange={(e) => setActaForm({ ...actaForm, id_seccion: e.target.value })} className="px-3 py-2 border rounded-lg bg-white">
            <option value="">Sección...</option>
            {secciones.slice(0, 200).map((s) => <option key={s.id_seccion} value={s.id_seccion}>{s.codigo_seccion} ({s.nombre_periodo})</option>)}
          </select>
          <select required value={actaForm.id_materia} onChange={(e) => setActaForm({ ...actaForm, id_materia: e.target.value })} className="px-3 py-2 border rounded-lg bg-white">
            <option value="">Materia...</option>
            {materias.map((m) => <option key={m.id_materia} value={m.id_materia}>{m.cod_materia} - {m.nombre_materia}</option>)}
          </select>
          <button type="submit" className="bg-blue-700 text-white font-bold rounded-lg cursor-pointer">Generar Acta</button>
        </form>
        {actaData?.seccion && (
          <div className="space-y-3">
            <div className="flex justify-between items-center bg-blue-50 p-3 rounded-xl border border-blue-200">
              <div><strong>Acta: {actaData.materia?.cod_materia} - {actaData.materia?.nombre_materia}</strong> • Sección {actaData.seccion.codigo_seccion} ({actaData.seccion.nombre_periodo})</div>
              <button
                onClick={() => printDocumentHtml(`Acta ${actaData.seccion.codigo_seccion}`, `<h2>ACTA DE CALIFICACIÓN</h2><div class="box"><strong>Asignatura:</strong> ${actaData.materia?.cod_materia} ${actaData.materia?.nombre_materia}<br><strong>Sección:</strong> ${actaData.seccion.codigo_seccion} • <strong>Período:</strong> ${actaData.seccion.nombre_periodo} • <strong>Carrera:</strong> ${actaData.seccion.nombre_carrera || ''}</div><table><thead><tr><th>#</th><th>Cédula</th><th>Apellidos y Nombres</th><th>T1</th><th>T2</th><th>T3</th><th>Definitiva</th></tr></thead><tbody>${(actaData.estudiantes || []).map((st: any, idx: number) => `<tr><td>${idx + 1}</td><td>${st.cedula}</td><td>${st.nombre}</td><td>${st.d_t1 ?? '-'}</td><td>${st.d_t2 ?? '-'}</td><td>${st.d_t3 ?? '-'}</td><td><strong>${st.nota_texto || st.nota_final || '-'}</strong></td></tr>`).join('')}</tbody></table><div class="sign"><div>Docente de la Unidad Curricular</div><div>Control de Estudios UPTPC</div></div>`)}
                className="px-4 py-1.5 bg-blue-800 text-white font-bold rounded-lg cursor-pointer"
              >
                Imprimir Acta Oficial
              </button>
            </div>
            <table className="w-full text-xs border">
              <thead className="bg-slate-50"><tr><th className="p-2">#</th><th className="p-2 text-left">Cédula</th><th className="p-2 text-left">Estudiante</th><th className="p-2 text-center">T1 / T2 / T3</th><th className="p-2 text-center">Definitiva</th></tr></thead>
              <tbody className="divide-y">
                {(actaData.estudiantes || []).map((st: any, idx: number) => (
                  <tr key={st.id_usuario}>
                    <td className="p-2 text-center">{idx + 1}</td>
                    <td className="p-2 font-mono">{st.cedula}</td>
                    <td className="p-2 font-semibold">{st.nombre}</td>
                    <td className="p-2 text-center">{st.d_t1 ?? '-'} / {st.d_t2 ?? '-'} / {st.d_t3 ?? '-'}</td>
                    <td className="p-2 text-center font-extrabold text-blue-900">{st.nota_texto || st.nota_final || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    );
  }

  if (subMode === 'amonestaciones_docentes') {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4 text-xs">
        <div className="flex justify-between items-center">
          <h2 className="text-lg font-extrabold text-slate-900">Control de Cumplimiento y Amonestaciones Docentes</h2>
          <button onClick={async () => { const r = await academicoPost('escanear_amonestaciones', {}); onNotify(r.message); cargar(); }} className="px-4 py-2 bg-amber-600 text-white font-bold rounded-lg cursor-pointer">
            Escanear Fechas Límite Ahora
          </button>
        </div>
        <table className="w-full text-xs border">
          <thead className="bg-slate-50"><tr><th className="p-2 text-left">Docente</th><th className="p-2 text-left">Sección / Materia</th><th className="p-2 text-center">Trimestre / Límite</th><th className="p-2 text-center">Estado / Prórroga</th><th className="p-2 text-right">Acciones</th></tr></thead>
          <tbody className="divide-y">
            {amonestaciones.length === 0 ? (
              <tr><td colSpan={5} className="p-6 text-center text-slate-400">No hay alertas ni amonestaciones registradas.</td></tr>
            ) : amonestaciones.map((a) => (
              <tr key={a.id}>
                <td className="p-2 font-semibold">{a.docente_nombre}<div className="text-[11px] text-slate-500">{a.docente_cedula}</div></td>
                <td className="p-2">{a.codigo_seccion} • {a.cod_materia} {a.nombre_materia}</td>
                <td className="p-2 text-center">Trim. {a.trimestre_num} • {a.fecha_limite}</td>
                <td className="p-2 text-center">{a.estado} {a.habilitado_hasta ? <div className="text-[10px] text-emerald-700">Hasta {a.habilitado_hasta}</div> : null}</td>
                <td className="p-2 text-right">
                  <button onClick={async () => { const r = await academicoPost('habilitar_24h', { id: a.id }); onNotify(r.message); cargar(); }} className="px-2.5 py-1 bg-blue-600 text-white rounded font-bold cursor-pointer">+24h Prórroga</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  return (
    <div className="space-y-4 text-xs">
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap justify-between items-center gap-2">
          <h2 className="text-lg font-extrabold text-slate-900">
            {subMode === 'correccion_notas' ? 'Corrección Auditada de Calificaciones' : subMode === 'notas_pasadas' ? 'Histórico de Notas Pasadas' : 'Consulta General de Calificaciones'}
          </h2>
          <div className="flex flex-wrap gap-2">
            <select value={idPeriodo} onChange={(e) => setIdPeriodo(e.target.value)} className="px-2.5 py-2 border rounded-lg bg-white">
              <option value="">Todos los períodos</option>
              {periodos.map((p) => <option key={p.id_periodo} value={p.id_periodo}>{p.nombre_periodo}</option>)}
            </select>
            <input placeholder="Cédula, estudiante o materia..." value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && cargar()} className="px-3 py-2 border rounded-lg min-w-[230px]" />
            <button onClick={cargar} className="px-4 py-2 bg-slate-800 text-white font-bold rounded-lg cursor-pointer">Buscar</button>
          </div>
        </div>

        <div className="overflow-x-auto max-h-[480px] overflow-y-auto">
          <table className="w-full text-xs border">
            <thead className="bg-slate-50 sticky top-0"><tr><th className="p-2 text-left">Estudiante</th><th className="p-2 text-left">Asignatura</th><th className="p-2 text-left">Período</th><th className="p-2 text-center">T1 / T2 / T3</th><th className="p-2 text-center">Definitiva</th><th className="p-2 text-right">Acciones</th></tr></thead>
            <tbody className="divide-y">
              {notas.map((n) => (
                <tr key={n.id}>
                  <td className="p-2"><strong>{n.estudiante_nombre}</strong><div className="text-[11px] text-slate-500">{n.estudiante_cedula}</div></td>
                  <td className="p-2">{n.cod_materia} {n.nombre_materia}</td>
                  <td className="p-2">{n.nombre_periodo}</td>
                  <td className="p-2 text-center font-mono">{n.trayecto_1 ?? '-'} / {n.trayecto_2 ?? '-'} / {n.trayecto_3 ?? '-'}</td>
                  <td className="p-2 text-center font-extrabold text-blue-900">{n.nota_texto || n.nota_final}</td>
                  <td className="p-2 text-right space-x-1">
                    <button onClick={() => setEditNota({ ...n, justificacion: '' })} className="px-2 py-1 bg-amber-50 text-amber-800 border border-amber-200 rounded font-bold cursor-pointer">Corregir</button>
                    <button onClick={async () => { if (confirm('¿Eliminar nota definitiva?')) { const r = await apiPost('/api/notas', { action: 'eliminar_definitiva', id_nota: n.id }); onNotify(r.message); cargar(); } }} className="px-2 py-1 bg-red-50 text-red-700 border border-red-200 rounded cursor-pointer">Eliminar</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {subMode === 'correccion_notas' && cambios.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-2">
          <h3 className="font-bold text-slate-900">Últimas Correcciones Auditadas</h3>
          <div className="max-h-56 overflow-y-auto divide-y">
            {cambios.map((c) => (
              <div key={c.id} className="py-2 flex justify-between text-xs">
                <span><strong>{c.estudiante_nombre}</strong> • {c.cod_materia} {c.nombre_materia}: {c.nota_anterior} → <strong>{c.nota_nueva}</strong> ({c.justificacion})</span>
                <span className="text-slate-400">{c.admin_nombre} • {String(c.fecha_cambio || '').slice(0, 16)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {editNota && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <form onSubmit={async (e) => { e.preventDefault(); const r = await apiPost('/api/notas', { action: 'corregir_definitiva', id_nota: editNota.id, trayecto_1: editNota.trayecto_1, trayecto_2: editNota.trayecto_2, trayecto_3: editNota.trayecto_3, nota_final: editNota.nota_final, nota_texto: editNota.nota_texto, justificacion: editNota.justificacion }); onNotify(r.message); setEditNota(null); cargar(); }} className="bg-white rounded-2xl max-w-md w-full p-5 space-y-3 text-xs">
            <h4 className="font-extrabold text-sm">Corrección de Nota: {editNota.estudiante_nombre}</h4>
            <div className="grid grid-cols-3 gap-2">
              <div><label className="font-bold block mb-1">Trim 1</label><input type="number" step="0.1" value={editNota.trayecto_1 ?? ''} onChange={(e) => setEditNota({ ...editNota, trayecto_1: e.target.value })} className="w-full px-2 py-2 border rounded" /></div>
              <div><label className="font-bold block mb-1">Trim 2</label><input type="number" step="0.1" value={editNota.trayecto_2 ?? ''} onChange={(e) => setEditNota({ ...editNota, trayecto_2: e.target.value })} className="w-full px-2 py-2 border rounded" /></div>
              <div><label className="font-bold block mb-1">Trim 3</label><input type="number" step="0.1" value={editNota.trayecto_3 ?? ''} onChange={(e) => setEditNota({ ...editNota, trayecto_3: e.target.value })} className="w-full px-2 py-2 border rounded" /></div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div><label className="font-bold block mb-1">Nota Numérica</label><input type="number" step="0.1" value={editNota.nota_final ?? ''} onChange={(e) => setEditNota({ ...editNota, nota_final: e.target.value })} className="w-full px-2 py-2 border rounded" /></div>
              <div><label className="font-bold block mb-1">Nota Texto (o PI)</label><input value={editNota.nota_texto ?? ''} onChange={(e) => setEditNota({ ...editNota, nota_texto: e.target.value })} className="w-full px-2 py-2 border rounded" /></div>
            </div>
            <div><label className="font-bold block mb-1">Justificación Obligatoria *</label><textarea required value={editNota.justificacion} onChange={(e) => setEditNota({ ...editNota, justificacion: e.target.value })} className="w-full px-2 py-2 border rounded" /></div>
            <div className="flex justify-end gap-2"><button type="button" onClick={() => setEditNota(null)} className="px-3 py-1.5 border rounded cursor-pointer">Cancelar</button><button type="submit" className="px-4 py-1.5 bg-blue-700 text-white font-bold rounded cursor-pointer">Guardar Cambio</button></div>
          </form>
        </div>
      )}
    </div>
  );
}
