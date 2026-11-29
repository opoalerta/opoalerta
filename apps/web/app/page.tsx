import Link from "next/link";
import { getBaseUrl } from "@/lib/site";
import { CCAA_NOMBRE } from "@/lib/ccaa";
import { buscarConvocatorias, getCierranPronto, getEstado, getFacetas } from "@/lib/db";
import { ConvocatoriaCard } from "./components/ConvocatoriaCard";
import { Container } from "./components/Container";
import { ConvocatoriaSearch } from "./components/ConvocatoriaSearch";
import { estaDesfasada } from "./components/EstadoTable";
import { FeatureBlock } from "./components/FeatureBlock";
import { JsonLd } from "./components/JsonLd";


// La ingesta corre una vez al día y la portada no lee la petición: no había
// nada que obligara a renderizarla por visita. Con `force-dynamic` cada visita
// —y cada pasada de un rastreador— disparaba cuatro consultas a Postgres, que
// es lo que mantenía despierto el compute de Neon y agotó su cupo mensual.
export const revalidate = false;

export const metadata = {
  title: "OpoAlerta — Convocatorias de empleo público en España",
  description:
    "Buscador gratuito de convocatorias de empleo público, oposiciones y ofertas de empleo en España. Datos oficiales del BOE y boletines autonómicos, con alertas por email.",
  alternates: { canonical: "/" },
};

/**
 * Etiqueta visible del estado de una fuente, a partir del que guarda la ingesta.
 *
 * Esta sección listaba catorce fuentes escritas a mano con su estado fijo en
 * «activo». La tabla tiene trece —BORME nunca llegó a ingerirse— y un scraper
 * roto seguía anunciándose como activo aunque el CI ya hubiera abierto su
 * incidencia. Lo mismo que ya hace /sobre: preguntarle a la base.
 */
function estadoLabel(
  estado: string | null,
  desfasada: boolean,
): { texto: string; clase: string } {
  if (desfasada && estado !== "error") {
    return { texto: "sin leer +48 h", clase: "bg-warning-bg text-warning" };
  }
  if (estado === "ok") return { texto: "activo", clase: "bg-success-bg text-success" };
  if (estado === "error") {
    return { texto: "con incidencia", clase: "bg-danger-bg text-danger" };
  }
  return { texto: "sin datos", clase: "bg-cream text-slate" };
}

const FAQ = [
  {
    question: "¿Es gratis usar OpoAlerta?",
    answer:
      "Sí. No hay publicidad, no se venden datos ni se cobra por avisos. Es un proyecto cívico mantenido por voluntarios y con licencias abiertas.",
  },
  {
    question: "¿De dónde sacáis las convocatorias?",
    answer:
      "Directamente de los boletines oficiales: el BOE, los boletines autonómicos que ya cubrimos, el CIDO de la Diputació de Barcelona y EPSO para las oposiciones de la Unión Europea. Cada convocatoria incluye enlace y fecha de la fuente original.",
  },
  {
    question: "¿Cómo puedo recibir alertas?",
    answer:
      "Por email o por Telegram, desde el buscador de esta página. Guarda una búsqueda con tus filtros y te avisamos cuando salga una convocatoria que encaje contigo. Si no quieres dar ningún dato, tienes el feed RSS.",
  },
  {
    question: "¿Puedo contribuir o replicar el proyecto?",
    answer:
      "Sí. El código es AGPL-3.0, la documentación CC BY-SA 4.0 y los datos transformados ODbL-1.0. Puedes añadir un boletín, mejorar la web o desplegar tu propia instancia.",
  },
];

function instanteRender(): number {
  return Date.now();
}

