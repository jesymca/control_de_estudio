'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { academicoPost, apiGet, crudPost } from './api';

export default function EstudiantesInscripcionesTab({
  subMode,
  carreras,
  onNotify,
}: {
  subMode: 'estudiantes' | 'inscripcion_materias';
  carreras: any[];
  onNotify: (msg: string, isErr?: boolean) => void;
}) {
  // --- Estudiantes ---
  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState('todos');
  const [carreraFilter, setCarreraFilter] = useState('todas');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [stats, setStats] = useState<any>({ total: 0, activos: 0, inactivos: 0 });
  const [estudiantes, setEstudiantes] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editId, setEditId] = useState<number | null>(null);
  const [form, setForm] = useState<any>({
    idusuario: '', nombre: '', email: '', tlf: '', cel: '',
    carrera: '', turno: 'Diurno', sede: 'Puerto Cabello',
    genero: 'Masculino', edo_civil: 'Soltero/a', fecha_nac: '', direccion: '', status: 1, password: '',
  });
  const [detalle, setDetalle] = useState<any | null>(null);

  // --- Inscripcion Materias ---
  const [cedSearch, setCedSearch] = useState('');
  const [inscData, setInscData] = useState<any | null>(null);
  const [inscForm, setInscForm] = useState({ id_materia: '', id_seccion: '', id_periodo: '' });

  const cargarEstudiantes = async (p = page) => {
    setLoading(true);
    try {
      const sp = new URLSearchParams({ q, status: statusFilter, carrera: carreraFilter, page: String(p), limit: '25' });
      const d = await apiGet(`/api/estudiantes?${sp.toString()}`);
      setEstudiantes(d.estudiantes || []);
      setTotal(Number(d.total || 0));
      setStats(d.stats || { total: 0, activos: 0, inactivos: 0 });
    } catch (e: any) {
      onNotify(e.message, true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (subMode === 'estudiantes') cargarEstudiantes(page);
  }, [subMode, page, statusFilter, carreraFilter]);

  const verDetalle = async (id: number) => {
    try {
      const d = await apiGet(`/api/estudiantes?id=${id}`);
      setDetalle(d);
    } catch (e: any) {
      onNotify(e.message, true);
    }
  };

  const abrirNuevo = () => {
    setEditId(null);
    setForm({
      idusuario: '', nombre: '', email: '', tlf: '', cel: '',
      carrera: carreras[0]?.id_carrera || 1, turno: 'Diurno', sede: 'Puerto Cabello',
      genero: 'Masculino', edo_civil: 'Soltero/a', fecha_nac: '', direccion: '', status: 1, password: '',
    });
    setModalOpen(true);
  };

  const abrirEditar = (st: any) => {
    setEditId(Number(st.id));
    setForm({
      id: st.id,
      idusuario: st.idusuario || st.cedula || '',
      nombre: st.nombre || '',
      email: st.email || '',
      tlf: st.tlf || '',
      cel: st.cel || '',
      carrera: st.carreraId || st.carrera || '',
      turno: st.turno || 'Diurno',
      sede: st.sede || 'Puerto Cabello',
      genero: st.genero || 'Masculino',
      edo_civil: st.edo_civil || 'Soltero/a',
      fecha_nac: st.fecha_nac ? String(st.fecha_nac).slice(0, 10) : '',
      direccion: st.direccion || '',
      status: st.statusNum ?? 1,
      password: '',
    });
    setModalOpen(true);
  };

  const guardarEstudiante = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await crudPost('estudiante', editId ? 'update' : 'create', { ...form, id: editId || undefined });
      onNotify(res.message);
      setModalOpen(false);
      cargarEstudiantes(page);
    } catch (e: any) {
      onNotify(e.message, true);
    }
  };

  const eliminarEstudiante = async (st: any) => {
    if (!confirm(`¿Seguro de eliminar o desactivar a ${st.nombre}?`)) return;
    try {
      const res = await crudPost('estudiante', 'delete', { id: st.id });
      onNotify(res.message);
      cargarEstudiantes(page);
    } catch (e: any) {
      onNotify(e.message, true);
    }
  };

  const buscarInscripcion = async (ced = cedSearch) => {
    if (!ced.trim()) return;
    try {
      const d = await apiGet(`/api/academico?tipo=inscripcion_estudiante&cedula=${encodeURIComponent(ced.trim())}`);
      setInscData(d);
      setInscForm((f) => ({
        ...f,
        id_periodo: String(d.periodoActivo?.id_periodo || ''),
        id_seccion: String(d.secciones?.[0]?.id_seccion || ''),
      }));
    } catch (e: any) {
      onNotify(e.message, true);
    }
  };

  const inscribirMateria = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inscData?.estudiante?.id) return;
    try {
      const res = await academicoPost('inscribir_materia', {
        id_usuario: inscData.estudiante.id,
        id_materia: Number(inscForm.id_materia),
        id_seccion: inscForm.id_seccion ? Number(inscForm.id_seccion) : null,
        id_periodo: inscForm.id_periodo ? Number(inscForm.id_periodo) : undefined,
      });
      onNotify(res.message);
      buscarInscripcion(inscData.estudiante.idusuario);
    } catch (e: any) {
      onNotify(e.message, true);
    }
  };

  const retirarMateria = async (idInscripcion: number) => {
    try {
      const res = await academicoPost('retirar_materia_estudiante', { id_inscripcion: idInscripcion });
      onNotify(res.message);
      buscarInscripcion(inscData.estudiante.idusuario);
    } catch (e: any) {
      onNotify(e.message, true);
    }
  };

  if (subMode === 'inscripcion_materias') {
    return (
      <div className="space-y-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-extrabold text-slate-900">Inscripción Individual de Materias</h2>
              <p className="text-xs text-slate-500">Busca un estudiante por cédula para inscribir o retirar unidades curriculares (reactiva automáticamente si está inactivo).</p>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="Cédula (Ej: V-12345678)"
                value={cedSearch}
                onChange={(e) => setCedSearch(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && buscarInscripcion()}
                className="px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
              <button onClick={() => buscarInscripcion()} className="px-4 py-2 bg-blue-700 text-white text-xs font-bold rounded-lg cursor-pointer">
                Buscar
              </button>
            </div>
          </div>

          {inscData?.estudiante && (
            <div className="space-y-4 pt-2 border-t border-slate-100">
              <div className="p-4 bg-blue-50/70 border border-blue-200 rounded-xl flex flex-wrap justify-between items-center gap-3 text-sm">
                <div>
                  <div className="font-extrabold text-blue-950">{inscData.estudiante.nombre}</div>
                  <div className="text-xs text-slate-600">
                    Cédula: <strong>{inscData.estudiante.idusuario}</strong> • Carrera: <strong>{inscData.estudiante.nombre_carrera || 'N/A'}</strong> • Estado:{' '}
                    <span className={Number(inscData.estudiante.status) === 1 ? 'text-emerald-700 font-bold' : 'text-red-700 font-bold'}>
                      {Number(inscData.estudiante.status) === 1 ? 'Activo' : 'Inactivo (se activará al inscribir)'}
                    </span>
                  </div>
                </div>
                {inscData.periodoActivo && (
                  <span className="px-3 py-1 bg-white border border-blue-200 rounded-full text-xs font-bold text-blue-900">
                    Período Activo: {inscData.periodoActivo.nombre_periodo}
                  </span>
                )}
              </div>

              <form onSubmit={inscribirMateria} className="grid grid-cols-1 md:grid-cols-4 gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200 text-xs">
                <div className="md:col-span-2">
                  <label className="block font-bold text-slate-700 mb-1">Asignatura</label>
                  <select required value={inscForm.id_materia} onChange={(e) => setInscForm({ ...inscForm, id_materia: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                    <option value="">Seleccione asignatura...</option>
                    {(inscData.materias || []).map((m: any) => (
                      <option key={m.id_materia} value={m.id_materia}>
                        [{m.cod_materia}] {m.nombre_materia} (T{m.trayecto} • {m.creditos} UC)
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Sección Inscrita (Opcional)</label>
                  <select value={inscForm.id_seccion} onChange={(e) => setInscForm({ ...inscForm, id_seccion: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                    <option value="">Sin sección específica</option>
                    {(inscData.secciones || []).map((s: any) => (
                      <option key={s.id_seccion} value={s.id_seccion}>{s.codigo_seccion} ({s.nombre_periodo})</option>
                    ))}
                  </select>
                </div>
                <div className="flex items-end">
                  <button type="submit" className="w-full py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg cursor-pointer">
                    + Inscribir Materia
                  </button>
                </div>
              </form>

              <div className="overflow-x-auto">
                <table className="w-full text-xs border border-slate-200 rounded-lg overflow-hidden">
                  <thead className="bg-slate-100 text-slate-700">
                    <tr>
                      <th className="p-2.5 text-left">Código</th>
                      <th className="p-2.5 text-left">Asignatura</th>
                      <th className="p-2.5 text-center">UC</th>
                      <th className="p-2.5 text-left">Sección</th>
                      <th className="p-2.5 text-left">Período</th>
                      <th className="p-2.5 text-left">Estatus</th>
                      <th className="p-2.5 text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(inscData.inscritas || []).length === 0 ? (
                      <tr><td colSpan={7} className="p-4 text-center text-slate-400">Sin materias inscritas en historial individual.</td></tr>
                    ) : (
                      inscData.inscritas.map((ins: any) => (
                        <tr key={ins.id_inscripcion}>
                          <td className="p-2.5 font-mono font-bold">{ins.cod_materia}</td>
                          <td className="p-2.5 font-medium">{ins.nombre_materia}</td>
                          <td className="p-2.5 text-center">{ins.creditos}</td>
                          <td className="p-2.5">{ins.codigo_seccion || '-'}</td>
                          <td className="p-2.5">{ins.nombre_periodo || '-'}</td>
                          <td className="p-2.5">{ins.estatus}</td>
                          <td className="p-2.5 text-right">
                            <button onClick={() => retirarMateria(ins.id_inscripcion)} className="px-2 py-1 bg-red-50 text-red-700 border border-red-200 rounded font-semibold cursor-pointer">
                              Retirar
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Estadísticas */}
      <div className="grid grid-cols-3 gap-3">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <div className="text-[11px] font-bold text-slate-500 uppercase">Total Estudiantes</div>
          <div className="text-2xl font-extrabold text-slate-900">{stats.total}</div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-emerald-200 shadow-xs">
          <div className="text-[11px] font-bold text-emerald-700 uppercase">Activos</div>
          <div className="text-2xl font-extrabold text-emerald-800">{stats.activos}</div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-amber-200 shadow-xs">
          <div className="text-[11px] font-bold text-amber-700 uppercase">Inactivos</div>
          <div className="text-2xl font-extrabold text-amber-800">{stats.inactivos}</div>
        </div>
      </div>

      {/* Controles */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-2 flex-1">
            <input
              type="text"
              placeholder="Buscar por nombre, cédula o correo..."
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && cargarEstudiantes(1)}
              className="px-3 py-2 border border-slate-300 rounded-lg text-xs min-w-[240px] flex-1"
            />
            <select value={carreraFilter} onChange={(e) => { setPage(1); setCarreraFilter(e.target.value); }} className="px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white">
              <option value="todas">Todas las carreras</option>
              {carreras.map((c) => <option key={c.id_carrera} value={c.id_carrera}>{c.nombre_carrera}</option>)}
            </select>
            <select value={statusFilter} onChange={(e) => { setPage(1); setStatusFilter(e.target.value); }} className="px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white">
              <option value="todos">Todos los estatus</option>
              <option value="activos">Solo Activos</option>
              <option value="inactivos">Solo Inactivos</option>
            </select>
            <button onClick={() => { setPage(1); cargarEstudiantes(1); }} className="px-4 py-2 bg-slate-800 text-white rounded-lg text-xs font-bold cursor-pointer">Filtrar</button>
          </div>
          <div className="flex gap-2">
            <Link href="/carga-masiva" className="px-3 py-2 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg text-xs font-bold">
              Carga Masiva CSV
            </Link>
            <button onClick={abrirNuevo} className="px-4 py-2 bg-blue-700 hover:bg-blue-800 text-white rounded-lg text-xs font-bold cursor-pointer">
              + Nuevo Estudiante
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs border-t border-slate-100">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="p-2.5 text-left">Cédula</th>
                <th className="p-2.5 text-left">Estudiante</th>
                <th className="p-2.5 text-left">Carrera</th>
                <th className="p-2.5 text-left">Contacto</th>
                <th className="p-2.5 text-left">Fecha Nac. (Edad)</th>
                <th className="p-2.5 text-center">Estado</th>
                <th className="p-2.5 text-right">Acciones CRUD</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr><td colSpan={7} className="p-6 text-center text-slate-400">Consultando Turso...</td></tr>
              ) : estudiantes.length === 0 ? (
                <tr><td colSpan={7} className="p-6 text-center text-slate-400">No se encontraron estudiantes.</td></tr>
              ) : (
                estudiantes.map((st) => (
                  <tr key={st.id} className="hover:bg-slate-50">
                    <td className="p-2.5 font-mono font-bold text-slate-800">{st.idusuario || st.cedula}</td>
                    <td className="p-2.5 font-semibold text-slate-900">{st.nombre}</td>
                    <td className="p-2.5 text-slate-600">{st.carreraNombre || 'Sin asignar'}</td>
                    <td className="p-2.5 text-slate-500">
                      <div>{st.email}</div>
                      <div>{st.cel || st.tlf}</div>
                    </td>
                    <td className="p-2.5 text-slate-600">{st.fechaNac ? `${String(st.fechaNac).slice(0, 10)} (${st.edad ?? '-'} años)` : '-'}</td>
                    <td className="p-2.5 text-center">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${st.statusNum === 1 ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'}`}>
                        {st.statusNum === 1 ? 'Activo' : 'Inactivo'}
                      </span>
                    </td>
                    <td className="p-2.5 text-right space-x-1 whitespace-nowrap">
                      <button onClick={() => verDetalle(st.id)} className="px-2 py-1 bg-slate-100 hover:bg-slate-200 rounded text-[11px] font-semibold cursor-pointer">Detalle</button>
                      <button onClick={() => abrirEditar(st)} className="px-2 py-1 bg-blue-50 text-blue-700 border border-blue-200 rounded text-[11px] font-semibold cursor-pointer">Editar</button>
                      <button onClick={() => eliminarEstudiante(st)} className="px-2 py-1 bg-red-50 text-red-700 border border-red-200 rounded text-[11px] font-semibold cursor-pointer">Eliminar</button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Paginación */}
        <div className="flex items-center justify-between pt-2 text-xs text-slate-600">
          <span>Mostrando página {page} de {Math.max(1, Math.ceil(total / 25))} ({total} registros)</span>
          <div className="flex gap-2">
            <button disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="px-3 py-1 border border-slate-300 rounded disabled:opacity-40 cursor-pointer">Anterior</button>
            <button disabled={page * 25 >= total} onClick={() => setPage((p) => p + 1)} className="px-3 py-1 border border-slate-300 rounded disabled:opacity-40 cursor-pointer">Siguiente</button>
          </div>
        </div>
      </div>

      {/* Modal Detalle */}
      {detalle?.estudiante && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 max-h-[85vh] overflow-y-auto space-y-4">
            <div className="flex justify-between items-center border-b border-slate-100 pb-2">
              <h3 className="font-extrabold text-slate-900">Expediente: {detalle.estudiante.nombre}</h3>
              <button onClick={() => setDetalle(null)} className="text-slate-500 font-bold cursor-pointer">✕</button>
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 p-3 rounded-xl">
              <div><strong>Cédula:</strong> {detalle.estudiante.idusuario}</div>
              <div><strong>Carrera:</strong> {detalle.estudiante.carreraNombre}</div>
              <div><strong>Correo:</strong> {detalle.estudiante.email}</div>
              <div><strong>Teléfono:</strong> {detalle.estudiante.cel || detalle.estudiante.tlf}</div>
              <div><strong>Turno / Sede:</strong> {detalle.estudiante.turno} / {detalle.estudiante.sede}</div>
              <div><strong>Fecha Nac.:</strong> {detalle.estudiante.fechaNac || '-'} ({detalle.estudiante.edad ?? '-'} años)</div>
            </div>
            <div>
              <h4 className="font-bold text-xs uppercase text-slate-600 mb-1">Secciones Inscritas ({(detalle.secciones || []).length})</h4>
              <div className="flex flex-wrap gap-1.5">
                {(detalle.secciones || []).map((s: any, idx: number) => (
                  <span key={idx} className="px-2 py-1 bg-blue-50 text-blue-800 rounded text-xs font-semibold">
                    {s.codigo_seccion} ({s.nombre_periodo})
                  </span>
                ))}
              </div>
            </div>
            <div>
              <h4 className="font-bold text-xs uppercase text-slate-600 mb-1">Últimas Calificaciones ({(detalle.notas || []).length})</h4>
              <div className="max-h-48 overflow-y-auto border border-slate-200 rounded-lg">
                <table className="w-full text-[11px]">
                  <thead className="bg-slate-100"><tr><th className="p-1.5 text-left">Materia</th><th className="p-1.5">Período</th><th className="p-1.5 text-center">Nota</th></tr></thead>
                  <tbody className="divide-y divide-slate-100">
                    {(detalle.notas || []).map((n: any) => (
                      <tr key={n.id}>
                        <td className="p-1.5">{n.nombre_materia}</td>
                        <td className="p-1.5">{n.nombre_periodo}</td>
                        <td className="p-1.5 text-center font-bold">{n.nota_texto || n.nota_final}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Create / Edit */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <form onSubmit={guardarEstudiante} className="bg-white rounded-2xl max-w-xl w-full p-6 space-y-3 max-h-[90vh] overflow-y-auto text-xs">
            <div className="flex justify-between items-center border-b border-slate-100 pb-2">
              <h3 className="font-extrabold text-sm text-slate-900">{editId ? 'Editar Estudiante' : 'Registrar Estudiante'}</h3>
              <button type="button" onClick={() => setModalOpen(false)} className="text-slate-500 font-bold cursor-pointer">✕</button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div><label className="font-semibold block mb-1">Cédula *</label><input required value={form.idusuario} onChange={(e) => setForm({ ...form, idusuario: e.target.value })} className="w-full px-3 py-2 border rounded-lg" /></div>
              <div><label className="font-semibold block mb-1">Nombre Completo *</label><input required value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} className="w-full px-3 py-2 border rounded-lg" /></div>
              <div><label className="font-semibold block mb-1">Correo</label><input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full px-3 py-2 border rounded-lg" /></div>
              <div><label className="font-semibold block mb-1">Celular</label><input value={form.cel} onChange={(e) => setForm({ ...form, cel: e.target.value })} className="w-full px-3 py-2 border rounded-lg" /></div>
              <div><label className="font-semibold block mb-1">Teléfono Local</label><input value={form.tlf} onChange={(e) => setForm({ ...form, tlf: e.target.value })} className="w-full px-3 py-2 border rounded-lg" /></div>
              <div>
                <label className="font-semibold block mb-1">Carrera</label>
                <select value={form.carrera} onChange={(e) => setForm({ ...form, carrera: e.target.value })} className="w-full px-3 py-2 border rounded-lg bg-white">
                  {carreras.map((c) => <option key={c.id_carrera} value={c.id_carrera}>{c.nombre_carrera}</option>)}
                </select>
              </div>
              <div><label className="font-semibold block mb-1">Fecha Nacimiento</label><input type="date" value={form.fecha_nac} onChange={(e) => setForm({ ...form, fecha_nac: e.target.value })} className="w-full px-3 py-2 border rounded-lg" /></div>
              <div>
                <label className="font-semibold block mb-1">Turno</label>
                <select value={form.turno} onChange={(e) => setForm({ ...form, turno: e.target.value })} className="w-full px-3 py-2 border rounded-lg bg-white">
                  <option value="Diurno">Diurno</option><option value="Nocturno">Nocturno</option><option value="Fin de Semana">Fin de Semana</option>
                </select>
              </div>
              <div>
                <label className="font-semibold block mb-1">Género</label>
                <select value={form.genero} onChange={(e) => setForm({ ...form, genero: e.target.value })} className="w-full px-3 py-2 border rounded-lg bg-white">
                  <option value="Masculino">Masculino</option><option value="Femenino">Femenino</option>
                </select>
              </div>
              <div>
                <label className="font-semibold block mb-1">Estado</label>
                <select value={form.status} onChange={(e) => setForm({ ...form, status: Number(e.target.value) })} className="w-full px-3 py-2 border rounded-lg bg-white">
                  <option value={1}>Activo (1)</option><option value={0}>Inactivo (0)</option>
                </select>
              </div>
              <div className="sm:col-span-2"><label className="font-semibold block mb-1">Dirección</label><input value={form.direccion} onChange={(e) => setForm({ ...form, direccion: e.target.value })} className="w-full px-3 py-2 border rounded-lg" /></div>
              <div className="sm:col-span-2"><label className="font-semibold block mb-1">Contraseña {editId ? '(dejar vacío para no cambiar)' : '(por defecto: dígitos cédula)'}</label><input type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className="w-full px-3 py-2 border rounded-lg" /></div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 border rounded-lg cursor-pointer">Cancelar</button>
              <button type="submit" className="px-5 py-2 bg-blue-700 text-white font-bold rounded-lg cursor-pointer">Guardar</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
