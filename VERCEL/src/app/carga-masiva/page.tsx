'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

interface PreviewRow {
  fila: number;
  estado: 'nuevo' | 'existente' | 'error';
  errores: string[];
  cedula: string;
  nombre: string;
  nombre_carrera: string;
  fecha_nac: string | null;
  edad: number | null;
  codigo_seccion: string;
}

function parseCsvText(text: string): Record<string, string>[] {
  const clean = text.replace(/^\uFEFF/, '');
  const lines = clean.split(/\r?\n/).filter((l) => l.trim() !== '');
  if (lines.length < 2) return [];
  const first = lines[0];
  const delim = (first.split(';').length >= first.split(',').length && first.includes(';')) ? ';' : (first.includes('\t') ? '\t' : ',');

  const norm = (h: string) =>
    h.trim().toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');

  const headers = first.split(delim).map(norm);
  const alias: Record<string, string[]> = {
    cedula: ['cedula', 'idusuario', 'ci', 'documento'],
    nombre: ['nombre', 'nombre_completo', 'estudiante', 'alumno'],
    carrera: ['carrera', 'pnf', 'programa', 'pensum'],
    seccion: ['seccion', 'codigo_seccion'],
    turno: ['turno'],
    sede: ['sede'],
    modalidad: ['modalidad', 'inscrito_por'],
    tipo_ingreso: ['tipo_ingreso'],
    asignado_opsu: ['asignado_opsu', 'opsu'],
    rusnies: ['rusnies'],
    fecha_nac: ['fecha_nacimiento', 'fecha_nac', 'nacimiento'],
    genero: ['genero', 'sexo'],
    edo_civil: ['estado_civil', 'edo_civil'],
    email: ['correo', 'email'],
    telefono: ['telefono', 'tlf', 'cel', 'celular'],
    estado_geo: ['estado'],
    ciudad: ['ciudad'],
    municipio: ['municipio'],
    parroquia: ['parroquia'],
    direccion: ['direccion'],
  };

  const colIdx: Record<string, number> = {};
  headers.forEach((h, idx) => {
    for (const [k, list] of Object.entries(alias)) {
      if (list.includes(h) && colIdx[k] === undefined) colIdx[k] = idx;
    }
  });

  return lines.slice(1).map((line) => {
    const parts = line.split(delim).map((v) => v.trim().replace(/^"|"$/g, ''));
    const obj: Record<string, string> = {};
    for (const [k, idx] of Object.entries(colIdx)) obj[k] = parts[idx] || '';
    return obj;
  });
}

