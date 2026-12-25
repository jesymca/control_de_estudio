'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import RoleNavbar from '@/components/RoleNavbar';
import MensajeriaPanel from '@/components/MensajeriaPanel';
import HorariosTable from '@/components/HorariosTable';
import { academicoPost, apiGet, DIAS_SEMANA } from '@/components/admin/api';

export default function DirectorPortalPage() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'secciones' | 'docentes' | 'horarios' | 'seguimiento' | 'voceros' | 'mensajeria'>('secciones');
  const [toast, setToast] = useState<{ msg: string; err: boolean } | null>(null);

  const [carreras, setCarreras] = useState<any[]>([]);
  const [carreraSel, setCarreraSel] = useState<string>('');
  const [periodos, setPeriodos] = useState<any[]>([]);
  const [secciones, setSecciones] = useState<any[]>([]);
  const [docentes, setDocentes] = useState<any[]>([]);
  const [materias, setMaterias] = useState<any[]>([]);
  const [docCursos, setDocCursos] = useState<any[]>([]);
  const [docSecciones, setDocSecciones] = useState<any[]>([]);
  const [horarios, setHorarios] = useState<any[]>([]);
  const [seguimiento, setSeguimiento] = useState<any[]>([]);
  const [voceros, setVoceros] = useState<any[]>([]);

  const [newSec, setNewSec] = useState({ codigo_seccion: '', turno: 'Diurno', id_trayecto: 1, id_periodo: '', capacidad_maxima: 35 });
  const [cursoForm, setCursoForm] = useState({ id_usuario: '', id_materia: '' });
  const [dsForm, setDsForm] = useState({ id_usuario: '', id_seccion: '', id_materia: '' });
  const [horForm, setHorForm] = useState({ id_docente_seccion: '', dia: 0, hora_inicio: '08:00', hora_fin: '10:00', aula: '' });

  const notify = (msg: string, err = false) => {
    setToast({ msg, err });
    setTimeout(() => setToast(null), 5000);
  };

  const cargarTodo = async (idCarrera: string) => {
    const [pRes, sRes, dRes, mRes, dcRes, dsRes, hRes, segRes, vRes] = await Promise.all([
      apiGet('/api/configuracion?tipo=periodos').catch(() => ({ datos: [] })),
      apiGet('/api/secciones').catch(() => ({ secciones: [] })),
      apiGet('/api/configuracion?tipo=docentes').catch(() => ({ datos: [] })),
      apiGet('/api/configuracion?tipo=materias').catch(() => ({ datos: [] })),
      apiGet('/api/configuracion?tipo=docente_cursos').catch(() => ({ datos: [] })),
      apiGet(`/api/configuracion?tipo=docente_secciones${idCarrera ? `&id_carrera=${idCarrera}` : ''}`).catch(() => ({ datos: [] })),
      apiGet('/api/configuracion?tipo=horarios').catch(() => ({ datos: [] })),
      apiGet(`/api/notas?tipo=seguimiento${idCarrera ? `&id_carrera=${idCarrera}` : ''}`).catch(() => ({ asignaciones: [] })),
      apiGet(`/api/configuracion?tipo=voceros${idCarrera ? `&id_carrera=${idCarrera}` : ''}`).catch(() => ({ datos: [] })),
    ]);
    setPeriodos(pRes.datos || []);
    if (!newSec.id_periodo && pRes.datos?.[0]) {
      const act = pRes.datos.find((p: any) => Number(p.activo) === 1) || pRes.datos[0];
      setNewSec((prev) => ({ ...prev, id_periodo: String(act.id_periodo) }));
    }
    setSecciones(sRes.secciones || []);
    setDocentes(dRes.datos || []);
    setMaterias(mRes.datos || []);
    setDocCursos(dcRes.datos || []);
    setDocSecciones(dsRes.datos || []);
    setHorarios(hRes.datos || []);
    setSeguimiento(segRes.asignaciones || []);
    setVoceros(vRes.datos || []);
  };

  useEffect(() => {
    Promise.all([fetch('/api/auth/me').then((r) => r.json()), fetch('/api/carreras').then((r) => r.json())])
      .then(async ([me, car]) => {
        if (!me.ok || !me.user) { router.push('/'); return; }
        if (!me.user.roles?.isDirector && !me.user.roles?.isAdmin) { router.push('/profile-selector'); return; }
        setUser(me.user);
        const listCar = car.ok && Array.isArray(car.carreras) ? car.carreras : [];
        setCarreras(listCar);
        const defCar = String(me.user.carrera_di || listCar[0]?.id || listCar[0]?.id_carrera || '');
        setCarreraSel(defCar);
        await cargarTodo(defCar);
      })
      .finally(() => setLoading(false));
  }, [router]);

  if (loading) return <div className="min-h-screen flex items-center justify-center bg-slate-50 text-sm">Cargando Dirección de Carrera...</div>;
  if (!user) return null;

  const seccionesCar = secciones.filter((s) => !carreraSel || String(s.id_carrera) === String(carreraSel));

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800">
      <RoleNavbar user={user} roleTitle="DIRECTOR DE CARRERA" roleBadgeColor="bg-cyan-100 text-cyan-900 border-cyan-200" />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
        <div className="flex flex-wrap justify-between items-center gap-3">
          <div>
            <h1 className="text-2xl font-extrabold text-slate-900">Panel de Director de Carrera</h1>
            <p className="text-xs text-slate-500">Prof. {user.nombre} • Gestión académica de la coordinación.</p>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <select
              value={carreraSel}
              onChange={(e) => { setCarreraSel(e.target.value); cargarTodo(e.target.value); }}
              className="px-3 py-2 border border-cyan-300 rounded-lg bg-white font-bold text-cyan-950"
            >
              {carreras.map((c) => <option key={c.id ?? c.id_carrera} value={c.id ?? c.id_carrera}>{c.nombre ?? c.nombre_carrera}</option>)}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5 text-xs">
          {[
            { k: 'secciones', l: 'Solicitar / Ver Secciones' },
            { k: 'docentes', l: 'Asignación Cursos y Secciones' },
            { k: 'horarios', l: 'Horarios de Carrera' },
            { k: 'seguimiento', l: 'Seguimiento de Notas' },
            { k: 'voceros', l: 'Voceros de Carrera' },
            { k: 'mensajeria', l: 'Mensajería Interna' },
          ].map((t) => (
            <button key={t.k} onClick={() => setTab(t.k as any)} className={`px-3 py-2 rounded-lg font-bold cursor-pointer ${tab === t.k ? 'bg-cyan-700 text-white' : 'bg-white border border-slate-200 text-slate-700'}`}>
              {t.l}
            </button>
          ))}
        </div>

        {toast && (
          <div className={`p-3 rounded-xl border text-xs font-bold ${toast.err ? 'bg-red-50 border-red-200 text-red-800' : 'bg-emerald-50 border-emerald-200 text-emerald-800'}`}>
            {toast.msg}
          </div>
        )}

        {tab === 'secciones' && (
          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4 text-xs">
            <h2 className="font-extrabold text-base text-slate-900">Solicitar / Crear Nueva Sección en Coordinación</h2>
            <form onSubmit={async (e) => { e.preventDefault(); const d = await academicoPost('crear_seccion_director', { ...newSec, id_carrera: Number(carreraSel) }); notify(d.message); cargarTodo(carreraSel); }} className="grid grid-cols-1 sm:grid-cols-5 gap-2 bg-slate-50 p-4 rounded-xl border">
              <input required placeholder="Código Sección (Ej: 0101)" value={newSec.codigo_seccion} onChange={(e) => setNewSec({ ...newSec, codigo_seccion: e.target.value })} className="px-3 py-2 border rounded bg-white" />
              <select value={newSec.id_periodo} onChange={(e) => setNewSec({ ...newSec, id_periodo: e.target.value })} className="px-3 py-2 border rounded bg-white">
                {periodos.map((p) => <option key={p.id_periodo} value={p.id_periodo}>{p.nombre_periodo}</option>)}
              </select>
              <input type="number" min={0} max={5} placeholder="Trayecto" value={newSec.id_trayecto} onChange={(e) => setNewSec({ ...newSec, id_trayecto: Number(e.target.value) })} className="px-3 py-2 border rounded bg-white" />
              <input type="number" placeholder="Cupo" value={newSec.capacidad_maxima} onChange={(e) => setNewSec({ ...newSec, capacidad_maxima: Number(e.target.value) })} className="px-3 py-2 border rounded bg-white" />
              <button type="submit" className="bg-cyan-700 text-white font-bold rounded cursor-pointer">+ Crear Sección</button>
            </form>
            <table className="w-full text-xs border">
              <thead className="bg-slate-50"><tr><th className="p-2 text-left">Sección</th><th className="p-2 text-left">Período</th><th className="p-2 text-center">Trayecto / Cupo</th><th className="p-2 text-center">Estado</th></tr></thead>
              <tbody className="divide-y">
                {seccionesCar.map((s) => (
                  <tr key={s.id_seccion}>
                    <td className="p-2 font-mono font-bold">{s.codigo_seccion}</td>
                    <td className="p-2">{s.nombre_periodo}</td>
                    <td className="p-2 text-center">T{s.id_trayecto} • {s.total_estudiantes ?? 0}/{s.capacidad_maxima}</td>
                    <td className="p-2 text-center font-bold">{s.status} ({s.estatus})</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'docentes' && (
          <div className="space-y-4 text-xs">
            <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-3">
              <h2 className="font-extrabold text-base text-slate-900">Asignar Sección y Materia a Docente</h2>
              <form onSubmit={async (e) => { e.preventDefault(); const d = await academicoPost('asignar_docente_seccion', dsForm); notify(d.message); cargarTodo(carreraSel); }} className="grid grid-cols-1 sm:grid-cols-4 gap-2 bg-slate-50 p-3 rounded-xl border">
                <select required value={dsForm.id_usuario} onChange={(e) => setDsForm({ ...dsForm, id_usuario: e.target.value })} className="px-2 py-2 border rounded bg-white"><option value="">Docente...</option>{docentes.map((d) => <option key={d.id} value={d.id}>{d.nombre}</option>)}</select>
                <select required value={dsForm.id_seccion} onChange={(e) => setDsForm({ ...dsForm, id_seccion: e.target.value })} className="px-2 py-2 border rounded bg-white"><option value="">Sección...</option>{seccionesCar.map((s) => <option key={s.id_seccion} value={s.id_seccion}>{s.codigo_seccion} ({s.nombre_periodo})</option>)}</select>
                <select required value={dsForm.id_materia} onChange={(e) => setDsForm({ ...dsForm, id_materia: e.target.value })} className="px-2 py-2 border rounded bg-white"><option value="">Materia...</option>{materias.map((m) => <option key={m.id_materia} value={m.id_materia}>{m.cod_materia} {m.nombre_materia}</option>)}</select>
                <button type="submit" className="bg-cyan-700 text-white font-bold rounded cursor-pointer">+ Asignar Sección</button>
              </form>
              <div className="max-h-64 overflow-y-auto border rounded-lg">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 sticky top-0"><tr><th className="p-2 text-left">Docente</th><th className="p-2 text-left">Sección</th><th className="p-2 text-left">Materia</th><th className="p-2 text-right">Quitar</th></tr></thead>
                  <tbody className="divide-y">
                    {docSecciones.map((ds) => (
                      <tr key={ds.id_docente_seccion}>
                        <td className="p-2 font-semibold">{ds.docente_nombre}</td>
                        <td className="p-2 font-mono">{ds.codigo_seccion}</td>
                        <td className="p-2">{ds.cod_materia} {ds.nombre_materia}</td>
                        <td className="p-2 text-right"><button onClick={async () => { const d = await academicoPost('eliminar_docente_seccion', { id_docente_seccion: ds.id_docente_seccion }); notify(d.message); cargarTodo(carreraSel); }} className="text-red-600 font-bold cursor-pointer">Quitar</button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-3">
              <h2 className="font-extrabold text-base text-slate-900">Asignar Materias a Perfil Docente ({docCursos.length})</h2>
              <form onSubmit={async (e) => { e.preventDefault(); const d = await academicoPost('asignar_curso_docente', cursoForm); notify(d.message); cargarTodo(carreraSel); }} className="grid grid-cols-1 sm:grid-cols-3 gap-2 bg-slate-50 p-3 rounded-xl border">
                <select required value={cursoForm.id_usuario} onChange={(e) => setCursoForm({ ...cursoForm, id_usuario: e.target.value })} className="px-2 py-2 border rounded bg-white"><option value="">Docente...</option>{docentes.map((d) => <option key={d.id} value={d.id}>{d.nombre}</option>)}</select>
                <select required value={cursoForm.id_materia} onChange={(e) => setCursoForm({ ...cursoForm, id_materia: e.target.value })} className="px-2 py-2 border rounded bg-white"><option value="">Materia...</option>{materias.map((m) => <option key={m.id_materia} value={m.id_materia}>{m.cod_materia} {m.nombre_materia}</option>)}</select>
                <button type="submit" className="bg-slate-800 text-white font-bold rounded cursor-pointer">+ Asignar Curso</button>
              </form>
            </div>
          </div>
        )}

        {tab === 'horarios' && (
          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4 text-xs">
            <h2 className="font-extrabold text-base text-slate-900">Programación de Horarios de Carrera</h2>
            <form onSubmit={async (e) => { e.preventDefault(); const d = await academicoPost('agregar_horario', horForm); notify(d.message); cargarTodo(carreraSel); }} className="grid grid-cols-1 sm:grid-cols-6 gap-2 bg-slate-50 p-3 rounded-xl border">
              <select required value={horForm.id_docente_seccion} onChange={(e) => setHorForm({ ...horForm, id_docente_seccion: e.target.value })} className="sm:col-span-2 px-2 py-2 border rounded bg-white"><option value="">Asignación Docente-Sección...</option>{docSecciones.map((ds) => <option key={ds.id_docente_seccion} value={ds.id_docente_seccion}>{ds.codigo_seccion} | {ds.docente_nombre} | {ds.nombre_materia}</option>)}</select>
              <select value={horForm.dia} onChange={(e) => setHorForm({ ...horForm, dia: Number(e.target.value) })} className="px-2 py-2 border rounded bg-white">{DIAS_SEMANA.map((n, i) => <option key={i} value={i}>{n}</option>)}</select>
              <input type="time" value={horForm.hora_inicio} onChange={(e) => setHorForm({ ...horForm, hora_inicio: e.target.value })} className="px-2 py-2 border rounded bg-white" />
              <input type="time" value={horForm.hora_fin} onChange={(e) => setHorForm({ ...horForm, hora_fin: e.target.value })} className="px-2 py-2 border rounded bg-white" />
              <div className="flex gap-1"><input placeholder="Aula" value={horForm.aula} onChange={(e) => setHorForm({ ...horForm, aula: e.target.value })} className="w-full px-2 py-2 border rounded bg-white" /><button type="submit" className="px-3 bg-cyan-700 text-white font-bold rounded cursor-pointer">+</button></div>
            </form>
            <HorariosTable horarios={horarios} onDelete={async (id) => { const d = await academicoPost('eliminar_horario', { id_horario: id }); notify(d.message); cargarTodo(carreraSel); }} />
          </div>
        )}

        {tab === 'seguimiento' && (
          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-3 text-xs">
            <h2 className="font-extrabold text-base text-slate-900">Seguimiento de Carga de Notas — Carrera Seleccionada</h2>
            <table className="w-full text-xs border">
              <thead className="bg-slate-50"><tr><th className="p-2 text-left">Sección</th><th className="p-2 text-left">Materia</th><th className="p-2 text-left">Docente</th><th className="p-2 text-center">Notas / Alumnos</th></tr></thead>
              <tbody className="divide-y">
                {seguimiento.map((a) => (
                  <tr key={a.id_docente_seccion}>
                    <td className="p-2 font-mono font-bold">{a.codigo_seccion} ({a.nombre_periodo})</td>
                    <td className="p-2">{a.cod_materia} {a.nombre_materia}</td>
                    <td className="p-2">{a.nombre_docente}</td>
                    <td className="p-2 text-center font-bold">{a.estudiantes_con_notas} / {a.total_estudiantes}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'voceros' && (
          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-3 text-xs">
            <h2 className="font-extrabold text-base text-slate-900">Voceros Estudiantiles de la Carrera</h2>
            <table className="w-full text-xs border">
              <thead className="bg-slate-50"><tr><th className="p-2 text-left">Cédula</th><th className="p-2 text-left">Estudiante</th><th className="p-2 text-left">Secciones</th><th className="p-2 text-right">Acción</th></tr></thead>
              <tbody className="divide-y">
                {voceros.map((v) => (
                  <tr key={v.id}>
                    <td className="p-2 font-mono">{v.idusuario}</td>
                    <td className="p-2 font-semibold">{v.nombre}</td>
                    <td className="p-2">{v.secciones || '-'}</td>
                    <td className="p-2 text-right">
                      <button onClick={async () => { const d = await academicoPost('toggle_vocero', { user_id: v.id, value: Number(v.vocero) === 1 ? 0 : 1 }); notify(d.message); cargarTodo(carreraSel); }} className={`px-3 py-1 rounded font-bold cursor-pointer ${Number(v.vocero) === 1 ? 'bg-red-50 text-red-700 border border-red-200' : 'bg-cyan-700 text-white'}`}>
                        {Number(v.vocero) === 1 ? 'Quitar Vocero' : 'Asignar Vocero'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'mensajeria' && <MensajeriaPanel />}
      </main>
    </div>
  );
}
