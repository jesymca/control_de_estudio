'use client';

import { Suspense, useEffect, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';

function RecuperarContent() {
  const sp = useSearchParams();
  const tokenParam = sp.get('token') || '';
  const [token, setToken] = useState(tokenParam);
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => { if (tokenParam) setToken(tokenParam); }, [tokenParam]);

  const solicitar = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setFeedback(null);
    const res = await fetch('/api/auth/recover', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'request', identifier }),
    });
    const d = await res.json();
    setFeedback({ ok: Boolean(d.ok), text: d.ok ? `${d.message}${d.maskedEmail ? ` (${d.maskedEmail})` : ''}` : d.error });
    setLoading(false);
  };

  const restablecer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password !== confirm) {
      setFeedback({ ok: false, text: 'Las contraseñas no coinciden.' });
      return;
    }
    setLoading(true);
    setFeedback(null);
    const res = await fetch('/api/auth/recover', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'reset', token, password }),
    });
    const d = await res.json();
    setFeedback({ ok: Boolean(d.ok), text: d.ok ? d.message : d.error });
    setLoading(false);
  };

  return (
    <main className="min-h-screen flex items-center justify-center p-4 bg-gradient-to-br from-blue-50 via-slate-50 to-indigo-50">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-xl border border-blue-100 overflow-hidden">
        <div className="bg-blue-50/60 p-6 text-center border-b border-blue-100">
          <Image src="/img/control_estudios.png" alt="UPTPC" width={72} height={72} className="mx-auto mb-2 h-auto" />
          <h1 className="text-lg font-extrabold text-blue-950">Recuperar Contraseña</h1>
          <p className="text-xs text-slate-500">UPTPC • Control de Estudios</p>
        </div>

        <div className="p-6 space-y-4">
          {feedback && (
            <div className={`p-3 rounded-lg text-xs border ${feedback.ok ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-red-50 border-red-200 text-red-700'}`}>
              {feedback.text}
            </div>
          )}

          {!tokenParam ? (
            <form onSubmit={solicitar} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">Cédula o Correo Electrónico</label>
                <input
                  type="text"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="Ej: 12345678 o usuario@gmail.com"
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300"
                />
              </div>
              <button type="submit" disabled={loading} className="w-full py-2.5 bg-blue-700 hover:bg-blue-800 text-white text-sm font-bold rounded-lg cursor-pointer">
                {loading ? 'Procesando...' : 'Solicitar Enlace de Recuperación'}
              </button>
            </form>
          ) : (
            <form onSubmit={restablecer} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">Nueva Contraseña</label>
                <input type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">Confirmar Contraseña</label>
                <input type="password" required minLength={6} value={confirm} onChange={(e) => setConfirm(e.target.value)} className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300" />
              </div>
              <button type="submit" disabled={loading} className="w-full py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-bold rounded-lg cursor-pointer">
                {loading ? 'Guardando...' : 'Restablecer Contraseña'}
              </button>
            </form>
          )}

          <div className="text-center pt-2">
            <Link href="/" className="text-xs font-semibold text-blue-700 hover:underline">Volver a Iniciar Sesión</Link>
          </div>
        </div>
      </div>
    </main>
  );
}

export default function RecuperarPasswordPage() {
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center">Cargando...</div>}>
      <RecuperarContent />
    </Suspense>
  );
}
