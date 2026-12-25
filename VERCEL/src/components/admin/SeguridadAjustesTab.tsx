'use client';

import { useEffect, useState } from 'react';
import { academicoPost, apiGet, crudPost } from './api';

export default function SeguridadAjustesTab({
  subMode,
  carreras,
  onNotify,
}: {
  subMode: 'auditoria' | 'visita' | 'editar_accesos' | 'valores_predefinidos' | 'tipos_pago' | 'cod_secciones' | 'respaldo_bd';
  carreras: any[];
  onNotify: (msg: string, isErr?: boolean) => void;
}) {
  const [registros, setRegistros] = useState<any[]>([]);
  const [q, setQ] = useState('');

  const [permCols, setPermCols] = useState<{ key: string; label: string }[]>([]);
  const [usuariosAcc, setUsuariosAcc] = useState<any[]>([]);
  const [accPage, setAccPage] = useState(1);
  const [accTotal, setAccTotal] = useState(0);

  const [tablasPredef, setTablasPredef] = useState<Record<string, { label: string; col: string; rows: any[] }>>({});
  const [tablaSel, setTablaSel] = useState('status');
  const [nuevoValor, setNuevoValor] = useState('');

  const [tiposPago, setTiposPago] = useState<any[]>([]);
  const [tpModal, setTpModal] = useState<any | null>(null);

  const [codSecciones, setCodSecciones] = useState<any[]>([]);
  const [csModal, setCsModal] = useState<any | null>(null);

  const [respaldoTablas, setRespaldoTablas] = useState<{ tabla: string; registros: number }[]>([]);

  const cargar = async () => {
    try {
      if (subMode === 'auditoria' || subMode === 'visita') {
        const d = await apiGet(`/api/auditoria?tipo=${subMode === 'visita' ? 'visitas' : 'auditoria'}&q=${encodeURIComponent(q)}`);
        setRegistros(d.registros || []);
      } else if (subMode === 'editar_accesos') {
        const d = await apiGet(`/api/configuracion?tipo=accesos&page=${accPage}&q=${encodeURIComponent(q)}`);
        setPermCols(d.permisosCols || []);
        setUsuariosAcc(d.usuarios || []);
        setAccTotal(Number(d.total || 0));
      } else if (subMode === 'valores_predefinidos') {
        const d = await apiGet('/api/configuracion?tipo=valores_predefinidos');
        setTablasPredef(d.tablas || {});
      } else if (subMode === 'tipos_pago') {
        const d = await apiGet('/api/configuracion?tipo=tipos_pago');
        setTiposPago(d.datos || []);
      } else if (subMode === 'cod_secciones') {
        const d = await apiGet('/api/configuracion?tipo=cod_secciones');
        setCodSecciones(d.datos || []);
      } else if (subMode === 'respaldo_bd') {
        const d = await apiGet('/api/configuracion?tipo=respaldo');
        setRespaldoTablas(d.tablas || []);
      }
    } catch (e: any) {
      onNotify(e.message, true);
    }
  };

  useEffect(() => { cargar(); }, [subMode, accPage]);

  if (subMode === 'auditoria' || subMode === 'visita') {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4 text-xs">
        <div className="flex justify-between items-center gap-2">
          <h2 className="text-lg font-extrabold text-slate-900">{subMode === 'visita' ? 'Registro de Visitas e Ingresos' : 'Auditoría del Sistema'}</h2>
          <div className="flex gap-2">
            <input placeholder="Filtrar..." value={q} onChange={(e) => setQ(e.target.value)} className="px-3 py-2 border rounded-lg" />
            <button onClick={cargar} className="px-4 py-2 bg-slate-800 text-white font-bold rounded-lg cursor-pointer">Buscar</button>
          </div>
        </div>
        <div className="overflow-x-auto max-h-[520px] overflow-y-auto">
          <table className="w-full text-xs border">
            <thead className="bg-slate-50 sticky top-0">
              <tr>
                <th className="p-2 text-left">Fecha</th>
                <th className="p-2 text-left">Usuario</th>
                <th className="p-2 text-left">{subMode === 'visita' ? 'Módulo / Ruta' : 'Acción / Tabla'}</th>
                <th className="p-2 text-left">{subMode === 'visita' ? 'IP' : 'Descripción'}</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {registros.map((r, i) => (
                <tr key={r.id || i}>
                  <td className="p-2 whitespace-nowrap">{r.fecha_hora || r.fecha_visita}</td>
                  <td className="p-2 font-semibold">{r.usuario_nombre || r.id_usuario || r.usuario_id}</td>
                  <td className="p-2 font-mono">{subMode === 'visita' ? r.web : `${r.accion} (${r.tabla_afectada})`}</td>
                  <td className="p-2 text-slate-600">{subMode === 'visita' ? r.ip : r.descripcion}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (subMode === 'editar_accesos') {
    const togglePerm = (uid: number, key: string) => {
      setUsuariosAcc((prev) =>
        prev.map((u) => (u.id === uid ? { ...u, [key]: Number(u[key]) ? 0 : 1 } : u))
      );
    };
    const guardarFila = async (u: any) => {
      const perms: Record<string, number> = {};
      for (const p of permCols) perms[p.key] = Number(u[p.key]) ? 1 : 0;
      const d = await academicoPost('editar_accesos', { usuario_id: u.id, perms });
      onNotify(d.message);
    };

    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4 text-xs">
        <div className="flex flex-wrap justify-between items-center gap-2">
          <div>
            <h2 className="text-lg font-extrabold text-slate-900">Matriz de Niveles de Acceso (50 Permisos por Usuario)</h2>
            <p className="text-slate-500">Marca/desmarca permisos individuales y guarda cada fila directamente en Turso.</p>
          </div>
          <div className="flex gap-2">
            <input placeholder="Buscar usuario o cédula..." value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && cargar()} className="px-3 py-2 border rounded-lg" />
            <button onClick={() => { setAccPage(1); cargar(); }} className="px-4 py-2 bg-slate-800 text-white font-bold rounded-lg cursor-pointer">Buscar</button>
          </div>
        </div>

        <div className="overflow-x-auto border rounded-xl">
          <table className="w-full text-[11px]">
            <thead className="bg-slate-100">
              <tr>
                <th className="p-2 text-left sticky left-0 bg-slate-100 z-10 min-w-[200px]">Usuario</th>
                <th className="p-2 sticky left-[200px] bg-slate-100 z-10">Guardar</th>
                {permCols.map((p) => (
                  <th key={p.key} className="p-2 text-center whitespace-nowrap">{p.label}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y">
              {usuariosAcc.map((u) => (
                <tr key={u.id} className="hover:bg-slate-50">
                  <td className="p-2 sticky left-0 bg-white z-10 border-r font-semibold">
                    <div>{u.nombre}</div>
                    <div className="text-[10px] text-slate-500">{u.idusuario} • {u.user_type}</div>
                  </td>
                  <td className="p-2 sticky left-[200px] bg-white z-10 border-r">
                    <button onClick={() => guardarFila(u)} className="px-2.5 py-1 bg-blue-700 text-white rounded font-bold cursor-pointer">Guardar</button>
                  </td>
                  {permCols.map((p) => (
                    <td key={p.key} className="p-2 text-center">
                      <input type="checkbox" checked={Boolean(Number(u[p.key]))} onChange={() => togglePerm(u.id, p.key)} className="cursor-pointer" />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="flex justify-between items-center text-xs text-slate-600">
          <span>Total usuarios: {accTotal} (Página {accPage})</span>
          <div className="flex gap-2">
            <button disabled={accPage <= 1} onClick={() => setAccPage((p) => p - 1)} className="px-3 py-1 border rounded disabled:opacity-40 cursor-pointer">Anterior</button>
            <button disabled={accPage * 20 >= accTotal} onClick={() => setAccPage((p) => p + 1)} className="px-3 py-1 border rounded disabled:opacity-40 cursor-pointer">Siguiente</button>
          </div>
        </div>
      </div>
    );
  }

  if (subMode === 'valores_predefinidos') {
    const spec = tablasPredef[tablaSel];
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4 text-xs">
        <div className="flex flex-wrap justify-between items-center gap-2">
          <h2 className="text-lg font-extrabold text-slate-900">Valores Predefinidos del Sistema (8 Catálogos)</h2>
          <div className="flex flex-wrap gap-1.5">
            {Object.entries(tablasPredef).map(([k, v]) => (
              <button key={k} onClick={() => setTablaSel(k)} className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer ${tablaSel === k ? 'bg-blue-700 text-white' : 'bg-slate-100 text-slate-700'}`}>
                {v.label} ({v.rows.length})
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={async (e) => { e.preventDefault(); const d = await crudPost('valor_predefinido', 'create', { tabla: tablaSel, valor: nuevoValor }); onNotify(d.message); setNuevoValor(''); cargar(); }} className="flex gap-2 bg-slate-50 p-3 rounded-xl border">
          <input required placeholder={`Nuevo valor para ${spec?.label || tablaSel}...`} value={nuevoValor} onChange={(e) => setNuevoValor(e.target.value)} className="flex-1 px-3 py-2 border rounded-lg bg-white" />
          <button type="submit" className="px-4 py-2 bg-emerald-600 text-white font-bold rounded-lg cursor-pointer">+ Agregar</button>
        </form>

        <table className="w-full text-xs border">
          <thead className="bg-slate-50"><tr><th className="p-2 text-left">ID</th><th className="p-2 text-left">Valor</th><th className="p-2 text-right">CRUD</th></tr></thead>
          <tbody className="divide-y">
            {(spec?.rows || []).map((r) => (
              <tr key={r.id}>
                <td className="p-2 font-mono">{r.id}</td>
                <td className="p-2 font-semibold">{r.valor}</td>
                <td className="p-2 text-right space-x-1">
                  <button onClick={async () => { const v = prompt('Nuevo texto:', r.valor); if (!v) return; const d = await crudPost('valor_predefinido', 'update', { tabla: tablaSel, id: r.id, valor: v }); onNotify(d.message); cargar(); }} className="px-2 py-1 bg-blue-50 text-blue-700 border border-blue-200 rounded cursor-pointer">Editar</button>
                  <button onClick={async () => { const d = await crudPost('valor_predefinido', 'delete', { tabla: tablaSel, id: r.id }); onNotify(d.message); cargar(); }} className="px-2 py-1 bg-red-50 text-red-700 border border-red-200 rounded cursor-pointer">Eliminar</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  if (subMode === 'tipos_pago') {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4 text-xs">
        <div className="flex justify-between items-center">
          <h2 className="text-lg font-extrabold text-slate-900">Catálogo de Aranceles y Tipos de Pago</h2>
          <button onClick={() => setTpModal({ tipopago: '', precio: 0, status: 1 })} className="px-4 py-2 bg-blue-700 text-white font-bold rounded-lg cursor-pointer">+ Nuevo Arancel</button>
        </div>
        <table className="w-full text-xs border">
          <thead className="bg-slate-50"><tr><th className="p-2 text-left">Concepto</th><th className="p-2 text-right">Precio</th><th className="p-2 text-center">Estado</th><th className="p-2 text-right">CRUD</th></tr></thead>
          <tbody className="divide-y">
            {tiposPago.map((tp) => (
              <tr key={tp.id}>
                <td className="p-2 font-bold">{tp.tipopago}</td>
                <td className="p-2 text-right font-mono">{Number(tp.precio || 0).toFixed(2)}</td>
                <td className="p-2 text-center">{Number(tp.status) === 1 ? 'Activo' : 'Inactivo'}</td>
                <td className="p-2 text-right space-x-1">
                  <button onClick={() => setTpModal(tp)} className="px-2 py-1 bg-blue-50 text-blue-700 border border-blue-200 rounded cursor-pointer">Editar</button>
                  <button onClick={async () => { const d = await crudPost('tipo_pago', 'delete', { id: tp.id }); onNotify(d.message); cargar(); }} className="px-2 py-1 bg-red-50 text-red-700 border border-red-200 rounded cursor-pointer">Eliminar</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {tpModal && (
          <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
            <form onSubmit={async (e) => { e.preventDefault(); const d = await crudPost('tipo_pago', tpModal.id ? 'update' : 'create', tpModal); onNotify(d.message); setTpModal(null); cargar(); }} className="bg-white rounded-2xl max-w-sm w-full p-5 space-y-3">
              <h4 className="font-extrabold text-sm">{tpModal.id ? 'Editar Arancel' : 'Nuevo Arancel'}</h4>
              <div><label className="font-bold block mb-1">Concepto *</label><input required value={tpModal.tipopago} onChange={(e) => setTpModal({ ...tpModal, tipopago: e.target.value })} className="w-full px-3 py-2 border rounded" /></div>
              <div><label className="font-bold block mb-1">Precio *</label><input required type="number" step="0.01" value={tpModal.precio} onChange={(e) => setTpModal({ ...tpModal, precio: Number(e.target.value) })} className="w-full px-3 py-2 border rounded" /></div>
              <div className="flex justify-end gap-2"><button type="button" onClick={() => setTpModal(null)} className="px-3 py-1.5 border rounded cursor-pointer">Cancelar</button><button type="submit" className="px-4 py-1.5 bg-blue-700 text-white font-bold rounded cursor-pointer">Guardar</button></div>
            </form>
          </div>
        )}
      </div>
    );
  }

  if (subMode === 'cod_secciones') {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4 text-xs">
        <div className="flex justify-between items-center">
          <h2 className="text-lg font-extrabold text-slate-900">Rangos de Códigos de Secciones por Carrera</h2>
          <button onClick={() => setCsModal({ id_carrera: carreras[0]?.id_carrera || '', codigo_inicio: 1, codigo_fin: 99, descripcion: '' })} className="px-4 py-2 bg-blue-700 text-white font-bold rounded-lg cursor-pointer">+ Nuevo Rango</button>
        </div>
        <table className="w-full text-xs border">
          <thead className="bg-slate-50"><tr><th className="p-2 text-left">Carrera</th><th className="p-2 text-center">Inicio - Fin</th><th className="p-2 text-left">Descripción</th><th className="p-2 text-right">CRUD</th></tr></thead>
          <tbody className="divide-y">
            {codSecciones.map((cs) => (
              <tr key={cs.id}>
                <td className="p-2 font-bold">{cs.nombre_carrera || cs.id_carrera}</td>
                <td className="p-2 text-center font-mono">{cs.codigo_inicio} — {cs.codigo_fin}</td>
                <td className="p-2">{cs.descripcion}</td>
                <td className="p-2 text-right space-x-1">
                  <button onClick={() => setCsModal(cs)} className="px-2 py-1 bg-blue-50 text-blue-700 border border-blue-200 rounded cursor-pointer">Editar</button>
                  <button onClick={async () => { const d = await crudPost('cod_seccion', 'delete', { id: cs.id }); onNotify(d.message); cargar(); }} className="px-2 py-1 bg-red-50 text-red-700 border border-red-200 rounded cursor-pointer">Eliminar</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {csModal && (
          <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
            <form onSubmit={async (e) => { e.preventDefault(); const d = await crudPost('cod_seccion', csModal.id ? 'update' : 'create', csModal); onNotify(d.message); setCsModal(null); cargar(); }} className="bg-white rounded-2xl max-w-md w-full p-5 space-y-3">
              <h4 className="font-extrabold text-sm">{csModal.id ? 'Editar Rango' : 'Nuevo Rango'}</h4>
              <select value={csModal.id_carrera} onChange={(e) => setCsModal({ ...csModal, id_carrera: e.target.value })} className="w-full px-3 py-2 border rounded bg-white">
                {carreras.map((c) => <option key={c.id_carrera} value={c.id_carrera}>{c.nombre}</option>)}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <div><label className="font-bold block mb-1">Inicio</label><input type="number" value={csModal.codigo_inicio} onChange={(e) => setCsModal({ ...csModal, codigo_inicio: Number(e.target.value) })} className="w-full px-3 py-2 border rounded" /></div>
                <div><label className="font-bold block mb-1">Fin</label><input type="number" value={csModal.codigo_fin} onChange={(e) => setCsModal({ ...csModal, codigo_fin: Number(e.target.value) })} className="w-full px-3 py-2 border rounded" /></div>
              </div>
              <div><label className="font-bold block mb-1">Descripción</label><input value={csModal.descripcion || ''} onChange={(e) => setCsModal({ ...csModal, descripcion: e.target.value })} className="w-full px-3 py-2 border rounded" /></div>
              <div className="flex justify-end gap-2"><button type="button" onClick={() => setCsModal(null)} className="px-3 py-1.5 border rounded cursor-pointer">Cancelar</button><button type="submit" className="px-4 py-1.5 bg-blue-700 text-white font-bold rounded cursor-pointer">Guardar</button></div>
            </form>
          </div>
        )}
      </div>
    );
  }

  const exportarTablaJson = async (tabla: string) => {
    const d = await apiGet(`/api/configuracion?tipo=respaldo_exportar&tabla=${encodeURIComponent(tabla)}`);
    const blob = new Blob([JSON.stringify(d.filas || [], null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `respaldo_${tabla}_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
  };

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4 text-xs">
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900">Respaldo y Auditoría de Tablas Turso DB</h2>
          <p className="text-slate-500">Descarga instantánea en formato JSON de cualquier tabla (hasta 5,000 registros por descarga).</p>
        </div>
        <button onClick={cargar} className="px-3 py-1.5 bg-slate-100 rounded-lg font-semibold cursor-pointer">Refrescar</button>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
        {respaldoTablas.map((t) => (
          <div key={t.tabla} className="p-3 border rounded-xl bg-slate-50 flex justify-between items-center">
            <div>
              <div className="font-mono font-bold text-slate-900">{t.tabla}</div>
              <div className="text-[11px] text-slate-500">{t.registros} filas</div>
            </div>
            <button onClick={() => exportarTablaJson(t.tabla)} className="px-2.5 py-1 bg-blue-700 text-white rounded font-bold cursor-pointer">JSON ↓</button>
          </div>
        ))}
      </div>
    </div>
  );
}
