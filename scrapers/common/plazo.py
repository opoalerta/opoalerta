"""Extracción del plazo de presentación de solicitudes desde el texto oficial.

El plazo no está en los sumarios, sino en el cuerpo de cada disposición
("...en el plazo de veinte días hábiles a partir del día siguiente al de la
publicación..."). Este módulo:

  - `extraer_plazo(texto)` -> localiza la frase y devuelve la frase literal, el
    número de días y el tipo (naturales/hábiles). Riesgo cero: la frase se
    guarda tal cual.
  - `calcular_fin(fecha_pub, plazo)` -> `(fecha | None, aprox)`. En días
    **naturales** la fecha es exacta (`aprox=False`), prorrogada al siguiente
    día hábil si el último cae en inhábil. En días **hábiles** cuenta
    saltando sábados, domingos y festivos NACIONALES; como no incluye festivos
    autonómicos/locales, la fecha es aproximada (`aprox=True`, puede quedarse
    1-2 días corta). La frase (`plazo_texto`) se guarda siempre.

  - `cuenta_desde_otra_publicacion(frase, fuente)` -> True cuando el plazo
    arranca con otra publicación (el extracto en el BOE, «el último de los
    anuncios»). Entonces no se calcula fecha: no sabemos cuándo empieza.

Uso típico (pase de enriquecimiento):
    p = extraer_plazo(texto_disposicion)
    if p and not cuenta_desde_otra_publicacion(p["plazo_texto"], fuente):
        fin, aprox = calcular_fin(fecha_publicacion, p)
"""

from __future__ import annotations

import re
from datetime import date, timedelta

# Cardinales que aparecen en plazos de oposiciones (1..40 cubre casi todo).
_PALABRAS: dict[str, int] = {
    "un": 1,
    "uno": 1,
    "una": 1,
    "dos": 2,
    "tres": 3,
    "cuatro": 4,
    "cinco": 5,
    "seis": 6,
    "siete": 7,
    "ocho": 8,
    "nueve": 9,
    "diez": 10,
    "once": 11,
    "doce": 12,
    "trece": 13,
    "catorce": 14,
    "quince": 15,
    "dieciseis": 16,
    "dieciséis": 16,
    "diecisiete": 17,
    "dieciocho": 18,
    "diecinueve": 19,
    "veinte": 20,
    "veintiuno": 21,
    "veintidos": 22,
    "veintidós": 22,
    "veintitres": 23,
    "veintitrés": 23,
    "veinticuatro": 24,
    "veinticinco": 25,
    "veintiseis": 26,
    "veintiséis": 26,
    "veintisiete": 27,
    "veintiocho": 28,
    "veintinueve": 29,
    "treinta": 30,
    "cuarenta": 40,
}

# "plazo ... de N días hábiles|naturales". Tolera texto entre "plazo" y "de".
_PLAZO_RE = re.compile(
    r"plazo[^.]{0,40}?\bde\s+(?P<num>\d{1,3}|[a-záéíóúñ]+)\s+d[íi]as\s+"
    r"(?P<tipo>h[áa]biles|naturales)",
    re.IGNORECASE,
)
# La frase debe hablar de presentar solicitudes (el plazo que le importa al
# opositor), no de otro plazo de la misma disposición.
# «La presente resolución» es contexto de publicación, no un verbo de solicitud.
_SOLICITUD_RE = re.compile(
    r"solicitud|presentaci[óo]n|(?!presente\b)present[ae]|instancia", re.IGNORECASE
)
# Plazos que NO son el de presentación: subsanación, exclusiones, alegaciones,
# recursos, reclamaciones, impugnaciones… Si la frase es de estos, se descarta.
_OTRO_PLAZO_RE = re.compile(
    r"subsan|exclu[iy]|omitid|alegac|reclamac|recurs|impugna|baremaci", re.IGNORECASE
)


# Plazos que no empiezan a contar con la publicación que hemos leído. Las
# convocatorias locales y muchas autonómicas publican las bases en su boletín,
# pero abren el plazo «a partir del día siguiente al de la publicación del
# extracto en el Boletín Oficial del Estado», que sale días o semanas después.
# Otras cuentan desde «el último de los anuncios», sin decir cuál será.
_DESDE_BOE_RE = re.compile(r"Bolet[íi]n Oficial del Estado|\bBOE\b", re.IGNORECASE)
_DESDE_ULTIMO_ANUNCIO_RE = re.compile(r"[úu]ltimo de los anuncios", re.IGNORECASE)


