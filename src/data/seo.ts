// Datos estructurados (JSON-LD) y páginas para buscadores e IA (13-nov-2026).
// Mismo criterio que aimanganell.com: un grafo con la empresa, la web y cada página, unido por @id,
// y la ficha de la empresa entera en todas las páginas. Solo datos reales que también se ven en la web.
// Lo que falta (horario, condiciones) se añade solo cuando se rellene en negocio.ts.
import { negocio, islas, horarioTramos, horarioLd } from './negocio';
import { diasEspecialesLd } from './cierres';
import { familiasPara } from './catalogo';

// Páginas que se ofrecen a Google y a las IA (sitemap.xml y llms.txt). Las legales y la 404 no: llevan noindex.
export const paginas = [
  { ruta: '/', nombre: 'Inicio', resumen: 'Qué distribuye ELNUBA, para quién, cómo se pide y preguntas frecuentes.' },
  { ruta: '/colegios/', nombre: 'Colegios', resumen: 'Material escolar, libros de texto y material de dibujo y pintura para colegios y centros educativos.' },
  { ruta: '/empresas-y-organismos/', nombre: 'Empresas y organismos', resumen: 'Material de oficina, folios, archivo, tóner y cartuchos para empresas, despachos y organismos públicos.' },
  { ruta: '/nosotros/', nombre: 'Nosotros', resumen: 'Quiénes somos: más de 35 años distribuyendo papelería desde Los Majuelos (La Laguna), para quién trabajamos, qué vendemos y nuestra tienda.' },
  { ruta: '/contacto/', nombre: 'Contacto', resumen: 'Teléfono, correo, dirección y cómo llegar.' },
];

export const descripcionNegocio =
  'Distribución de papelería, material escolar y de oficina desde Los Majuelos (La Laguna, Tenerife) para colegios, empresas y organismos públicos de todas las islas Canarias.';

// 24-dic-2026: la ficha exacta de Google (su número de ficha), no una búsqueda, para que Google una la web con ella sin dudas
const fichaGoogle = 'https://www.google.com/maps?cid=11145478929914445390';

// Servicio principal de cada página de cliente (va en su propia página y la ficha de la empresa apunta a él)
export const servicios = {
  colegios: { nombre: 'Suministro de material escolar a colegios y centros educativos', descripcion: 'Material escolar, libros de texto y material de dibujo y pintura para colegios públicos y privados. Presupuesto por artículo y entrega en centros de las ocho islas Canarias.', publico: 'Colegios y centros educativos' },
  empresas: { nombre: 'Suministro de material de oficina a empresas y organismos públicos', descripcion: 'Material de oficina, folios, archivo, tóner y cartuchos para empresas, despachos y organismos públicos, con entrega en oficinas de las ocho islas Canarias.', publico: 'Empresas, despachos y organismos públicos' },
};
export type Servicio = (typeof servicios)[keyof typeof servicios];

