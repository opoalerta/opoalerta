import Link from "next/link";
import { LogoHorizontalDark } from "./Logo";
import { NavPrincipal, type NavItem } from "./NavPrincipal";

// La cabecera sale en todas las páginas, así que es el enlace interno que más
// pesa. Estaba gastada en /estado —una página de diagnóstico— y en un enlace
// externo, mientras /sobre y /blog solo se alcanzaban desde el footer y el
// archivo de convocatorias desde ningún sitio. El orden es el de importancia.
const navItems: NavItem[] = [
  { href: "/", label: "Inicio" },
  { href: "/convocatorias", label: "Convocatorias" },
  { href: "/oposiciones", label: "Por puesto" },
  { href: "/blog", label: "Blog" },
  { href: "/sobre", label: "Sobre el proyecto" },
  { href: "/estado", label: "Estado" },
  { href: "https://github.com/opoalerta/opoalerta", label: "GitHub", external: true },
];

export function Header() {
  return (
    <header className="relative bg-navy text-white">
      <div className="mx-auto max-w-6xl px-4 py-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between gap-x-4">
          <Link
            href="/"
            className="inline-block text-white no-underline hover:opacity-90 focus-visible:rounded"
          >
            <LogoHorizontalDark className="h-10 w-auto" />
          </Link>
          <NavPrincipal items={navItems} />
        </div>
      </div>
      <div className="h-1 bg-gold-light" aria-hidden="true" />
    </header>
  );
}
