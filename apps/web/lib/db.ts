import { sqlClient } from "./sql";
import { unstable_cache } from "next/cache";

export type Convocatoria = {
  id: string;
  titulo: string;
  organismo: string;
  ambito: string;
  ccaa: string | null;
  fecha_publicacion: string;
  fecha_fin_plazo: string | null;
  fecha_fin_aprox: boolean;
  plazo_texto: string | null;
  url_oficial: string;
  fuente_codigo: string;
};

/**
 * Lo que devuelve la ficha de detalle: la convocatoria más los campos que solo
 * ella necesita. Los listados no los seleccionan (son columnas anchas y no se
 * pintan en las tarjetas), así que van en un tipo aparte en vez de opcionales
 * en `Convocatoria`: aquí siempre vienen.
 */
export type ConvocatoriaDetalle = Convocatoria & {
  cuerpo: string | null;
  grupo: string | null;
  titulacion_requerida: string | null;
  num_plazas: number | null;
  tipo_acceso: string | null;
};

export type EstadoFuente = {
  fuente_codigo: string;
  nombre: string;
  total: number;
  ultima_ingesta: string | null;
  ultima_ejecucion: string | null;
  estado: string | null;
  ultimas_nuevas: number | null;
};

/**
 * Cliente Postgres (ver `lib/sql.ts`).
 * Devuelve null si no hay DATABASE_URL, para que build y previews no rompan.
 *
 * Con el driver HTTP de Neon había dos variantes: una con `cache: "no-store"`
 * para que la Data Cache de Next no sirviera resultados obsoletos, y otra
 * cacheable para la ficha. Por TCP no pasa por `fetch()`, así que Next no
 * cachea nada por su cuenta: la frescura la deciden solo el `revalidate` de
 * cada página y `unstable_cache`, que es lo que ya mandaba.
 */
function client() {
  return sqlClient();
}

/** Igual que `client()`; se conserva el nombre para no tocar cada llamada. */
function clientCacheable() {
  return sqlClient();
}

/**
 * Un fallo de consulta no es una lista vacía.
 *
 * Todas las funciones de aquí capturaban el error y devolvían `[]`. Una página
 * que declara `revalidate` no tiene forma de distinguir eso de «no hay nada que
 * mostrar»: Next da la regeneración por buena y **cachea la página vacía**.
 *
 * Es lo que pasó el 24/08/2026. Neon empezó a responder 402 («exceeded the
 * compute time quota») a las 20:07; la portada se regeneró a las 20:42, en
 * mitad del corte, y se quedó anunciando «0 convocatorias» durante diecinueve
 * horas —con la base ya restablecida y 2.646 convocatorias vivas detrás—,
 * porque su copia congelada seguía siendo, para Next, un resultado legítimo.
 * El archivo se salvó de casualidad: su prerender era del build de las 09:24,
 * anterior al corte, y al fallar sus revalidaciones Next siguió sirviéndolo.
 *
 * Propagando el error se obtiene ese mismo comportamiento a propósito: la
 * regeneración falla y se sigue sirviendo la última copia buena, que es lo que
 * se quiere de un corte pasajero. `never` deja que el `catch` compile sin
 * inventarse un valor de retorno.
 */
function fallo(donde: string, err: unknown): never {
  console.error(`${donde}:`, err);
  throw err;
}

// Una convocatoria sigue "viva" en la web mientras no se sepa que su plazo
// venció. Regla (idéntica en el WHERE de abajo):
//   - Con fecha_fin_plazo y ya pasada        -> fuera (plazo agotado).
//   - Con fecha_fin_plazo futura             -> se mantiene.
//   - Sin fecha_fin_plazo (la mayoría, aún   -> se mantiene hasta 1 año desde
//     no la extraen los scrapers)               su publicación y luego cae sola.
//   - Ámbito europeo (EPSO): su fecha de     -> exento de la ventana; se mantiene
//     publicación es artificial (01-01)         mientras el proceso siga en curso.
// Así las convocatorias no desaparecen al llegar otras nuevas: solo se van al
// vencer el plazo (o al cumplir el año estimado si no consta plazo).
export type Pagina = {
  items: Convocatoria[];
  total: number;
};

export type Orden = "recientes" | "urgencia";

export type Filtros = {
  q?: string;
  fuente?: string;
  ambito?: string;
  ccaa?: string;
  orden?: Orden;
  desde?: number;
  cuantas?: number;
};

/** Tamaño de página por defecto: lo que entra en pantalla sin scroll infinito. */
export const POR_PAGINA = 24;



