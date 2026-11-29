"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

export type NavItem = { href: string; label: string; external?: boolean };

const linkClass =
  "header-link flex min-h-11 items-center px-2 text-white no-underline hover:text-gold-light sm:min-h-0 sm:px-0";

/**
 * Navegación de la cabecera. En móvil eran siete enlaces repartidos en tres
 * filas que se comían media pantalla antes del primer titular; ahora quedan
 * detrás de un botón «Menú» y en escritorio se ven en línea como siempre.
 *
 * El menú se cierra al cambiar de página comparando la ruta con la anterior
 * durante el render, no con un efecto (ver CLAUDE.md del monorepo).
 */
export function NavPrincipal({ items }: { items: NavItem[] }) {
  const [abierto, setAbierto] = useState(false);
  const ruta = usePathname();
  const [rutaPrevia, setRutaPrevia] = useState(ruta);
  if (ruta !== rutaPrevia) {
    setRutaPrevia(ruta);
    setAbierto(false);
  }

  return (
    // En móvil la lista se despliega superpuesta bajo la cabecera (que es
    // `relative`), así el botón no cambia de sitio al abrir.
    <nav aria-label="Principal">
      <button
        type="button"
        aria-expanded={abierto}
        aria-controls="menu-principal"
        onClick={() => setAbierto((v) => !v)}
        className="inline-flex min-h-11 items-center gap-2 rounded border border-white/40 px-3 text-sm font-semibold text-white sm:hidden"
      >
        <span aria-hidden="true">{abierto ? "✕" : "☰"}</span>
        Menú
      </button>
      <ul
        id="menu-principal"
        className={`${abierto ? "flex" : "hidden"} absolute inset-x-0 top-full z-50 flex-col border-t border-white/20 bg-navy px-4 pb-3 pt-2 text-sm font-medium shadow-lg sm:static sm:flex sm:flex-row sm:items-center sm:gap-x-6 sm:border-0 sm:bg-transparent sm:p-0 sm:shadow-none`}
      >
        {items.map((item) => (
          <li key={item.href}>
            {item.external ? (
              <a href={item.href} className={linkClass} target="_blank" rel="noopener noreferrer">
                {item.label}
              </a>
            ) : (
              <Link
                href={item.href}
                className={linkClass}
                aria-current={ruta === item.href ? "page" : undefined}
              >
                {item.label}
              </Link>
            )}
          </li>
        ))}
      </ul>
    </nav>
  );
}
