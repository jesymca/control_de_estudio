'use client';

import { DIAS_SEMANA } from './admin/api';

export interface HorarioItem {
  id_horario: number;
  dia: number;
  hora_inicio: string;
  hora_fin: string;
  aula?: string | null;
  codigo_seccion?: string | null;
  cod_materia?: string | null;
  nombre_materia?: string | null;
  docente_nombre?: string | null;
}

export default function HorariosTable({
  horarios,
  onDelete,
  emptyText = 'No hay bloques horarios registrados.',
}: {
  horarios: HorarioItem[];
  onDelete?: (id: number) => void;
  emptyText?: string;
}) {
  if (!horarios || horarios.length === 0) {
    return <div className="p-6 text-center text-xs text-slate-500 bg-slate-50 rounded-xl border border-slate-200">{emptyText}</div>;
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
      {DIAS_SEMANA.map((diaNombre, diaIdx) => {
        const items = horarios.filter((h) => Number(h.dia) === diaIdx);
        return (
          <div key={diaIdx} className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
            <div className="bg-blue-950 text-white px-3 py-2 text-xs font-bold flex justify-between">
              <span>{diaNombre}</span>
              <span className="text-blue-200">{items.length}</span>
            </div>
            <div className="p-2.5 space-y-2 min-h-[80px]">
              {items.length === 0 ? (
                <p className="text-[11px] text-slate-400 text-center py-3">Sin clases</p>
              ) : (
                items.map((h) => (
                  <div key={h.id_horario} className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-0.5">
                    <div className="flex justify-between items-center font-bold text-blue-900">
                      <span>{String(h.hora_inicio).slice(0, 5)} - {String(h.hora_fin).slice(0, 5)}</span>
                      {h.aula && <span className="px-1.5 py-0.5 bg-amber-100 text-amber-900 rounded text-[10px]">Aula {h.aula}</span>}
                    </div>
                    <div className="font-semibold text-slate-800">{h.nombre_materia || h.cod_materia || 'Materia'}</div>
                    <div className="text-[11px] text-slate-500 flex justify-between items-center">
                      <span>{h.codigo_seccion ? `Sec. ${h.codigo_seccion}` : ''} {h.docente_nombre ? `• ${h.docente_nombre}` : ''}</span>
                      {onDelete && (
                        <button type="button" onClick={() => onDelete(h.id_horario)} className="text-red-600 hover:underline font-semibold cursor-pointer">
                          Quitar
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
