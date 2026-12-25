'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import RoleNavbar from '@/components/RoleNavbar';
import MensajeriaPanel from '@/components/MensajeriaPanel';
import HorariosTable from '@/components/HorariosTable';
import { apiGet, apiPost, printDocumentHtml } from '@/components/admin/api';

export default function DocentePortalPage() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'secciones' | 'horario' | 'mensajeria'>('secciones');
  const [toast, setToast] = useState<{ msg: string; err: boolean } | null>(null);

  const [secciones, setSecciones] = useState<any[]>([]);
  const [horarios, setHorarios] = useState<any[]>([]);
  const [selectedDs, setSelectedDs] = useState<any | null>(null);
  const [alumnos, setAlumnos] = useState<any[]>([]);
  const [soporteFile, setSoporteFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);

  const notify = (msg: string, err = false) => {
    setToast({ msg, err });
    setTimeout(() => setToast(null), 5000);
  };

  useEffect(() => {
    fetch('/api/auth/me')
      .then((res) => res.json())
      .then(async (data) => {
        if (!data.ok || !data.user) {
          router.push('/');
          return;
        }
        if (!data.user.roles?.isDocente && !data.user.roles?.isAdmin) {
          router.push('/profile-selector');
          return;
        }
        setUser(data.user);
        const [secRes, horRes] = await Promise.all([
          apiGet('/api/notas?tipo=docente_secciones').catch(() => ({ secciones: [] })),
          apiGet(`/api/configuracion?tipo=horarios&id_docente=${data.user.id}`).catch(() => ({ datos: [] })),
        ]);
        setSecciones(secRes.secciones || []);
        setHorarios(horRes.datos || []);
      })
      .finally(() => setLoading(false));
  }, [router]);

  const abrirPlanilla = async (ds: any) => {
    setSelectedDs(ds);
    try {
      const d = await apiGet(`/api/notas?tipo=docente_estudiantes&id_seccion=${ds.id_seccion}&id_materia=${ds.id_materia}`);
      const rows = (d.estudiantes || []).map((st: any) => ({
        ...st,
        editT1: st.p_t1 ?? st.d_t1 ?? '',
        editT2: st.p_t2 ?? st.d_t2 ?? '',
        editT3: st.p_t3 ?? st.d_t3 ?? '',
      }));
      setAlumnos(rows);
    } catch (e: any) {
      notify(e.message, true);
    }
  };

  const descargarCsvPlanilla = () => {
    if (!selectedDs || alumnos.length === 0) return;
    const lines = ['CEDULA,NOMBRE,T1,T2,T3'];
    for (const a of alumnos) {
      const nombre = `"${String(a.nombre || '').replace(/"/g, '""')}"`;
      lines.push(`${a.cedula},${nombre},${a.editT1},${a.editT2},${a.editT3}`);
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `planilla_${selectedDs.codigo_seccion}_${selectedDs.cod_materia}.csv`;
    a.click();
  };

  const importarCsv = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const mapByCed = new Map<string, { t1: string; t2: string; t3: string }>();
    for (let i = 0; i < lines.length; i++) {
      const cols = lines[i].split(/[;,]/).map((c) => c.replace(/^"|"$/g, '').trim());
      const ced = cols[0]?.toUpperCase().replace(/[^VE0-9]/g, '');
      if (!ced || ced === 'CEDULA') continue;
      mapByCed.set(ced, { t1: cols[2] ?? '', t2: cols[3] ?? '', t3: cols[4] ?? '' });
    }
    let matched = 0;
    setAlumnos((prev) =>
      prev.map((a) => {
        const clean = String(a.cedula || '').toUpperCase().replace(/[^VE0-9]/g, '');
        const cleanNum = clean.replace(/^[VE]/, '');
        const hit = mapByCed.get(clean) || mapByCed.get(cleanNum);
        if (!hit) return a;
        matched++;
        return {
          ...a,
          editT1: hit.t1 !== '' ? hit.t1 : a.editT1,
          editT2: hit.t2 !== '' ? hit.t2 : a.editT2,
          editT3: hit.t3 !== '' ? hit.t3 : a.editT3,
        };
      })
    );
    notify(`CSV importado en vista previa: ${matched} estudiantes emparejados. Haz clic en "Guardar y Enviar Notas" para registrar.`);
    e.target.value = '';
  };

  const guardarNotas = async () => {
    if (!selectedDs) return;
    setSaving(true);
    try {
      const items = alumnos.map((a) => ({
        id_usuario: a.id_usuario,
        t1: a.editT1,
        t2: a.editT2,
        t3: a.editT3,
      }));
      const fd = new FormData();
      fd.append('action', 'guardar_notas_docente');
      fd.append('id_materia', String(selectedDs.id_materia));
      fd.append('id_periodo', String(selectedDs.id_periodo));
      fd.append('items', JSON.stringify(items));
      if (soporteFile) fd.append('soporte', soporteFile);

      const d = await apiPost('/api/notas', fd);
      notify(d.message);
      setSoporteFile(null);
      abrirPlanilla(selectedDs);
    } catch (e: any) {
      notify(e.message, true);
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="min-h-screen flex items-center justify-center bg-slate-50 text-sm">Cargando Portal Docente...</div>;
  if (!user) return null;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800">
      <RoleNavbar user={user} roleTitle="DOCENTE" roleBadgeColor="bg-emerald-100 text-emerald-900 border-emerald-200" />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
        <div className="flex flex-wrap justify-between items-center gap-3">
          <div>
            <h1 className="text-2xl font-extrabold text-slate-900">Portal del Docente</h1>
            <p className="text-xs text-slate-500">Prof. {user.nombre} • Gestión de secciones, carga trimestral, CSV, horario y mensajería.</p>
          </div>
          <div className="flex gap-2 text-xs">
            <button onClick={() => setTab('secciones')} className={`px-3.5 py-2 rounded-lg font-bold cursor-pointer ${tab === 'secciones' ? 'bg-emerald-600 text-white' : 'bg-white border border-slate-200'}`}>
              Mis Secciones y Notas ({secciones.length})
            </button>
            <button onClick={() => setTab('horario')} className={`px-3.5 py-2 rounded-lg font-bold cursor-pointer ${tab === 'horario' ? 'bg-emerald-600 text-white' : 'bg-white border border-slate-200'}`}>
              Mi Horario ({horarios.length})
            </button>
            <button onClick={() => setTab('mensajeria')} className={`px-3.5 py-2 rounded-lg font-bold cursor-pointer ${tab === 'mensajeria' ? 'bg-emerald-600 text-white' : 'bg-white border border-slate-200'}`}>
              Mensajería
            </button>
          </div>
        </div>

        {toast && (
          <div className={`p-3 rounded-xl border text-xs font-bold ${toast.err ? 'bg-red-50 border-red-200 text-red-800' : 'bg-emerald-50 border-emerald-200 text-emerald-800'}`}>
            {toast.msg}
          </div>
        )}

        {tab === 'secciones' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {/* Lista de secciones asignadas */}
            <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs space-y-2 max-h-[680px] overflow-y-auto">
              <h2 className="font-bold text-sm text-slate-900 pb-2 border-b">Secciones Asignadas</h2>
              {secciones.length === 0 ? (
                <p className="text-xs text-slate-500 py-4 text-center">No tienes secciones asignadas todavía.</p>
              ) : (
                secciones.map((ds) => (
                  <button
                    key={ds.id_docente_seccion}
                    onClick={() => abrirPlanilla(ds)}
                    className={`w-full text-left p-3 rounded-xl border transition cursor-pointer ${
                      selectedDs?.id_docente_seccion === ds.id_docente_seccion
                        ? 'bg-emerald-50 border-emerald-400'
                        : 'bg-slate-50/70 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <div className="flex justify-between items-center text-xs font-extrabold text-slate-900">
                      <span>Sec. {ds.codigo_seccion}</span>
                      <span className="px-2 py-0.5 bg-white border rounded-full text-[10px]">{ds.nombre_periodo}</span>
                    </div>
                    <div className="text-xs font-semibold text-emerald-900 mt-1">{ds.cod_materia} - {ds.nombre_materia}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">{ds.nombre_carrera} • {ds.total_estudiantes} inscritos</div>
                  </button>
                ))
              )}
            </div>

            {/* Planilla de notas */}
            <div className="lg:col-span-2 bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
              {!selectedDs ? (
                <div className="py-16 text-center text-xs text-slate-400">Selecciona una sección a la izquierda para cargar calificaciones o descargar su planilla CSV.</div>
              ) : (
                <>
                  <div className="flex flex-wrap justify-between items-start gap-3 border-b pb-3">
                    <div>
                      <h3 className="font-extrabold text-base text-slate-900">{selectedDs.cod_materia} - {selectedDs.nombre_materia}</h3>
                      <p className="text-xs text-slate-500">Sección {selectedDs.codigo_seccion} • Período {selectedDs.nombre_periodo} • {alumnos.length} alumnos</p>
                    </div>
                    <div className="flex flex-wrap gap-2 text-xs">
                      <button onClick={descargarCsvPlanilla} className="px-3 py-1.5 bg-slate-800 text-white font-bold rounded-lg cursor-pointer">
                        Descargar Planilla CSV
                      </button>
                      <label className="px-3 py-1.5 bg-blue-50 border border-blue-200 text-blue-800 font-bold rounded-lg cursor-pointer">
                        Importar Notas CSV
                        <input type="file" accept=".csv,text/csv" className="hidden" onChange={importarCsv} />
                      </label>
                      <button
                        onClick={() => printDocumentHtml(`Acta ${selectedDs.codigo_seccion}`, `<h2>ACTA DE EVALUACIÓN DOCENTE</h2><div class="box"><strong>Docente:</strong> ${user.nombre}<br><strong>Unidad Curricular:</strong> ${selectedDs.cod_materia} ${selectedDs.nombre_materia}<br><strong>Sección:</strong> ${selectedDs.codigo_seccion} (${selectedDs.nombre_periodo})</div><table><thead><tr><th>#</th><th>Cédula</th><th>Nombre</th><th>T1</th><th>T2</th><th>T3</th><th>Def.</th></tr></thead><tbody>${alumnos.map((a, i) => `<tr><td>${i + 1}</td><td>${a.cedula}</td><td>${a.nombre}</td><td>${a.editT1}</td><td>${a.editT2}</td><td>${a.editT3}</td><td>${a.nota_texto || a.nota_final || '-'}</td></tr>`).join('')}</tbody></table>`)}
                        className="px-3 py-1.5 bg-slate-100 border rounded-lg font-semibold cursor-pointer"
                      >
                        Imprimir
                      </button>
                    </div>
                  </div>

                  <div className="overflow-x-auto max-h-[420px] overflow-y-auto">
                    <table className="w-full text-xs border">
                      <thead className="bg-slate-50 sticky top-0">
                        <tr>
                          <th className="p-2 text-left">Cédula</th>
                          <th className="p-2 text-left">Estudiante</th>
                          <th className="p-2 text-center w-20">Trim 1</th>
                          <th className="p-2 text-center w-20">Trim 2</th>
                          <th className="p-2 text-center w-20">Trim 3</th>
                          <th className="p-2 text-center">Estado / Def.</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y">
                        {alumnos.map((a, idx) => (
                          <tr key={a.id_usuario}>
                            <td className="p-2 font-mono font-bold">{a.cedula}</td>
                            <td className="p-2 font-medium">{a.nombre}</td>
                            <td className="p-1.5"><input type="number" step="0.1" min={0} max={20} value={a.editT1} onChange={(e) => { const cp = [...alumnos]; cp[idx] = { ...a, editT1: e.target.value }; setAlumnos(cp); }} className="w-full px-2 py-1 border rounded text-center" /></td>
                            <td className="p-1.5"><input type="number" step="0.1" min={0} max={20} value={a.editT2} onChange={(e) => { const cp = [...alumnos]; cp[idx] = { ...a, editT2: e.target.value }; setAlumnos(cp); }} className="w-full px-2 py-1 border rounded text-center" /></td>
                            <td className="p-1.5"><input type="number" step="0.1" min={0} max={20} value={a.editT3} onChange={(e) => { const cp = [...alumnos]; cp[idx] = { ...a, editT3: e.target.value }; setAlumnos(cp); }} className="w-full px-2 py-1 border rounded text-center" /></td>
                            <td className="p-2 text-center text-[11px]">
                              {a.nota_final != null ? <strong className="text-blue-800">{a.nota_texto || a.nota_final}</strong> : a.estado_pendiente || 'Sin cargar'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="flex flex-wrap justify-between items-center gap-3 pt-2 border-t text-xs">
                    <div className="flex items-center gap-2">
                      <label className="font-bold text-slate-700">Soporte / Acta Digital (R2):</label>
                      <input type="file" accept="image/*,.pdf" onChange={(e) => setSoporteFile(e.target.files?.[0] || null)} className="text-xs" />
                    </div>
                    <button onClick={guardarNotas} disabled={saving} className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg cursor-pointer">
                      {saving ? 'Enviando...' : 'Guardar y Enviar Notas a Revisión'}
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        {tab === 'horario' && (
          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
            <div className="flex justify-between items-center">
              <h2 className="font-extrabold text-base text-slate-900">Mi Horario Semanal de Clases</h2>
              <button onClick={() => window.print()} className="px-3 py-1.5 bg-slate-800 text-white text-xs font-bold rounded-lg cursor-pointer">Imprimir Vista</button>
            </div>
            <HorariosTable horarios={horarios} emptyText="No posees bloques horarios asignados aún." />
          </div>
        )}

        {tab === 'mensajeria' && <MensajeriaPanel />}
      </main>
    </div>
  );
}
