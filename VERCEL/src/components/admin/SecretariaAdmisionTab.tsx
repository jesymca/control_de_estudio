'use client';

import { useEffect, useState } from 'react';
import { academicoPost, apiGet } from './api';

export default function SecretariaAdmisionTab({
  subMode,
  carreras,
  onNotify,
}: {
  subMode: 'preinscripciones' | 'secretaria' | 'solicitudes_evaluaciones' | 'asignacion_voceros' | 'prosecuciones';
  carreras: any[];
  onNotify: (msg: string, isErr?: boolean) => void;
}) {
  const [preStatus, setPreStatus] = useState('Pendiente');
  const [preQ, setPreQ] = useState('');
  const [preList, setPreList] = useState<any[]>([]);

  const [secPeriodos, setSecPeriodos] = useState<any[]>([]);
  const [secIdPeriodo, setSecIdPeriodo] = useState('');
  const [mostrarPre, setMostrarPre] = useState(true);
  const [trimestres, setTrimestres] = useState<any[]>([
    { trimestre_num: 1, fecha_inicio: '', fecha_fin: '' },
    { trimestre_num: 2, fecha_inicio: '', fecha_fin: '' },
    { trimestre_num: 3, fecha_inicio: '', fecha_fin: '' },
  ]);
  const [cupos, setCupos] = useState<any[]>([]);

  const [solicitudes, setSolicitudes] = useState<any[]>([]);
  const [voceros, setVoceros] = useState<any[]>([]);
  const [vocQ, setVocQ] = useState('');
  const [vocSolo, setVocSolo] = useState(false);
  const [prosecuciones, setProsecuciones] = useState<any[]>([]);

  const cargar = async () => {
    try {
      if (subMode === 'preinscripciones') {
        const d = await apiGet(`/api/configuracion?tipo=preinscripciones&status=${encodeURIComponent(preStatus)}&q=${encodeURIComponent(preQ)}`);
        setPreList(d.datos || []);
      } else if (subMode === 'secretaria') {
        const d = await apiGet(`/api/configuracion?tipo=secretaria${secIdPeriodo ? `&id_periodo=${secIdPeriodo}` : ''}`);
        setSecPeriodos(d.periodos || []);
        if (!secIdPeriodo && d.periodos?.[0]) setSecIdPeriodo(String(d.periodos[0].id_periodo));
        const preCfg = (d.config || []).find((c: any) => c.clave === 'mostrar_preinscripcion');
        setMostrarPre(preCfg ? String(preCfg.valor) !== '0' : true);
        const triMap = [1, 2, 3].map((n) => {
          const ex = (d.cargaTrimestres || []).find((t: any) => Number(t.trimestre_num) === n);
          return { trimestre_num: n, fecha_inicio: ex?.fecha_inicio || '', fecha_fin: ex?.fecha_fin || '' };
        });
        setTrimestres(triMap);
        setCupos(d.cupos || []);
      } else if (subMode === 'solicitudes_evaluaciones') {
        const d = await apiGet('/api/configuracion?tipo=solicitudes');
        setSolicitudes(d.datos || []);
      } else if (subMode === 'asignacion_voceros') {
        const d = await apiGet(`/api/configuracion?tipo=voceros&q=${encodeURIComponent(vocQ)}&solo_voceros=${vocSolo ? '1' : '0'}`);
        setVoceros(d.datos || []);
      } else if (subMode === 'prosecuciones') {
        const d = await apiGet('/api/configuracion?tipo=prosecuciones');
        setProsecuciones(d.datos || []);
      }
    } catch (e: any) {
      onNotify(e.message, true);
    }
  };

  useEffect(() => { cargar(); }, [subMode, preStatus, vocSolo]);

  if (subMode === 'preinscripciones') {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4 text-xs">
        <div className="flex flex-wrap justify-between items-center gap-2">
          <h2 className="text-lg font-extrabold text-slate-900">Bandeja de Preinscripciones Nuevo Ingreso</h2>
          <div className="flex gap-2">
            <select value={preStatus} onChange={(e) => setPreStatus(e.target.value)} className="px-3 py-2 border rounded-lg bg-white">
              <option value="Pendiente">Pendientes</option>
              <option value="Aprobado">Aprobados</option>
              <option value="Rechazado">Rechazados</option>
              <option value="todas">Todas</option>
            </select>
            <input placeholder="Cédula o nombre..." value={preQ} onChange={(e) => setPreQ(e.target.value)} className="px-3 py-2 border rounded-lg" />
            <button onClick={cargar} className="px-4 py-2 bg-slate-800 text-white font-bold rounded-lg cursor-pointer">Buscar</button>
          </div>
        </div>
        <table className="w-full text-xs border">
          <thead className="bg-slate-50"><tr><th className="p-2 text-left">Cédula</th><th className="p-2 text-left">Aspirante</th><th className="p-2 text-left">Carrera</th><th className="p-2 text-left">Turno / Sede</th><th className="p-2 text-center">Estado</th><th className="p-2 text-right">Decisión</th></tr></thead>
          <tbody className="divide-y">
            {preList.map((p) => (
              <tr key={p.id}>
                <td className="p-2 font-mono font-bold">{p.idusuario}</td>
                <td className="p-2 font-semibold">{p.nombre}<div className="text-[11px] text-slate-500">{p.email} • {p.cel}</div></td>
                <td className="p-2">{p.nombre_carrera}</td>
                <td className="p-2">{p.turno} • {p.sede}</td>
                <td className="p-2 text-center font-bold">{p.status}</td>
                <td className="p-2 text-right space-x-1">
                  {p.status !== 'Aprobado' && (
                    <button onClick={async () => { const d = await academicoPost('aprobar_preinscripcion', { id: p.id }); onNotify(d.message); cargar(); }} className="px-2.5 py-1 bg-emerald-600 text-white rounded font-bold cursor-pointer">Aprobar</button>
                  )}
                  {p.status === 'Pendiente' && (
                    <button onClick={async () => { const motivo = prompt('Motivo rechazo:') || 'Documentación incompleta'; const d = await academicoPost('rechazar_preinscripcion', { id: p.id, motivo }); onNotify(d.message); cargar(); }} className="px-2.5 py-1 bg-red-600 text-white rounded font-bold cursor-pointer">Rechazar</button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  if (subMode === 'secretaria') {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-5 text-xs">
        <div className="flex flex-wrap justify-between items-center gap-2 border-b pb-3">
          <div>
            <h2 className="text-lg font-extrabold text-slate-900">Configuración de Secretaría</h2>
            <p className="text-slate-500">Visibilidad pública de preinscripción, ventanas de carga de notas trimestrales y planificación de cupos.</p>
          </div>
          <select value={secIdPeriodo} onChange={(e) => { setSecIdPeriodo(e.target.value); }} className="px-3 py-2 border rounded-lg bg-white font-bold">
            {secPeriodos.map((p) => <option key={p.id_periodo} value={p.id_periodo}>{p.nombre_periodo}</option>)}
          </select>
        </div>

        <div className="p-4 bg-slate-50 rounded-xl border flex items-center justify-between">
          <div>
            <div className="font-bold text-slate-900 text-sm">Mostrar Botón de Preinscripción Nuevo Ingreso en Login</div>
            <div className="text-slate-500">Controla la clave `mostrar_preinscripcion` en Turso.</div>
          </div>
          <label className="flex items-center gap-2 font-bold cursor-pointer">
            <input type="checkbox" checked={mostrarPre} onChange={(e) => setMostrarPre(e.target.checked)} className="w-4 h-4" />
            <span>{mostrarPre ? 'Habilitado' : 'Oculto'}</span>
          </label>
        </div>

        <div className="space-y-2">
          <h3 className="font-bold text-slate-900 text-sm">Ventanas de Carga de Notas por Trimestre</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {trimestres.map((t, idx) => (
              <div key={t.trimestre_num} className="p-3 border rounded-xl bg-blue-50/40 space-y-2">
                <div className="font-extrabold text-blue-950">Trimestre {t.trimestre_num}</div>
                <div><label className="block mb-0.5">Fecha Inicio</label><input type="date" value={t.fecha_inicio} onChange={(e) => { const cp = [...trimestres]; cp[idx] = { ...t, fecha_inicio: e.target.value }; setTrimestres(cp); }} className="w-full px-2 py-1.5 border rounded bg-white" /></div>
                <div><label className="block mb-0.5">Fecha Límite</label><input type="date" value={t.fecha_fin} onChange={(e) => { const cp = [...trimestres]; cp[idx] = { ...t, fecha_fin: e.target.value }; setTrimestres(cp); }} className="w-full px-2 py-1.5 border rounded bg-white" /></div>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex justify-between items-center">
            <h3 className="font-bold text-slate-900 text-sm">Cupos por Carrera y Turno ({cupos.length})</h3>
            <button
              type="button"
              onClick={() => setCupos([...cupos, { carrera_id: carreras[0]?.id_carrera || 1, turno: 'Diurno', cupos_totales: 40, numero_secciones: 1 }])}
              className="px-3 py-1 bg-slate-800 text-white rounded font-bold cursor-pointer"
            >
              + Agregar Fila Cupo
            </button>
          </div>
          <div className="space-y-2">
            {cupos.map((c, idx) => (
              <div key={idx} className="grid grid-cols-4 gap-2 items-center bg-slate-50 p-2 rounded border">
                <select value={c.carrera_id} onChange={(e) => { const cp = [...cupos]; cp[idx] = { ...c, carrera_id: Number(e.target.value) }; setCupos(cp); }} className="px-2 py-1.5 border rounded bg-white">
                  {carreras.map((car) => <option key={car.id_carrera} value={car.id_carrera}>{car.nombre}</option>)}
                </select>
                <select value={c.turno} onChange={(e) => { const cp = [...cupos]; cp[idx] = { ...c, turno: e.target.value }; setCupos(cp); }} className="px-2 py-1.5 border rounded bg-white">
                  <option value="Diurno">Diurno</option><option value="Nocturno">Nocturno</option><option value="Fin de Semana">Fin de Semana</option>
                </select>
                <input type="number" placeholder="Cupos totales" value={c.cupos_totales} onChange={(e) => { const cp = [...cupos]; cp[idx] = { ...c, cupos_totales: Number(e.target.value) }; setCupos(cp); }} className="px-2 py-1.5 border rounded bg-white" />
                <input type="number" placeholder="# Secciones" value={c.numero_secciones} onChange={(e) => { const cp = [...cupos]; cp[idx] = { ...c, numero_secciones: Number(e.target.value) }; setCupos(cp); }} className="px-2 py-1.5 border rounded bg-white" />
              </div>
            ))}
          </div>
        </div>

        <div className="flex justify-end">
          <button
            onClick={async () => {
              const d = await academicoPost('guardar_secretaria', { id_periodo: Number(secIdPeriodo), mostrar_preinscripcion: mostrarPre, trimestres, cupos });
              onNotify(d.message);
            }}
            className="px-6 py-2.5 bg-blue-700 text-white font-bold rounded-lg cursor-pointer"
          >
            Guardar Configuración Secretaría
          </button>
        </div>
      </div>
    );
  }

  if (subMode === 'solicitudes_evaluaciones') {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4 text-xs">
        <h2 className="text-lg font-extrabold text-slate-900">Solicitudes de Evaluaciones Especiales y Académicas</h2>
        <table className="w-full text-xs border">
          <thead className="bg-slate-50"><tr><th className="p-2 text-left">Estudiante</th><th className="p-2 text-left">Modalidad</th><th className="p-2 text-left">Carrera / Período</th><th className="p-2 text-left">Motivo</th><th className="p-2 text-center">Estado</th><th className="p-2 text-right">Decisión</th></tr></thead>
          <tbody className="divide-y">
            {solicitudes.map((s) => (
              <tr key={s.id}>
                <td className="p-2"><strong>{s.estudiante_nombre}</strong><div className="text-[11px] text-slate-500">{s.estudiante_cedula}</div></td>
                <td className="p-2 font-bold">{s.tipo_solicitud}</td>
                <td className="p-2">{s.nombre_carrera} • {s.nombre_periodo}</td>
                <td className="p-2 max-w-xs truncate">{s.motivo}</td>
                <td className="p-2 text-center font-bold">{s.status}</td>
                <td className="p-2 text-right space-x-1">
                  <button onClick={async () => { const d = await academicoPost('actualizar_solicitud', { id: s.id, status: 'aprobada', observacion_admin: 'Autorizada por Control de Estudios' }); onNotify(d.message); cargar(); }} className="px-2 py-1 bg-emerald-600 text-white rounded cursor-pointer">Aprobar</button>
                  <button onClick={async () => { const motivo = prompt('Motivo del rechazo:') || 'No cumple requisitos'; const d = await academicoPost('actualizar_solicitud', { id: s.id, status: 'rechazada', motivo_rechazo: motivo }); onNotify(d.message); cargar(); }} className="px-2 py-1 bg-red-600 text-white rounded cursor-pointer">Rechazar</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  if (subMode === 'asignacion_voceros') {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4 text-xs">
        <div className="flex flex-wrap justify-between items-center gap-2">
          <h2 className="text-lg font-extrabold text-slate-900">Asignación y Control de Voceros Estudiantiles</h2>
          <div className="flex gap-2 items-center">
            <label className="flex items-center gap-1 font-semibold"><input type="checkbox" checked={vocSolo} onChange={(e) => setVocSolo(e.target.checked)} /> Solo voceros</label>
            <input placeholder="Cédula o nombre..." value={vocQ} onChange={(e) => setVocQ(e.target.value)} className="px-3 py-2 border rounded-lg" />
            <button onClick={cargar} className="px-4 py-2 bg-slate-800 text-white font-bold rounded-lg cursor-pointer">Buscar</button>
          </div>
        </div>
        <table className="w-full text-xs border">
          <thead className="bg-slate-50"><tr><th className="p-2 text-left">Cédula</th><th className="p-2 text-left">Estudiante</th><th className="p-2 text-left">Carrera / Sección</th><th className="p-2 text-center">Vocero</th><th className="p-2 text-right">Acción</th></tr></thead>
          <tbody className="divide-y">
            {voceros.map((v) => (
              <tr key={v.id}>
                <td className="p-2 font-mono">{v.idusuario}</td>
                <td className="p-2 font-semibold">{v.nombre}</td>
                <td className="p-2">{v.nombre_carrera} {v.secciones ? `• ${v.secciones}` : ''}</td>
                <td className="p-2 text-center">{Number(v.vocero) === 1 ? <span className="px-2 py-0.5 bg-blue-100 text-blue-800 rounded-full font-bold">VOCERO</span> : '-'}</td>
                <td className="p-2 text-right">
                  <button
                    onClick={async () => {
                      const d = await academicoPost('toggle_vocero', { user_id: v.id, value: Number(v.vocero) === 1 ? 0 : 1 });
                      onNotify(d.message);
                      cargar();
                    }}
                    className={`px-3 py-1 rounded font-bold cursor-pointer ${Number(v.vocero) === 1 ? 'bg-red-50 text-red-700 border border-red-200' : 'bg-blue-700 text-white'}`}
                  >
                    {Number(v.vocero) === 1 ? 'Quitar Vocero' : 'Hacer Vocero'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4 text-xs">
      <h2 className="text-lg font-extrabold text-slate-900">Solicitudes de Prosecución Académica (TSU → Ingeniería/Lic.)</h2>
      <table className="w-full text-xs border">
        <thead className="bg-slate-50"><tr><th className="p-2 text-left">Estudiante</th><th className="p-2 text-left">Origen → Destino</th><th className="p-2 text-left">Título Solicitado</th><th className="p-2 text-center">Estatus</th><th className="p-2 text-right">Decisión</th></tr></thead>
        <tbody className="divide-y">
          {prosecuciones.map((p) => (
            <tr key={p.id}>
              <td className="p-2 font-semibold">{p.estudiante_nombre} ({p.idusuario})</td>
              <td className="p-2">{p.carrera_origen_nombre || p.carrera_origen} → {p.carrera_destino_nombre || p.carrera_destino}</td>
              <td className="p-2">{p.titulo_obtenido} → <strong>{p.titulo_solicitado}</strong></td>
              <td className="p-2 text-center font-bold">{p.estatus}</td>
              <td className="p-2 text-right space-x-1">
                <button onClick={async () => { const d = await academicoPost('actualizar_prosecucion', { id: p.id, estatus: 'aprobada', observaciones: 'Aprobada por Control de Estudios' }); onNotify(d.message); cargar(); }} className="px-2 py-1 bg-emerald-600 text-white rounded cursor-pointer">Aprobar</button>
                <button onClick={async () => { const d = await academicoPost('actualizar_prosecucion', { id: p.id, estatus: 'rechazada', observaciones: 'No cumple requisitos' }); onNotify(d.message); cargar(); }} className="px-2 py-1 bg-red-600 text-white rounded cursor-pointer">Rechazar</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
