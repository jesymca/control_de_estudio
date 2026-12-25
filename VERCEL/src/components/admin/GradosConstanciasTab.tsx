'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { academicoPost, apiGet, crudPost, printDocumentHtml } from './api';

export default function GradosConstanciasTab({
  subMode,
  carreras,
  onNotify,
}: {
  subMode: 'grado' | 'titulos_relaciones_materias' | 'constancias';
  carreras: any[];
  onNotify: (msg: string, isErr?: boolean) => void;
}) {
  const [graduados, setGraduados] = useState<any[]>([]);
  const [gradModal, setGradModal] = useState<any | null>(null);
  const [estQuery, setEstQuery] = useState('');
  const [estFound, setEstFound] = useState<any[]>([]);

  const [titulos, setTitulos] = useState<any[]>([]);
  const [relaciones, setRelaciones] = useState<any[]>([]);
  const [materias, setMaterias] = useState<any[]>([]);
  const [titModal, setTitModal] = useState<any | null>(null);
  const [relForm, setRelForm] = useState({ id_titulo: '', id_materia: '', prioridad: 1 });

  const [cedConst, setCedConst] = useState('');
  const [estConst, setEstConst] = useState<any | null>(null);
  const [tipoConst, setTipoConst] = useState('estudio');
  const [solicitudes, setSolicitudes] = useState<any[]>([]);

  const cargar = async () => {
    try {
      if (subMode === 'grado') {
        const d = await apiGet('/api/configuracion?tipo=graduados');
        setGraduados(d.datos || []);
      } else if (subMode === 'titulos_relaciones_materias') {
        const [tRes, mRes] = await Promise.all([apiGet('/api/configuracion?tipo=titulos'), apiGet('/api/configuracion?tipo=materias')]);
        setTitulos(tRes.datos || []);
        setRelaciones(tRes.relaciones || []);
        setMaterias(mRes.datos || []);
      } else if (subMode === 'constancias') {
        const d = await apiGet('/api/configuracion?tipo=solicitudes');
        setSolicitudes(d.datos || []);
      }
    } catch (e: any) {
      onNotify(e.message, true);
    }
  };

  useEffect(() => { cargar(); }, [subMode]);

  if (subMode === 'grado') {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4 text-xs">
        <div className="flex flex-wrap justify-between items-center gap-2">
          <div>
            <h2 className="text-lg font-extrabold text-slate-900">Gestión de Graduados y Egresados</h2>
            <p className="text-slate-500">Para certificaciones oficiales de notas, IRA, cohortes PNF/PTF y actas de grado masivas usa el motor PNF.</p>
          </div>
          <div className="flex gap-2">
            <Link href="/pnf-certificaciones" className="px-4 py-2 bg-cyan-600 text-white font-bold rounded-lg">Abrir Motor Certificaciones PNF</Link>
            <button onClick={() => setGradModal({ id_usuario: '', id_carrera: carreras[0]?.id_carrera || '', fecha_graduacion: new Date().toISOString().slice(0, 10), estado: 'graduado', titulo_entregado: 0, observaciones: '' })} className="px-4 py-2 bg-blue-700 text-white font-bold rounded-lg cursor-pointer">
              + Registrar Graduado
            </button>
          </div>
        </div>

        <table className="w-full text-xs border">
          <thead className="bg-slate-50"><tr><th className="p-2 text-left">Cédula</th><th className="p-2 text-left">Egresado</th><th className="p-2 text-left">Carrera</th><th className="p-2 text-center">Fecha Grado</th><th className="p-2 text-center">Estado</th><th className="p-2 text-right">CRUD</th></tr></thead>
          <tbody className="divide-y">
            {graduados.map((g) => (
              <tr key={g.id}>
                <td className="p-2 font-mono font-bold">{g.idusuario}</td>
                <td className="p-2 font-semibold">{g.estudiante_nombre}</td>
                <td className="p-2">{g.nombre_carrera || '-'}</td>
                <td className="p-2 text-center">{String(g.fecha_graduacion || '').slice(0, 10)}</td>
                <td className="p-2 text-center">
                  <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 rounded-full font-bold">{g.estado} {Number(g.titulo_entregado) === 1 ? '• Título Entregado' : ''}</span>
                </td>
                <td className="p-2 text-right space-x-1">
                  <button onClick={() => setGradModal(g)} className="px-2 py-1 bg-blue-50 text-blue-700 border border-blue-200 rounded cursor-pointer">Editar</button>
                  <button onClick={async () => { if (confirm('¿Eliminar registro?')) { const d = await crudPost('graduado', 'delete', { id: g.id }); onNotify(d.message); cargar(); } }} className="px-2 py-1 bg-red-50 text-red-700 border border-red-200 rounded cursor-pointer">Eliminar</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {gradModal && (
          <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
            <form onSubmit={async (e) => { e.preventDefault(); const d = await crudPost('graduado', gradModal.id ? 'update' : 'create', gradModal); onNotify(d.message); setGradModal(null); cargar(); }} className="bg-white rounded-2xl max-w-md w-full p-5 space-y-3">
              <h4 className="font-extrabold text-sm">{gradModal.id ? 'Editar Egresado' : 'Registrar Graduado'}</h4>
              {!gradModal.id && (
                <div className="space-y-2 bg-slate-50 p-3 rounded-lg">
                  <div className="flex gap-1">
                    <input placeholder="Buscar estudiante por cédula o nombre..." value={estQuery} onChange={(e) => setEstQuery(e.target.value)} className="flex-1 px-2.5 py-1.5 border rounded bg-white" />
                    <button type="button" onClick={async () => { const r = await apiGet(`/api/estudiantes?q=${encodeURIComponent(estQuery)}&limit=10`); setEstFound(r.estudiantes || []); }} className="px-3 py-1.5 bg-slate-800 text-white rounded cursor-pointer">Buscar</button>
                  </div>
                  <select required value={gradModal.id_usuario} onChange={(e) => setGradModal({ ...gradModal, id_usuario: e.target.value })} className="w-full px-2.5 py-2 border rounded bg-white">
                    <option value="">Seleccione estudiante...</option>
                    {estFound.map((st) => <option key={st.id} value={st.id}>{st.idusuario} - {st.nombre}</option>)}
                  </select>
                </div>
              )}
              <div>
                <label className="font-bold block mb-1">Carrera</label>
                <select value={gradModal.id_carrera || ''} onChange={(e) => setGradModal({ ...gradModal, id_carrera: e.target.value })} className="w-full px-3 py-2 border rounded bg-white">
                  {carreras.map((c) => <option key={c.id_carrera} value={c.id_carrera}>{c.nombre}</option>)}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div><label className="font-bold block mb-1">Fecha Grado</label><input type="date" value={String(gradModal.fecha_graduacion || '').slice(0, 10)} onChange={(e) => setGradModal({ ...gradModal, fecha_graduacion: e.target.value })} className="w-full px-2 py-2 border rounded" /></div>
                <div>
                  <label className="font-bold block mb-1">Estado</label>
                  <select value={gradModal.estado} onChange={(e) => setGradModal({ ...gradModal, estado: e.target.value })} className="w-full px-2 py-2 border rounded bg-white">
                    <option value="cumple_requisitos">Cumple Requisitos</option>
                    <option value="graduado">Graduado</option>
                    <option value="titulo_entregado">Título Entregado</option>
                  </select>
                </div>
              </div>
              <div><label className="font-bold block mb-1">Observaciones</label><input value={gradModal.observaciones || ''} onChange={(e) => setGradModal({ ...gradModal, observaciones: e.target.value })} className="w-full px-3 py-2 border rounded" /></div>
              <div className="flex justify-end gap-2 pt-2"><button type="button" onClick={() => setGradModal(null)} className="px-3 py-1.5 border rounded cursor-pointer">Cancelar</button><button type="submit" className="px-4 py-1.5 bg-blue-700 text-white font-bold rounded cursor-pointer">Guardar</button></div>
            </form>
          </div>
        )}
      </div>
    );
  }

  if (subMode === 'titulos_relaciones_materias') {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4 text-xs">
        <div className="flex justify-between items-center">
          <h2 className="text-lg font-extrabold text-slate-900">Títulos Académicos y Recomendaciones de Materias</h2>
          <button onClick={() => setTitModal({ nombre: '', descripcion: '' })} className="px-4 py-2 bg-blue-700 text-white font-bold rounded-lg cursor-pointer">+ Nuevo Título</button>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="border rounded-xl overflow-hidden">
            <div className="bg-slate-100 p-2.5 font-bold">Catálogo de Títulos ({titulos.length})</div>
            <table className="w-full text-xs">
              <tbody className="divide-y">
                {titulos.map((t) => (
                  <tr key={t.id}>
                    <td className="p-2 font-bold">{t.nombre}<div className="text-[11px] font-normal text-slate-500">{t.descripcion}</div></td>
                    <td className="p-2 text-right space-x-1">
                      <button onClick={() => setTitModal(t)} className="text-blue-700 font-bold cursor-pointer">Editar</button>
                      <button onClick={async () => { const d = await crudPost('titulo', 'delete', { id: t.id }); onNotify(d.message); cargar(); }} className="text-red-600 font-bold cursor-pointer">Eliminar</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="space-y-3">
            <form onSubmit={async (e) => { e.preventDefault(); const d = await crudPost('titulo_materia', 'create', relForm); onNotify(d.message); cargar(); }} className="p-3 bg-slate-50 border rounded-xl grid grid-cols-3 gap-2">
              <select required value={relForm.id_titulo} onChange={(e) => setRelForm({ ...relForm, id_titulo: e.target.value })} className="px-2 py-1.5 border rounded bg-white">
                <option value="">Título...</option>
                {titulos.map((t) => <option key={t.id} value={t.id}>{t.nombre}</option>)}
              </select>
              <select required value={relForm.id_materia} onChange={(e) => setRelForm({ ...relForm, id_materia: e.target.value })} className="px-2 py-1.5 border rounded bg-white">
                <option value="">Materia...</option>
                {materias.map((m) => <option key={m.id_materia} value={m.id_materia}>{m.cod_materia} {m.nombre_materia}</option>)}
              </select>
              <button type="submit" className="bg-emerald-600 text-white font-bold rounded cursor-pointer">+ Vincular</button>
            </form>
            <div className="border rounded-xl max-h-72 overflow-y-auto divide-y">
              {relaciones.map((r) => (
                <div key={r.id_relacion} className="p-2 flex justify-between items-center">
                  <span><strong>{r.titulo_nombre}</strong> → {r.cod_materia} {r.nombre_materia}</span>
                  <button onClick={async () => { const d = await crudPost('titulo_materia', 'delete', { id_relacion: r.id_relacion }); onNotify(d.message); cargar(); }} className="text-red-600 font-bold cursor-pointer">Quitar</button>
                </div>
              ))}
            </div>
          </div>
        </div>
        {titModal && (
          <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
            <form onSubmit={async (e) => { e.preventDefault(); const d = await crudPost('titulo', titModal.id ? 'update' : 'create', titModal); onNotify(d.message); setTitModal(null); cargar(); }} className="bg-white rounded-2xl max-w-md w-full p-5 space-y-3">
              <h4 className="font-extrabold text-sm">{titModal.id ? 'Editar Título' : 'Nuevo Título'}</h4>
              <div><label className="font-bold block mb-1">Nombre *</label><input required value={titModal.nombre} onChange={(e) => setTitModal({ ...titModal, nombre: e.target.value })} className="w-full px-3 py-2 border rounded" /></div>
              <div><label className="font-bold block mb-1">Descripción</label><textarea value={titModal.descripcion || ''} onChange={(e) => setTitModal({ ...titModal, descripcion: e.target.value })} className="w-full px-3 py-2 border rounded" /></div>
              <div className="flex justify-end gap-2"><button type="button" onClick={() => setTitModal(null)} className="px-3 py-1.5 border rounded cursor-pointer">Cancelar</button><button type="submit" className="px-4 py-1.5 bg-blue-700 text-white font-bold rounded cursor-pointer">Guardar</button></div>
            </form>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4 text-xs">
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap justify-between items-center gap-2">
          <div>
            <h2 className="text-lg font-extrabold text-slate-900">Generador de Constancias Institucionales</h2>
            <p className="text-slate-500">Emite constancias de estudio, inscripción, buena conducta, culminación y certificación GTU.</p>
          </div>
          <Link href="/acciones-rapidas" className="px-3 py-2 bg-amber-50 text-amber-800 border border-amber-200 rounded-lg font-bold">
            Ir a Constancias Rápidas (Conducta/GTU)
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 bg-slate-50 p-4 rounded-xl border">
          <input placeholder="Cédula del estudiante..." value={cedConst} onChange={(e) => setCedConst(e.target.value)} className="px-3 py-2 border rounded-lg bg-white" />
          <select value={tipoConst} onChange={(e) => setTipoConst(e.target.value)} className="px-3 py-2 border rounded-lg bg-white">
            <option value="estudio">Constancia de Estudios</option>
            <option value="inscripcion">Constancia de Inscripción</option>
            <option value="buena_conducta">Constancia de Buena Conducta</option>
            <option value="culminacion">Constancia de Culminación Académica</option>
            <option value="gtu">Certificación para Trámites GTU</option>
          </select>
          <button
            type="button"
            onClick={async () => {
              const d = await apiGet(`/api/academico?tipo=inscripcion_estudiante&cedula=${encodeURIComponent(cedConst)}`);
              setEstConst(d.estudiante);
            }}
            className="px-4 py-2 bg-slate-800 text-white font-bold rounded-lg cursor-pointer"
          >
            Validar Alumno
          </button>
          <button
            type="button"
            disabled={!estConst}
            onClick={() => {
              if (!estConst) return;
              const titMap: Record<string, string> = {
                estudio: 'CONSTANCIA DE ESTUDIOS',
                inscripcion: 'CONSTANCIA DE INSCRIPCIÓN',
                buena_conducta: 'CONSTANCIA DE BUENA CONDUCTA',
                culminacion: 'CONSTANCIA DE CULMINACIÓN',
                gtu: 'CERTIFICACIÓN DE PROGRAMA PARA GTU',
              };
              const t = titMap[tipoConst] || 'CONSTANCIA';
              printDocumentHtml(t, `<h2 style="text-align:center;">${t}</h2><div class="box" style="font-size:14px;line-height:1.8;">Quien suscribe, Jefe del Departamento de Control de Estudios de la Universidad Politécnica Territorial de Puerto Cabello (UPTPC), hace constar por medio de la presente que el(la) ciudadano(a) <strong>${estConst.nombre}</strong>, titular de la cédula de identidad <strong>${estConst.idusuario}</strong>, se encuentra registrado(a) en esta Casa de Estudios en el programa académico <strong>${estConst.nombre_carrera || 'PNF UPTPC'}</strong>.<br><br>Constancia que se expide a solicitud de parte interesada en Puerto Cabello, a la fecha ${new Date().toLocaleDateString('es-VE')}.</div><div class="sign"><div>Jefatura de Control de Estudios UPTPC</div><div>Sello Institucional</div></div>`);
            }}
            className="px-4 py-2 bg-blue-700 disabled:bg-slate-300 text-white font-bold rounded-lg cursor-pointer"
          >
            Imprimir Constancia
          </button>
        </div>

        {estConst && (
          <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-900">
            Validado: <strong>{estConst.nombre}</strong> ({estConst.idusuario}) • Carrera: <strong>{estConst.nombre_carrera}</strong>
          </div>
        )}

        <h3 className="font-bold text-slate-900 pt-2">Solicitudes Recibidas de Constancias / Documentos</h3>
        <table className="w-full text-xs border">
          <thead className="bg-slate-50"><tr><th className="p-2 text-left">Estudiante</th><th className="p-2 text-left">Tipo / Motivo</th><th className="p-2 text-center">Estado</th><th className="p-2 text-right">Decisión</th></tr></thead>
          <tbody className="divide-y">
            {solicitudes.filter((s) => String(s.tipo_solicitud || '').includes('constancia') || String(s.tipo_solicitud || '').includes('documento')).map((s) => (
              <tr key={s.id}>
                <td className="p-2"><strong>{s.estudiante_nombre}</strong> ({s.estudiante_cedula})</td>
                <td className="p-2"><strong>{s.tipo_solicitud}</strong> • {s.motivo}</td>
                <td className="p-2 text-center">{s.status}</td>
                <td className="p-2 text-right space-x-1">
                  <button onClick={async () => { const d = await academicoPost('actualizar_solicitud', { id: s.id, status: 'aprobada' }); onNotify(d.message); cargar(); }} className="px-2 py-1 bg-emerald-600 text-white rounded cursor-pointer">Aprobar</button>
                  <button onClick={async () => { const d = await academicoPost('actualizar_solicitud', { id: s.id, status: 'rechazada', motivo_rechazo: 'Revisar recaudos' }); onNotify(d.message); cargar(); }} className="px-2 py-1 bg-red-600 text-white rounded cursor-pointer">Rechazar</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