export default function CargaMasivaPage() {
  const [carreras, setCarreras] = useState<any[]>([]);
  const [secciones, setSecciones] = useState<any[]>([]);
  const [periodo, setPeriodo] = useState<string>('');
  const [modoSeccion, setModoSeccion] = useState('inteligente');
  const [idSeccionFija, setIdSeccionFija] = useState('0');
  const [idCarreraDefecto, setIdCarreraDefecto] = useState('0');
  const [parsedRows, setParsedRows] = useState<Record<string, string>[]>([]);
  const [preview, setPreview] = useState<{ stats: any; rows: PreviewRow[] } | null>(null);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetch('/api/carga-masiva')
      .then((r) => r.json())
      .then((d) => {
        if (d.ok) {
          setCarreras(d.carreras || []);
          setSecciones(d.secciones || []);
          setPeriodo(d.periodoActivo?.nombre_periodo || 'Sin período activo');
        }
      });
  }, []);

  async function onFileChange(file: File | null) {
    if (!file) return;
    const text = await file.text();
    const rows = parseCsvText(text);
    setParsedRows(rows);
    setPreview(null);
    if (!rows.length) {
      setMsg({ type: 'err', text: 'El archivo no contiene filas válidas. Use la plantilla CSV (compatible con Excel).' });
    } else {
      setMsg({ type: 'ok', text: `${rows.length} fila(s) leídas de ${file.name}. Pulse "Previsualizar" para validar antes de guardar.` });
    }
  }

  async function previsualizar() {
    if (!parsedRows.length) return;
    setLoading(true);
    setMsg(null);
    try {
      const res = await fetch('/api/carga-masiva', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'preview',
          rows: parsedRows,
          modo_seccion: modoSeccion,
          id_seccion_fija: Number(idSeccionFija),
          id_carrera_defecto: Number(idCarreraDefecto),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setMsg({ type: 'err', text: data.error || 'Error previsualizando archivo' });
      } else {
        setPreview({ stats: data.stats, rows: data.rows });
      }
    } finally {
      setLoading(false);
    }
  }

  async function confirmar() {
    if (!preview?.rows.length) return;
    if (!window.confirm('¿Confirmas importar estos estudiantes a Turso?')) return;
    setLoading(true);
    setMsg(null);
    try {
      const res = await fetch('/api/carga-masiva', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'confirm', rows: preview.rows }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setMsg({ type: 'err', text: data.error || 'Error al guardar lote' });
      } else {
        setPreview(null);
        setParsedRows([]);
        setMsg({
          type: 'ok',
          text: `¡Carga completada! Creados: ${data.creados} | Actualizados/reactivados: ${data.actualizados} | Asignados a sección: ${data.asignados_seccion}.`,
        });
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 p-4 sm:p-6">
      <div className="max-w-7xl mx-auto space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <div>
            <h1 className="text-xl font-extrabold text-blue-950">Carga Masiva Inteligente de Estudiantes</h1>
            <p className="text-xs text-slate-500">Período activo: <strong>{periodo}</strong> · Plantilla completa de 33 campos con previsualización y asignación inteligente de secciones.</p>
          </div>
          <div className="flex gap-2">
            <a href="/api/carga-masiva?plantilla=csv" className="px-3 py-2 text-xs font-bold bg-emerald-600 text-white rounded-lg hover:bg-emerald-700">
              Descargar Plantilla (Excel / CSV)
            </a>
            <Link href="/acciones-rapidas" className="px-3 py-2 text-xs font-semibold bg-slate-100 text-slate-700 rounded-lg hover:bg-slate-200">
              &larr; Acciones Rápidas
            </Link>
          </div>
        </div>

        {msg && (
          <div className={`p-3 rounded-lg text-sm font-medium border ${msg.type === 'ok' ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-red-50 text-red-800 border-red-200'}`}>
            {msg.text}
          </div>
        )}

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">1. Archivo CSV (guardado desde Excel)</label>
              <input type="file" accept=".csv,.txt" onChange={(e) => onFileChange(e.target.files?.[0] || null)} className="w-full text-xs border border-slate-300 rounded-lg p-2" />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">2. Modo de Asignación de Sección</label>
              <select value={modoSeccion} onChange={(e) => setModoSeccion(e.target.value)} className="w-full text-xs border border-slate-300 rounded-lg p-2 bg-white">
                <option value="inteligente">Inteligente (columna Sección o cupo por carrera)</option>
                <option value="unica">Enviar TODOS a una misma sección</option>
                <option value="ninguna">Solo registrar estudiantes (sin sección)</option>
              </select>
            </div>
            {modoSeccion === 'unica' ? (
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Sección destino única</label>
                <select value={idSeccionFija} onChange={(e) => setIdSeccionFija(e.target.value)} className="w-full text-xs border border-slate-300 rounded-lg p-2 bg-white">
                  <option value="0">-- Seleccione sección --</option>
                  {secciones.map((s) => (
                    <option key={s.id_seccion} value={s.id_seccion}>
                      {s.codigo_seccion} — {s.nombre_carrera} ({s.inscritos}/{s.capacidad_maxima})
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">3. Carrera por defecto (si no viene en archivo)</label>
                <select value={idCarreraDefecto} onChange={(e) => setIdCarreraDefecto(e.target.value)} className="w-full text-xs border border-slate-300 rounded-lg p-2 bg-white">
                  <option value="0">-- Detectar del archivo --</option>
                  {carreras.map((c) => (
                    <option key={c.id_carrera} value={c.id_carrera}>{c.nombre_carrera}</option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <button
            type="button"
            disabled={loading || !parsedRows.length}
            onClick={previsualizar}
            className="px-4 py-2 text-xs font-bold bg-blue-700 text-white rounded-lg hover:bg-blue-800 disabled:opacity-50"
          >
            {loading ? 'Analizando...' : 'Previsualizar Archivo (Sin guardar aún)'}
          </button>
        </div>

        {preview && (
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs space-y-4">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-center">
              <div className="p-3 rounded-lg bg-slate-50 border"><div className="text-lg font-bold">{preview.stats.total}</div><div className="text-xs text-slate-500">Total filas</div></div>
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200"><div className="text-lg font-bold text-emerald-700">{preview.stats.nuevos}</div><div className="text-xs text-slate-500">Nuevos</div></div>
              <div className="p-3 rounded-lg bg-cyan-50 border border-cyan-200"><div className="text-lg font-bold text-cyan-700">{preview.stats.existentes}</div><div className="text-xs text-slate-500">Ya existen</div></div>
              <div className="p-3 rounded-lg bg-red-50 border border-red-200"><div className="text-lg font-bold text-red-700">{preview.stats.errores}</div><div className="text-xs text-slate-500">Con errores</div></div>
            </div>

            <div className="flex justify-between items-center">
              <h2 className="text-sm font-bold text-slate-800">Vista Previa antes de Guardar</h2>
              <button
                type="button"
                disabled={loading || (preview.stats.nuevos + preview.stats.existentes) === 0}
                onClick={confirmar}
                className="px-4 py-2 text-xs font-bold bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 disabled:opacity-50"
              >
                Confirmar y Cargar {preview.stats.nuevos + preview.stats.existentes} Estudiante(s)
              </button>
            </div>

            <div className="overflow-x-auto max-h-96">
              <table className="w-full text-xs text-left border-collapse">
                <thead className="bg-slate-100 sticky top-0">
                  <tr>
                    <th className="p-2 border">Fila</th>
                    <th className="p-2 border">Estado</th>
                    <th className="p-2 border">Cédula</th>
                    <th className="p-2 border">Nombre</th>
                    <th className="p-2 border">Carrera</th>
                    <th className="p-2 border">Fecha Nac. (Edad)</th>
                    <th className="p-2 border">Sección Destino</th>
                    <th className="p-2 border">Observación</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.rows.map((r) => (
                    <tr key={r.fila} className={r.estado === 'error' ? 'bg-red-50' : ''}>
                      <td className="p-2 border">{r.fila}</td>
                      <td className="p-2 border font-bold">{r.estado.toUpperCase()}</td>
                      <td className="p-2 border font-semibold">{r.cedula}</td>
                      <td className="p-2 border">{r.nombre}</td>
                      <td className="p-2 border">{r.nombre_carrera}</td>
                      <td className="p-2 border">{r.fecha_nac ? `${r.fecha_nac} (${r.edad ?? '?'} años)` : '--'}</td>
                      <td className="p-2 border font-semibold">{r.codigo_seccion}</td>
                      <td className="p-2 border text-red-600">{r.errores.join('; ') || 'OK'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