/**
 * Busca convocatorias con los filtros aplicados **en Postgres**, y devuelve
 * además el total real que cumple esos filtros.
 *
 * El listado se filtraba en el navegador, así que había que mandarle todas las
 * convocatorias y un `LIMIT 500` evitaba que la página creciera sin control.
 * Ese tope de rendimiento se convirtió en un límite de producto: con 797 filas
 * la web decía «500 resultados» como si fueran todas, y como el orden es por
 * fecha descendente, lo que se perdía eran las más antiguas — justo las que
 * llevan más tiempo con el plazo abierto.
 *
 * Filtrando aquí, la página manda una veintena de tarjetas y la búsqueda ve la
 * tabla entera. `total` es el recuento de verdad, no el número de filas
 * devueltas, para que la interfaz nunca vuelva a confundir una cosa con otra.
 */
export async function buscarConvocatorias(
  filtros: Filtros = {},
  { cacheable = false }: { cacheable?: boolean } = {},
): Promise<Pagina> {
  // La portada pide la primera tanda sin filtros y declara `revalidate`; con
  // `no-store` ese fetch la volvía dinámica y el `revalidate` no se aplicaba
  // nunca. /api/convocatorias sí depende de los searchParams de cada petición,
  // así que sigue leyendo sin caché.
  const sql = cacheable ? clientCacheable() : client();
  if (!sql) return { items: [], total: 0 };

  const q = (filtros.q ?? "").trim();
  const fuente = (filtros.fuente ?? "").trim();
  const ambito = (filtros.ambito ?? "").trim();
  const ccaa = (filtros.ccaa ?? "").trim();
  const orden: Orden = filtros.orden === "urgencia" ? "urgencia" : "recientes";
  const desde = Math.max(0, filtros.desde ?? 0);
  const cuantas = Math.min(Math.max(1, filtros.cuantas ?? POR_PAGINA), 200);

  // Las cadenas vacías desactivan su filtro, así no hay que componer SQL.
  const patron = q ? `%${q}%` : "";

  const orderBy =
    orden === "urgencia"
      ? sql.unsafe("fecha_fin_plazo ASC NULLS LAST, fecha_publicacion DESC")
      : // Dentro del mismo día se alternan las fuentes: un boletín que publica
        // treinta anuncios de golpe (el BOIB del 28/11/2026) llenaba la portada
        // entera y escondía al resto. `rn_fuente` es la posición de cada fila
        // dentro de su día y su fuente; ordenar por ella reparte por turnos.
        sql.unsafe("fecha_publicacion DESC, rn_fuente ASC, fuente_codigo ASC, id DESC");

  // La comparación va sin tildes por los dos lados, igual que hacía el cliente
  // al normalizar en NFD: buscar «oposicion» tiene que seguir encontrando
  // «oposición». Se usa `translate`, que es built-in, y no la extensión
  // `unaccent`: esa necesitaría una migración, y si el código llegara a
  // producción antes que ella la consulta fallaría y la web se quedaría sin
  // convocatorias.

  try {
    const [items, conteo] = await Promise.all([
      sql`
        SELECT id, titulo, organismo, ambito, ccaa,
               fecha_publicacion::text AS fecha_publicacion,
               fecha_fin_plazo::text AS fecha_fin_plazo, fecha_fin_aprox, plazo_texto,
               url_oficial, fuente_codigo,
               row_number() OVER (
                 PARTITION BY fecha_publicacion, fuente_codigo
                 ORDER BY fecha_ingesta DESC, id DESC
               ) AS rn_fuente
        FROM convocatorias
        WHERE (fecha_fin_plazo IS NULL OR fecha_fin_plazo >= CURRENT_DATE - (CASE WHEN fecha_fin_aprox THEN INTERVAL '4 days' ELSE INTERVAL '0 days' END))
          AND (
            fecha_fin_plazo IS NOT NULL
            OR ambito = 'europeo'
            OR fecha_publicacion >= CURRENT_DATE - INTERVAL '1 year'
          )
          AND (${fuente} = '' OR fuente_codigo = ${fuente})
          AND (${ambito} = '' OR ambito = ${ambito})
          AND (${ccaa} = '' OR ccaa = ${ccaa})
          AND (
            ${patron} = ''
            OR translate(lower(titulo), 'áéíóúüñàèìòùâêîôûãõç', 'aeiouunaeiouaeiouaoc') LIKE translate(lower(${patron}), 'áéíóúüñàèìòùâêîôûãõç', 'aeiouunaeiouaeiouaoc')
            OR translate(lower(organismo), 'áéíóúüñàèìòùâêîôûãõç', 'aeiouunaeiouaeiouaoc') LIKE translate(lower(${patron}), 'áéíóúüñàèìòùâêîôûãõç', 'aeiouunaeiouaeiouaoc')
            OR lower(fuente_codigo) LIKE lower(${patron})
          )
        ORDER BY ${orderBy}
        LIMIT ${cuantas} OFFSET ${desde}
      `,
      sql`
        SELECT count(*)::int AS total
        FROM convocatorias
        WHERE (fecha_fin_plazo IS NULL OR fecha_fin_plazo >= CURRENT_DATE - (CASE WHEN fecha_fin_aprox THEN INTERVAL '4 days' ELSE INTERVAL '0 days' END))
          AND (
            fecha_fin_plazo IS NOT NULL
            OR ambito = 'europeo'
            OR fecha_publicacion >= CURRENT_DATE - INTERVAL '1 year'
          )
          AND (${fuente} = '' OR fuente_codigo = ${fuente})
          AND (${ambito} = '' OR ambito = ${ambito})
          AND (${ccaa} = '' OR ccaa = ${ccaa})
          AND (
            ${patron} = ''
            OR translate(lower(titulo), 'áéíóúüñàèìòùâêîôûãõç', 'aeiouunaeiouaeiouaoc') LIKE translate(lower(${patron}), 'áéíóúüñàèìòùâêîôûãõç', 'aeiouunaeiouaeiouaoc')
            OR translate(lower(organismo), 'áéíóúüñàèìòùâêîôûãõç', 'aeiouunaeiouaeiouaoc') LIKE translate(lower(${patron}), 'áéíóúüñàèìòùâêîôûãõç', 'aeiouunaeiouaeiouaoc')
            OR lower(fuente_codigo) LIKE lower(${patron})
          )
      `,
    ]);

    return {
      // `rn_fuente` solo sirve para ordenar: no viaja al cliente.
      items: (items as (Convocatoria & { rn_fuente?: unknown })[]).map((c) => {
        delete c.rn_fuente;
        return c;
      }),
      total: (conteo as { total: number }[])[0]?.total ?? 0,
    };
  } catch (err) {
    fallo("buscarConvocatorias", err);
  }
}

