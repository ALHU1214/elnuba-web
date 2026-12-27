// ¿Hace falta publicar hoy? (27-dic-2026, Álvaro: «que no se publique todos los días, solo cuando cambie en la ficha»).
// La publicación de cada día lee la ficha de Google y, con este script, compara lo que la web enseñaría hoy con lo que
// ya está publicado (https://elnuba.com/huella.txt). Si es igual, no se construye ni se publica nada.
//
// La «huella» es todo lo de la web que cambia sin tocar el código:
//  - los días especiales que no han pasado (salen de la ficha y van en los datos para Google);
//  - cuáles caen en los próximos 7 días (franja amarilla) y en los próximos 31 (lista del horario). Aunque nadie toque
//    la ficha, un festivo entra solo en la franja cuando se acerca, y entonces sí hay que publicar;
//  - el año del pie.
// Las ventanas de 7 y 31 días son las de src/data/cierres.ts: si cambian allí, cambiarlas aquí.
//
// Ante la duda se publica: al subir un cambio, al lanzarla a mano o si no se puede leer la huella publicada.
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export function huella(dias, hoy) {
  const tope = (n) => {
    const limite = new Date(`${hoy}T12:00:00Z`);
    limite.setUTCDate(limite.getUTCDate() + n);
    return limite.toISOString().slice(0, 10);
  };
  const [franja, lista] = [tope(7), tope(31)];
  const lineas = dias
    .filter((d) => d.fecha >= hoy)
    .sort((a, b) => a.fecha.localeCompare(b.fecha))
    .map((d) => [d.fecha, d.horas ?? 'cerrado', d.fecha <= franja ? 'franja' : '', d.fecha <= lista ? 'lista' : ''].join('|'));
  return [`año ${hoy.slice(0, 4)}`, ...lineas].join('\n') + '\n';
}

async function principal() {
  const hoy = new Intl.DateTimeFormat('en-CA', { timeZone: 'Atlantic/Canary' }).format(new Date());
  const { dias } = JSON.parse(readFileSync(new URL('../src/data/cierres.json', import.meta.url), 'utf8'));
  const nueva = huella(dias, hoy);
  // Se publica junto a la web, para compararla mañana
  writeFileSync(new URL('../public/huella.txt', import.meta.url), nueva);

  let publicar = true;
  let motivo = 'se ha subido un cambio o se ha lanzado a mano';
  if (process.env.GITHUB_EVENT_NAME === 'schedule') {
    try {
      const url = process.env.HUELLA_URL || 'https://elnuba.com/huella.txt';
      const r = await fetch(`${url}?t=${Date.now()}`, { signal: AbortSignal.timeout(20000) });
      if (!r.ok) throw new Error(`respondió ${r.status}`);
      publicar = (await r.text()).replace(/\r/g, '') !== nueva;
      motivo = publicar ? 'la web enseñaría algo distinto' : 'no ha cambiado nada';
    } catch (e) {
      motivo = `no se pudo leer la huella publicada (${e.message})`;
    }
  }

  console.log(`${publicar ? 'Se publica' : 'No se publica'}: ${motivo}.`);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `publicar=${publicar}\n`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await principal();
