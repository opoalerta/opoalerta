"use client";

import { useSyncExternalStore } from "react";

/**
 * Lo que depende de la fecha de hoy en una ficha: cuántos días quedan de plazo
 * y el botón de añadirlo al calendario.
 *
 * La ficha se genera una vez y no caduca (`revalidate = false`), así que
 * cualquier «quedan N días» pintado en el servidor sería mentira al día
 * siguiente. Se calcula en el navegador; en el servidor y en la hidratación no
 * se pinta nada, con el guardia de `useSyncExternalStore` en vez de un efecto.
 */
const sinSuscripcion = () => () => {};
function useEnCliente(): boolean {
  return useSyncExternalStore(
    sinSuscripcion,
    () => true,
    () => false,
  );
}

function diasHasta(iso: string): number {
  const [y, m, d] = iso.split("-").map(Number);
  const fin = Date.UTC(y, m - 1, d);
  const hoy = new Date();
  const hoyUtc = Date.UTC(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
  return Math.round((fin - hoyUtc) / 86_400_000);
}

export function DiasRestantes({ fin, aprox }: { fin: string; aprox: boolean }) {
  const cliente = useEnCliente();
  if (!cliente) return null;
  const dias = diasHasta(fin);
  const [texto, clase] =
    dias < 0
      ? ["Plazo cerrado", "bg-cream text-slate"]
      : dias === 0
        ? ["Último día de plazo", "bg-danger-bg text-danger"]
        : [
            `${aprox ? "Quedan unos" : "Quedan"} ${dias} ${dias === 1 ? "día" : "días"}`,
            dias <= 3 ? "bg-danger-bg text-danger" : "bg-success-bg text-success",
          ];
  return (
    <span className={`mt-2 inline-block rounded px-2 py-0.5 text-sm font-semibold ${clase}`}>
      {texto}
    </span>
  );
}

/** Escapa un texto para una línea de iCalendar (RFC 5545 §3.3.11). */
function escIcs(t: string): string {
  return t.replace(/\\/g, "\\\\").replace(/;/g, "\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

/**
 * Descarga un .ics con el fin de plazo como evento de día completo. Se arma en
 * el navegador: una ruta de servidor por ficha sería una función más que
 * mantener y que pagar por algo que cabe en diez líneas de texto.
 */
export function AnadirCalendario({
  id,
  titulo,
  fin,
  url,
}: {
  id: string;
  titulo: string;
  fin: string;
  url: string;
}) {
  const cliente = useEnCliente();
  if (!cliente || diasHasta(fin) < 0) return null;

  function descargar() {
    const dia = fin.replaceAll("-", "");
    const [y, m, d] = fin.split("-").map(Number);
    const siguiente = new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10).replaceAll("-", "");
    const ahora = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
    const ics = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//OpoAlerta//ES",
      "BEGIN:VEVENT",
      `UID:${escIcs(id)}@opoalerta.es`,
      `DTSTAMP:${ahora}`,
      `DTSTART;VALUE=DATE:${dia}`,
      `DTEND;VALUE=DATE:${siguiente}`,
      `SUMMARY:${escIcs(`Fin de plazo: ${titulo.slice(0, 120)}`)}`,
      `DESCRIPTION:${escIcs(`Confirma el plazo en la convocatoria oficial: ${url}`)}`,
      `URL:${url}`,
      "END:VEVENT",
      "END:VCALENDAR",
      "",
    ].join("\r\n");
    const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `plazo-${id.replace(/[^a-z0-9-]/gi, "-")}.ics`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  return (
    <button
      type="button"
      onClick={descargar}
      className="inline-flex items-center rounded border border-border bg-white px-6 py-3 text-base font-semibold text-navy-700 hover:border-gold"
    >
      Añadir el plazo al calendario
    </button>
  );
}
