'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import RoleNavbar from '@/components/RoleNavbar';
import MensajeriaPanel from '@/components/MensajeriaPanel';
import SeguridadAjustesTab from '@/components/admin/SeguridadAjustesTab';

const SUPER_TOOLS = [
  { key: 'editar_accesos', label: 'Niveles de Acceso (50 Permisos)', desc: 'Control granular de permisos sobre usuarios, docentes y admins', inline: true },
  { key: 'valores_predefinidos', label: 'Valores Predefinidos (8 Catálogos)', desc: 'Estatus, Estado Civil, Vivienda, Género, Ingresos, Formación', inline: true },
  { key: 'auditoria', label: 'Auditoría Global', desc: 'Trazabilidad completa de altas, bajas y modificaciones', inline: true },
  { key: 'visita', label: 'Registro de Visitas', desc: 'Log de ingresos, rutas e IP por sesión', inline: true },
  { key: 'respaldo_bd', label: 'Respaldo de Base de Datos', desc: 'Exportación JSON instantánea de cualquier tabla Turso', inline: true },
  { key: 'mensajeria', label: 'Mensajería Institucional', desc: 'Bandeja interna directa con personal y estudiantes', inline: true },
  { key: 'directores_carrera', label: 'Directores de Carrera', desc: 'Designación y reasignación de directores PNF/PTF', inline: false },
  { key: 'secretaria', label: 'Configuración de Secretaría', desc: 'Preinscripción pública, ventanas trimestrales y cupos', inline: false },
  { key: 'grado', label: 'Gestión de Grados y Egresados', desc: 'Actas de entrega, títulos y trazabilidad de egresados', inline: false },
  { key: 'correccion_notas', label: 'Corrección Auditada de Notas', desc: 'Modificación justificada con historial de cambios', inline: false },
  { key: 'asistente_periodo', label: 'Asistente de Ciclo Académico', desc: 'Guía visual en 6 pasos en tiempo real', inline: false },
  { key: 'estudiantes', label: 'Estudiantes / Pagos / Secciones / Pensum', desc: 'Acceso completo a los 38 módulos CRUD del panel administrativo', inline: false },
];

export default function SuperUserPage() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [carreras, setCarreras] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [inlineTab, setInlineTab] = useState<string>('directorio');
  const [toast, setToast] = useState<{ msg: string; err: boolean } | null>(null);

  useEffect(() => {
    Promise.all([
      fetch('/api/auth/me').then((r) => r.json()),
      fetch('/api/carreras').then((r) => r.json()),
    ])
      .then(([me, car]) => {
        if (!me.ok || (!me.user?.roles?.isSuperUser && !me.user?.roles?.isAdmin)) {
          router.push('/profile-selector');
          return;
        }
        setUser(me.user);
        if (car.ok && Array.isArray(car.carreras)) {
          setCarreras(car.carreras.map((c: any) => ({ ...c, id_carrera: c.id_carrera ?? c.id, nombre: c.nombre ?? c.nombre_carrera })));
        }
      })
      .finally(() => setLoading(false));
  }, []);

  const notify = (msg: string, err = false) => {
    setToast({ msg, err });
    setTimeout(() => setToast(null), 5000);
  };

  if (loading) return <div className="min-h-screen flex items-center justify-center bg-slate-50 text-sm">Cargando Super Usuario...</div>;
  if (!user) return null;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800">
      <RoleNavbar user={user} roleTitle="SUPER ADMINISTRADOR" roleBadgeColor="bg-purple-100 text-purple-900 border-purple-200" />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div className="bg-gradient-to-r from-slate-900 via-purple-950 to-slate-900 text-white rounded-2xl p-6 shadow-md flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div>
            <span className="px-2.5 py-0.5 rounded-full bg-purple-500/20 border border-purple-300/30 text-[10px] font-bold uppercase tracking-wider">Privilegios Totales del Sistema</span>
            <h1 className="text-2xl font-extrabold mt-2">Panel de Super Administrador</h1>
            <p className="text-xs text-purple-200 mt-1">Control total de accesos, auditoría, respaldo de Turso DB, catálogos y administración académica.</p>
          </div>
          <div className="flex flex-wrap gap-2 text-xs">
            <Link href="/admin" className="px-4 py-2 bg-white text-slate-900 font-bold rounded-lg">Abrir Consola Completa (38 Módulos)</Link>
            <Link href="/pnf-certificaciones" className="px-4 py-2 bg-cyan-500 text-white font-bold rounded-lg">Certificaciones PNF</Link>
            <Link href="/acciones-rapidas" className="px-4 py-2 bg-amber-500 text-white font-bold rounded-lg">Acciones Rápidas</Link>
          </div>
        </div>

        <div className="flex flex-wrap gap-2 text-xs">
          <button onClick={() => setInlineTab('directorio')} className={`px-3.5 py-2 rounded-lg font-bold cursor-pointer ${inlineTab === 'directorio' ? 'bg-purple-700 text-white' : 'bg-white border border-slate-200 text-slate-700'}`}>
            Directorio de Herramientas
          </button>
          {['editar_accesos', 'valores_predefinidos', 'auditoria', 'visita', 'respaldo_bd', 'mensajeria'].map((t) => (
            <button key={t} onClick={() => setInlineTab(t)} className={`px-3.5 py-2 rounded-lg font-bold cursor-pointer ${inlineTab === t ? 'bg-purple-700 text-white' : 'bg-white border border-slate-200 text-slate-700'}`}>
              {SUPER_TOOLS.find((x) => x.key === t)?.label.split(' (')[0]}
            </button>
          ))}
        </div>

        {toast && (
          <div className={`p-3 rounded-xl border text-xs font-bold ${toast.err ? 'bg-red-50 border-red-200 text-red-800' : 'bg-emerald-50 border-emerald-200 text-emerald-800'}`}>
            {toast.msg}
          </div>
        )}

        {inlineTab === 'directorio' ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {SUPER_TOOLS.map((tool) => (
              <div
                key={tool.key}
                onClick={() => (tool.inline ? setInlineTab(tool.key) : router.push(`/admin?m=${tool.key}`))}
                className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs hover:border-purple-400 hover:shadow-md transition cursor-pointer flex flex-col justify-between"
              >
                <div>
                  <h3 className="font-bold text-slate-900 text-sm">{tool.label}</h3>
                  <p className="text-xs text-slate-500 mt-1">{tool.desc}</p>
                </div>
                <span className="mt-4 inline-block text-xs font-bold text-purple-700">Abrir módulo →</span>
              </div>
            ))}
          </div>
        ) : inlineTab === 'mensajeria' ? (
          <MensajeriaPanel />
        ) : (
          <SeguridadAjustesTab subMode={inlineTab as any} carreras={carreras} onNotify={notify} />
        )}
      </main>
    </div>
  );
}
