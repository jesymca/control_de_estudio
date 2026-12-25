'use client';

export async function apiGet<T = any>(url: string): Promise<T> {
  const res = await fetch(url, { cache: 'no-store' });
  const data = await res.json();
  if (!res.ok || !data.ok) {
    throw new Error(data.error || `Error HTTP ${res.status}`);
  }
  return data;
}

export async function apiPost<T = any>(url: string, body: any): Promise<T> {
  const isForm = typeof FormData !== 'undefined' && body instanceof FormData;
  const res = await fetch(url, {
    method: 'POST',
    headers: isForm ? undefined : { 'Content-Type': 'application/json' },
    body: isForm ? body : JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok || !data.ok) {
    throw new Error(data.error || `Error HTTP ${res.status}`);
  }
  return data;
}

export function crudPost(entity: string, action: string, data: any) {
  return apiPost('/api/crud', { entity, action, data });
}

export function academicoPost(action: string, payload: Record<string, any> = {}) {
  return apiPost('/api/academico', { action, ...payload });
}

export function printDocumentHtml(title: string, bodyHtml: string) {
  const win = window.open('', '_blank', 'width=900,height=720');
  if (!win) return;
  win.document.write(`<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <title>${title}</title>
  <style>
    body { font-family: Arial, sans-serif; color: #111827; padding: 28px; font-size: 12px; }
    .header { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #1e3a8a; padding-bottom: 12px; margin-bottom: 18px; }
    .header h1 { font-size: 16px; margin: 0; color: #1e3a8a; }
    table { width: 100%; border-collapse: collapse; margin-top: 12px; }
    th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; }
    th { background: #eff6ff; font-weight: bold; }
    .box { border: 1px solid #cbd5e1; border-radius: 6px; padding: 12px; margin: 12px 0; background: #f8fafc; }
    .sign { margin-top: 56px; display: flex; justify-content: space-around; text-align: center; }
    .sign div { width: 230px; border-top: 1px solid #334155; padding-top: 6px; font-size: 11px; }
    @media print { .no-print { display: none; } }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <h1>UPTPC • Universidad Politécnica Territorial de Puerto Cabello</h1>
      <div>Departamento de Control de Estudios</div>
    </div>
    <button class="no-print" onclick="window.print()" style="padding:8px 14px;background:#1d4ed8;color:#fff;border:none;border-radius:6px;cursor:pointer;font-weight:bold;">Imprimir / Guardar PDF</button>
  </div>
  ${bodyHtml}
</body>
</html>`);
  win.document.close();
}

export const DIAS_SEMANA = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
