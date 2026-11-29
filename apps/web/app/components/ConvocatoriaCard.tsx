import Link from "next/link";
import { CCAA_NOMBRE } from "@/lib/ccaa";
import type { Convocatoria } from "@/lib/db";
import { rutaConvocatoria } from "@/lib/site";
import { TIPO_LABEL, tipoPublicacion } from "@/lib/tipo";

function fmtFecha(iso: string | null): string {
  if (!iso) return "—";
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

export function ConvocatoriaCard({ convocatoria }: { convocatoria: Convocatoria }) {
  const ambito =
    convocatoria.ambito === "estatal"
      ? "Estatal"
      : convocatoria.ambito === "europeo"
        ? "Unión Europea"
        : CCAA_NOMBRE[convocatoria.ccaa ?? ""] ?? convocatoria.ambito;
  const tipo = tipoPublicacion(convocatoria.titulo);

  return (
    <Link
      href={rutaConvocatoria(convocatoria.id)}
      // Sin prefetch: un listado pinta decenas de tarjetas y cada una, al entrar
      // en pantalla, pedía su ficha por adelantado. Los rastreadores que ejecutan
      // JS multiplicaban así cada visita por la página entera de fichas, y eso
      // contaba como peticiones y escrituras ISR en Vercel (cupo agotado,
      // 2026-11). La ficha carga igual al hacer clic.
      prefetch={false}
      className="group block rounded border border-border bg-white p-4 no-underline shadow-sm transition hover:border-gold hover:shadow-md"
    >
      <div className="mb-2 flex flex-wrap items-center gap-2 text-xs text-slate">
        <span className="rounded bg-cream px-2 py-1 font-semibold uppercase text-navy-700">
          {convocatoria.fuente_codigo}
        </span>
        <span>{ambito}</span>
        <span className="text-slate">· {fmtFecha(convocatoria.fecha_publicacion)}</span>
      </div>
      {/* El título oficial llega a las quince líneas y convertía cada tarjeta
          en un párrafo: se corta a cuatro y el entero queda en la ficha y en el
          `title` para quien pase el ratón. */}
      <h3
        title={convocatoria.titulo}
        className="mb-1 line-clamp-4 text-base font-semibold leading-snug text-ink group-hover:text-navy-700"
      >
        {convocatoria.titulo}
      </h3>
      <p className="line-clamp-2 text-sm text-slate">{convocatoria.organismo}</p>
      {(tipo || convocatoria.fecha_fin_plazo) && (
        // Hechos, no estados: «plazo hasta el 09/12» sigue siendo verdad en una
        // página cacheada, «plazo abierto» dejaría de serlo sin que nadie la
        // regenerase (el archivo no caduca nunca).
        <div className="mt-3 flex flex-wrap gap-2 text-xs font-semibold">
          {tipo && (
            <span className="rounded border border-border-strong px-2 py-0.5 text-navy-700">
              {TIPO_LABEL[tipo]}
            </span>
          )}
          {convocatoria.fecha_fin_plazo && (
            <span className="rounded bg-success-bg px-2 py-0.5 text-success">
              Plazo hasta {convocatoria.fecha_fin_aprox ? "≈ " : ""}
              {fmtFecha(convocatoria.fecha_fin_plazo)}
            </span>
          )}
        </div>
      )}
    </Link>
  );
}
