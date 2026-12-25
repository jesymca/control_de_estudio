'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { apiGet, crudPost } from './api';

export default function PeriodosAsistenteTab({
  subMode,
  onNavigateTab,
  onNotify,
}: {
  subMode: 'periodos' | 'asistente_periodo';
  onNavigateTab: (tab: string) => void;
  onNotify: (msg: string, isErr?: boolean) => void;
}) {
  const [periodos, setPeriodos] = useState<any[]>([]);
  const [modal, setModal] = useState<any | null>(null);
  const [metricas, setMetricas] = useState<any | null>(null);

  const cargarPeriodos = async () => {
    try {
      const d = await apiGet('/api/configuracion?tipo=periodos');
      setPeriodos(d.datos || []);
    } catch (e: any) {
      onNotify(e.message, true);
    }
  };

  const cargarAsistente = async () => {
    try {
      const d = await apiGet('/api/configuracion?tipo=asistente');
      setMetricas(d.metricas || null);
    } catch (e: any) {
      onNotify(e.message, true);
    }
  };

  useEffect(() => {
    if (subMode === 'asistente_periodo') cargarAsistente();
    else cargarPeriodos();
  }, [subMode]);

  if (subMode === 'asistente_periodo') {
    const pasos = [
      {
        num: 1,
        titulo: 'Abrir o Activar el Período Académico',
        desc: `Período activo actual: ${metricas?.periodoActual || 'Ninguno'}. Configura fechas de inicio, fin y lapso.`,
        ok: Boolean(metricas?.periodoActual && metricas.periodoActual !== 'Ninguno activo'),
        btn: 'Ir a Períodos Académicos',
        onClick: () => onNavigateTab('periodos'),
      },
      {
        num: 2,
        titulo: 'Revisar Preinscripciones e Ingresos',
        desc: `Pendientes por aprobar: ${metricas?.preinscripcionesPend ?? 0}. Activos totales: ${metricas?.estudiantesActivos ?? 0}.`,
        ok: (metricas?.estudiantesActivos ?? 0) > 0,
        btn: 'Ir a Preinscripciones',
        onClick: () => onNavigateTab('preinscripciones'),
      },
      {
        num: 3,
        titulo: 'Aperturar Secciones y Aprobar Cupos',
        desc: `Secciones activas: ${metricas?.seccionesActivas ?? 0}. Multi-carrera registrados: ${metricas?.multiCarrera ?? 0}.`,
        ok: (metricas?.seccionesActivas ?? 0) > 0,
        btn: 'Ir a Secciones',
        onClick: () => onNavigateTab('secciones'),
      },
      {
        num: 4,
        titulo: 'Asignar Docentes y Horarios Semanales',
        desc: `Docentes asignados a secciones: ${metricas?.docentesAsignados ?? 0} • Bloques horarios: ${metricas?.horariosActivos ?? 0}.`,
        ok: (metricas?.docentesAsignados ?? 0) > 0,
        btn: 'Asignar Secciones / Horarios',
        onClick: () => onNavigateTab('asignar_secciones'),
      },
      {
        num: 5,
        titulo: 'Seguimiento de Carga y Aprobación de Notas',
        desc: `Notas definitivas totales: ${metricas?.notasDefinitivas ?? 0} • Notas pendientes por aprobar: ${metricas?.notasPendientes ?? 0}.`,
        ok: (metricas?.notasPendientes ?? 0) === 0,
        btn: 'Ir a Notas / Seguimiento',
        onClick: () => onNavigateTab('seguimiento_notas'),
      },
      {
        num: 6,
        titulo: 'Certificaciones PNF, Grados y Cierre / Depuración',
        desc: `Egresados registrados: ${metricas?.graduadosTotal ?? 0}. Cierre e inactivación de alumnos sin actividad reciente.`,
        ok: true,
        btn: null,
        links: [
          { href: '/pnf-certificaciones', label: 'Certificaciones PNF' },
          { href: '/acciones-rapidas', label: 'Acciones Rápidas / Depuración' },
          { href: '/carga-masiva', label: 'Carga Masiva CSV' },
        ],
      },
    ];

    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-5">
        <div className="flex justify-between items-center border-b border-slate-100 pb-3">
          <div>
            <h2 className="text-lg font-extrabold text-slate-900">Asistente Visual del Ciclo Académico (6 Pasos)</h2>
            <p className="text-xs text-slate-500">Flujo guiado en tiempo real para la apertura, ejecución y cierre de cada período académico UPTPC.</p>
          </div>
          <button onClick={cargarAsistente} className="px-3 py-1.5 bg-slate-100 rounded-lg text-xs font-semibold cursor-pointer">Refrescar Métricas</button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {pasos.map((p) => (
            <div key={p.num} className={`p-4 rounded-2xl border flex flex-col justify-between gap-3 ${p.ok ? 'bg-slate-50 border-slate-200' : 'bg-amber-50/70 border-amber-200'}`}>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="w-7 h-7 rounded-full bg-blue-900 text-white text-xs font-extrabold flex items-center justify-center">{p.num}</span>
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${p.ok ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-200 text-amber-900'}`}>
                    {p.ok ? 'Operativo' : 'Atención'}
                  </span>
                </div>
                <h3 className="font-bold text-slate-900 text-sm">{p.titulo}</h3>
                <p className="text-xs text-slate-600">{p.desc}</p>
              </div>
              {p.btn ? (
                <button onClick={p.onClick} className="w-full py-2 bg-white hover:bg-blue-50 border border-slate-300 text-blue-800 font-bold text-xs rounded-lg cursor-pointer">
                  {p.btn}
                </button>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {p.links?.map((lk) => (
                    <Link key={lk.href} href={lk.href} className="px-2.5 py-1.5 bg-cyan-50 text-cyan-800 border border-cyan-200 rounded-lg text-[11px] font-bold">
                      {lk.label}
                    </Link>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
      <div className="flex justify-between items-center">
        <h2 className="text-lg font-extrabold text-slate-900">Períodos Académicos (Lapsos)</h2>
        <button
          onClick={() => setModal({ nombre_periodo: '', codigo_lapso: '', fecha_inicio: new Date().toISOString().slice(0, 10), fecha_fin: new Date().toISOString().slice(0, 10), activo: 0 })}
          className="px-4 py-2 bg-blue-700 text-white text-xs font-bold rounded-lg cursor-pointer"
        >
          + Nuevo Período
        </button>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="bg-slate-50 text-slate-600">
            <tr>
              <th className="p-2.5 text-left">Nombre Período</th>
              <th className="p-2.5 text-left">Código Lapso</th>
              <th className="p-2.5 text-left">Inicio</th>
              <th className="p-2.5 text-left">Fin</th>
              <th className="p-2.5 text-center">Estado</th>
              <th className="p-2.5 text-right">CRUD</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {periodos.map((p) => (
              <tr key={p.id_periodo} className={Number(p.activo) === 1 ? 'bg-emerald-50/40' : ''}>
                <td className="p-2.5 font-bold text-slate-900">{p.nombre_periodo}</td>
                <td className="p-2.5 font-mono">{p.codigo_lapso || p.nombre_periodo}</td>
                <td className="p-2.5">{String(p.fecha_inicio || '').slice(0, 10)}</td>
                <td className="p-2.5">{String(p.fecha_fin || '').slice(0, 10)}</td>
                <td className="p-2.5 text-center">
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${Number(p.activo) === 1 ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-600'}`}>
                    {Number(p.activo) === 1 ? 'ACTIVO' : 'Histórico'}
                  </span>
                </td>
                <td className="p-2.5 text-right space-x-1">
                  {Number(p.activo) !== 1 && (
                    <button onClick={async () => { const d = await crudPost('periodo', 'update', { ...p, activo: 1 }); onNotify(d.message); cargarPeriodos(); }} className="px-2 py-1 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded font-bold cursor-pointer">Activar</button>
                  )}
                  <button onClick={() => setModal(p)} className="px-2 py-1 bg-blue-50 text-blue-700 border border-blue-200 rounded font-semibold cursor-pointer">Editar</button>
                  <button onClick={async () => { if (confirm('¿Eliminar período?')) { const d = await crudPost('periodo', 'delete', { id_periodo: p.id_periodo }); onNotify(d.message); cargarPeriodos(); } }} className="px-2 py-1 bg-red-50 text-red-700 border border-red-200 rounded font-semibold cursor-pointer">Eliminar</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {modal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const d = await crudPost('periodo', modal.id_periodo ? 'update' : 'create', modal);
              onNotify(d.message);
              setModal(null);
              cargarPeriodos();
            }}
            className="bg-white rounded-2xl max-w-md w-full p-5 space-y-3 text-xs"
          >
            <h4 className="font-extrabold text-sm">{modal.id_periodo ? 'Editar Período' : 'Nuevo Período'}</h4>
            <div className="grid grid-cols-2 gap-2">
              <div><label className="font-bold block mb-1">Nombre Período *</label><input required placeholder="Ej: 2026-2" value={modal.nombre_periodo} onChange={(e) => setModal({ ...modal, nombre_periodo: e.target.value })} className="w-full px-3 py-2 border rounded-lg" /></div>
              <div><label className="font-bold block mb-1">Código Lapso</label><input placeholder="Ej: 2026-2" value={modal.codigo_lapso || ''} onChange={(e) => setModal({ ...modal, codigo_lapso: e.target.value })} className="w-full px-3 py-2 border rounded-lg" /></div>
              <div><label className="font-bold block mb-1">Fecha Inicio *</label><input required type="date" value={String(modal.fecha_inicio || '').slice(0, 10)} onChange={(e) => setModal({ ...modal, fecha_inicio: e.target.value })} className="w-full px-3 py-2 border rounded-lg" /></div>
              <div><label className="font-bold block mb-1">Fecha Fin *</label><input required type="date" value={String(modal.fecha_fin || '').slice(0, 10)} onChange={(e) => setModal({ ...modal, fecha_fin: e.target.value })} className="w-full px-3 py-2 border rounded-lg" /></div>
              <div className="col-span-2 flex items-center gap-2 pt-1">
                <input type="checkbox" id="chk-act" checked={Boolean(modal.activo)} onChange={(e) => setModal({ ...modal, activo: e.target.checked ? 1 : 0 })} />
                <label htmlFor="chk-act" className="font-bold">Establecer como Período Activo Global</label>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setModal(null)} className="px-3 py-1.5 border rounded-lg cursor-pointer">Cancelar</button>
              <button type="submit" className="px-4 py-1.5 bg-blue-700 text-white font-bold rounded-lg cursor-pointer">Guardar</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
