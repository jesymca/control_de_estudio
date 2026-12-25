'use client';

import { useEffect, useState } from 'react';
import { academicoPost, apiGet, crudPost } from './api';

export default function DocentesDirectoresTab({
  subMode,
  carreras,
  onNotify,
}: {
  subMode: 'docentes' | 'asignar_cursos' | 'asignar_secciones' | 'directores_carrera';
  carreras: any[];
  onNotify: (msg: string, isErr?: boolean) => void;
}) {
  const [docentes, setDocentes] = useState<any[]>([]);
  const [materias, setMaterias] = useState<any[]>([]);
  const [secciones, setSecciones] = useState<any[]>([]);
  const [docCursos, setDocCursos] = useState<any[]>([]);
  const [docSecciones, setDocSecciones] = useState<any[]>([]);
  const [directores, setDirectores] = useState<any[]>([]);
  const [docQ, setDocQ] = useState('');

  const [docModal, setDocModal] = useState<any | null>(null);
  const [cursoForm, setCursoForm] = useState({ id_usuario: '', id_materia: '' });
  const [dsForm, setDsForm] = useState({ id_usuario: '', id_seccion: '', id_materia: '' });
  const [dirForm, setDirForm] = useState({ id_usuario: '', id_carrera: '' });

  const cargarBase = async () => {
    try {
      const [dRes, mRes, sRes] = await Promise.all([
        apiGet('/api/configuracion?tipo=docentes'),
        apiGet('/api/configuracion?tipo=materias'),
        apiGet('/api/secciones'),
      ]);
      setDocentes(dRes.datos || []);
      setMaterias(mRes.datos || []);
      setSecciones(sRes.secciones || []);
    } catch (e: any) {
      onNotify(e.message, true);
    }
  };

  const cargarEspecifico = async () => {
    try {
      if (subMode === 'asignar_cursos') {
        const d = await apiGet('/api/configuracion?tipo=docente_cursos');
        setDocCursos(d.datos || []);
      } else if (subMode === 'asignar_secciones') {
        const d = await apiGet('/api/configuracion?tipo=docente_secciones');
        setDocSecciones(d.datos || []);
      } else if (subMode === 'directores_carrera') {
        const d = await apiGet('/api/configuracion?tipo=directores');
        setDirectores(d.datos || []);
      }
    } catch (e: any) {
      onNotify(e.message, true);
    }
  };

  useEffect(() => { cargarBase(); }, []);
  useEffect(() => { cargarEspecifico(); }, [subMode]);

  if (subMode === 'docentes') {
    const filtered = docentes.filter((d) => !docQ || `${d.nombre} ${d.idusuario} ${d.email}`.toLowerCase().includes(docQ.toLowerCase()));
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap justify-between items-center gap-2">
          <input placeholder="Buscar docente por nombre o cédula..." value={docQ} onChange={(e) => setDocQ(e.target.value)} className="px-3 py-2 border border-slate-300 rounded-lg text-xs min-w-[260px]" />
          <button onClick={() => setDocModal({ idusuario: '', nombre: '', email: '', tlf: '', cel: '', status: 1, password: '' })} className="px-4 py-2 bg-blue-700 text-white text-xs font-bold rounded-lg cursor-pointer">
            + Nuevo Docente
          </button>
        </div>
        <div className="overflow-x-auto max-h-[540px] overflow-y-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-slate-600 sticky top-0">
              <tr><th className="p-2.5 text-left">Cédula</th><th className="p-2.5 text-left">Nombre Docente</th><th className="p-2.5 text-left">Correo / Tlf</th><th className="p-2.5 text-center">Estatus</th><th className="p-2.5 text-right">CRUD</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((d) => (
                <tr key={d.id}>
                  <td className="p-2.5 font-mono font-bold">{d.idusuario}</td>
                  <td className="p-2.5 font-semibold">{d.nombre}</td>
                  <td className="p-2.5 text-slate-600">{d.email} • {d.cel || d.tlf}</td>
                  <td className="p-2.5 text-center"><span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${Number(d.status) === 1 ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'}`}>{Number(d.status) === 1 ? 'Activo' : 'Inactivo'}</span></td>
                  <td className="p-2.5 text-right space-x-1">
                    <button onClick={() => setDocModal({ ...d, password: '' })} className="px-2 py-1 bg-blue-50 text-blue-700 border border-blue-200 rounded font-semibold cursor-pointer">Editar</button>
                    <button onClick={async () => { if (confirm('¿Retirar rol docente?')) { const r = await crudPost('docente', 'delete', { id: d.id }); onNotify(r.message); cargarBase(); } }} className="px-2 py-1 bg-red-50 text-red-700 border border-red-200 rounded font-semibold cursor-pointer">Eliminar</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {docModal && (
          <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
            <form onSubmit={async (e) => { e.preventDefault(); const r = await crudPost('docente', docModal.id ? 'update' : 'create', docModal); onNotify(r.message); setDocModal(null); cargarBase(); }} className="bg-white rounded-2xl max-w-md w-full p-5 space-y-3 text-xs">
              <h4 className="font-extrabold text-sm">{docModal.id ? 'Editar Docente' : 'Nuevo Docente'}</h4>
              <div className="grid grid-cols-2 gap-2">
                <div><label className="font-bold block mb-1">Cédula *</label><input required value={docModal.idusuario || ''} onChange={(e) => setDocModal({ ...docModal, idusuario: e.target.value })} className="w-full px-3 py-2 border rounded-lg" /></div>
                <div><label className="font-bold block mb-1">Estatus</label><select value={docModal.status} onChange={(e) => setDocModal({ ...docModal, status: Number(e.target.value) })} className="w-full px-3 py-2 border rounded-lg bg-white"><option value={1}>Activo</option><option value={0}>Inactivo</option></select></div>
                <div className="col-span-2"><label className="font-bold block mb-1">Nombre Completo *</label><input required value={docModal.nombre || ''} onChange={(e) => setDocModal({ ...docModal, nombre: e.target.value })} className="w-full px-3 py-2 border rounded-lg" /></div>
                <div className="col-span-2"><label className="font-bold block mb-1">Correo</label><input type="email" value={docModal.email || ''} onChange={(e) => setDocModal({ ...docModal, email: e.target.value })} className="w-full px-3 py-2 border rounded-lg" /></div>
                <div><label className="font-bold block mb-1">Celular</label><input value={docModal.cel || ''} onChange={(e) => setDocModal({ ...docModal, cel: e.target.value })} className="w-full px-3 py-2 border rounded-lg" /></div>
                <div><label className="font-bold block mb-1">Contraseña</label><input type="password" value={docModal.password || ''} onChange={(e) => setDocModal({ ...docModal, password: e.target.value })} className="w-full px-3 py-2 border rounded-lg" /></div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setDocModal(null)} className="px-3 py-1.5 border rounded-lg cursor-pointer">Cancelar</button>
                <button type="submit" className="px-4 py-1.5 bg-blue-700 text-white font-bold rounded-lg cursor-pointer">Guardar</button>
              </div>
            </form>
          </div>
        )}
      </div>
    );
  }

  if (subMode === 'asignar_cursos') {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4 text-xs">
        <h2 className="text-lg font-extrabold text-slate-900">Asignación de Asignaturas a Docentes (Perfil Académico)</h2>
        <form onSubmit={async (e) => { e.preventDefault(); const r = await academicoPost('asignar_curso_docente', cursoForm); onNotify(r.message); cargarEspecifico(); }} className="grid grid-cols-1 sm:grid-cols-3 gap-2 bg-slate-50 p-4 rounded-xl border">
          <select required value={cursoForm.id_usuario} onChange={(e) => setCursoForm({ ...cursoForm, id_usuario: e.target.value })} className="px-3 py-2 border rounded-lg bg-white">
            <option value="">Seleccione docente...</option>
            {docentes.map((d) => <option key={d.id} value={d.id}>{d.nombre} ({d.idusuario})</option>)}
          </select>
          <select required value={cursoForm.id_materia} onChange={(e) => setCursoForm({ ...cursoForm, id_materia: e.target.value })} className="px-3 py-2 border rounded-lg bg-white">
            <option value="">Seleccione asignatura...</option>
            {materias.map((m) => <option key={m.id_materia} value={m.id_materia}>{m.cod_materia} - {m.nombre_materia}</option>)}
          </select>
          <button type="submit" className="bg-blue-700 text-white font-bold rounded-lg cursor-pointer">+ Asignar Curso</button>
        </form>
        <table className="w-full text-xs border border-slate-200">
          <thead className="bg-slate-50"><tr><th className="p-2 text-left">Docente</th><th className="p-2 text-left">Materia</th><th className="p-2 text-left">Fecha</th><th className="p-2 text-right">Acción</th></tr></thead>
          <tbody className="divide-y">
            {docCursos.map((dc) => (
              <tr key={dc.id}>
                <td className="p-2 font-semibold">{dc.docente_nombre}</td>
                <td className="p-2">{dc.cod_materia} {dc.nombre_materia}</td>
                <td className="p-2">{String(dc.fecha_asignacion || '').slice(0, 10)}</td>
                <td className="p-2 text-right"><button onClick={async () => { const r = await academicoPost('eliminar_curso_docente', { id: dc.id }); onNotify(r.message); cargarEspecifico(); }} className="px-2 py-1 bg-red-50 text-red-700 border border-red-200 rounded cursor-pointer">Quitar</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  if (subMode === 'asignar_secciones') {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4 text-xs">
        <h2 className="text-lg font-extrabold text-slate-900">Asignación de Secciones y Materias a Docentes</h2>
        <form onSubmit={async (e) => { e.preventDefault(); const r = await academicoPost('asignar_docente_seccion', dsForm); onNotify(r.message); cargarEspecifico(); }} className="grid grid-cols-1 sm:grid-cols-4 gap-2 bg-slate-50 p-4 rounded-xl border">
          <select required value={dsForm.id_usuario} onChange={(e) => setDsForm({ ...dsForm, id_usuario: e.target.value })} className="px-2.5 py-2 border rounded-lg bg-white">
            <option value="">Docente...</option>
            {docentes.map((d) => <option key={d.id} value={d.id}>{d.nombre}</option>)}
          </select>
          <select required value={dsForm.id_seccion} onChange={(e) => setDsForm({ ...dsForm, id_seccion: e.target.value })} className="px-2.5 py-2 border rounded-lg bg-white">
            <option value="">Sección...</option>
            {secciones.slice(0, 200).map((s) => <option key={s.id_seccion} value={s.id_seccion}>{s.codigo_seccion} ({s.nombre_periodo})</option>)}
          </select>
          <select required value={dsForm.id_materia} onChange={(e) => setDsForm({ ...dsForm, id_materia: e.target.value })} className="px-2.5 py-2 border rounded-lg bg-white">
            <option value="">Materia...</option>
            {materias.map((m) => <option key={m.id_materia} value={m.id_materia}>{m.cod_materia} {m.nombre_materia}</option>)}
          </select>
          <button type="submit" className="bg-blue-700 text-white font-bold rounded-lg cursor-pointer">+ Asignar</button>
        </form>
        <div className="overflow-x-auto max-h-[460px] overflow-y-auto">
          <table className="w-full text-xs border border-slate-200">
            <thead className="bg-slate-50 sticky top-0"><tr><th className="p-2 text-left">Docente</th><th className="p-2 text-left">Sección</th><th className="p-2 text-left">Materia</th><th className="p-2 text-left">Período</th><th className="p-2 text-right">Acción</th></tr></thead>
            <tbody className="divide-y">
              {docSecciones.map((ds) => (
                <tr key={ds.id_docente_seccion}>
                  <td className="p-2 font-semibold">{ds.docente_nombre}</td>
                  <td className="p-2 font-mono font-bold">{ds.codigo_seccion}</td>
                  <td className="p-2">{ds.cod_materia} {ds.nombre_materia}</td>
                  <td className="p-2">{ds.nombre_periodo}</td>
                  <td className="p-2 text-right"><button onClick={async () => { const r = await academicoPost('eliminar_docente_seccion', { id_docente_seccion: ds.id_docente_seccion }); onNotify(r.message); cargarEspecifico(); }} className="px-2 py-1 bg-red-50 text-red-700 border border-red-200 rounded cursor-pointer">Quitar</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4 text-xs">
      <h2 className="text-lg font-extrabold text-slate-900">Gestión de Directores de Carrera</h2>
      <form onSubmit={async (e) => { e.preventDefault(); const r = await academicoPost('asignar_director', dirForm); onNotify(r.message); cargarEspecifico(); }} className="grid grid-cols-1 sm:grid-cols-3 gap-2 bg-slate-50 p-4 rounded-xl border">
        <select required value={dirForm.id_usuario} onChange={(e) => setDirForm({ ...dirForm, id_usuario: e.target.value })} className="px-3 py-2 border rounded-lg bg-white">
          <option value="">Seleccionar docente / personal...</option>
          {docentes.map((d) => <option key={d.id} value={d.id}>{d.nombre} ({d.idusuario})</option>)}
        </select>
        <select required value={dirForm.id_carrera} onChange={(e) => setDirForm({ ...dirForm, id_carrera: e.target.value })} className="px-3 py-2 border rounded-lg bg-white">
          <option value="">Carrera a dirigir...</option>
          {carreras.map((c) => <option key={c.id_carrera} value={c.id_carrera}>{c.nombre}</option>)}
        </select>
        <button type="submit" className="bg-blue-700 text-white font-bold rounded-lg cursor-pointer">Asignar Director</button>
      </form>
      <table className="w-full text-xs border border-slate-200">
        <thead className="bg-slate-50"><tr><th className="p-2 text-left">Cédula</th><th className="p-2 text-left">Nombre</th><th className="p-2 text-left">Carrera Asignada</th><th className="p-2 text-right">Acción</th></tr></thead>
        <tbody className="divide-y">
          {directores.map((dir) => (
            <tr key={dir.id}>
              <td className="p-2 font-mono">{dir.idusuario}</td>
              <td className="p-2 font-semibold">{dir.nombre}</td>
              <td className="p-2 font-bold text-blue-900">{dir.nombre_carrera || 'Sin carrera'}</td>
              <td className="p-2 text-right"><button onClick={async () => { const r = await academicoPost('remover_director', { id_usuario: dir.id }); onNotify(r.message); cargarEspecifico(); }} className="px-2 py-1 bg-red-50 text-red-700 border border-red-200 rounded cursor-pointer">Remover</button></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
