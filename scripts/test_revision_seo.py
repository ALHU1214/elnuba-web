import tempfile, unittest
from pathlib import Path
from revision_seo import BASE, RUTAS, revisar

NOINDEX = '<meta name="robots" content="noindex">'

class Revision(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root=Path(tmp.name)
        (self.root/"robots.txt").write_text("User-agent: *\nAllow: /\nSitemap: "+BASE+"/sitemap.xml")
        (self.root/"sitemap.xml").write_text('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+''.join(f'<url><loc>{BASE}{r}</loc></url>' for r in RUTAS)+'</urlset>')
        for r in RUTAS:
            f=self.root/r.strip("/")/"index.html"
            f.parent.mkdir(exist_ok=True)
            f.write_text(f'<title>{r}</title><meta name="description" content="Texto {r}"><script type="application/ld+json">{{"@type":"WebPage"}}</script><link rel="canonical" href="{BASE}{r}"><h1><span>Empresa</span></h1>')
        self.f=self.root/"index.html"
    def critico(self, *textos):
        """Todo lo que hay es crítico (y es justo eso, si se dice)."""
        criticos, avisos = revisar(self.root)
        self.assertTrue(criticos)
        if textos:
            self.assertEqual((criticos, avisos), (list(textos), []))
    def aviso(self, *textos):
        criticos, avisos = revisar(self.root)
        self.assertEqual(criticos, [])
        self.assertTrue(avisos)
        if textos:
            self.assertEqual(avisos, list(textos))
    def bien(self):
        self.assertEqual(revisar(self.root), ([], []))
    def test_correcto(self):
        self.bien()
    def test_criticos(self):
        original=self.f.read_text()
        for antes, despues in (("<h1>", NOINDEX+"<h1>"), ("<title>/</title>", ""), ("<title>/</title>", "<title> </title>"),
                               ("<h1>", '<link rel="canonical" href="/"><h1>'), (BASE+"/", "https://elnuba.es/")):
            with self.subTest(despues=despues):
                self.f.write_text(original.replace(antes, despues))
                self.critico()
    def test_avisos(self):
        original=self.f.read_text()
        for antes, despues in (("<h1>", "<h1>Otro</h1><h1>"), ("<h1>", "<title>Otro</title><h1>"), ('name="description"', ""),
                               (f'<link rel="canonical" href="{BASE}/">', "")):
            with self.subTest(despues=despues):
                self.f.write_text(original.replace(antes, despues))
                self.aviso()
    def test_sitemap(self):
        (self.root/"sitemap.xml").write_text("incorrecto")
        self.critico()
    def test_ausente(self):
        self.f.unlink()
        self.critico("/ HTML ausente")
    def test_robots(self):
        with (self.root/"robots.txt").open("a") as f:
            f.write("\nDisallow: /\n")
        self.critico()
    def test_repetido(self):
        self.f.write_text(self.f.read_text().replace('<title>/','<title>/colegios/'))
        self.aviso("/colegios/ título igual que en /")
    def test_robots_parcial(self):
        original=(self.root/"robots.txt").read_text()
        for regla in ("/colegios/", "/*", "/col*", "/colegios/$"):
            with self.subTest(regla=regla):
                (self.root/"robots.txt").write_text(original+"\nDisallow: "+regla+"\n")
                self.assertIn("/colegios/ bloqueada en robots.txt", revisar(self.root)[0])
        for regla in ("", "/otra/"):
            with self.subTest(regla=regla):
                (self.root/"robots.txt").write_text(original+"\nDisallow: "+regla+"\n")
                self.bien()
    def test_icono_con_titulo(self):
        self.f.write_text(self.f.read_text()+"<svg><title>Icono</title></svg>")
        self.bien()
    def test_pagina_nueva_en_sitemap(self):
        mapa=self.root/"sitemap.xml"
        mapa.write_text(mapa.read_text().replace("</urlset>", f"<url><loc>{BASE}/nueva/</loc></url></urlset>"))
        self.critico("/nueva/ HTML ausente")
        (self.root/"nueva").mkdir()
        (self.root/"nueva/index.html").write_text(self.f.read_text().replace(BASE+"/", BASE+"/nueva/")
            .replace("<title>/", "<title>/nueva/").replace("Texto /", "Texto /nueva/"))
        self.bien()
    def test_otro_dominio_en_sitemap(self):
        mapa=self.root/"sitemap.xml"
        mapa.write_text(mapa.read_text().replace("</urlset>", "<url><loc>https://elnuba.es/</loc></url></urlset>"))
        self.aviso()
    def test_descripcion_repetida(self):
        self.f.write_text(self.f.read_text().replace("Texto /", "Texto /colegios/"))
        self.aviso("/colegios/ descripción igual que en /")
    def test_datos_estructurados(self):
        original=self.f.read_text()
        for cambio in ("{", ""):
            with self.subTest(cambio=cambio):
                self.f.write_text(original.replace('{"@type":"WebPage"}', cambio))
                self.aviso("/ datos estructurados no válidos")
    def test_legales(self):
        (self.root/"privacidad").mkdir()
        legal=self.root/"privacidad/index.html"
        legal.write_text("<title>Privacidad</title>"+NOINDEX)
        self.bien()
        legal.write_text("<title>Privacidad</title>")
        self.aviso("/privacidad/ ha perdido el noindex")

if __name__=="__main__":
    unittest.main()