/**
 * Valores distintos de fuente y ámbito, para poblar los filtros.
 *
 * Antes salían de las 500 convocatorias que se mandaban al cliente, así que una
 * fuente cuyas convocatorias quedaran fuera del corte desaparecía del
 * desplegable. Ahora se preguntan a la tabla.
 */
export async function getFacetas(): Promise<{ fuentes: string[]; ambitos: string[]; ccaas: string[] }> {
  // Solo la usa la portada, que declara `revalidate`.
  const sql = clientCacheable();
  if (!sql) return { fuentes: [], ambitos: [], ccaas: [] };
  try {
    const [f, a, c] = await Promise.all([
      sql`SELECT DISTINCT fuente_codigo AS v FROM convocatorias ORDER BY v`,
      sql`SELECT DISTINCT ambito AS v FROM convocatorias ORDER BY v`,
      sql`SELECT DISTINCT ccaa AS v FROM convocatorias WHERE ccaa IS NOT NULL ORDER BY v`,
    ]);
    return {
      fuentes: (f as { v: string }[]).map((r) => r.v),
      ambitos: (a as { v: string }[]).map((r) => r.v),
      ccaas: (c as { v: string }[]).map((r) => r.v),
    };
  } catch (err) {
    fallo("getFacetas", err);
  }
}

/**
 * Listado plano y acotado. El límite es obligatorio a propósito: el valor por
 * defecto era 500 y ese número, heredado sin pensarlo, es el que acabó
 * decidiendo cuántas convocatorias veía el usuario. Quien llame que diga cuántas
 * quiere y por qué. Para listar de verdad está `buscarConvocatorias`, que
 * pagina y devuelve el total real.
 */
