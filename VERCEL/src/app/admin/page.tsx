'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import RoleNavbar from '@/components/RoleNavbar';
import MensajeriaPanel from '@/components/MensajeriaPanel';
import EstudiantesInscripcionesTab from '@/components/admin/EstudiantesInscripcionesTab';
import PagosTab from '@/components/admin/PagosTab';
import SeccionesTab from '@/components/admin/SeccionesTab';
import PensumCatalogosTab from '@/components/admin/PensumCatalogosTab';
import PeriodosAsistenteTab from '@/components/admin/PeriodosAsistenteTab';
import DocentesDirectoresTab from '@/components/admin/DocentesDirectoresTab';
import HorariosAulasTab from '@/components/admin/HorariosAulasTab';
import NotasAmonestacionesTab from '@/components/admin/NotasAmonestacionesTab';
import GradosConstanciasTab from '@/components/admin/GradosConstanciasTab';
import SecretariaAdmisionTab from '@/components/admin/SecretariaAdmisionTab';
import SeguridadAjustesTab from '@/components/admin/SeguridadAjustesTab';

const MENU_GROUPS = [
  {
    titulo: 'Estudiantes y Admisión',
    items: [
      { key: 'estudiantes', label: 'Estudiantes (CRUD)' },
      { key: 'preinscripciones', label: 'Preinscripciones' },
      { key: 'inscripcion_materias', label: 'Inscripción de Materias' },
      { key: 'asignacion_voceros', label: 'Asignación de Voceros' },
      { key: 'prosecuciones', label: 'Prosecuciones Académicas' },
    ],
  },
  {
    titulo: 'Pagos y Aranceles',
    items: [
      { key: 'pagos', label: 'Pagos y Conciliación' },
      { key: 'tipos_pago', label: 'Tipos de Pago / Aranceles' },
    ],
  },
  {
    titulo: 'Secciones y Horarios',
    items: [
      { key: 'secciones', label: 'Gestión de Secciones' },
      { key: 'aprobar_secciones', label: 'Aprobar Secciones' },
      { key: 'horarios', label: 'Horarios de Secciones' },
      { key: 'horarios_docentes', label: 'Horarios Docentes' },
      { key: 'aulas', label: 'Aulas y Naves' },
      { key: 'tipos_horario', label: 'Tipos de Horario' },
      { key: 'gestion_horario_personal', label: 'Horario Personal' },
      { key: 'cod_secciones', label: 'Códigos de Secciones' },
    ],
  },
  {
    titulo: 'Pensum y Catálogos',
    items: [
      { key: 'carreras', label: 'Carreras PNF/PTF' },
      { key: 'asignaturas', label: 'Asignaturas / Materias' },
      { key: 'carrera_materias', label: 'Mallas y Carrera-Materia' },
      { key: 'prelaciones', label: 'Prelaciones' },
      { key: 'periodos', label: 'Períodos Académicos' },
      { key: 'asistente_periodo', label: 'Asistente de Ciclo (6 pasos)' },
    ],
  },
  {
    titulo: 'Docentes y Directores',
    items: [
      { key: 'docentes', label: 'Docentes (CRUD)' },
      { key: 'asignar_cursos', label: 'Asignación de Cursos' },
      { key: 'asignar_secciones', label: 'Asignar Secciones' },
      { key: 'directores_carrera', label: 'Directores de Carrera' },
    ],
  },
  {
    titulo: 'Calificaciones y Control',
    items: [
      { key: 'notas_pendientes', label: 'Notas Pendientes' },
      { key: 'seguimiento_notas', label: 'Seguimiento de Notas' },
      { key: 'consulta_notas', label: 'Consulta de Notas' },
      { key: 'notas_pasadas', label: 'Notas Pasadas' },
      { key: 'correccion_notas', label: 'Corrección de Notas' },
      { key: 'actas_calificacion', label: 'Actas de Calificación' },
      { key: 'amonestaciones_docentes', label: 'Amonestaciones Docentes' },
    ],
  },
  {
    titulo: 'Grados y Constancias',
    items: [
      { key: 'grado', label: 'Graduados y Egresados' },
      { key: 'titulos_relaciones_materias', label: 'Títulos y Recomendaciones' },
      { key: 'constancias', label: 'Constancias y Documentos' },
    ],
  },
  {
    titulo: 'Secretaría, Mensajería y Sistema',
    items: [
      { key: 'secretaria', label: 'Configuración Secretaría' },
      { key: 'solicitudes_evaluaciones', label: 'Evaluaciones Especiales' },
      { key: 'mensajeria', label: 'Mensajería Interna' },
      { key: 'auditoria', label: 'Auditoría' },
      { key: 'visita', label: 'Registro de Visitas' },
      { key: 'editar_accesos', label: 'Niveles de Acceso (50)' },
      { key: 'valores_predefinidos', label: 'Valores Predefinidos (8)' },
      { key: 'respaldo_bd', label: 'Respaldo de BD' },
    ],
  },
];

