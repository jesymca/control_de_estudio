'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import RoleNavbar from '@/components/RoleNavbar';
import MensajeriaPanel from '@/components/MensajeriaPanel';
import HorariosTable from '@/components/HorariosTable';
import { academicoPost, apiGet, apiPost, printDocumentHtml } from '@/components/admin/api';

export default function EstudiantePortalPage() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'resumen' | 'horario' | 'pagos' | 'solicitudes' | 'vocero' | 'mensajeria'>('resumen');
  const [toast, setToast] = useState<{ msg: string; err: boolean } | null>(null);

  const [historial, setHistorial] = useState<any>({ estudiante: null, notas: [], pensum: [] });
  const [horarioData, setHorarioData] = useState<any>({ secciones: [], horarios: [] });
  const [pagosData, setPagosData] = useState<any>({ pagos: [], bancos: [], metodos: [], tiposPago: [] });
  const [solData, setSolData] = useState<any>({ solicitudes: [], prosecuciones: [] });
  const [carreras, setCarreras] = useState<any[]>([]);

  const [pagoForm, setPagoForm] = useState({ tipo_pago: '', otro_concepto: '', monto: '', metodo_pago: 'Transferencia', banco_origen: '', banco_destino_id: '', referencia: '', fecha_transaccion: new Date().toISOString().slice(0, 10), observaciones: '' });
  const [comprobante, setComprobante] = useState<File | null>(null);

  const [evalForm, setEvalForm] = useState({ tipo_solicitud: 'PER', id_materias: [] as number[], motivo: '' });
  const [prosForm, setProsForm] = useState({ carrera_destino: '', titulo_obtenido: 'TSU', titulo_solicitado: 'Ingeniería / Licenciatura', observaciones: '' });

  const [voceroData, setVoceroData] = useState<any | null>(null);
  const [voceroCompNotas, setVoceroCompNotas] = useState<{ alumno: any; notas: any[] } | null>(null);

  const notify = (msg: string, err = false) => {
    setToast({ msg, err });
    setTimeout(() => setToast(null), 5000);
  };

  const cargarTodo = async (u: any) => {
    const [hRes, horRes, pRes, sRes, cRes] = await Promise.all([
      apiGet('/api/notas?tipo=estudiante_historial').catch(() => ({ estudiante: null, notas: [], pensum: [] })),
      apiGet('/api/configuracion?tipo=mi_horario_estudiante').catch(() => ({ secciones: [], horarios: [] })),
      apiGet('/api/pagos?mios=1').catch(() => ({ pagos: [], bancos: [], metodos: [], tiposPago: [] })),
      apiGet('/api/configuracion?tipo=solicitudes_estudiante').catch(() => ({ solicitudes: [], prosecuciones: [] })),
      apiGet('/api/carreras').catch(() => ({ carreras: [] })),
    ]);
    setHistorial(hRes);
    setHorarioData(horRes);
    setPagosData(pRes);
    setSolData(sRes);
    setCarreras(cRes.carreras || []);
    if (u?.vocero === 1) {
      apiGet('/api/notas?tipo=vocero_estudiantes').then(setVoceroData).catch(() => {});
    }
  };

  useEffect(() => {
    fetch('/api/auth/me')
      .then((r) => r.json())
      .then(async (data) => {
        if (!data.ok || !data.user) { router.push('/'); return; }
        if (!data.user.roles?.isEstudiante && !data.user.roles?.isAdmin) { router.push('/profile-selector'); return; }
        setUser(data.user);
        await cargarTodo(data.user);
      })
      .finally(() => setLoading(false));
  }, [router]);

  const notas = historial.notas || [];
  const aprobadas = notas.filter((n: any) => Number(n.nota_final || 0) >= Number(n.nota_minima_aprobatoria || 12));
  const ucAprobadas = aprobadas.reduce((acc: number, n: any) => acc + Number(n.creditos || 0), 0);
  const promedio = aprobadas.length > 0 ? (aprobadas.reduce((acc: number, n: any) => acc + Number(n.nota_final || 0), 0) / aprobadas.length).toFixed(2) : '0.00';

  const declararPago = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const fd = new FormData();
      fd.append('action', 'declarar');
      Object.entries(pagoForm).forEach(([k, v]) => fd.append(k, String(v)));
      if (comprobante) fd.append('comprobante', comprobante);
      const d = await apiPost('/api/pagos', fd);
      notify(d.message);
      setComprobante(null);
      setPagoForm({ ...pagoForm, referencia: '', monto: '', observaciones: '' });
      const pRes = await apiGet('/api/pagos?mios=1');
      setPagosData(pRes);
    } catch (e: any) {
      notify(e.message, true);
    }
  };

  const imprimirConstanciaEstudio = (tipo: string) => {
    const tit = tipo === 'inscripcion' ? 'CONSTANCIA DE INSCRIPCIÓN' : 'CONSTANCIA DE ESTUDIOS';
    printDocumentHtml(
      tit,
      `<h2 style="text-align:center;">${tit}</h2><div class="box" style="font-size:14px;line-height:1.8;">Se hace constar que el(la) estudiante <strong>${user.nombre}</strong>, cédula <strong>${historial.estudiante?.idusuario || user.username}</strong>, cursa estudios regulares en la carrera <strong>${historial.estudiante?.nombre_carrera || 'PNF UPTPC'}</strong>.<br><br>Documento emitido digitalmente desde la plataforma Control de Estudios UPTPC el ${new Date().toLocaleDateString('es-VE')}.</div>`
    );
  };

  if (loading) return <div className="min-h-screen flex items-center justify-center bg-slate-50 text-sm">Cargando Portal Estudiantil...</div>;
  if (!user) return null;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800">
      <RoleNavbar user={user} roleTitle="ESTUDIANTE" roleBadgeColor="bg-amber-100 text-amber-900 border-amber-200" />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
        <div className="flex flex-wrap justify-between items-center gap-3">
          <div>
            <h1 className="text-2xl font-extrabold text-slate-900">Portal Estudiantil</h1>
            <p className="text-xs text-slate-500">{user.nombre} • {historial.estudiante?.nombre_carrera || 'UPTPC'}</p>
          </div>
          <div className="flex flex-wrap gap-1.5 text-xs">
            {[
              { k: 'resumen', l: 'Notas y Pensum' },
              { k: 'horario', l: 'Mi Horario y Secciones' },
              { k: 'pagos', l: 'Declarar Pago / Aranceles' },
              { k: 'solicitudes', l: 'Constancias y Solicitudes' },
              ...(user.vocero === 1 ? [{ k: 'vocero', l: 'Panel de Vocero' }] : []),
              { k: 'mensajeria', l: 'Mensajería' },
            ].map((t) => (
              <button key={t.k} onClick={() => setTab(t.k as any)} className={`px-3 py-2 rounded-lg font-bold cursor-pointer ${tab === t.k ? 'bg-amber-600 text-white' : 'bg-white border border-slate-200 text-slate-700'}`}>
                {t.l}
              </button>
            ))}
          </div>
        </div>

        {toast && (
          <div className={`p-3 rounded-xl border text-xs font-bold ${toast.err ? 'bg-red-50 border-red-200 text-red-800' : 'bg-emerald-50 border-emerald-200 text-emerald-800'}`}>
            {toast.msg}
          </div>
        )}

        {tab === 'resumen' && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
                <div className="text-xs font-bold text-slate-500 uppercase">Promedio Aprobatorio</div>
                <div className="text-3xl font-extrabold text-amber-700 mt-1">{promedio} <span className="text-sm font-normal text-slate-400">/ 20</span></div>
              </div>
              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
                <div className="text-xs font-bold text-slate-500 uppercase">Unidades de Crédito Aprobadas</div>
                <div className="text-3xl font-extrabold text-slate-900 mt-1">{ucAprobadas} UC</div>
              </div>
              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
                <div className="text-xs font-bold text-slate-500 uppercase">Unidades Curriculares Cursadas</div>
                <div className="text-3xl font-extrabold text-slate-900 mt-1">{notas.length} <span className="text-sm font-normal text-emerald-700">({aprobadas.length} aprob.)</span></div>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-3 text-xs">
              <div className="flex justify-between items-center">
                <h2 className="font-extrabold text-base text-slate-900">Récord Académico de Calificaciones</h2>
                <button
                  onClick={() => printDocumentHtml('Récord Académico', `<h2>RÉCORD ACADÉMICO ESTUDIANTIL</h2><div class="box"><strong>Estudiante:</strong> ${user.nombre}<br><strong>Cédula:</strong> ${historial.estudiante?.idusuario || user.username}<br><strong>Carrera:</strong> ${historial.estudiante?.nombre_carrera || ''}</div><table><thead><tr><th>Período</th><th>Código</th><th>Unidad Curricular</th><th>UC</th><th>Nota</th></tr></thead><tbody>${notas.map((n: any) => `<tr><td>${n.nombre_periodo || ''}</td><td>${n.cod_materia || ''}</td><td>${n.nombre_materia || ''}</td><td>${n.creditos || 0}</td><td><strong>${n.nota_texto || n.nota_final || '-'}</strong></td></tr>`).join('')}</tbody></table>`)}
                  className="px-3.5 py-1.5 bg-slate-800 text-white font-bold rounded-lg cursor-pointer"
                >
                  Imprimir Récord Académico
                </button>
              </div>
              <div className="overflow-x-auto max-h-[420px] overflow-y-auto">
                <table className="w-full text-xs border">
                  <thead className="bg-slate-50 sticky top-0"><tr><th className="p-2 text-left">Período</th><th className="p-2 text-left">Código</th><th className="p-2 text-left">Asignatura</th><th className="p-2 text-center">Trayecto / UC</th><th className="p-2 text-center">Definitiva</th></tr></thead>
                  <tbody className="divide-y">
                    {notas.map((n: any) => (
                      <tr key={n.id}>
                        <td className="p-2">{n.nombre_periodo}</td>
                        <td className="p-2 font-mono font-bold">{n.cod_materia}</td>
                        <td className="p-2 font-semibold">{n.nombre_materia}</td>
                        <td className="p-2 text-center">T{n.trayecto ?? '-'} • {n.creditos ?? 0} UC</td>
                        <td className="p-2 text-center font-extrabold text-blue-900">{n.nota_texto || n.nota_final || '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {(historial.pensum || []).length > 0 && (
              <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-2 text-xs">
                <h2 className="font-extrabold text-base text-slate-900">Malla Curricular de Mi Carrera ({historial.pensum.length} UC registradas)</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-72 overflow-y-auto">
                  {historial.pensum.map((m: any, i: number) => (
                    <div key={i} className="p-2.5 bg-slate-50 border rounded-lg">
                      <div className="font-mono font-bold text-blue-900">{m.cod_materia} • T{m.trayecto} ({m.creditos} UC)</div>
                      <div className="font-semibold text-slate-800">{m.nombre_materia}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {tab === 'horario' && (
          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
            <div className="flex flex-wrap gap-2">
              {(horarioData.secciones || []).map((s: any) => (
                <div key={s.id_seccion} className="px-3 py-2 bg-amber-50 border border-amber-200 rounded-xl text-xs">
                  <strong>Sección {s.codigo_seccion}</strong> • {s.nombre_periodo} • {s.nombre_carrera}
                </div>
              ))}
            </div>
            <HorariosTable horarios={horarioData.horarios || []} emptyText="No posees horarios cargados en tus secciones activas." />
          </div>
        )}

        {tab === 'pagos' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 text-xs">
            <form onSubmit={declararPago} className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-3">
              <h2 className="font-extrabold text-base text-slate-900">Declarar Nuevo Pago o Arancel (R2)</h2>
              <div>
                <label className="font-bold block mb-1">Concepto / Arancel *</label>
                <input list="est-tipos-pago" required value={pagoForm.tipo_pago} onChange={(e) => setPagoForm({ ...pagoForm, tipo_pago: e.target.value })} className="w-full px-3 py-2 border rounded-lg" placeholder="Ej: Constancia de Estudios / Grado" />
                <datalist id="est-tipos-pago">
                  {(pagosData.tiposPago || []).map((tp: any) => <option key={tp.id} value={tp.tipopago} />)}
                </datalist>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div><label className="font-bold block mb-1">Monto Pagado *</label><input required type="number" step="0.01" value={pagoForm.monto} onChange={(e) => setPagoForm({ ...pagoForm, monto: e.target.value })} className="w-full px-3 py-2 border rounded-lg" /></div>
                <div><label className="font-bold block mb-1">Referencia *</label><input required value={pagoForm.referencia} onChange={(e) => setPagoForm({ ...pagoForm, referencia: e.target.value })} className="w-full px-3 py-2 border rounded-lg" /></div>
                <div>
                  <label className="font-bold block mb-1">Método</label>
                  <select value={pagoForm.metodo_pago} onChange={(e) => setPagoForm({ ...pagoForm, metodo_pago: e.target.value })} className="w-full px-3 py-2 border rounded-lg bg-white">
                    <option value="Transferencia">Transferencia</option><option value="Pago Móvil">Pago Móvil</option><option value="Efectivo">Efectivo</option>
                  </select>
                </div>
                <div><label className="font-bold block mb-1">Fecha Transacción</label><input type="date" value={pagoForm.fecha_transaccion} onChange={(e) => setPagoForm({ ...pagoForm, fecha_transaccion: e.target.value })} className="w-full px-3 py-2 border rounded-lg" /></div>
                <div>
                  <label className="font-bold block mb-1">Banco Destino</label>
                  <select value={pagoForm.banco_destino_id} onChange={(e) => setPagoForm({ ...pagoForm, banco_destino_id: e.target.value })} className="w-full px-3 py-2 border rounded-lg bg-white">
                    <option value="">Seleccionar...</option>
                    {(pagosData.bancos || []).map((b: any) => <option key={b.id} value={b.id}>{b.nombre_banco}</option>)}
                  </select>
                </div>
                <div><label className="font-bold block mb-1">Comprobante (Imagen/PDF)</label><input type="file" accept="image/*,.pdf" onChange={(e) => setComprobante(e.target.files?.[0] || null)} className="w-full text-xs" /></div>
              </div>
              <button type="submit" className="w-full py-2.5 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-lg cursor-pointer">Enviar Comprobante de Pago</button>
            </form>

            <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-3">
              <h2 className="font-extrabold text-base text-slate-900">Mis Pagos Declarados ({(pagosData.pagos || []).length})</h2>
              <div className="divide-y max-h-[380px] overflow-y-auto">
                {(pagosData.pagos || []).map((p: any) => (
                  <div key={p.id} className="py-2.5 flex justify-between items-center">
                    <div>
                      <div className="font-bold text-slate-900">{p.tipo_pago} — Bs {Number(p.monto || 0).toFixed(2)}</div>
                      <div className="text-[11px] text-slate-500">Ref: {p.referencia} • {String(p.fecha_transaccion || p.fecha_pago || '').slice(0, 10)}</div>
                      {p.motivo_rechazo && <div className="text-[11px] text-red-600">Motivo: {p.motivo_rechazo}</div>}
                    </div>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${p.status_pago === 'aprobado' ? 'bg-emerald-100 text-emerald-800' : p.status_pago === 'rechazado' ? 'bg-red-100 text-red-800' : 'bg-amber-100 text-amber-800'}`}>
                      {p.status_pago}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {tab === 'solicitudes' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 text-xs">
            <div className="space-y-4">
              <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-3">
                <h2 className="font-extrabold text-base text-slate-900">Constancias Digitales</h2>
                <div className="flex flex-wrap gap-2">
                  <button onClick={() => imprimirConstanciaEstudio('estudio')} className="px-3.5 py-2 bg-blue-700 text-white font-bold rounded-lg cursor-pointer">Imprimir Constancia de Estudio</button>
                  <button onClick={() => imprimirConstanciaEstudio('inscripcion')} className="px-3.5 py-2 bg-slate-800 text-white font-bold rounded-lg cursor-pointer">Imprimir Constancia Inscripción</button>
                </div>
              </div>

              <form onSubmit={async (e) => { e.preventDefault(); const d = await academicoPost('solicitar_evaluacion', evalForm); notify(d.message); setEvalForm({ tipo_solicitud: 'PER', id_materias: [], motivo: '' }); cargarTodo(user); }} className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-3">
                <h2 className="font-extrabold text-base text-slate-900">Solicitar Evaluación Especial (PER / INT / SUF / EXT)</h2>
                <select value={evalForm.tipo_solicitud} onChange={(e) => setEvalForm({ ...evalForm, tipo_solicitud: e.target.value })} className="w-full px-3 py-2 border rounded-lg bg-white">
                  <option value="PER">PER - Reparación / Recuperación</option>
                  <option value="INT">INT - Intensivo</option>
                  <option value="SUF">SUF - Prueba de Suficiencia</option>
                  <option value="EXT">EXT - Extraordinario</option>
                </select>
                <div className="max-h-36 overflow-y-auto border rounded-lg p-2 space-y-1">
                  {(historial.pensum || []).map((m: any) => (
                    <label key={m.id_materia} className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={evalForm.id_materias.includes(Number(m.id_materia))}
                        onChange={(e) => {
                          const id = Number(m.id_materia);
                          setEvalForm({
                            ...evalForm,
                            id_materias: e.target.checked ? [...evalForm.id_materias, id] : evalForm.id_materias.filter((x) => x !== id),
                          });
                        }}
                      />
                      <span>{m.cod_materia} - {m.nombre_materia}</span>
                    </label>
                  ))}
                </div>
                <textarea required placeholder="Motivo o justificación académica..." value={evalForm.motivo} onChange={(e) => setEvalForm({ ...evalForm, motivo: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
                <button type="submit" className="w-full py-2 bg-amber-600 text-white font-bold rounded-lg cursor-pointer">Enviar Solicitud de Evaluación</button>
              </form>

              <form onSubmit={async (e) => { e.preventDefault(); const d = await academicoPost('solicitar_prosecucion', prosForm); notify(d.message); cargarTodo(user); }} className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-3">
                <h2 className="font-extrabold text-base text-slate-900">Solicitar Prosecución Académica (TSU → Ingeniería)</h2>
                <select required value={prosForm.carrera_destino} onChange={(e) => setProsForm({ ...prosForm, carrera_destino: e.target.value })} className="w-full px-3 py-2 border rounded-lg bg-white">
                  <option value="">Carrera destino...</option>
                  {carreras.map((c: any) => <option key={c.id ?? c.id_carrera} value={c.id ?? c.id_carrera}>{c.nombre ?? c.nombre_carrera}</option>)}
                </select>
                <input placeholder="Observaciones adicionales..." value={prosForm.observaciones} onChange={(e) => setProsForm({ ...prosForm, observaciones: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
                <button type="submit" className="w-full py-2 bg-emerald-600 text-white font-bold rounded-lg cursor-pointer">Solicitar Prosecución</button>
              </form>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-3">
              <h2 className="font-extrabold text-base text-slate-900">Seguimiento de Mis Solicitudes</h2>
              <div className="divide-y">
                {(solData.solicitudes || []).map((s: any) => (
                  <div key={s.id} className="py-2.5 flex justify-between items-center">
                    <div>
                      <div className="font-bold">{s.tipo_solicitud} ({s.nombre_periodo})</div>
                      <div className="text-[11px] text-slate-500">{s.motivo}</div>
                    </div>
                    <span className="px-2 py-0.5 bg-slate-100 rounded-full font-bold uppercase">{s.status}</span>
                  </div>
                ))}
                {(solData.prosecuciones || []).map((p: any) => (
                  <div key={`p-${p.id}`} className="py-2.5 flex justify-between items-center">
                    <div>
                      <div className="font-bold">Prosecución → {p.carrera_destino_nombre}</div>
                      <div className="text-[11px] text-slate-500">{p.titulo_solicitado}</div>
                    </div>
                    <span className="px-2 py-0.5 bg-blue-100 text-blue-900 rounded-full font-bold uppercase">{p.estatus}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {tab === 'vocero' && voceroData && (
          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4 text-xs">
            <h2 className="font-extrabold text-base text-slate-900">Panel de Vocero — Sección {voceroData.seccion?.codigo_seccion} ({voceroData.seccion?.nombre_carrera})</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <table className="w-full text-xs border">
                <thead className="bg-slate-50"><tr><th className="p-2 text-left">Cédula</th><th className="p-2 text-left">Compañero</th><th className="p-2 text-right">Consultar</th></tr></thead>
                <tbody className="divide-y">
                  {(voceroData.companeros || []).map((c: any) => (
                    <tr key={c.id}>
                      <td className="p-2 font-mono">{c.cedula}</td>
                      <td className="p-2 font-semibold">{c.nombre}</td>
                      <td className="p-2 text-right"><button onClick={async () => { const d = await apiGet(`/api/notas?tipo=vocero_notas&estudiante_id=${c.id}`); setVoceroCompNotas({ alumno: c, notas: d.notas || [] }); }} className="px-2.5 py-1 bg-blue-600 text-white rounded font-bold cursor-pointer">Ver Notas</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="border rounded-xl p-4 bg-slate-50">
                {!voceroCompNotas ? (
                  <p className="text-slate-400 text-center py-8">Selecciona un compañero de tu sección para consultar su rendimiento académico.</p>
                ) : (
                  <div className="space-y-2">
                    <h4 className="font-bold text-sm">{voceroCompNotas.alumno.nombre} ({voceroCompNotas.alumno.cedula})</h4>
                    {voceroCompNotas.notas.map((n: any, i: number) => (
                      <div key={i} className="p-2 bg-white border rounded flex justify-between">
                        <span>{n.nombre_materia} ({n.nombre_periodo})</span>
                        <strong>{n.nota_texto || n.nota_final || '-'}</strong>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {tab === 'mensajeria' && <MensajeriaPanel />}
      </main>
    </div>
  );
}