export async function getConvocatorias(limit: number): Promise<Convocatoria[]> {
  // Solo la usa /rss.xml, que declara `revalidate`.
  const sql = clientCacheable();
  if (!sql) return [];
  try {
    const rows = await sql`
      SELECT id, titulo, organismo, ambito, ccaa,
             fecha_publicacion::text AS fecha_publicacion,
             fecha_fin_plazo::text AS fecha_fin_plazo, fecha_fin_aprox, plazo_texto,
             url_oficial, fuente_codigo
      FROM convocatorias
      WHERE (fecha_fin_plazo IS NULL OR fecha_fin_plazo >= CURRENT_DATE - (CASE WHEN fecha_fin_aprox THEN INTERVAL '4 days' ELSE INTERVAL '0 days' END))
        AND (
          fecha_fin_plazo IS NOT NULL
          OR ambito = 'europeo'
          OR fecha_publicacion >= CURRENT_DATE - INTERVAL '1 year'
        )
      ORDER BY fecha_publicacion DESC, fecha_ingesta DESC
      LIMIT ${limit}
    `;
    return rows as Convocatoria[];
  } catch (err) {
    fallo("getConvocatorias", err);
  }
}

/**
 * El estado de cada fuente. Lee con `clientCacheable` porque el layout entero
 * depende de ello.
 *
 * La llama el Footer, que vive en el layout raíz y por tanto se renderiza en
 * **todas** las páginas. Mientras leía con `no-store`, ese único fetch marcaba
 * como dinámico el árbol completo: daba igual el `revalidate` de cada página,
 * en producción ni siquiera los artículos del blog —markdown puro,
 * prerenderizados con `generateStaticParams`— llegaban cacheados. Vercel
 * respondía `no-store` y `x-vercel-cache: MISS` en todo el sitio.
 *
 * En el build no se notaba: sin `DATABASE_URL`, `client()` devuelve null, no
 * hay fetch y Next prerenderiza tan contento. El síntoma solo aparecía con la
 * base conectada.
 *
 * También la usa /estado. Tuvo su propia lectura sin caché, pero lo que
 * muestra solo cambia con la ingesta y `/api/revalidar` ya la invalida.
 */
type ClienteNeon = NonNullable<ReturnType<typeof clientCacheable>>;

/** Etiqueta de caché del estado de las fuentes; la invalida `/api/revalidar`. */
export const TAG_ESTADO = "estado-fuentes";

/**
 * Pasa por la Data Cache porque el Footer la pide en cada render: sin ella,
 * regenerar cualquier ficha costaba dos consultas en vez de una. El fetch del
 * driver de Neon es un POST y Next no lo guarda por su cuenta.
 */
export async function getEstado(): Promise<EstadoFuente[]> {
  if (!process.env.DATABASE_URL) return [];
  return getEstadoCacheado();
}

const getEstadoCacheado = unstable_cache(
  async () => {
    const sql = clientCacheable();
    return sql ? consultarEstado(sql) : [];
  },
  ["estado-fuentes"],
  { revalidate: false, tags: [TAG_ESTADO] },
);

async function consultarEstado(sql: ClienteNeon): Promise<EstadoFuente[]> {
  try {
    const rows = await sql`
      SELECT f.codigo AS fuente_codigo,
             f.nombre,
             COUNT(c.id)::int AS total,
             MAX(c.fecha_ingesta)::text AS ultima_ingesta,
             r.iniciada_en::text AS ultima_ejecucion,
             r.estado AS estado,
             r.convocatorias_nuevas AS ultimas_nuevas
      FROM fuentes f
      LEFT JOIN convocatorias c ON c.fuente_codigo = f.codigo
      LEFT JOIN LATERAL (
        SELECT iniciada_en, estado, convocatorias_nuevas
        FROM ingest_runs ir
        WHERE ir.fuente_codigo = f.codigo
        ORDER BY ir.iniciada_en DESC
        LIMIT 1
      ) r ON true
      GROUP BY f.codigo, f.nombre, r.iniciada_en, r.estado, r.convocatorias_nuevas
      ORDER BY f.codigo
    `;
    return rows as EstadoFuente[];
  } catch (err) {
    // La única de este fichero que sigue degradando a `[]` en vez de propagar
    // (ver `fallo`). La llama el Footer, que vive en el layout raíz: si
    // relanzara, un corte de la base devolvería un 500 en **todas** las
    // páginas, incluidos los artículos del blog, que son markdown y no
    // necesitan la base para nada. Lo que se pierde aquí es la etiqueta de
    // fase del proyecto y, en la portada, el listado de fuentes: cosmético.
    console.error("getEstado:", err);
    return [];
  }
}

/**
 * Convocatorias cuyo plazo termina en los próximos `dias`, la más urgente
 * primero. Solo las de fecha exacta: con una estimada en días hábiles,
 * «cierra el jueves» podría ser falso, y en esta sección es justo lo que se
 * promete.
 *
 * La portada no caduca y se regenera tras cada ingesta, así que la ventana es
 * «a fecha de la última actualización»; la propia sección lo dice.
 */
