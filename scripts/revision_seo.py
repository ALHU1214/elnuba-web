"""Revisión local del HTML estático de ELNUBA, sin red ni credenciales.

Se pasa a dist/ después de construir la web: python scripts/revision_seo.py
Revisa las páginas de RUTAS y cualquier otra que se añada al sitemap. Dos niveles:
- Crítico: puede sacar páginas de Google (no están, van bloqueadas, sin título, con otra canónica o sin sitemap).
  Para la publicación.
- Aviso: se puede mejorar, pero no hace daño ya (una descripción repetida, por ejemplo). Se publica igual, para no
  dejar sin actualizar los horarios.
"""
from html.parser import HTMLParser
from pathlib import Path
import xml.etree.ElementTree as ET
import json, os, re, sys

BASE = "https://elnuba.com"
RUTAS = ("/", "/colegios/", "/empresas-y-organismos/", "/nosotros/", "/contacto/")
# Las legales van con noindex a propósito (ver src/layouts/Base.astro)
SIN_INDEXAR = ("/aviso-legal/", "/privacidad/")

class Pagina(HTMLParser):
    def __init__(self):
        super().__init__()
        self.titulos, self.h1, self.descripciones, self.canonicas, self.robots = [], [], [], [], []
        self.datos = []
        self.actual = None
        self.svg = 0

    def handle_starttag(self, tag, attrs):
        a = {k:v or "" for k,v in attrs}
        if tag == "svg":
            self.svg += 1
        if tag == "script" and a.get("type","").lower() == "application/ld+json":
            self.actual = self.datos
            self.actual.append("")
        # El <title> de un icono SVG no es el título de la página
        if tag == "h1" or (tag == "title" and not self.svg):
            self.actual = self.titulos if tag == "title" else self.h1
            self.actual.append("")
        if tag == "meta":
            name = a.get("name","").lower()
            if name == "description":
                self.descripciones.append(a.get("content",""))
            if name in ("robots", "googlebot"):
                self.robots.append(a.get("content","").lower())
        if tag == "link" and "canonical" in a.get("rel","").lower().split():
            self.canonicas.append(a.get("href",""))

    def handle_endtag(self, tag):
        if tag == "svg":
            self.svg = max(0, self.svg-1)
        if tag in ("h1","script") or (tag == "title" and not self.svg):
            self.actual = None

    def handle_data(self, text):
        if self.actual is not None:
            self.actual[-1] += text

def leer(root, ruta):
    archivo = root/ruta.strip("/")/"index.html"
    if not archivo.is_file():
        return None
    p = Pagina()
    p.feed(archivo.read_text(encoding="utf-8"))
    p.close()
    return p

def bloqueadas(robots, rutas):
    """Rutas que coinciden con algún Disallow, sea para el buscador que sea."""
    reglas = re.findall(r"(?im)^\s*disallow:[ \t]*([^\s#]+)", robots)
    patrones = [re.escape(x).replace(r"\*", ".*").replace(r"\$", "$") for x in reglas]
    return [r for r in rutas if any(re.match(x, r) for x in patrones)]

def revisar(root):
    """Devuelve (críticos, avisos)."""
    criticos, avisos, titulos, descripciones = [], [], {}, {}
    try:
        urls = {e.text for e in ET.parse(root/"sitemap.xml").iterfind(".//{*}loc")}
    except (OSError, ET.ParseError):
        criticos.append("Sitemap ausente o XML no válido")
        urls = set()
    ajenas = sorted(u or "(vacía)" for u in urls if not (u or "").startswith(BASE+"/"))
    avisos += ["Dirección de otro dominio en el sitemap: "+u for u in ajenas]
    nuevas = sorted(u[len(BASE):] for u in urls if u and u.startswith(BASE+"/"))
    rutas = (*RUTAS, *(r for r in nuevas if r not in RUTAS))
    robots = root/"robots.txt"
    if not robots.is_file():
        avisos.append("Falta robots.txt")
    else:
        contenido = robots.read_text(encoding="utf-8")
        criticos += [r+" bloqueada en robots.txt" for r in bloqueadas(contenido, rutas)]
        if BASE+"/sitemap.xml" not in contenido:
            avisos.append("Falta el enlace al sitemap en robots.txt")
    for ruta in rutas:
        url = BASE + ruta
        if url not in urls:
            avisos.append(ruta+" ausente del sitemap")
        p = leer(root, ruta)
        if p is None:
            criticos.append(ruta+" HTML ausente")
            continue
        for campo, lista in (("título",p.titulos), ("H1",p.h1), ("descripción",p.descripciones)):
            if len(lista)!=1 or not lista[0].strip():
                sin_titulo = campo == "título" and not any(x.strip() for x in lista)
                (criticos if sin_titulo else avisos).append(ruta+" revisar "+campo)
        if any(c != url for c in p.canonicas):
            criticos.append(ruta+" canónica inesperada")
        elif len(p.canonicas) != 1:
            avisos.append(ruta+" revisar canónica")
        if re.search(r"\b(noindex|none)\b"," ".join(p.robots)):
            criticos.append(ruta+" bloqueada para indexación")
        for campo, lista, vistos in (("título",p.titulos,titulos), ("descripción",p.descripciones,descripciones)):
            clave = " ".join(lista[0].casefold().split()) if lista else ""
            if clave and clave in vistos:
                avisos.append(ruta+" "+campo+" igual que en "+vistos[clave])
            vistos.setdefault(clave, ruta)
        if not p.datos:
            avisos.append(ruta+" sin datos estructurados")
        for bloque in p.datos:
            try:
                json.loads(bloque)
            except ValueError:
                avisos.append(ruta+" datos estructurados no válidos")
    for ruta in SIN_INDEXAR:
        p = leer(root, ruta)
        if p is not None and "noindex" not in " ".join(p.robots):
            avisos.append(ruta+" ha perdido el noindex")
    return criticos, avisos

if __name__=="__main__":
    criticos, avisos = revisar(Path("dist"))
    en_github = os.environ.get("GITHUB_ACTIONS") == "true"  # allí salen como anotaciones de la ejecución
    for nivel, marca, lista in (("CRÍTICO","error",criticos), ("Aviso","warning",avisos)):
        for texto in lista:
            print(f"::{marca} title=SEO::{texto}" if en_github else f"{nivel}: {texto}")
    if criticos:
        sys.exit("Hay errores críticos de SEO: no se debe publicar.")
    print("Sin errores críticos de SEO." + (" Hay avisos por revisar." if avisos else ""))
