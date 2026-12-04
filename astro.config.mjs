import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';

// Dominio definitivo: elnuba.es (4-dic-2026; elnuba.com redirigirá aquí)
// 10-nov-2026: la versión de prueba de GitHub Pages pasa SITE_URL y BASE_PATH (ver .github/workflows/publicar.yml).
// Sin ellas (en local y en el dominio definitivo) la web va en la raíz. Rutas internas siempre con ruta() de src/lib/ruta.ts.
export default defineConfig({
  site: process.env.SITE_URL || 'https://elnuba.es',
  base: process.env.BASE_PATH || '/',
  // 13-nov-2026: sin el plugin de sitemap; robots.txt, sitemap.xml y llms.txt salen de src/pages/*.ts
  devToolbar: { enabled: false },
  // La hoja de estilos (8 KB comprimida) va dentro de cada página: el móvil pinta antes, sin esperar otra descarga (9-nov-2026)
  build: { inlineStylesheets: 'always' },
  vite: { plugins: [tailwindcss()] },
});