export async function getCierranPronto(dias = 7, limit = 6): Promise<Convocatoria[]> {
  const sql = clientCacheable();
  if (!sql) return [];
  try {
    const rows = await sql`
      SELECT id, titulo, organismo, ambito, ccaa,
             fecha_publicacion::text AS fecha_publicacion,
             fecha_fin_plazo::text AS fecha_fin_plazo, fecha_fin_aprox, plazo_texto,
             url_oficial, fuente_codigo
      FROM convocatorias
      WHERE fecha_fin_plazo >= CURRENT_DATE
        AND fecha_fin_plazo <= CURRENT_DATE + make_interval(days => ${dias})
        AND fecha_fin_aprox IS NOT TRUE
      ORDER BY fecha_fin_plazo ASC, fecha_publicacion DESC, id DESC
      LIMIT ${limit}
    `;
    return rows as Convocatoria[];
  } catch (err) {
    fallo("getCierranPronto", err);
  }
}

export async function getConvocatoriasEuropeas(limit = 9): Promise<Convocatoria[]> {
  // Solo la usa la portada, que declara `revalidate`.
  const sql = clientCacheable();
  if (!sql) return [];
  try {
    const rows = await sql`
      SELECT id, titulo, organismo, ambito, ccaa,
             fecha_publicacion::text AS fecha_publicacion,
             fecha_fin_plazo::text AS fecha_fin_plazo, fecha_fin_aprox, plazo_texto,
             url_oficial, fuente_codigo
      FROM convocatorias
      WHERE ambito = 'europeo'
        AND (fecha_fin_plazo IS NULL OR fecha_fin_plazo >= CURRENT_DATE - (CASE WHEN fecha_fin_aprox THEN INTERVAL '4 days' ELSE INTERVAL '0 days' END))
      ORDER BY fecha_ingesta DESC
      LIMIT ${limit}
    `;
    return rows as Convocatoria[];
  } catch (err) {
    fallo("getConvocatoriasEuropeas", err);
  }
}

export async function getConvocatoriaById(id: string): Promise<ConvocatoriaDetalle | null> {
  const sql = clientCacheable();
  if (!sql) return null;
  // Next 16 puede entregar el param de ruta aún URL-codificado (p. ej. "boib%3A..."),
  // de forma inconsistente entre generateMetadata y el componente. Los ids nunca
  // llevan "%" literal, así que decodificar es seguro y normaliza ambos casos.
  let clave = id;
  try {
    const decoded = decodeURIComponent(id);
    if (decoded !== id) clave = decoded;
  } catch {
    // id malformado: se usa tal cual
  }
  try {
    const rows = await sql`
      SELECT id, titulo, organismo, ambito, ccaa,
             fecha_publicacion::text AS fecha_publicacion,
             fecha_fin_plazo::text AS fecha_fin_plazo, fecha_fin_aprox, plazo_texto,
             url_oficial, fuente_codigo,
             cuerpo, grupo, titulacion_requerida, num_plazas, tipo_acceso
      FROM convocatorias
      WHERE id = ${clave}
      LIMIT 1
    `;
    return (rows[0] as ConvocatoriaDetalle | undefined) ?? null;
  } catch (err) {
    fallo("getConvocatoriaById", err);
  }
}

/** Una fila del sitemap: la url de la ficha y cuándo cambió de verdad. */
export type EntradaSitemap = { id: string; lastmod: string };

/**
 * Ids para el sitemap, con la fecha real de cada ficha. Van **todas**, también
 * las de plazo cerrado: su página de detalle sigue existiendo
 * (`getConvocatoriaById` no filtra por plazo) y es lo que encuentra quien busca
 * en Google una convocatoria concreta meses después.
 *
 * El tope por defecto es el del propio protocolo de sitemaps —50.000 URLs por
 * fichero—, no una cifra elegida a ojo. El anterior era 1.000, y la llamada del
 * sitemap pasaba 500: con 797 filas en la tabla, Google veía 500 y las otras
 * 297 no existían para el buscador. Si algún día se rebasan las 50.000 hará
 * falta un índice de sitemaps, y entonces esto tendrá que partirse en varios.
 *
 * `fecha_ingesta` es el `lastmod` bueno y `actualizada_en` no: el upsert de los
 * scrapers la pisa con `now()` cada vez que vuelve a ver la fila, cambie o no,
 * así que anunciaría las ~2.800 fichas como recién modificadas en cada rastreo.
 * `fecha_ingesta` no entra en el `ON CONFLICT`, así que queda fija.
 */