export default async function Home() {
  // Solo la primera tanda: el filtrado vive en Postgres, así que la página ya
  // no tiene que cargar con todo el catálogo para poder buscar dentro de él.
  const primeraTanda = await buscarConvocatorias({}, { cacheable: true });
  const facetas = await getFacetas();
  const estado = await getEstado();
  const cierranPronto = await getCierranPronto();
  // Se regenera al acabar cada ingesta: este «ahora» es la hora de esa ingesta.
  const ahora = instanteRender();

  // Comunidades sin ningún dato todavía: las que la portada promete «cubrir»
  // y aún no tienen boletín. Sale de la tabla, no de una lista a mano que se
  // quede vieja en cuanto entre el siguiente scraper.
  const sinCobertura = Object.entries(CCAA_NOMBRE)
    .filter(([codigo]) => !facetas.ccaas.includes(codigo))
    .map(([, nombre]) => nombre)
    .sort((a, b) => a.localeCompare(b, "es-ES"));

  const baseUrl = getBaseUrl();

  const structuredData = [
    {
      "@context": "https://schema.org",
      "@type": "WebSite",
      name: "OpoAlerta",
      url: baseUrl,
      inLanguage: "es-ES",
      description:
        "Buscador unificado y gratuito de convocatorias de empleo público, oposiciones y ofertas de empleo en España.",
      potentialAction: {
        "@type": "SearchAction",
        target: {
          "@type": "EntryPoint",
          urlTemplate: `${baseUrl}/?q={search_term_string}`,
        },
        "query-input": "required name=search_term_string",
      },
    },
    {
      "@context": "https://schema.org",
      "@type": "Organization",
      name: "OpoAlerta",
      url: baseUrl,
      sameAs: ["https://github.com/opoalerta/opoalerta"],
      logo: `${baseUrl}/icon.svg`,
    },
    {
      "@context": "https://schema.org",
      "@type": "WebPage",
      "@id": `${baseUrl}/#webpage`,
      url: baseUrl,
      name: "OpoAlerta — Convocatorias de empleo público en España",
      description:
        "Buscador unificado y gratuito de convocatorias de empleo público, oposiciones y ofertas de empleo en España.",
      isPartOf: { "@id": `${baseUrl}/#website` },
      inLanguage: "es-ES",
    },
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: FAQ.map((item) => ({
        "@type": "Question",
        name: item.question,
        acceptedAnswer: {
          "@type": "Answer",
          text: item.answer,
        },
      })),
    },
  ];

  return (
    <>
      <JsonLd data={structuredData} />
      <section className="bg-cream py-10">
        <Container>
          <div className="max-w-3xl">
            <p className="mb-4 inline-block rounded bg-gold px-3 py-1 text-xs font-semibold uppercase tracking-wide text-navy">
              Proyecto cívico · Open source
            </p>
            <h1 className="text-4xl font-bold tracking-tight text-navy sm:text-5xl">
              Todas las convocatorias de empleo público de España, en un solo sitio.
            </h1>
            <p className="mt-4 text-lg leading-snug text-slate">
              OpoAlerta agrega automáticamente las oposiciones del BOE y los boletines
              autonómicos. Gratis, sin publicidad, con el código y los datos abiertos.
            </p>
          </div>
        </Container>
      </section>

      <section id="convocatorias" className="py-6">
        <Container>
          <div className="mb-4">
            <h2 className="text-2xl font-bold text-navy">Últimas convocatorias</h2>
            <p className="mt-1 text-slate">
              Consulta las últimas publicaciones o filtra por puesto, organismo o fuente.
            </p>
          </div>
          <ConvocatoriaSearch
            convocatorias={primeraTanda.items}
            total={primeraTanda.total}
            fuentes={facetas.fuentes}
            ambitos={facetas.ambitos}
            ccaas={facetas.ccaas}
          />
          {/*
            El buscador filtra contra /api/convocatorias, que está en Disallow,
            así que para un rastreador la portada acaba en las tarjetas que ve
            renderizadas. Este enlace es la puerta al archivo completo.
          */}
          <p className="mt-6 text-center">
            <Link
              href="/convocatorias"
              className="font-semibold text-navy-700 hover:text-navy"
            >
              Ver el archivo completo de convocatorias →
            </Link>
          </p>
        </Container>
      </section>

      {cierranPronto.length > 0 && (
        <section aria-labelledby="cierran-pronto" className="border-t border-border py-10">
          <Container>
            <div className="mb-4">
              <h2 id="cierran-pronto" className="text-2xl font-bold text-navy">
                Cierran pronto
              </h2>
              <p className="mt-1 text-slate">
                Plazos que terminan en los próximos siete días, contados desde la última
                actualización. Solo las que dan una fecha exacta.
              </p>
            </div>
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {cierranPronto.map((c) => (
                <li key={c.id}>
                  <ConvocatoriaCard convocatoria={c} />
                </li>
              ))}
            </ul>
          </Container>
        </section>
      )}

      <section className="bg-cream py-16">
        <Container>
          <div className="mb-10">
            <h2 className="text-2xl font-bold text-navy">Cómo funciona</h2>
            <p className="mt-1 text-slate">
              Así llega una convocatoria del boletín oficial a este buscador.
            </p>
          </div>
          <div className="grid gap-8 md:grid-cols-3">
            <FeatureBlock number="1" title="Ingesta diaria">
              Cada día descargamos los sumarios de los boletines oficiales con
              GitHub Actions. Si un boletín cambia de formato, se abre automáticamente
              una incidencia etiquetada como <code>scraper-roto</code>.
            </FeatureBlock>
            <FeatureBlock number="2" title="Normalización">
              Extraemos título, organismo, ámbito, comunidad, plazo y enlace oficial.
              Todo se guarda en un esquema común para poder buscar y comparar.
            </FeatureBlock>
            <FeatureBlock number="3" title="Alertas y búsqueda">
              Guarda una búsqueda con texto, ámbito, comunidad o boletín y te avisamos
              por email o Telegram cuando salga una plaza que encaje.
            </FeatureBlock>
          </div>
        </Container>
      </section>

      <section className="py-16">
        <Container>
          <div className="mb-8">
            <h2 className="text-2xl font-bold text-navy">Fuentes oficiales</h2>
            <p className="mt-1 text-slate">
              Usamos exclusivamente datos públicos y citamos siempre la fuente original.
            </p>
          </div>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {estado.map((f) => {
              const etiqueta = estadoLabel(f.estado, estaDesfasada(f, ahora));
              return (
                <li
                  key={f.fuente_codigo}
                  className="flex items-center justify-between gap-3 rounded border border-border bg-white p-4"
                >
                  <div>
                    <span className="block text-base font-semibold uppercase text-navy-700">
                      {f.fuente_codigo}
                    </span>
                    <span className="text-sm text-slate">{f.nombre}</span>
                  </div>
                  <span
                    className={`shrink-0 rounded px-2 py-1 text-xs font-semibold uppercase ${etiqueta.clase}`}
                  >
                    {etiqueta.texto}
                  </span>
                </li>
              );
            })}
          </ul>
          {sinCobertura.length > 0 && (
            <p className="mt-4 text-sm text-slate">
              Todavía sin boletín propio: <strong className="text-ink">{sinCobertura.join(", ")}</strong>.
              Sus convocatorias solo aparecen si salen también en el BOE. Si es la tuya, puedes{" "}
              <a href="https://github.com/opoalerta/opoalerta/blob/main/docs/guia-nueva-ccaa.md">
                añadirla siguiendo esta guía
              </a>
              .
            </p>
          )}
        </Container>
      </section>

      <section className="bg-cream py-16">
        <Container>
          <div className="mb-8">
            <h2 className="text-2xl font-bold text-navy">Open source y contribución</h2>
            <p className="mt-1 text-slate">
              El código está en GitHub y cualquiera puede proponer cambios.
            </p>
          </div>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: "Código", href: "https://github.com/opoalerta/opoalerta", desc: "AGPL-3.0" },
              { label: "Contribuir", href: "https://github.com/opoalerta/opoalerta/blob/main/CONTRIBUTING.md", desc: "Guía paso a paso" },
              { label: "Roadmap", href: "https://github.com/opoalerta/opoalerta/blob/main/ROADMAP.md", desc: "Fases 0-3" },
              { label: "Estado", href: "/estado", desc: "Ingestas y salud" },
            ].map((item) => (
              <a
                key={item.label}
                href={item.href}
                className="block rounded border border-border bg-white p-4 no-underline shadow-sm transition hover:border-gold"
              >
                <span className="block text-base font-semibold text-navy-700">
                  {item.label}
                </span>
                <span className="text-sm text-slate">{item.desc}</span>
              </a>
            ))}
          </div>
        </Container>
      </section>

      <section className="py-16">
        <Container>
          <div className="mb-8">
            <h2 className="text-2xl font-bold text-navy">Preguntas frecuentes</h2>
          </div>
          <div className="grid gap-6 md:grid-cols-2">
            {FAQ.map((item) => (
              <div key={item.question}>
                <h3 className="mb-1 text-lg font-semibold text-navy">
                  {item.question}
                </h3>
                <p className="text-slate">{item.answer}</p>
              </div>
            ))}
          </div>
        </Container>
      </section>
    </>
  );
}
