'use client';

import { useEffect, useState } from 'react';
import { apiGet, apiPost, crudPost } from './api';

export default function PagosTab({ onNotify }: { onNotify: (msg: string, isErr?: boolean) => void }) {
  const [pagos, setPagos] = useState<any[]>([]);
  const [bancos, setBancos] = useState<any[]>([]);
  const [tiposPago, setTiposPago] = useState<any[]>([]);
  const [estado, setEstado] = useState('todos');
  const [desde, setDesde] = useState('');
  const [hasta, setHasta] = useState('');
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(false);

  const [showRegistrar, setShowRegistrar] = useState(false);
  const [showBancos, setShowBancos] = useState(false);
  const [editPago, setEditPago] = useState<any | null>(null);
  const [form, setForm] = useState({
    estudiante_id: '', tipo_pago: '', otro_concepto: '', monto: '', metodo_pago: 'Transferencia',
    banco_origen: '', referencia: '', fecha_transaccion: new Date().toISOString().slice(0, 10), observaciones: '',
  });
  const [bancoForm, setBancoForm] = useState<any>({
    id: null, nombre_banco: '', codigo_banco: '', tipo_cuenta: 'Corriente', numero_cuenta: '', titular: '', rif_cedula: '', telefono_pago_movil: '', status: 1,
  });

  const cargar = async () => {
    setLoading(true);
    try {
      const sp = new URLSearchParams({ estado, desde, hasta, q });
      const d = await apiGet(`/api/pagos?${sp.toString()}`);
      setPagos(d.pagos || []);
      setBancos(d.bancos || []);
      setTiposPago(d.tiposPago || []);
    } catch (e: any) {
      onNotify(e.message, true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { cargar(); }, [estado]);

  const cambiarEstado = async (id: number, nuevo: string) => {
    let motivo = '';
    if (nuevo === 'rechazado') {
      motivo = prompt('Indique motivo de rechazo:') || '';
      if (!motivo) return;
    }
    try {
      const d = await apiPost('/api/pagos', { action: 'cambiar_estado', pago_id: id, nuevo_estado: nuevo, motivo_rechazo: motivo });
      onNotify(d.message);
      cargar();
    } catch (e: any) {
      onNotify(e.message, true);
    }
  };

  const registrarManual = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const d = await apiPost('/api/pagos', { action: 'registrar', ...form });
      onNotify(d.message);
      setShowRegistrar(false);
      cargar();
    } catch (e: any) {
      onNotify(e.message, true);
    }
  };

  const guardarEdicion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editPago) return;
    try {
      const d = await apiPost('/api/pagos', { action: 'editar', ...editPago });
      onNotify(d.message);
      setEditPago(null);
      cargar();
    } catch (e: any) {
      onNotify(e.message, true);
    }
  };

  const eliminarPago = async (id: number) => {
    if (!confirm('¿Eliminar este registro de pago?')) return;
    try {
      const d = await apiPost('/api/pagos', { action: 'eliminar', pago_id: id });
      onNotify(d.message);
      cargar();
    } catch (e: any) {
      onNotify(e.message, true);
    }
  };

  const guardarBanco = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const d = await crudPost('banco', bancoForm.id ? 'update' : 'create', bancoForm);
      onNotify(d.message);
      setBancoForm({ id: null, nombre_banco: '', codigo_banco: '', tipo_cuenta: 'Corriente', numero_cuenta: '', titular: '', rif_cedula: '', telefono_pago_movil: '', status: 1 });
      cargar();
    } catch (e: any) {
      onNotify(e.message, true);
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap justify-between items-center gap-3">
          <div className="flex flex-wrap gap-2 text-xs">
            <select value={estado} onChange={(e) => setEstado(e.target.value)} className="px-3 py-2 border border-slate-300 rounded-lg bg-white">
              <option value="todos">Todos los estados</option>
              <option value="pendiente">Pendientes / En verificación</option>
              <option value="aprobado">Aprobados</option>
              <option value="rechazado">Rechazados</option>
            </select>
            <input type="date" value={desde} onChange={(e) => setDesde(e.target.value)} className="px-2.5 py-2 border border-slate-300 rounded-lg" />
            <input type="date" value={hasta} onChange={(e) => setHasta(e.target.value)} className="px-2.5 py-2 border border-slate-300 rounded-lg" />
            <input type="text" placeholder="Referencia, estudiante o cédula..." value={q} onChange={(e) => setQ(e.target.value)} className="px-3 py-2 border border-slate-300 rounded-lg" />
            <button onClick={cargar} className="px-4 py-2 bg-slate-800 text-white font-bold rounded-lg cursor-pointer">Buscar</button>
          </div>
          <div className="flex gap-2 text-xs">
            <button onClick={() => setShowBancos((v) => !v)} className="px-3 py-2 bg-amber-50 border border-amber-200 text-amber-800 font-bold rounded-lg cursor-pointer">
              Bancos ({bancos.length})
            </button>
            <button onClick={() => setShowRegistrar((v) => !v)} className="px-4 py-2 bg-blue-700 text-white font-bold rounded-lg cursor-pointer">
              + Registrar Pago Manual
            </button>
          </div>
        </div>

        {showRegistrar && (
          <form onSubmit={registrarManual} className="p-4 bg-blue-50/60 border border-blue-200 rounded-xl grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div>
              <label className="font-bold block mb-1">ID Usuario Estudiante *</label>
              <input required type="number" placeholder="Ej: 123" value={form.estudiante_id} onChange={(e) => setForm({ ...form, estudiante_id: e.target.value })} className="w-full px-3 py-2 border rounded-lg bg-white" />
            </div>
            <div>
              <label className="font-bold block mb-1">Concepto / Arancel *</label>
              <input list="tipos-pago-list" required value={form.tipo_pago} onChange={(e) => setForm({ ...form, tipo_pago: e.target.value })} className="w-full px-3 py-2 border rounded-lg bg-white" />
              <datalist id="tipos-pago-list">
                {tiposPago.map((tp) => <option key={tp.id} value={tp.tipopago} />)}
              </datalist>
            </div>
            <div>
              <label className="font-bold block mb-1">Monto (Bs / Ref) *</label>
              <input required type="number" step="0.01" value={form.monto} onChange={(e) => setForm({ ...form, monto: e.target.value })} className="w-full px-3 py-2 border rounded-lg bg-white" />
            </div>
            <div>
              <label className="font-bold block mb-1">Método</label>
              <select value={form.metodo_pago} onChange={(e) => setForm({ ...form, metodo_pago: e.target.value })} className="w-full px-3 py-2 border rounded-lg bg-white">
                <option value="Transferencia">Transferencia</option>
                <option value="Pago Móvil">Pago Móvil</option>
                <option value="Efectivo">Efectivo</option>
                <option value="Exonerado">Exonerado</option>
              </select>
            </div>
            <div>
              <label className="font-bold block mb-1">Referencia</label>
              <input value={form.referencia} onChange={(e) => setForm({ ...form, referencia: e.target.value })} className="w-full px-3 py-2 border rounded-lg bg-white" />
            </div>
            <div>
              <label className="font-bold block mb-1">Fecha Transacción</label>
              <input type="date" value={form.fecha_transaccion} onChange={(e) => setForm({ ...form, fecha_transaccion: e.target.value })} className="w-full px-3 py-2 border rounded-lg bg-white" />
            </div>
            <div className="sm:col-span-3 flex justify-end gap-2">
              <button type="button" onClick={() => setShowRegistrar(false)} className="px-3 py-1.5 border rounded-lg bg-white cursor-pointer">Cerrar</button>
              <button type="submit" className="px-4 py-1.5 bg-emerald-600 text-white font-bold rounded-lg cursor-pointer">Guardar y Aprobar</button>
            </div>
          </form>
        )}

        {showBancos && (
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3 text-xs">
            <h4 className="font-bold text-slate-900">Gestión de Cuentas Bancarias Institucionales</h4>
            <form onSubmit={guardarBanco} className="grid grid-cols-1 sm:grid-cols-4 gap-2">
              <input required placeholder="Nombre Banco" value={bancoForm.nombre_banco} onChange={(e) => setBancoForm({ ...bancoForm, nombre_banco: e.target.value })} className="px-2.5 py-1.5 border rounded bg-white" />
              <input placeholder="Número Cuenta" value={bancoForm.numero_cuenta} onChange={(e) => setBancoForm({ ...bancoForm, numero_cuenta: e.target.value })} className="px-2.5 py-1.5 border rounded bg-white" />
              <input placeholder="Titular / RIF" value={bancoForm.titular} onChange={(e) => setBancoForm({ ...bancoForm, titular: e.target.value })} className="px-2.5 py-1.5 border rounded bg-white" />
              <div className="flex gap-1">
                <input placeholder="Teléfono Pago Móvil" value={bancoForm.telefono_pago_movil} onChange={(e) => setBancoForm({ ...bancoForm, telefono_pago_movil: e.target.value })} className="w-full px-2.5 py-1.5 border rounded bg-white" />
                <button type="submit" className="px-3 py-1.5 bg-blue-700 text-white font-bold rounded cursor-pointer">{bancoForm.id ? 'Act.' : '+'}</button>
              </div>
            </form>
            <div className="flex flex-wrap gap-2">
              {bancos.map((b) => (
                <div key={b.id} className="px-3 py-1.5 bg-white border border-slate-200 rounded-lg flex items-center gap-2">
                  <span><strong>{b.nombre_banco}</strong> • {b.numero_cuenta} • PM: {b.telefono_pago_movil}</span>
                  <button onClick={() => setBancoForm(b)} className="text-blue-600 font-bold cursor-pointer">Editar</button>
                  <button onClick={async () => { await crudPost('banco', 'delete', { id: b.id }); cargar(); }} className="text-red-600 font-bold cursor-pointer">✕</button>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="p-2.5 text-left">ID / Fecha</th>
                <th className="p-2.5 text-left">Estudiante</th>
                <th className="p-2.5 text-left">Concepto</th>
                <th className="p-2.5 text-right">Monto</th>
                <th className="p-2.5 text-left">Ref / Método</th>
                <th className="p-2.5 text-center">Estado</th>
                <th className="p-2.5 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr><td colSpan={7} className="p-6 text-center text-slate-400">Cargando pagos...</td></tr>
              ) : pagos.length === 0 ? (
                <tr><td colSpan={7} className="p-6 text-center text-slate-400">No hay pagos registrados con esos filtros.</td></tr>
              ) : (
                pagos.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="p-2.5">
                      <div className="font-bold">#{p.id}</div>
                      <div className="text-[11px] text-slate-400">{String(p.fecha_transaccion || p.fecha_pago || '').slice(0, 10)}</div>
                    </td>
                    <td className="p-2.5">
                      <div className="font-semibold text-slate-900">{p.estudiante_nombre || `ID ${p.estudiante_id}`}</div>
                      <div className="text-[11px] text-slate-500">{p.estudiante_cedula}</div>
                    </td>
                    <td className="p-2.5">{p.tipo_pago} {p.otro_concepto ? `(${p.otro_concepto})` : ''}</td>
                    <td className="p-2.5 text-right font-mono font-bold">{Number(p.monto || 0).toFixed(2)}</td>
                    <td className="p-2.5">
                      <div>{p.metodo_pago}</div>
                      <div className="text-[11px] font-mono text-slate-500">{p.referencia}</div>
                      {p.comprobanteUrl && <a href={p.comprobanteUrl} target="_blank" className="text-blue-600 underline text-[11px]">Ver soporte</a>}
                    </td>
                    <td className="p-2.5 text-center">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${p.status_pago === 'aprobado' ? 'bg-emerald-100 text-emerald-800' : p.status_pago === 'rechazado' ? 'bg-red-100 text-red-800' : 'bg-amber-100 text-amber-800'}`}>
                        {p.status_pago}
                      </span>
                    </td>
                    <td className="p-2.5 text-right space-x-1 whitespace-nowrap">
                      {p.status_pago !== 'aprobado' && (
                        <button onClick={() => cambiarEstado(p.id, 'aprobado')} className="px-2 py-1 bg-emerald-600 text-white rounded text-[11px] font-bold cursor-pointer">Aprobar</button>
                      )}
                      {p.status_pago !== 'rechazado' && (
                        <button onClick={() => cambiarEstado(p.id, 'rechazado')} className="px-2 py-1 bg-amber-600 text-white rounded text-[11px] font-bold cursor-pointer">Rechazar</button>
                      )}
                      <button onClick={() => setEditPago(p)} className="px-2 py-1 bg-blue-50 text-blue-700 border border-blue-200 rounded text-[11px] font-semibold cursor-pointer">Editar</button>
                      <button onClick={() => eliminarPago(p.id)} className="px-2 py-1 bg-red-50 text-red-700 border border-red-200 rounded text-[11px] font-semibold cursor-pointer">Eliminar</button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {editPago && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <form onSubmit={guardarEdicion} className="bg-white rounded-2xl max-w-md w-full p-5 space-y-3 text-xs">
            <h4 className="font-extrabold text-sm">Editar Pago #{editPago.id}</h4>
            <div><label className="font-bold block mb-1">Concepto</label><input value={editPago.tipo_pago || ''} onChange={(e) => setEditPago({ ...editPago, tipo_pago: e.target.value })} className="w-full px-3 py-2 border rounded-lg" /></div>
            <div className="grid grid-cols-2 gap-2">
              <div><label className="font-bold block mb-1">Monto</label><input type="number" step="0.01" value={editPago.monto || 0} onChange={(e) => setEditPago({ ...editPago, monto: e.target.value })} className="w-full px-3 py-2 border rounded-lg" /></div>
              <div><label className="font-bold block mb-1">Referencia</label><input value={editPago.referencia || ''} onChange={(e) => setEditPago({ ...editPago, referencia: e.target.value })} className="w-full px-3 py-2 border rounded-lg" /></div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditPago(null)} className="px-3 py-1.5 border rounded-lg cursor-pointer">Cancelar</button>
              <button type="submit" className="px-4 py-1.5 bg-blue-700 text-white font-bold rounded-lg cursor-pointer">Guardar</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