export async function getConvocatoriaIds(limit = 50_000): Promise<EntradaSitemap[]> {
  // Cacheable: es la única consulta del sitemap, y con `no-store` su
  // `revalidate` de seis horas no llegaba a aplicarse nunca en producción.
  const sql = clientCacheable();
  if (!sql) return [];
  try {
    const rows = await sql`
      -- ISO 8601 explícito: \`::text\` da «2026-08-24 06:00:00+00», que V8 parsea
      -- hoy pero que no es un formato que \`new Date()\` tenga obligación de aceptar.
      SELECT id, to_char(fecha_ingesta AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS lastmod
      FROM convocatorias
      ORDER BY fecha_publicacion DESC, fecha_ingesta DESC, id DESC
      LIMIT ${limit}
    `;
    return rows as EntradaSitemap[];
  } catch (err) {
    fallo("getConvocatoriaIds", err);
  }
}

/**
 * Ids de las fichas ingeridas en los últimos `dias`, para /api/revalidar.
 *
 * Son las únicas que la ingesta y el enriquecimiento pueden haber cambiado: el
 * enriquecimiento calcula el plazo de las nuevas, y una ficha pedida antes de
 * ingerirse habrá quedado en caché como 404. Las demás no se tocan, para no
 * regenerar el archivo entero cada noche. Sin caché: es justo lo que acaba de
 * cambiar.
 */
export async function getIdsIngeridosDesde(dias: number): Promise<string[]> {
  const sql = client();
  if (!sql) return [];
  try {
    const rows = await sql`
      SELECT id FROM convocatorias
      WHERE fecha_ingesta > now() - make_interval(days => ${dias})
    `;
    return rows.map((r) => String(r.id));
  } catch (err) {
    fallo("getIdsIngeridosDesde", err);
  }
}

/** Cuántas fichas lista cada página del archivo. */
export const POR_PAGINA_ARCHIVO = 50;

/**
 * Una página del archivo completo: **todas** las convocatorias, también las de
 * plazo cerrado, con el mismo criterio y el mismo orden que `getConvocatoriaIds`.
 *
 * El buscador de la portada filtra en el cliente contra `/api/convocatorias`,
 * que está en `Disallow`. Eso dejaba las ~1.400 fichas sin un solo enlace que
 * un rastreador pudiera seguir: existían en el sitemap y en ningún otro sitio,
 * que es la señal de descubrimiento más débil que hay. Esta consulta es la que
 * alimenta el índice paginado que sí las enlaza.
 *
 * Cachea (`clientCacheable`), porque la ruta que la usa declara `revalidate`.
 */
export async function listarArchivo(
  pagina: number,
  porPagina = POR_PAGINA_ARCHIVO,
): Promise<Pagina> {
  const sql = clientCacheable();
  if (!sql) return { items: [], total: 0 };

  const desde = Math.max(0, (pagina - 1) * porPagina);

  try {
    const [items, conteo] = await Promise.all([
      sql`
        SELECT id, titulo, organismo, ambito, ccaa,
               fecha_publicacion::text AS fecha_publicacion,
               fecha_fin_plazo::text AS fecha_fin_plazo, fecha_fin_aprox, plazo_texto,
               url_oficial, fuente_codigo
        FROM convocatorias
        ORDER BY fecha_publicacion DESC, fecha_ingesta DESC, id DESC
        LIMIT ${porPagina} OFFSET ${desde}
      `,
      sql`SELECT count(*)::int AS total FROM convocatorias`,
    ]);

    return {
      items: items as Convocatoria[],
      total: (conteo as { total: number }[])[0]?.total ?? 0,
    };
  } catch (err) {
    fallo("listarArchivo", err);
  }
}

/** Número de páginas del archivo, para el sitemap y los enlaces prev/next. */
export async function contarPaginasArchivo(porPagina = POR_PAGINA_ARCHIVO): Promise<number> {
  const sql = clientCacheable();
  if (!sql) return 1;
  try {
    const rows = await sql`SELECT count(*)::int AS total FROM convocatorias`;
    const total = (rows as { total: number }[])[0]?.total ?? 0;
    return Math.max(1, Math.ceil(total / porPagina));
  } catch (err) {
    fallo("contarPaginasArchivo", err);
  }
}

// ── Páginas /oposiciones/<perfil>/<ccaa> ─────────────────────────────────────

/** Los patrones de un perfil, o «todo» si la página es solo de comunidad. */
type Patrones = { incluye: string[]; excluye?: string[] };
const TODO: Patrones = { incluye: ["%"] };