// canonica vacía (la 404, 20-nov-2026): sin nodo de página, que apuntaba a /404/, una dirección que no existe
export function grafo(o: { inicio: string; canonica?: string; titulo: string; descripcion: string; logo: string; imagen: string; url: (r: string) => string; modificado?: string; servicio?: Servicio; tipo?: string }) {
  const d = negocio.direccion;
  const idNegocio = `${o.inicio}#negocio`;
  const idWeb = `${o.inicio}#web`;

  const negocioLd = {
    '@type': 'Store',
    '@id': idNegocio,
    name: negocio.nombre,
    alternateName: negocio.nombreCompleto,
    legalName: negocio.razonSocial,
    taxID: negocio.cif,
    description: descripcionNegocio,
    url: o.inicio,
    logo: { '@type': 'ImageObject', url: o.logo, width: 1200, height: 448 },
    image: o.imagen,
    telephone: negocio.telefonoE164,
    email: negocio.email,
    address: {
      '@type': 'PostalAddress',
      streetAddress: `${d.calle}, ${d.zona}`,
      postalCode: d.cp,
      addressLocality: d.localidad,
      addressRegion: d.provincia,
      addressCountry: 'ES',
    },
    hasMap: fichaGoogle,
    areaServed: { '@type': 'AdministrativeArea', name: 'Islas Canarias', containsPlace: islas.map((name) => ({ '@type': 'Place', name })) },
    contactPoint: {
      '@type': 'ContactPoint',
      contactType: 'sales',
      telephone: negocio.telefonoE164,
      email: negocio.email,
      areaServed: 'ES',
      availableLanguage: 'es',
    },
    // Horario de Los Majuelos (16-nov-2026); sale también en el pie y en Contacto
    openingHoursSpecification: [...horarioLd(horarioTramos), ...diasEspecialesLd], // 6-dic-2026: más los días especiales de la ficha (cierres.ts)
    paymentAccepted: 'Tarjeta de crédito, tarjeta de débito, pago con el móvil',
    amenityFeature: [
      { '@type': 'LocationFeatureSpecification', name: 'Entrada accesible para personas con movilidad reducida', value: true },
      { '@type': 'LocationFeatureSpecification', name: 'Aseos accesibles para personas con movilidad reducida', value: true },
      { '@type': 'LocationFeatureSpecification', name: 'Aparcamiento propio', value: false },
    ],
    makesOffer: [
      { '@type': 'Offer', itemOffered: { '@type': 'Service', '@id': `${o.url('/colegios/')}#servicio`, name: servicios.colegios.nombre, url: o.url('/colegios/') } },
      { '@type': 'Offer', itemOffered: { '@type': 'Service', '@id': `${o.url('/empresas-y-organismos/')}#servicio`, name: servicios.empresas.nombre, url: o.url('/empresas-y-organismos/') } },
      { '@type': 'Offer', itemOffered: { '@type': 'Service', name: 'Fotocopias, encuadernación y plastificado en la tienda de Los Majuelos' } },
      { '@type': 'Offer', itemOffered: { '@type': 'Service', name: 'Entrega a domicilio en tu colegio u oficina' } },
      { '@type': 'Offer', itemOffered: { '@type': 'Service', name: 'Reparto a todas las islas Canarias' } },
      { '@type': 'Offer', itemOffered: { '@type': 'Service', name: 'Recogida de pedidos en el almacén de Los Majuelos' } },
    ],
    // 20-nov-2026: cada familia con sus artículos en el texto, no como Product. Un Product sin precio ni valoraciones
    // da error en Google ("Fragmentos de productos: debe especificarse offers, review o aggregateRating"): eran 30 errores.
    hasOfferCatalog: {
      '@type': 'OfferCatalog',
      name: 'Qué distribuimos',
      itemListElement: familiasPara().map((f) => ({
        '@type': 'OfferCatalog',
        name: f.nombre,
        description: f.productos.map((x, n) => (n ? x.charAt(0).toLowerCase() + x.slice(1) : x)).join(', ') + '.',
      })),
    },
    sameAs: [negocio.instagram, negocio.facebook],
  };

  const webLd = {
    '@type': 'WebSite',
    '@id': idWeb,
    url: o.inicio,
    name: negocio.nombre,
    alternateName: negocio.nombreCompleto,
    inLanguage: 'es-ES',
    publisher: { '@id': idNegocio },
  };

  const paginaLd: Record<string, unknown> = {
    '@type': o.tipo ?? 'WebPage',
    '@id': `${o.canonica}#pagina`,
    url: o.canonica,
    name: o.titulo,
    description: o.descripcion,
    inLanguage: 'es-ES',
    isPartOf: { '@id': idWeb },
    about: { '@id': idNegocio },
    author: { '@id': idNegocio },
    publisher: { '@id': idNegocio },
    primaryImageOfPage: o.imagen,
  };
  if (o.modificado) paginaLd.dateModified = o.modificado;

  if (!o.canonica) return { '@context': 'https://schema.org', '@graph': [negocioLd, webLd] };
  const nodos: Record<string, unknown>[] = [negocioLd, webLd, paginaLd];
  if (o.servicio) {
    const idServicio = `${o.canonica}#servicio`;
    paginaLd.mainEntity = { '@id': idServicio };
    nodos.push({
      '@type': 'Service',
      '@id': idServicio,
      name: o.servicio.nombre,
      description: o.servicio.descripcion,
      url: o.canonica,
      provider: { '@id': idNegocio },
      areaServed: negocioLd.areaServed,
      audience: { '@type': 'Audience', audienceType: o.servicio.publico },
    });
  }
  return { '@context': 'https://schema.org', '@graph': nodos };
}