def cuenta_desde_otra_publicacion(frase: str, fuente: str) -> bool:
    """True si el plazo de `frase` no arranca con la publicación de `fuente`.

    En esos casos no hay fecha de inicio fiable: contar desde el boletín
    autonómico da un cierre demasiado temprano, y la web retiraría del listado
    una convocatoria cuyo plazo quizá ni ha empezado. La frase se guarda igual.
    """
    if not frase:
        return False
    if _DESDE_ULTIMO_ANUNCIO_RE.search(frase):
        return True
    return fuente != "boe" and bool(_DESDE_BOE_RE.search(frase))


def _a_numero(token: str) -> int | None:
    token = token.strip().lower()
    if token.isdigit():
        return int(token)
    return _PALABRAS.get(token)


def _frase(texto: str, inicio: int) -> str:
    """Devuelve la oración (hasta el punto) que contiene el plazo, normalizada."""
    fin = texto.find(".", inicio)
    fin = fin + 1 if fin != -1 else min(len(texto), inicio + 300)
    # Retrocede hasta el principio de la oración para dar contexto.
    ini = texto.rfind(".", 0, inicio)
    ini = ini + 1 if ini != -1 else max(0, inicio - 200)
    return re.sub(r"\s+", " ", texto[ini:fin]).strip()


def extraer_plazo(texto: str) -> dict | None:
    """Localiza el plazo de presentación de solicitudes en el texto.

    Devuelve dict o None. Entre los varios "plazo de N días" que puede haber en
    una disposición, elige el que habla de presentar solicitudes y descarta los
    de subsanación/exclusiones/recursos. Si ninguno es claramente el de
    presentación, devuelve None (mejor sin dato que un plazo equivocado).

    dict: {"plazo_texto": str, "dias": int | None, "tipo": "naturales"|"habiles"}
    """
    if not texto:
        return None
    # En el HTML del BOE, el siguiente párrafo puede citar el antiguo plazo
    # de solicitudes sin que ese contexto corresponda al plazo actual.
    for parrafo in texto.split("\n\n"):
        for m in _PLAZO_RE.finditer(parrafo):
            frase = _frase(parrafo, m.start())
            if not _SOLICITUD_RE.search(frase) or _OTRO_PLAZO_RE.search(frase):
                continue
            tipo = "habiles" if "bil" in m.group("tipo").lower() else "naturales"
            return {"plazo_texto": frase, "dias": _a_numero(m.group("num")), "tipo": tipo}
    return None


# Festivos nacionales de España (fijos) + Viernes Santo (movible). No incluye
# festivos autonómicos ni locales, así que la fecha en días hábiles es
# aproximada (puede quedarse 1-2 días corta). Se marca como aprox en la web.
_FESTIVOS_FIJOS = {
    (1, 1),
    (1, 6),
    (5, 1),
    (8, 15),
    (10, 12),
    (11, 1),
    (12, 6),
    (12, 8),
    (12, 25),
}
_VIERNES_SANTO = {
    2024: date(2024, 3, 29),
    2025: date(2025, 4, 18),
    2026: date(2026, 4, 3),
    2027: date(2027, 3, 26),
    2028: date(2028, 4, 14),
}


def _es_festivo_nacional(d: date) -> bool:
    return (d.month, d.day) in _FESTIVOS_FIJOS or _VIERNES_SANTO.get(d.year) == d


def _es_habil(d: date) -> bool:
    # Ley 39/2015: sábados, domingos y festivos NO son hábiles.
    return d.weekday() < 5 and not _es_festivo_nacional(d)


def calcular_fin(fecha_pub: date, plazo: dict) -> tuple[date | None, bool]:
    """Fecha de fin del plazo y si es aproximada.

    El plazo cuenta desde el día siguiente a la publicación (día 1 = pub + 1).
    - Naturales: `pub + N`; si ese día es inhábil, el plazo se prorroga al
      primer día hábil siguiente (Ley 39/2015, art. 30.5) -> (fecha, False).
      Solo conoce los festivos nacionales: si el último día cae en festivo
      autonómico o local, la fecha real es un día hábil después.
    - Hábiles: cuenta N días saltando sábados, domingos y festivos nacionales.
      Como no incluye festivos autonómicos/locales, es aproximada -> (fecha, True).
    Sin número de días -> (None, False).
    """
    dias = plazo.get("dias")
    if dias is None:
        return None, False
    if plazo.get("tipo") == "naturales":
        fin = fecha_pub + timedelta(days=dias)
        while not _es_habil(fin):
            fin += timedelta(days=1)
        return fin, False
    cursor = fecha_pub
    contados = 0
    while contados < dias:
        cursor += timedelta(days=1)
        if _es_habil(cursor):
            contados += 1
    return cursor, True