export type ListadoOposiciones = {
  /** Con fecha límite conocida y aún no vencida. */
  abiertas: Convocatoria[];
  /** El resto de los últimos 12 meses: plazo vencido o sin plazo conocido. */
  recientes: Convocatoria[];
  /** Todas las publicadas en los últimos 12 meses, abiertas o no. */
  totalAnio: number;
};

/**
 * Convocatorias de un perfil y/o comunidad para las páginas de /oposiciones.
 *
 * «Abiertas» son solo las que tienen una fecha límite futura. La regla de
 * vigencia del buscador da también por viva una convocatoria sin plazo conocido
 * durante un año, y bajo el rótulo «plazo abierto» eso sería prometer algo que
 * no se sabe. Esas van con el resto del año, en «últimas publicadas»: quien
 * busca «oposiciones de bombero en Galicia» quiere saber también si hubo hace
 * poco y cuántas, aunque ya no pueda presentarse.
 *
 * El título se compara sin tildes con `translate`, igual que en
 * `buscarConvocatorias` (ver allí por qué no `unaccent`).
 */
export async function listarOposiciones(
  patrones: Patrones | null,
  ccaa: string | null,
): Promise<ListadoOposiciones> {
  const sql = clientCacheable();
  if (!sql) return { abiertas: [], recientes: [], totalAnio: 0 };
  const { incluye, excluye = [] } = patrones ?? TODO;
  const c = ccaa ?? "";

  try {
    const [abiertas, recientes, conteo] = await Promise.all([
      sql`
        SELECT id, titulo, organismo, ambito, ccaa,
               fecha_publicacion::text AS fecha_publicacion,
               fecha_fin_plazo::text AS fecha_fin_plazo, fecha_fin_aprox, plazo_texto,
               url_oficial, fuente_codigo
        FROM convocatorias
        WHERE fecha_fin_plazo >= CURRENT_DATE - (CASE WHEN fecha_fin_aprox THEN INTERVAL '4 days' ELSE INTERVAL '0 days' END)
          AND (${c} = '' OR ccaa = ${c})
          AND translate(lower(titulo), 'áéíóúüñàèìòùâêîôûãõç', 'aeiouunaeiouaeiouaoc') LIKE ANY(${incluye}::text[])
          AND NOT (translate(lower(titulo), 'áéíóúüñàèìòùâêîôûãõç', 'aeiouunaeiouaeiouaoc') LIKE ANY(${excluye}::text[]))
        ORDER BY fecha_fin_plazo ASC, fecha_publicacion DESC, id DESC
        LIMIT 60
      `,
      sql`
        SELECT id, titulo, organismo, ambito, ccaa,
               fecha_publicacion::text AS fecha_publicacion,
               fecha_fin_plazo::text AS fecha_fin_plazo, fecha_fin_aprox, plazo_texto,
               url_oficial, fuente_codigo
        FROM convocatorias
        WHERE (fecha_fin_plazo IS NULL OR fecha_fin_plazo < CURRENT_DATE - (CASE WHEN fecha_fin_aprox THEN INTERVAL '4 days' ELSE INTERVAL '0 days' END))
          AND fecha_publicacion >= CURRENT_DATE - INTERVAL '1 year'
          AND (${c} = '' OR ccaa = ${c})
          AND translate(lower(titulo), 'áéíóúüñàèìòùâêîôûãõç', 'aeiouunaeiouaeiouaoc') LIKE ANY(${incluye}::text[])
          AND NOT (translate(lower(titulo), 'áéíóúüñàèìòùâêîôûãõç', 'aeiouunaeiouaeiouaoc') LIKE ANY(${excluye}::text[]))
        ORDER BY fecha_publicacion DESC, id DESC
        LIMIT 30
      `,
      sql`
        SELECT count(*)::int AS total
        FROM convocatorias
        WHERE fecha_publicacion >= CURRENT_DATE - INTERVAL '1 year'
          AND (${c} = '' OR ccaa = ${c})
          AND translate(lower(titulo), 'áéíóúüñàèìòùâêîôûãõç', 'aeiouunaeiouaeiouaoc') LIKE ANY(${incluye}::text[])
          AND NOT (translate(lower(titulo), 'áéíóúüñàèìòùâêîôûãõç', 'aeiouunaeiouaeiouaoc') LIKE ANY(${excluye}::text[]))
      `,
    ]);
    return {
      abiertas: abiertas as Convocatoria[],
      recientes: recientes as Convocatoria[],
      totalAnio: (conteo as { total: number }[])[0]?.total ?? 0,
    };
  } catch (err) {
    fallo("listarOposiciones", err);
  }
}

