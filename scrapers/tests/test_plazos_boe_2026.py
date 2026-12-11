"""Regresiones de plazos del BOE: inscripción frente a documentación."""

import httpx

from common.plazo import extraer_plazo
from enriquecer import _descargar_texto


def _extraer_boe(monkeypatch, html):
    def descargar(*args, **kwargs):
        return httpx.Response(
            200,
            text=html,
            headers={"content-type": "text/html"},
            request=httpx.Request("GET", "https://www.boe.es/"),
        )

    monkeypatch.setattr(httpx, "get", descargar)
    return extraer_plazo(_descargar_texto("https://www.boe.es/diario_boe/txt.php", "boe"))


def test_convocatoria_estatal_reconoce_plazo_en_html(monkeypatch):
    plazo = _extraer_boe(
        monkeypatch,
        """<h5>Plazo de presentación</h5>
        <p>4.6&#8195;Las personas interesadas dispondrán de un plazo de
        presentación de solicitudes de veinte días <strong>hábiles</strong>
        contados desde el día siguiente a la publicación en el BOE.</p>
        <p>La subsanación se rige por las bases.</p>""",
    )
    assert plazo == {
        "plazo_texto": (
            "Las personas interesadas dispondrán de un plazo de presentación de solicitudes "
            "de veinte días hábiles contados desde el día siguiente a la publicación en el BOE."
        ),
        "dias": 20,
        "tipo": "habiles",
    }


def test_resultado_uned_no_toma_documentacion_por_inscripcion(monkeypatch):
    plazo = _extraer_boe(
        monkeypatch,
        """<p>Los aprobados deberán aportar, dentro del plazo de veinte días hábiles
        desde la publicación de la presente resolución, los siguientes documentos:</p>
        <p>– Copia del título que debían tener al finalizar el plazo
        de presentación de solicitudes.</p>""",
    )
    assert plazo is None


def test_presente_resolucion_no_implica_solicitud():
    assert (
        extraer_plazo(
            "Los aprobados aportarán documentos en el plazo de veinte días hábiles "
            "desde la publicación de la presente resolución."
        )
        is None
    )
