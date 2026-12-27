"""Revisión local del HTML estático de ELNUBA, sin red ni credenciales.

Se pasa a dist/ después de construir la web: python scripts/revision_seo.py
Revisa las páginas de RUTAS y cualquier otra que se añada al sitemap.
"""
from html.parser import HTMLParser
from pathlib import Path
import xml.etree.ElementTree as ET
import json, re, sys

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
    errores, titulos, descripciones = [], {}, {}
    try:
        urls = {e.text for e in ET.parse(root/"sitemap.xml").iterfind(".//{*}loc")}
    except (OSError, ET.ParseError):
        errores.append("Sitemap ausente o XML no válido")
        urls = set()
    ajenas = sorted(u or "(vacía)" for u in urls if not (u or "").startswith(BASE+"/"))
    errores += ["Dirección de otro dominio en el sitemap: "+u for u in ajenas]
    nuevas = sorted(u[len(BASE):] for u in urls if u and u.startswith(BASE+"/"))
    rutas = (*RUTAS, *(r for r in nuevas if r not in RUTAS))
    robots = root/"robots.txt"
    if not robots.is_file():
        errores.append("Falta robots.txt")
    else:
        contenido = robots.read_text(encoding="utf-8")
        errores += [r+" bloqueada en robots.txt" for r in bloqueadas(contenido, rutas)]
        if BASE+"/sitemap.xml" not in contenido:
            errores.append("Falta el enlace al sitemap en robots.txt")
    for ruta in rutas:
        url = BASE + ruta
        if url not in urls:
            errores.append(ruta+" ausente del sitemap")
        p = leer(root, ruta)
        if p is None:
            errores.append(ruta+" HTML ausente")
            continue
        for campo, lista in (("título",p.titulos), ("H1",p.h1), ("descripción",p.descripciones)):
            if len(lista)!=1 or not lista[0].strip():
                errores.append(ruta+" revisar "+campo)
        if p.canonicas != [url]:
            errores.append(ruta+" canónica inesperada")
        if re.search(r"\b(noindex|none)\b"," ".join(p.robots)):
            errores.append(ruta+" bloqueada para indexación")
        for campo, lista, vistos in (("título",p.titulos,titulos), ("descripción",p.descripciones,descripciones)):
            clave = " ".join(lista[0].casefold().split()) if lista else ""
            if clave and clave in vistos:
                errores.append(ruta+" "+campo+" igual que en "+vistos[clave])
            vistos.setdefault(clave, ruta)
        if not p.datos:
            errores.append(ruta+" sin datos estructurados")
        for bloque in p.datos:
            try:
                json.loads(bloque)
            except ValueError:
                errores.append(ruta+" datos estructurados no válidos")
    for ruta in SIN_INDEXAR:
        p = leer(root, ruta)
        if p is not None and "noindex" not in " ".join(p.robots):
            errores.append(ruta+" ha perdido el noindex")
    return errores

if __name__=="__main__":
    errores = revisar(Path("dist"))
    for error in errores:
        print(error)
    if errores:
        sys.exit(1)
    print("Todas las páginas pasan las comprobaciones SEO del HTML generado.")
