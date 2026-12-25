'use client';

import { useEffect, useState } from 'react';
import HorariosTable from '../HorariosTable';
import { academicoPost, apiGet, crudPost, DIAS_SEMANA, printDocumentHtml } from './api';

export default function HorariosAulasTab({
  subMode,
  onNotify,
}: {
  subMode: 'horarios' | 'horarios_docentes' | 'aulas' | 'tipos_horario' | 'gestion_horario_personal';
  onNotify: (msg: string, isErr?: boolean) => void;
}) {
  const [horarios, setHorarios] = useState<any[]>([]);
  const [docSecciones, setDocSecciones] = useState<any[]>([]);
  const [docentes, setDocentes] = useState<any[]>([]);
  const [aulas, setAulas] = useState<any[]>([]);
  const [tiposHorario, setTiposHorario] = useState<any[]>([]);
  const [horarioPersonal, setHorarioPersonal] = useState<any[]>([]);

  const [docFilter, setDocFilter] = useState('');
  const [horForm, setHorForm] = useState({ id_docente_seccion: '', dia: 0, hora_inicio: '08:00', hora_fin: '10:00', aula: '' });
  const [aulaModal, setAulaModal] = useState<any | null>(null);
  const [thModal, setThModal] = useState<any | null>(null);
  const [hpForm, setHpForm] = useState({ id_usuario: '', id_tipo_horario: '' });

  const cargar = async () => {
    try {
      if (subMode === 'horarios' || subMode === 'horarios_docentes') {
        const [hRes, dsRes, aRes, dRes] = await Promise.all([
          apiGet(`/api/configuracion?tipo=horarios${docFilter ? `&id_docente=${docFilter}` : ''}`),
          apiGet('/api/configuracion?tipo=docente_secciones'),
          apiGet('/api/configuracion?tipo=aulas'),
          apiGet('/api/configuracion?tipo=docentes'),
        ]);
        setHorarios(hRes.datos || []);
        setDocSecciones(dsRes.datos || []);
        setAulas(aRes.datos || []);
        setDocentes(dRes.datos || []);
      } else if (subMode === 'aulas') {
        const d = await apiGet('/api/configuracion?tipo=aulas');
        setAulas(d.datos || []);
      } else if (subMode === 'tipos_horario') {
        const d = await apiGet('/api/configuracion?tipo=tipos_horario');
        setTiposHorario(d.datos || []);
      } else if (subMode === 'gestion_horario_personal') {
        const [hpRes, dRes, thRes] = await Promise.all([
          apiGet('/api/configuracion?tipo=horario_personal'),
          apiGet('/api/configuracion?tipo=docentes'),
          apiGet('/api/configuracion?tipo=tipos_horario'),
        ]);
        setHorarioPersonal(hpRes.datos || []);
        setDocentes(dRes.datos || []);
        setTiposHorario(thRes.datos || []);
      }
    } catch (e: any) {
      onNotify(e.message, true);
    }
  };

  useEffect(() => { cargar(); }, [subMode, docFilter]);

  if (subMode === 'aulas') {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4 text-xs">
        <div className="flex justify-between items-center">
          <h2 className="text-lg font-extrabold text-slate-900">Gestión de Aulas y Espacios Físicos</h2>
          <button onClick={() => setAulaModal({ nave: 'A', aula: '' })} className="px-4 py-2 bg-blue-700 text-white font-bold rounded-lg cursor-pointer">+ Nueva Aula</button>
        </div>
        <table className="w-full text-xs border">
          <thead className="bg-slate-50"><tr><th className="p-2 text-left">ID</th><th className="p-2 text-left">Nave</th><th className="p-2 text-left">Aula</th><th className="p-2 text-right">CRUD</th></tr></thead>
          <tbody className="divide-y">
            {aulas.map((a) => (
              <tr key={a.id}>
                <td className="p-2">{a.id}</td><td className="p-2 font-bold">Nave {a.nave}</td><td className="p-2 font-mono">{a.aula}</td>
                <td className="p-2 text-right space-x-1">
                  <button onClick={() => setAulaModal(a)} className="px-2 py-1 bg-blue-50 text-blue-700 border border-blue-200 rounded cursor-pointer">Editar</button>
                  <button onClick={async () => { const d = await crudPost('aula', 'delete', { id: a.id }); onNotify(d.message); cargar(); }} className="px-2 py-1 bg-red-50 text-red-700 border border-red-200 rounded cursor-pointer">Eliminar</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {aulaModal && (
          <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
            <form onSubmit={async (e) => { e.preventDefault(); const d = await crudPost('aula', aulaModal.id ? 'update' : 'create', aulaModal); onNotify(d.message); setAulaModal(null); cargar(); }} className="bg-white rounded-2xl max-w-sm w-full p-5 space-y-3">
              <h4 className="font-extrabold text-sm">{aulaModal.id ? 'Editar Aula' : 'Nueva Aula'}</h4>
              <div><label className="font-bold block mb-1">Nave (Letra)</label><input required maxLength={1} value={aulaModal.nave} onChange={(e) => setAulaModal({ ...aulaModal, nave: e.target.value.toUpperCase() })} className="w-full px-3 py-2 border rounded-lg" /></div>
              <div><label className="font-bold block mb-1">Número / Código Aula</label><input required maxLength={5} value={aulaModal.aula} onChange={(e) => setAulaModal({ ...aulaModal, aula: e.target.value })} className="w-full px-3 py-2 border rounded-lg" /></div>
              <div className="flex justify-end gap-2"><button type="button" onClick={() => setAulaModal(null)} className="px-3 py-1.5 border rounded-lg cursor-pointer">Cancelar</button><button type="submit" className="px-4 py-1.5 bg-blue-700 text-white font-bold rounded-lg cursor-pointer">Guardar</button></div>
            </form>
          </div>
        )}
      </div>
    );
  }

  if (subMode === 'tipos_horario') {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4 text-xs">
        <div className="flex justify-between items-center">
          <h2 className="text-lg font-extrabold text-slate-900">Catálogo de Tipos de Horario / Dedicación</h2>
          <button onClick={() => setThModal({ nombre: '', horas_academicas: 12, horas_atendiendo: 12 })} className="px-4 py-2 bg-blue-700 text-white font-bold rounded-lg cursor-pointer">+ Nuevo Tipo</button>
        </div>
        <table className="w-full text-xs border">
          <thead className="bg-slate-50"><tr><th className="p-2 text-left">Nombre</th><th className="p-2 text-center">Horas Académicas</th><th className="p-2 text-center">Horas Atención</th><th className="p-2 text-right">CRUD</th></tr></thead>
          <tbody className="divide-y">
            {tiposHorario.map((t) => (
              <tr key={t.id}>
                <td className="p-2 font-bold">{t.nombre}</td><td className="p-2 text-center">{t.horas_academicas}</td><td className="p-2 text-center">{t.horas_atendiendo}</td>
                <td className="p-2 text-right space-x-1">
                  <button onClick={() => setThModal(t)} className="px-2 py-1 bg-blue-50 text-blue-700 border border-blue-200 rounded cursor-pointer">Editar</button>
                  <button onClick={async () => { const d = await crudPost('tipo_horario', 'delete', { id: t.id }); onNotify(d.message); cargar(); }} className="px-2 py-1 bg-red-50 text-red-700 border border-red-200 rounded cursor-pointer">Eliminar</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {thModal && (
          <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
            <form onSubmit={async (e) => { e.preventDefault(); const d = await crudPost('tipo_horario', thModal.id ? 'update' : 'create', thModal); onNotify(d.message); setThModal(null); cargar(); }} className="bg-white rounded-2xl max-w-sm w-full p-5 space-y-3">
              <h4 className="font-extrabold text-sm">{thModal.id ? 'Editar Tipo Horario' : 'Nuevo Tipo Horario'}</h4>
              <div><label className="font-bold block mb-1">Nombre *</label><input required value={thModal.nombre} onChange={(e) => setThModal({ ...thModal, nombre: e.target.value })} className="w-full px-3 py-2 border rounded-lg" /></div>
              <div className="grid grid-cols-2 gap-2">
                <div><label className="font-bold block mb-1">Hrs. Académicas</label><input type="number" value={thModal.horas_academicas} onChange={(e) => setThModal({ ...thModal, horas_academicas: Number(e.target.value) })} className="w-full px-3 py-2 border rounded-lg" /></div>
                <div><label className="font-bold block mb-1">Hrs. Atención</label><input type="number" value={thModal.horas_atendiendo} onChange={(e) => setThModal({ ...thModal, horas_atendiendo: Number(e.target.value) })} className="w-full px-3 py-2 border rounded-lg" /></div>
              </div>
              <div className="flex justify-end gap-2"><button type="button" onClick={() => setThModal(null)} className="px-3 py-1.5 border rounded-lg cursor-pointer">Cancelar</button><button type="submit" className="px-4 py-1.5 bg-blue-700 text-white font-bold rounded-lg cursor-pointer">Guardar</button></div>
            </form>
          </div>
        )}
      </div>
    );
  }

  if (subMode === 'gestion_horario_personal') {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4 text-xs">
        <h2 className="text-lg font-extrabold text-slate-900">Gestión de Dedicación Horaria del Personal</h2>
        <form onSubmit={async (e) => { e.preventDefault(); const d = await academicoPost('asignar_horario_personal', hpForm); onNotify(d.message); cargar(); }} className="grid grid-cols-1 sm:grid-cols-3 gap-2 bg-slate-50 p-4 rounded-xl border">
          <select required value={hpForm.id_usuario} onChange={(e) => setHpForm({ ...hpForm, id_usuario: e.target.value })} className="px-3 py-2 border rounded-lg bg-white">
            <option value="">Docente / Personal...</option>
            {docentes.map((d) => <option key={d.id} value={d.id}>{d.nombre} ({d.idusuario})</option>)}
          </select>
          <select required value={hpForm.id_tipo_horario} onChange={(e) => setHpForm({ ...hpForm, id_tipo_horario: e.target.value })} className="px-3 py-2 border rounded-lg bg-white">
            <option value="">Tipo de Dedicación...</option>
            {tiposHorario.map((t) => <option key={t.id} value={t.id}>{t.nombre} ({t.horas_academicas}h)</option>)}
          </select>
          <button type="submit" className="bg-blue-700 text-white font-bold rounded-lg cursor-pointer">+ Asignar Dedicación</button>
        </form>
        <table className="w-full text-xs border">
          <thead className="bg-slate-50"><tr><th className="p-2 text-left">Personal</th><th className="p-2 text-left">Cédula</th><th className="p-2 text-left">Dedicación</th><th className="p-2 text-right">Acción</th></tr></thead>
          <tbody className="divide-y">
            {horarioPersonal.map((hp) => (
              <tr key={hp.id}>
                <td className="p-2 font-semibold">{hp.usuario_nombre}</td>
                <td className="p-2 font-mono">{hp.idusuario}</td>
                <td className="p-2">{hp.tipo_horario_nombre} ({hp.horas_academicas}h acad. / {hp.horas_atendiendo}h aten.)</td>
                <td className="p-2 text-right"><button onClick={async () => { const d = await academicoPost('eliminar_horario_personal', { id: hp.id }); onNotify(d.message); cargar(); }} className="px-2 py-1 bg-red-50 text-red-700 border border-red-200 rounded cursor-pointer">Quitar</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4 text-xs">
      <div className="flex flex-wrap justify-between items-center gap-2">
        <h2 className="text-lg font-extrabold text-slate-900">{subMode === 'horarios_docentes' ? 'Horarios por Docente (Imprimible)' : 'Gestión de Horarios por Sección'}</h2>
        <div className="flex gap-2">
          <select value={docFilter} onChange={(e) => setDocFilter(e.target.value)} className="px-3 py-2 border rounded-lg bg-white">
            <option value="">Todos los docentes</option>
            {docentes.map((d) => <option key={d.id} value={d.id}>{d.nombre}</option>)}
          </select>
          <button
            onClick={() => printDocumentHtml('Horario Académico UPTPC', `<h2>Horario Semanal</h2><table><thead><tr><th>Día</th><th>Hora</th><th>Sección</th><th>Materia</th><th>Docente</th><th>Aula</th></tr></thead><tbody>${horarios.map((h) => `<tr><td>${DIAS_SEMANA[h.dia] || h.dia}</td><td>${h.hora_inicio}-${h.hora_fin}</td><td>${h.codigo_seccion || ''}</td><td>${h.nombre_materia || ''}</td><td>${h.docente_nombre || ''}</td><td>${h.aula || ''}</td></tr>`).join('')}</tbody></table>`)}
            className="px-3 py-2 bg-slate-800 text-white font-bold rounded-lg cursor-pointer"
          >
            Imprimir Horario
          </button>
        </div>
      </div>

      {subMode === 'horarios' && (
        <form onSubmit={async (e) => { e.preventDefault(); const d = await academicoPost('agregar_horario', horForm); onNotify(d.message); cargar(); }} className="p-4 bg-slate-50 border rounded-xl grid grid-cols-1 sm:grid-cols-6 gap-2">
          <select required value={horForm.id_docente_seccion} onChange={(e) => setHorForm({ ...horForm, id_docente_seccion: e.target.value })} className="sm:col-span-2 px-2.5 py-2 border rounded-lg bg-white">
            <option value="">Docente • Sección • Materia...</option>
            {docSecciones.map((ds) => <option key={ds.id_docente_seccion} value={ds.id_docente_seccion}>{ds.docente_nombre} | {ds.codigo_seccion} | {ds.nombre_materia}</option>)}
          </select>
          <select value={horForm.dia} onChange={(e) => setHorForm({ ...horForm, dia: Number(e.target.value) })} className="px-2.5 py-2 border rounded-lg bg-white">
            {DIAS_SEMANA.map((n, idx) => <option key={idx} value={idx}>{n}</option>)}
          </select>
          <input type="time" value={horForm.hora_inicio} onChange={(e) => setHorForm({ ...horForm, hora_inicio: e.target.value })} className="px-2.5 py-2 border rounded-lg bg-white" />
          <input type="time" value={horForm.hora_fin} onChange={(e) => setHorForm({ ...horForm, hora_fin: e.target.value })} className="px-2.5 py-2 border rounded-lg bg-white" />
          <div className="flex gap-1">
            <input list="aulas-list" placeholder="Aula" value={horForm.aula} onChange={(e) => setHorForm({ ...horForm, aula: e.target.value })} className="w-full px-2 py-2 border rounded-lg bg-white" />
            <datalist id="aulas-list">{aulas.map((a) => <option key={a.id} value={`${a.nave}-${a.aula}`} />)}</datalist>
            <button type="submit" className="px-3 py-2 bg-blue-700 text-white font-bold rounded-lg cursor-pointer">+</button>
          </div>
        </form>
      )}

      <HorariosTable
        horarios={horarios}
        onDelete={async (id) => { const d = await academicoPost('eliminar_horario', { id_horario: id }); onNotify(d.message); cargar(); }}
      />
    </div>
  );
}
