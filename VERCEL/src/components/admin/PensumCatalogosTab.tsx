'use client';

import { useEffect, useState } from 'react';
import { academicoPost, apiGet, crudPost } from './api';

export default function PensumCatalogosTab({
  subMode,
  carreras,
  onReloadCarreras,
  onNotify,
}: {
  subMode: 'carreras' | 'asignaturas' | 'carrera_materias' | 'prelaciones';
  carreras: any[];
  onReloadCarreras: () => void;
  onNotify: (msg: string, isErr?: boolean) => void;
}) {
  const [materias, setMaterias] = useState<any[]>([]);
  const [matQ, setMatQ] = useState('');
  const [matModal, setMatModal] = useState<any | null>(null);
  const [carModal, setCarModal] = useState<any | null>(null);

  const [mallasData, setMallasData] = useState<any>({ mallas: [], carreraMaterias: [], mallaMaterias: [] });
  const [selectedCarrera, setSelectedCarrera] = useState('');
  const [cmForm, setCmForm] = useState({ id_carrera: '', id_materia: '', semestre: 1 });
  const [mallaForm, setMallaForm] = useState({ id_carrera: '', codigo_malla: '', anio: new Date().getFullYear(), descripcion: '' });
  const [mmForm, setMmForm] = useState({ id_malla: '', id_materia: '', semestre: 1 });

  const [prelacionesList, setPrelacionesList] = useState<any[]>([]);
  const [preForm, setPreForm] = useState({ id_carrera: '', id_materia: '', id_prerequisito: '', tipo: 'obligatoria' });

  const cargarMaterias = async () => {
    try {
      const d = await apiGet(`/api/configuracion?tipo=materias&q=${encodeURIComponent(matQ)}`);
      setMaterias(d.datos || []);
    } catch (e: any) {
      onNotify(e.message, true);
    }
  };

  const cargarMallas = async () => {
    try {
      const d = await apiGet(`/api/configuracion?tipo=mallas_carreras${selectedCarrera ? `&id_carrera=${selectedCarrera}` : ''}`);
      setMallasData(d);
    } catch (e: any) {
      onNotify(e.message, true);
    }
  };

  const cargarPrelaciones = async () => {
    try {
      const d = await apiGet(`/api/configuracion?tipo=prelaciones${selectedCarrera ? `&id_carrera=${selectedCarrera}` : ''}`);
      setPrelacionesList(d.datos || []);
    } catch (e: any) {
      onNotify(e.message, true);
    }
  };

  useEffect(() => {
    if (subMode === 'asignaturas' || subMode === 'carrera_materias' || subMode === 'prelaciones') cargarMaterias();
    if (subMode === 'carrera_materias') cargarMallas();
    if (subMode === 'prelaciones') cargarPrelaciones();
  }, [subMode, selectedCarrera]);

  if (subMode === 'carreras') {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
        <div className="flex justify-between items-center">
          <h2 className="text-lg font-extrabold text-slate-900">Carreras y Programas PNF / PTF</h2>
          <button
            onClick={() => setCarModal({ nombre_carrera: '', cod_carrera: '', cod_pensum: '', letra_carrera: '', duracion_semestres: 8, titulo_otorga: '', otro_titulo: '', tipo_formacion: 'PNF', activa: 1 })}
            className="px-4 py-2 bg-blue-700 text-white text-xs font-bold rounded-lg cursor-pointer"
          >
            + Nueva Carrera
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="p-2.5 text-left">Código / Pensum</th>
                <th className="p-2.5 text-left">Nombre de Carrera</th>
                <th className="p-2.5 text-left">Título que Otorga</th>
                <th className="p-2.5 text-center">Mallas</th>
                <th className="p-2.5 text-center">Estado</th>
                <th className="p-2.5 text-right">CRUD</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {carreras.map((c) => (
                <tr key={c.id_carrera}>
                  <td className="p-2.5 font-mono font-bold">{c.codigo} {c.cod_pensum ? `• ${c.cod_pensum}` : ''}</td>
                  <td className="p-2.5 font-semibold text-slate-900">{c.nombre}</td>
                  <td className="p-2.5 text-slate-600">{c.titulo}</td>
                  <td className="p-2.5 text-center">{(c.mallas || []).length}</td>
                  <td className="p-2.5 text-center">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${c.activa ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'}`}>
                      {c.activa ? 'Activa' : 'Inactiva'}
                    </span>
                  </td>
                  <td className="p-2.5 text-right space-x-1">
                    <button onClick={() => setCarModal({ id_carrera: c.id_carrera, nombre_carrera: c.nombre, cod_carrera: c.codigo, cod_pensum: c.cod_pensum || '', duracion_semestres: c.duracion || 8, titulo_otorga: c.titulo || '', activa: c.activa ? 1 : 0 })} className="px-2 py-1 bg-blue-50 text-blue-700 border border-blue-200 rounded font-semibold cursor-pointer">Editar</button>
                    <button onClick={async () => { if (confirm('¿Eliminar carrera?')) { const d = await crudPost('carrera', 'delete', { id_carrera: c.id_carrera }); onNotify(d.message); onReloadCarreras(); } }} className="px-2 py-1 bg-red-50 text-red-700 border border-red-200 rounded font-semibold cursor-pointer">Eliminar</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {carModal && (
          <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const d = await crudPost('carrera', carModal.id_carrera ? 'update' : 'create', carModal);
                onNotify(d.message);
                setCarModal(null);
                onReloadCarreras();
              }}
              className="bg-white rounded-2xl max-w-lg w-full p-5 space-y-3 text-xs"
            >
              <h4 className="font-extrabold text-sm">{carModal.id_carrera ? 'Editar Carrera' : 'Nueva Carrera'}</h4>
              <div className="grid grid-cols-2 gap-2">
                <div><label className="font-bold block mb-1">Código *</label><input required value={carModal.cod_carrera} onChange={(e) => setCarModal({ ...carModal, cod_carrera: e.target.value })} className="w-full px-3 py-2 border rounded-lg" /></div>
                <div><label className="font-bold block mb-1">Cód. Pensum</label><input value={carModal.cod_pensum || ''} onChange={(e) => setCarModal({ ...carModal, cod_pensum: e.target.value })} className="w-full px-3 py-2 border rounded-lg" /></div>
                <div className="col-span-2"><label className="font-bold block mb-1">Nombre Carrera *</label><input required value={carModal.nombre_carrera} onChange={(e) => setCarModal({ ...carModal, nombre_carrera: e.target.value })} className="w-full px-3 py-2 border rounded-lg" /></div>
                <div className="col-span-2"><label className="font-bold block mb-1">Título que Otorga</label><input value={carModal.titulo_otorga || ''} onChange={(e) => setCarModal({ ...carModal, titulo_otorga: e.target.value })} className="w-full px-3 py-2 border rounded-lg" /></div>
                <div><label className="font-bold block mb-1">Duración Semestres</label><input type="number" value={carModal.duracion_semestres || 8} onChange={(e) => setCarModal({ ...carModal, duracion_semestres: Number(e.target.value) })} className="w-full px-3 py-2 border rounded-lg" /></div>
                <div><label className="font-bold block mb-1">Activa</label><select value={carModal.activa} onChange={(e) => setCarModal({ ...carModal, activa: Number(e.target.value) })} className="w-full px-3 py-2 border rounded-lg bg-white"><option value={1}>Activa</option><option value={0}>Inactiva</option></select></div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setCarModal(null)} className="px-3 py-1.5 border rounded-lg cursor-pointer">Cancelar</button>
                <button type="submit" className="px-4 py-1.5 bg-blue-700 text-white font-bold rounded-lg cursor-pointer">Guardar</button>
              </div>
            </form>
          </div>
        )}
      </div>
    );
  }

  if (subMode === 'asignaturas') {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap justify-between items-center gap-2">
          <div className="flex gap-2">
            <input placeholder="Buscar código, nombre o pensum..." value={matQ} onChange={(e) => setMatQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && cargarMaterias()} className="px-3 py-2 border border-slate-300 rounded-lg text-xs min-w-[260px]" />
            <button onClick={cargarMaterias} className="px-4 py-2 bg-slate-800 text-white text-xs font-bold rounded-lg cursor-pointer">Buscar</button>
          </div>
          <button
            onClick={() => setMatModal({ cod_materia: '', nombre_materia: '', creditos: 3, trayecto: 1, nota_minima_aprobatoria: 12, pensum_origen: '', activa: 1, es_electiva: 0 })}
            className="px-4 py-2 bg-blue-700 text-white text-xs font-bold rounded-lg cursor-pointer"
          >
            + Nueva Asignatura
          </button>
        </div>
        <div className="overflow-x-auto max-h-[520px] overflow-y-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-slate-600 sticky top-0">
              <tr>
                <th className="p-2.5 text-left">Código</th>
                <th className="p-2.5 text-left">Asignatura</th>
                <th className="p-2.5 text-center">Pensum</th>
                <th className="p-2.5 text-center">Trayecto / UC</th>
                <th className="p-2.5 text-center">Mínima</th>
                <th className="p-2.5 text-right">CRUD</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {materias.map((m) => (
                <tr key={m.id_materia}>
                  <td className="p-2.5 font-mono font-bold">{m.cod_materia}</td>
                  <td className="p-2.5 font-semibold">{m.nombre_materia}</td>
                  <td className="p-2.5 text-center">{m.pensum_origen || '-'}</td>
                  <td className="p-2.5 text-center">T{m.trayecto} • {m.creditos} UC</td>
                  <td className="p-2.5 text-center">{m.nota_minima_aprobatoria}</td>
                  <td className="p-2.5 text-right space-x-1">
                    <button onClick={() => setMatModal(m)} className="px-2 py-1 bg-blue-50 text-blue-700 border border-blue-200 rounded font-semibold cursor-pointer">Editar</button>
                    <button onClick={async () => { if (confirm('¿Eliminar asignatura?')) { const d = await crudPost('materia', 'delete', { id_materia: m.id_materia }); onNotify(d.message); cargarMaterias(); } }} className="px-2 py-1 bg-red-50 text-red-700 border border-red-200 rounded font-semibold cursor-pointer">Eliminar</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {matModal && (
          <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const d = await crudPost('materia', matModal.id_materia ? 'update' : 'create', matModal);
                onNotify(d.message);
                setMatModal(null);
                cargarMaterias();
              }}
              className="bg-white rounded-2xl max-w-lg w-full p-5 space-y-3 text-xs"
            >
              <h4 className="font-extrabold text-sm">{matModal.id_materia ? 'Editar Asignatura' : 'Nueva Asignatura'}</h4>
              <div className="grid grid-cols-2 gap-2">
                <div><label className="font-bold block mb-1">Código *</label><input required value={matModal.cod_materia} onChange={(e) => setMatModal({ ...matModal, cod_materia: e.target.value })} className="w-full px-3 py-2 border rounded-lg" /></div>
                <div><label className="font-bold block mb-1">Pensum Origen</label><input value={matModal.pensum_origen || ''} onChange={(e) => setMatModal({ ...matModal, pensum_origen: e.target.value })} className="w-full px-3 py-2 border rounded-lg" /></div>
                <div className="col-span-2"><label className="font-bold block mb-1">Nombre Asignatura *</label><input required value={matModal.nombre_materia} onChange={(e) => setMatModal({ ...matModal, nombre_materia: e.target.value })} className="w-full px-3 py-2 border rounded-lg" /></div>
                <div><label className="font-bold block mb-1">Unidades Crédito</label><input type="number" value={matModal.creditos} onChange={(e) => setMatModal({ ...matModal, creditos: Number(e.target.value) })} className="w-full px-3 py-2 border rounded-lg" /></div>
                <div><label className="font-bold block mb-1">Trayecto</label><input type="number" value={matModal.trayecto} onChange={(e) => setMatModal({ ...matModal, trayecto: Number(e.target.value) })} className="w-full px-3 py-2 border rounded-lg" /></div>
                <div><label className="font-bold block mb-1">Nota Mín. Aprob.</label><input type="number" value={matModal.nota_minima_aprobatoria} onChange={(e) => setMatModal({ ...matModal, nota_minima_aprobatoria: Number(e.target.value) })} className="w-full px-3 py-2 border rounded-lg" /></div>
                <div><label className="font-bold block mb-1">Activa</label><select value={matModal.activa} onChange={(e) => setMatModal({ ...matModal, activa: Number(e.target.value) })} className="w-full px-3 py-2 border rounded-lg bg-white"><option value={1}>Sí</option><option value={0}>No</option></select></div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setMatModal(null)} className="px-3 py-1.5 border rounded-lg cursor-pointer">Cancelar</button>
                <button type="submit" className="px-4 py-1.5 bg-blue-700 text-white font-bold rounded-lg cursor-pointer">Guardar</button>
              </div>
            </form>
          </div>
        )}
      </div>
    );
  }

  if (subMode === 'carrera_materias') {
    return (
      <div className="space-y-4 text-xs">
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <h2 className="text-lg font-extrabold text-slate-900">Mallas Curriculares y Relación Carrera-Materia</h2>
            <select value={selectedCarrera} onChange={(e) => setSelectedCarrera(e.target.value)} className="px-3 py-2 border rounded-lg bg-white">
              <option value="">Todas las carreras</option>
              {carreras.map((c) => <option key={c.id_carrera} value={c.id_carrera}>{c.nombre}</option>)}
            </select>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <form onSubmit={async (e) => { e.preventDefault(); const d = await academicoPost('crear_malla', mallaForm); onNotify(d.message); cargarMallas(); }} className="p-4 bg-slate-50 border rounded-xl space-y-2">
              <h4 className="font-bold text-slate-900">Crear Nueva Malla Curricular</h4>
              <div className="grid grid-cols-2 gap-2">
                <select required value={mallaForm.id_carrera} onChange={(e) => setMallaForm({ ...mallaForm, id_carrera: e.target.value })} className="px-2.5 py-2 border rounded bg-white">
                  <option value="">Carrera...</option>
                  {carreras.map((c) => <option key={c.id_carrera} value={c.id_carrera}>{c.nombre}</option>)}
                </select>
                <input required placeholder="Código Malla (Ej: IXC-2025)" value={mallaForm.codigo_malla} onChange={(e) => setMallaForm({ ...mallaForm, codigo_malla: e.target.value })} className="px-2.5 py-2 border rounded bg-white" />
                <input type="number" placeholder="Año" value={mallaForm.anio} onChange={(e) => setMallaForm({ ...mallaForm, anio: Number(e.target.value) })} className="px-2.5 py-2 border rounded bg-white" />
                <button type="submit" className="px-3 py-2 bg-blue-700 text-white font-bold rounded cursor-pointer">+ Crear Malla</button>
              </div>
            </form>

            <form onSubmit={async (e) => { e.preventDefault(); const d = await academicoPost('asignar_malla_materia', mmForm); onNotify(d.message); cargarMallas(); }} className="p-4 bg-blue-50/50 border border-blue-200 rounded-xl space-y-2">
              <h4 className="font-bold text-blue-950">Agregar Materia a Malla Oficial</h4>
              <div className="grid grid-cols-3 gap-2">
                <select required value={mmForm.id_malla} onChange={(e) => setMmForm({ ...mmForm, id_malla: e.target.value })} className="px-2 py-2 border rounded bg-white">
                  <option value="">Malla...</option>
                  {(mallasData.mallas || []).map((ml: any) => <option key={ml.id_malla} value={ml.id_malla}>{ml.codigo_malla} ({ml.nombre_carrera})</option>)}
                </select>
                <select required value={mmForm.id_materia} onChange={(e) => setMmForm({ ...mmForm, id_materia: e.target.value })} className="px-2 py-2 border rounded bg-white">
                  <option value="">Materia...</option>
                  {materias.map((m) => <option key={m.id_materia} value={m.id_materia}>{m.cod_materia} - {m.nombre_materia}</option>)}
                </select>
                <div className="flex gap-1">
                  <input type="number" min={0} max={10} value={mmForm.semestre} onChange={(e) => setMmForm({ ...mmForm, semestre: Number(e.target.value) })} className="w-16 px-2 py-2 border rounded bg-white" title="Trayecto/Semestre" />
                  <button type="submit" className="flex-1 bg-emerald-600 text-white font-bold rounded cursor-pointer">+</button>
                </div>
              </div>
            </form>
          </div>

          <form onSubmit={async (e) => { e.preventDefault(); const d = await academicoPost('asignar_carrera_materia', cmForm); onNotify(d.message); cargarMallas(); }} className="p-4 bg-slate-50 border rounded-xl grid grid-cols-1 sm:grid-cols-4 gap-2">
            <select required value={cmForm.id_carrera} onChange={(e) => setCmForm({ ...cmForm, id_carrera: e.target.value })} className="px-2.5 py-2 border rounded bg-white">
              <option value="">Vínculo directo Carrera...</option>
              {carreras.map((c) => <option key={c.id_carrera} value={c.id_carrera}>{c.nombre}</option>)}
            </select>
            <select required value={cmForm.id_materia} onChange={(e) => setCmForm({ ...cmForm, id_materia: e.target.value })} className="sm:col-span-2 px-2.5 py-2 border rounded bg-white">
              <option value="">Seleccione asignatura...</option>
              {materias.map((m) => <option key={m.id_materia} value={m.id_materia}>{m.cod_materia} - {m.nombre_materia}</option>)}
            </select>
            <div className="flex gap-1">
              <input type="number" min={0} max={12} value={cmForm.semestre} onChange={(e) => setCmForm({ ...cmForm, semestre: Number(e.target.value) })} className="w-16 px-2 py-2 border rounded bg-white" />
              <button type="submit" className="flex-1 bg-slate-800 text-white font-bold rounded cursor-pointer">Vincular</button>
            </div>
          </form>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="border rounded-xl overflow-hidden">
              <div className="bg-slate-100 p-2.5 font-bold">Materias en Mallas ({(mallasData.mallaMaterias || []).length})</div>
              <div className="max-h-72 overflow-y-auto divide-y">
                {(mallasData.mallaMaterias || []).map((x: any) => (
                  <div key={x.id} className="p-2 flex justify-between items-center">
                    <span><strong>[{x.codigo_malla}]</strong> {x.cod_materia} {x.nombre_materia} (S{x.semestre})</span>
                    <button onClick={async () => { const d = await academicoPost('eliminar_malla_materia', { id: x.id }); onNotify(d.message); cargarMallas(); }} className="text-red-600 font-bold cursor-pointer">Quitar</button>
                  </div>
                ))}
              </div>
            </div>
            <div className="border rounded-xl overflow-hidden">
              <div className="bg-slate-100 p-2.5 font-bold">Vínculos Directos Carrera-Materia ({(mallasData.carreraMaterias || []).length})</div>
              <div className="max-h-72 overflow-y-auto divide-y">
                {(mallasData.carreraMaterias || []).map((x: any) => (
                  <div key={x.id_relacion} className="p-2 flex justify-between items-center">
                    <span><strong>{x.nombre_carrera}</strong>: {x.cod_materia} {x.nombre_materia} (S{x.semestre})</span>
                    <button onClick={async () => { const d = await academicoPost('eliminar_carrera_materia', { id_relacion: x.id_relacion }); onNotify(d.message); cargarMallas(); }} className="text-red-600 font-bold cursor-pointer">Quitar</button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4 text-xs">
      <h2 className="text-lg font-extrabold text-slate-900">Gestión de Prelaciones Académicas</h2>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const d = await crudPost('prelacion', 'create', preForm);
          onNotify(d.message);
          cargarPrelaciones();
        }}
        className="grid grid-cols-1 sm:grid-cols-4 gap-2 bg-slate-50 p-4 rounded-xl border"
      >
        <select required value={preForm.id_carrera} onChange={(e) => { setPreForm({ ...preForm, id_carrera: e.target.value }); setSelectedCarrera(e.target.value); }} className="px-2.5 py-2 border rounded bg-white">
          <option value="">Carrera...</option>
          {carreras.map((c) => <option key={c.id_carrera} value={c.id_carrera}>{c.nombre}</option>)}
        </select>
        <select required value={preForm.id_materia} onChange={(e) => setPreForm({ ...preForm, id_materia: e.target.value })} className="px-2.5 py-2 border rounded bg-white">
          <option value="">Materia Objetivo...</option>
          {materias.map((m) => <option key={m.id_materia} value={m.id_materia}>{m.cod_materia} - {m.nombre_materia}</option>)}
        </select>
        <select required value={preForm.id_prerequisito} onChange={(e) => setPreForm({ ...preForm, id_prerequisito: e.target.value })} className="px-2.5 py-2 border rounded bg-white">
          <option value="">Prerequisito...</option>
          {materias.map((m) => <option key={m.id_materia} value={m.id_materia}>{m.cod_materia} - {m.nombre_materia}</option>)}
        </select>
        <button type="submit" className="bg-blue-700 text-white font-bold rounded cursor-pointer">+ Agregar Prelación</button>
      </form>

      <table className="w-full text-xs border border-slate-200">
        <thead className="bg-slate-50 text-slate-600">
          <tr><th className="p-2 text-left">Carrera</th><th className="p-2 text-left">Materia</th><th className="p-2 text-left">Requiere Haber Aprobado</th><th className="p-2 text-right">Acción</th></tr>
        </thead>
        <tbody className="divide-y">
          {prelacionesList.map((p) => (
            <tr key={p.id}>
              <td className="p-2">{p.nombre_carrera}</td>
              <td className="p-2 font-semibold">{p.materia_cod || p.cod_materia} {p.materia_nombre}</td>
              <td className="p-2 text-amber-800 font-semibold">{p.prelacion_cod || p.cod_prerequisito} {p.prelacion_nombre || p.prerequisito_nombre}</td>
              <td className="p-2 text-right">
                <button onClick={async () => { const d = await crudPost('prelacion', 'delete', { id: p.id }); onNotify(d.message); cargarPrelaciones(); }} className="px-2 py-1 bg-red-50 text-red-700 border border-red-200 rounded cursor-pointer">Eliminar</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
