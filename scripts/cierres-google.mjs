// Días cerrados y horarios especiales de la ficha de Google de ELNUBA → src/data/cierres.json (6-dic-2026, Álvaro:
// "que los días que aviso en Google Business Profile que están cerrados aparezcan también en la web").
// Lo ejecuta la publicación de GitHub (.github/workflows/publicar.yml) antes de construir la web: cada día de madrugada y
// cada vez que se sube un cambio.
//
// Usa la API de Perfil de Empresa en Google (Business Profile), la de los dueños y gestores de la ficha: lee el horario
// especial de la ficha que gestiona Álvaro. Es gratis. No se usa la Places API (Google Maps Platform) porque sus
// condiciones no dejan guardar sus datos en la web ni enseñarlos sin el logo de Google, y esta web se construye y los
// deja escritos en las páginas (revisado el 6-dic-2026).
//
// Necesita (en GitHub, Settings > Secrets and variables > Actions):
//  - secretos GBP_CLIENT_ID, GBP_CLIENT_SECRET y GBP_REFRESH_TOKEN: el cliente OAuth del proyecto de Google Cloud
//    «ELNUBA web» y el permiso que Álvaro da una vez con su cuenta (ámbito business.manage, solo se usa para leer);
//  - variable GBP_LOCATION ("locations/123…"): la ficha. Si falta, se busca la que se llama ELNUBA y se escribe en el
//    registro para ponerla.
// El acceso a la API lo tiene que aprobar Google: pedido el 6-dic-2026 (caso 1-6269000042379, 7-10 días hábiles).
// Mientras no esté, cierres.json se rellena a mano y este script lo deja como está.
// Si falta algo o Google falla, deja cierres.json como estaba y la web se publica igual (nunca rompe la publicación).
import { writeFileSync } from 'node:fs';

const { GBP_CLIENT_ID, GBP_CLIENT_SECRET, GBP_REFRESH_TOKEN } = process.env;
const salida = new URL('../src/data/cierres.json', import.meta.url);

if (!GBP_CLIENT_ID || !GBP_CLIENT_SECRET || !GBP_REFRESH_TOKEN) {
  console.log('Sin las claves de la ficha de Google: cierres.json se queda como está.');
  process.exit(0);
}

const iso = (d) => `${d.year}-${String(d.month).padStart(2, '0')}-${String(d.day).padStart(2, '0')}`;
// En la API, la hora 0 y los minutos 0 no vienen escritos
const hora = (t = {}) => `${t.hours ?? 0}:${String(t.minutes ?? 0).padStart(2, '0')}`;
const hoy = new Intl.DateTimeFormat('en-CA', { timeZone: 'Atlantic/Canary' }).format(new Date());

async function pedir(url, opciones) {
  const r = await fetch(url, opciones);
  if (!r.ok) throw new Error(`${new URL(url).pathname}: Google respondió ${r.status} ${await r.text()}`);
  return r.json();
}

try {
  // 1. Permiso de un rato a partir del permiso permanente que dio Álvaro
  const { access_token } = await pedir('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: GBP_CLIENT_ID, client_secret: GBP_CLIENT_SECRET, refresh_token: GBP_REFRESH_TOKEN, grant_type: 'refresh_token' }),
  });
  const cabeceras = { Authorization: `Bearer ${access_token}` };

  // 2. La ficha de ELNUBA (si no está apuntada, se busca entre las que gestiona la cuenta)
  let ficha = process.env.GBP_LOCATION || '';
  if (!ficha) {
    const { accounts = [] } = await pedir('https://mybusinessaccountmanagement.googleapis.com/v1/accounts', { headers: cabeceras });
    for (const cuenta of accounts) {
      const { locations = [] } = await pedir(
        `https://mybusinessbusinessinformation.googleapis.com/v1/${cuenta.name}/locations?readMask=name,title&pageSize=100`, { headers: cabeceras });
      const elnuba = locations.find((l) => /elnuba/i.test(l.title ?? ''));
      if (elnuba) { ficha = elnuba.name; break; }
    }
    if (!ficha) throw new Error('no encuentro la ficha de ELNUBA entre las que gestiona la cuenta');
    console.log(`Ficha de ELNUBA: ${ficha} (ponlo en la variable GBP_LOCATION)`);
  }

  // 3. Su horario especial. Un día marcado como cerrado = cerrado; si no, sus tramos ("9:00 – 14:00")
  const { specialHours } = await pedir(
    `https://mybusinessbusinessinformation.googleapis.com/v1/${ficha}?readMask=specialHours`, { headers: cabeceras });
  const porDia = new Map();
  for (const p of specialHours?.specialHourPeriods ?? []) {
    const fecha = iso(p.startDate);
    if (fecha < hoy) continue;
    const dia = porDia.get(fecha) ?? { fecha, cerrado: false, tramos: [] };
    if (p.closed) dia.cerrado = true;
    else dia.tramos.push(`${hora(p.openTime)} – ${hora(p.closeTime)}`);
    porDia.set(fecha, dia);
  }
  const dias = [...porDia.values()]
    .map((d) => ({ fecha: d.fecha, horas: d.cerrado || !d.tramos.length ? null : d.tramos.join(' y ') }))
    .sort((a, b) => a.fecha.localeCompare(b.fecha));

  writeFileSync(salida, JSON.stringify({ origen: 'ficha de Google', consultado: new Date().toISOString(), dias }, null, 2) + '\n');
  console.log(dias.length ? `Días especiales: ${JSON.stringify(dias)}` : 'Sin días especiales en la ficha.');
} catch (e) {
  console.log(`No se pudo leer el horario de la ficha de Google; cierres.json se queda como está. Motivo: ${e.message}`);
}