export type ConteoOposiciones = {
  /** perfil → total de los últimos 12 meses (toda España). */
  porPerfil: Record<string, number>;
  /** ccaa → total de los últimos 12 meses (todos los perfiles). */
  porCcaa: Record<string, number>;
  /** `${perfil}|${ccaa}` → total de los últimos 12 meses. */
  porPar: Record<string, number>;
};

/** Etiqueta de caché del recuento de /oposiciones; la invalida `/api/revalidar`. */
export const TAG_CONTEO_OPOSICIONES = "conteo-oposiciones";

type PerfilConteo = { slug: string; incluye: string[]; excluye?: string[] };

/**
 * Cuántas convocatorias tiene cada perfil, comunidad y par en los últimos 12
 * meses, en dos consultas. Lo usan el índice /oposiciones, los enlaces cruzados
 * de cada página (solo se enlaza lo que tiene contenido) y el sitemap.
 *
 * El resultado se guarda en la Data Cache y lo comparten todas las páginas. La
 * consulta cruza cada convocatoria del año con los patrones de los 28 perfiles
 * —cientos de miles de `LIKE`— y es, con diferencia, la más cara del sitio.
 * Cada página de /oposiciones la repetía al regenerarse, más de 200 veces al
 * día para obtener siempre lo mismo: con el compute de Neon a 0,5 CU una sola
 * página tardó 84 s en regenerarse (2026-11-11). Era lo que más cupo gastaba.
 *
 * Sin base de datos no pasa por la caché: un recuento vacío guardado durante
 * el build dejaría /oposiciones sin enlaces hasta la siguiente ingesta.
 */
export async function contarOposiciones(perfiles: PerfilConteo[]): Promise<ConteoOposiciones> {
  if (!process.env.DATABASE_URL) return { porPerfil: {}, porCcaa: {}, porPar: {} };
  return contarOposicionesCacheado(perfiles);
}

const contarOposicionesCacheado = unstable_cache(consultarConteoOposiciones, ["conteo-oposiciones"], {
  revalidate: false,
  tags: [TAG_CONTEO_OPOSICIONES],
});

async function consultarConteoOposiciones(perfiles: PerfilConteo[]): Promise<ConteoOposiciones> {
  const vacio: ConteoOposiciones = { porPerfil: {}, porCcaa: {}, porPar: {} };
  const sql = clientCacheable();
  if (!sql) return vacio;

  // VALUES con un trío de parámetros por perfil: ($1, $2::text[], $3::text[]), …
  const params: unknown[] = [];
  const filas = perfiles.map((p) => {
    params.push(p.slug, p.incluye, p.excluye ?? []);
    const n = params.length;
    return `($${n - 2}::text, $${n - 1}::text[], $${n}::text[])`;
  });

  try {
    const [pares, ccaas] = await Promise.all([
      sql.unsafe(
        `WITH c AS (
           SELECT translate(lower(titulo), 'áéíóúüñàèìòùâêîôûãõç', 'aeiouunaeiouaeiouaoc') AS t, ccaa
           FROM convocatorias
           WHERE fecha_publicacion >= CURRENT_DATE - INTERVAL '1 year'
         ), p(slug, inc, exc) AS (VALUES ${filas.join(", ")})
         SELECT p.slug, c.ccaa, count(*)::int AS n
         FROM p JOIN c ON c.t LIKE ANY(p.inc) AND NOT (c.t LIKE ANY(p.exc))
         GROUP BY p.slug, c.ccaa`,
        params,
      ),
      sql`
        SELECT ccaa, count(*)::int AS n
        FROM convocatorias
        WHERE fecha_publicacion >= CURRENT_DATE - INTERVAL '1 year' AND ccaa IS NOT NULL
        GROUP BY ccaa
      `,
    ]);

    const out: ConteoOposiciones = { porPerfil: {}, porCcaa: {}, porPar: {} };
    for (const r of pares as { slug: string; ccaa: string | null; n: number }[]) {
      out.porPerfil[r.slug] = (out.porPerfil[r.slug] ?? 0) + r.n;
      if (r.ccaa) out.porPar[`${r.slug}|${r.ccaa}`] = r.n;
    }
    for (const r of ccaas as { ccaa: string; n: number }[]) out.porCcaa[r.ccaa] = r.n;
    return out;
  } catch (err) {
    fallo("contarOposiciones", err);
  }
}
