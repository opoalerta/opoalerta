import { getEstado } from "@/lib/db";
import { getBaseUrl } from "@/lib/site";
import { Container } from "../components/Container";
import { EstadoTable } from "../components/EstadoTable";
import { JsonLd } from "../components/JsonLd";
import { NoticeBox } from "../components/NoticeBox";
import { PageHeader } from "../components/PageHeader";

// Lo que muestra solo cambia cuando corre la ingesta, y `/api/revalidar` la
// invalida al terminar. Con `force-dynamic` cada visita —está en el sitemap y
// enlazada desde el pie de todas las páginas— era una consulta a Postgres, y
// bastaba una cada cinco minutos para que el compute de Neon no se suspendiera.
export const revalidate = false;

export const metadata = {
  title: "Estado del servicio",
  description:
    "Consulta el estado de las fuentes de datos de OpoAlerta: BOE, boletines autonómicos, convocatorias ingeridas y última ejecución de los scrapers.",
  alternates: { canonical: "/estado" },
};

/**
 * El instante del render. La página no caduca y la regenera `/api/revalidar`
 * al acabar cada ingesta, así que «ahora» es la hora de esa ingesta: justo la
 * referencia que hace falta para decir qué fuente se ha quedado atrás.
 */
function instanteRender(): number {
  return Date.now();
}

export default async function Estado() {
  const fuentes = await getEstado();
  const ahora = instanteRender();
  const baseUrl = getBaseUrl();

  const structuredData = [
    {
      "@context": "https://schema.org",
      "@type": "WebPage",
      "@id": `${baseUrl}/estado#webpage`,
      url: `${baseUrl}/estado`,
      name: "Estado del servicio — OpoAlerta",
      description:
        "Consulta el estado de las fuentes de datos de OpoAlerta: BOE, boletines autonómicos, convocatorias ingeridas y última ejecución de los scrapers.",
      isPartOf: { "@id": `${baseUrl}/#website` },
      inLanguage: "es-ES",
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        {
          "@type": "ListItem",
          position: 1,
          name: "Inicio",
          item: baseUrl,
        },
        {
          "@type": "ListItem",
          position: 2,
          name: "Estado del servicio",
          item: `${baseUrl}/estado`,
        },
      ],
    },
  ];

  return (
    <Container className="py-12">
      <JsonLd data={structuredData} />
      <PageHeader
        title="Estado del servicio"
        lead="Convocatorias recogidas por fuente y hora de su última lectura. Cada fuente se lee una vez al día; el BOE no publica los domingos."
        breadcrumbs={[{ label: "Inicio", href: "/" }, { label: "Estado del servicio" }]}
      />

      {fuentes.length === 0 ? (
        <NoticeBox title="Sin datos todavía" variant="warning">
          No se ha podido consultar el estado de las fuentes. Comprueba que{" "}
          <code>DATABASE_URL</code> está configurada en el entorno.
        </NoticeBox>
      ) : (
        <>
          <div className="mb-4 flex flex-wrap items-center gap-4 text-sm text-slate">
            <span>
              <strong className="text-ink">{fuentes.length}</strong> fuentes configuradas
            </span>
            <span>
              <strong className="text-ink">
                {fuentes.reduce((sum, f) => sum + f.total, 0).toLocaleString("es-ES")}
              </strong>{" "}
              convocatorias recogidas en total, también las de plazo cerrado
            </span>
          </div>
          <EstadoTable fuentes={fuentes} ahora={ahora} />
        </>
      )}
    </Container>
  );
}
