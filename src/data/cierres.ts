// Días cerrados y horarios especiales que Álvaro marca en la ficha de Google (6-dic-2026). Los trae
// scripts/cierres-google.mjs a cierres.json al publicar (cada día); hasta que Google apruebe el acceso a la API, se
// escriben a mano en cierres.json. Aquí se preparan para la web y para los datos de Google.
import datos from './cierres.json';

export type DiaEspecial = { fecha: string; horas: string | null };
const ZONA = 'Atlantic/Canary';

// Hoy en Canarias, como "AAAA-MM-DD"
export const hoyCanarias = () => new Intl.DateTimeFormat('en-CA', { timeZone: ZONA }).format(new Date());

// Solo los que no han pasado (la web se construye cada día; en el navegador se vuelve a filtrar por si acaso)
export const diasEspeciales: DiaEspecial[] = (datos.dias as DiaEspecial[]).filter((d) => d.fecha >= hoyCanarias());

// Los que caen en los próximos N días (la web se vuelve a construir cada día, así que entran solos cuando toca):
// la franja de arriba avisa de la semana que viene; la lista del horario, del mes que viene.
const dentroDe = (dias: number) => {
  const limite = new Date(`${hoyCanarias()}T12:00:00Z`);
  limite.setUTCDate(limite.getUTCDate() + dias);
  const tope = limite.toISOString().slice(0, 10);
  return diasEspeciales.filter((d) => d.fecha <= tope);
};
export const diasBarra = dentroDe(7);
export const diasLista = dentroDe(31);

// "jueves 25 de diciembre"
export const fechaLarga = (fecha: string) =>
  new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${fecha}T12:00:00Z`));

// "cerrado" o "de 9:00 a 13:00"
export const textoDia = (d: DiaEspecial) => (d.horas ? `de ${d.horas.replace(/ – /g, ' a ')}` : 'cerrado');

// Para los datos de Google (openingHoursSpecification): un día cerrado va con apertura y cierre a las 00:00
export const diasEspecialesLd = diasEspeciales.flatMap((d) => {
  const tramos = d.horas ? d.horas.split(' y ').map((t) => t.split(' – ')) : [['0:00', '0:00']];
  return tramos.map(([a, c]) => ({
    '@type': 'OpeningHoursSpecification', validFrom: d.fecha, validThrough: d.fecha, opens: a.padStart(5, '0'), closes: c.padStart(5, '0'),
  }));
});
