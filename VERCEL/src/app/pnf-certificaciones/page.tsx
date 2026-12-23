import { redirect } from 'next/navigation';
import { getSession } from '@/lib/auth';
import RoleNavbar from '@/components/RoleNavbar';

export const dynamic = 'force-dynamic';

export default async function PnfCertificacionesPage() {
  const session = await getSession();
  if (!session) {
    redirect('/');
  }
  if (!session.roles?.isAdmin && !session.roles?.isSuperUser) {
    redirect('/profile-selector');
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <RoleNavbar
        user={session}
        activeModule="pnf-certificaciones"
        roleTitle={session.roles.isAdmin ? 'ADMINISTRADOR' : 'SUPER USUARIO'}
      />
      <main className="flex-1 flex flex-col">
        <iframe
          src="/pnf-ui.html"
          title="Certificaciones y Grados PNF"
          className="w-full flex-1 border-0"
          style={{ minHeight: 'calc(100vh - 64px)' }}
        />
      </main>
    </div>
  );
}