function AdminContent() {
  const router = useRouter();
  const sp = useSearchParams();
  const initialMod = sp.get('m') || 'estudiantes';

  const [user, setUser] = useState<any>(null);
  const [carreras, setCarreras] = useState<any[]>([]);
  const [activeTab, setActiveTab] = useState<string>(initialMod);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ msg: string; err: boolean } | null>(null);

  useEffect(() => {
    const m = sp.get('m');
    if (m) setActiveTab(m);
  }, [sp]);

  const notify = (msg: string, isErr = false) => {
    setToast({ msg, err: isErr });
    setTimeout(() => setToast(null), 5000);
  };

  const cargarCarreras = async () => {
    try {
      const r = await fetch('/api/carreras');
      const d = await r.json();
      if (d.ok && Array.isArray(d.carreras)) {
        setCarreras(
          d.carreras.map((c: any) => ({
            ...c,
            id_carrera: c.id_carrera ?? c.id,
            id: c.id ?? c.id_carrera,
            nombre: c.nombre ?? c.nombre_carrera,
            nombre_carrera: c.nombre_carrera ?? c.nombre,
            codigo: c.codigo ?? c.cod_carrera,
            cod_carrera: c.cod_carrera ?? c.codigo,
          }))
        );
      }
    } catch {
      // Ignore
    }
  };

  useEffect(() => {
    Promise.all([
      fetch('/api/auth/me').then((r) => r.json()),
      cargarCarreras(),
    ])
      .then(([me]) => {
        if (!me.ok || (!me.user?.roles?.isAdmin && !me.user?.roles?.isSuperUser)) {
          router.push('/profile-selector');
          return;
        }
        setUser(me.user);
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="min-h-screen flex items-center justify-center bg-slate-50 text-sm">Cargando Panel Administrativo UPTPC...</div>;
  if (!user) return null;

  const renderBody = () => {
    switch (activeTab) {
      case 'estudiantes':
      case 'inscripcion_materias':
        return <EstudiantesInscripcionesTab subMode={activeTab} carreras={carreras} onNotify={notify} />;
      case 'pagos':
        return <PagosTab onNotify={notify} />;
      case 'secciones':
      case 'aprobar_secciones':
        return <SeccionesTab subMode={activeTab} carreras={carreras} onNotify={notify} />;
      case 'carreras':
      case 'asignaturas':
      case 'carrera_materias':
      case 'prelaciones':
        return <PensumCatalogosTab subMode={activeTab} carreras={carreras} onReloadCarreras={cargarCarreras} onNotify={notify} />;
      case 'periodos':
      case 'asistente_periodo':
        return <PeriodosAsistenteTab subMode={activeTab} onNavigateTab={setActiveTab} onNotify={notify} />;
      case 'docentes':
      case 'asignar_cursos':
      case 'asignar_secciones':
      case 'directores_carrera':
        return <DocentesDirectoresTab subMode={activeTab} carreras={carreras} onNotify={notify} />;
      case 'horarios':
      case 'horarios_docentes':
      case 'aulas':
      case 'tipos_horario':
      case 'gestion_horario_personal':
        return <HorariosAulasTab subMode={activeTab} onNotify={notify} />;
      case 'notas_pendientes':
      case 'seguimiento_notas':
      case 'consulta_notas':
      case 'notas_pasadas':
      case 'correccion_notas':
      case 'actas_calificacion':
      case 'amonestaciones_docentes':
        return <NotasAmonestacionesTab subMode={activeTab} carreras={carreras} onNotify={notify} />;
      case 'grado':
      case 'titulos_relaciones_materias':
      case 'constancias':
        return <GradosConstanciasTab subMode={activeTab} carreras={carreras} onNotify={notify} />;
      case 'preinscripciones':
      case 'secretaria':
      case 'solicitudes_evaluaciones':
      case 'asignacion_voceros':
      case 'prosecuciones':
        return <SecretariaAdmisionTab subMode={activeTab} carreras={carreras} onNotify={notify} />;
      case 'auditoria':
      case 'visita':
      case 'editar_accesos':
      case 'valores_predefinidos':
      case 'tipos_pago':
      case 'cod_secciones':
      case 'respaldo_bd':
        return <SeguridadAjustesTab subMode={activeTab} carreras={carreras} onNotify={notify} />;
      case 'mensajeria':
        return <MensajeriaPanel />;
      default:
        return <EstudiantesInscripcionesTab subMode="estudiantes" carreras={carreras} onNotify={notify} />;
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800">
      <RoleNavbar
        user={user}
        activeModule="admin"
        roleTitle={user.roles?.isSuperUser ? 'SUPER ADMINISTRADOR' : 'ADMINISTRADOR'}
        roleBadgeColor="bg-blue-100 text-blue-900 border-blue-200"
      />

      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-6 flex flex-col lg:flex-row gap-6">
        {/* Sidebar de Módulos */}
        <aside className="lg:w-72 shrink-0 space-y-3">
          <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs space-y-3">
            <div className="flex flex-wrap gap-1.5">
              <Link href="/carga-masiva" className="px-2.5 py-1 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg text-[11px] font-bold">Carga Masiva CSV</Link>
              <Link href="/acciones-rapidas" className="px-2.5 py-1 bg-amber-50 border border-amber-200 text-amber-800 rounded-lg text-[11px] font-bold">Acciones Rápidas</Link>
              <Link href="/pnf-certificaciones" className="px-2.5 py-1 bg-cyan-50 border border-cyan-200 text-cyan-800 rounded-lg text-[11px] font-bold">Certificaciones PNF</Link>
              {user.roles?.isSuperUser && (
                <Link href="/super-user" className="px-2.5 py-1 bg-purple-50 border border-purple-200 text-purple-800 rounded-lg text-[11px] font-bold">Panel Super User</Link>
              )}
            </div>

            {/* Selector rápido móvil */}
            <div className="lg:hidden">
              <select value={activeTab} onChange={(e) => setActiveTab(e.target.value)} className="w-full px-3 py-2 border rounded-lg text-xs font-bold bg-white">
                {MENU_GROUPS.map((g) => (
                  <optgroup key={g.titulo} label={g.titulo}>
                    {g.items.map((it) => <option key={it.key} value={it.key}>{it.label}</option>)}
                  </optgroup>
                ))}
              </select>
            </div>

            <div className="hidden lg:block space-y-4 max-h-[75vh] overflow-y-auto pr-1">
              {MENU_GROUPS.map((g) => (
                <div key={g.titulo} className="space-y-1">
                  <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 px-2">{g.titulo}</div>
                  {g.items.map((it) => (
                    <button
                      key={it.key}
                      onClick={() => setActiveTab(it.key)}
                      className={`w-full text-left px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                        activeTab === it.key
                          ? 'bg-blue-700 text-white shadow-xs'
                          : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {it.label}
                    </button>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </aside>

        {/* Área Principal */}
        <section className="flex-1 min-w-0 space-y-4">
          {toast && (
            <div className={`p-3.5 rounded-xl border text-xs font-bold shadow-xs ${toast.err ? 'bg-red-50 border-red-200 text-red-800' : 'bg-emerald-50 border-emerald-200 text-emerald-800'}`}>
              {toast.msg}
            </div>
          )}
          {renderBody()}
        </section>
      </div>
    </div>
  );
}

export default function AdminPage() {
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center bg-slate-50 text-sm">Cargando...</div>}>
      <AdminContent />
    </Suspense>
  );
}
