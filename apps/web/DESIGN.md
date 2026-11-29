# Diseño de interfaz de OpoAlerta

Este documento recoge las decisiones de diseño, el sistema visual y los componentes de la aplicación web de OpoAlerta. Está pensado para mantener la coherencia a medida que el proyecto crece y para facilitar la contribución de nuevos desarrolladores.

## Principios de diseño

1. **Claridad institucional**: la interfaz debe leerse como un servicio público de confianza, no como una aplicación comercial.
2. **Sencillez maximalista**: mostrar todos los detalles relevantes del proyecto (fuentes, estado, licencias, roadmap…) pero sin recargar la página.
3. **Accesibilidad primero**: contraste suficiente, foco visible, navegación por teclado y etiquetas semánticas.
4. **Mobile-first**: el diseño debe funcionar igual de bien en móvil que en escritorio.
5. **Sin publicidad ni distracciones**: no hay anuncios, pop-ups, ni llamadas la acción agresivas.

## Inspiración

El rediseño toma como referencia el estilo visual de las administraciones neerlandesas, en especial el de la **Belastingdienst** y el **Rijksoverheid Design System**:

- Fondo blanco con franjas gris muy claro para separar secciones.
- Azul oscuro institucional en cabecera y pie.
- Acento amarillo como detalle de identidad.
- Tipografía limpia y jerarquía tipográfica evidente.
- Cajas de aviso con borde lateral de color.
- Tablas con encabezados azules y filas alternadas suaves.

## Stack

- **Framework**: Next.js 16 App Router.
- **UI**: React 19.2, React DOM 19.2, Tailwind CSS 4.
- **Linter**: ESLint 9 con flat config (`eslint.config.mjs` importando `eslint-config-next`).
- **Base de datos**: PostgreSQL vía Neon (`@neondatabase/serverless`).
- **Despliegue**: Vercel.
- No se usan librerías de componentes externas ni iconos de terceros.

> El comando de lint es `pnpm lint`, que ejecuta `eslint .`. Next.js 16 eliminó el comando `next lint`, así que usamos ESLint directamente.

## Sistema visual

### Paleta de colores

| Nombre | Hex | Uso |
|--------|-----|-----|
| Blanco | `#ffffff` | Fondo principal y tarjetas. |
| Gris superficie | `#f3f5f6` | Franjas de sección y fondos de cajas. |
| Texto principal | `#1a1a1a` | Títulos, párrafos y cuerpo. |
| Texto secundario | `#595959` | Subtítulos, metadatos, pies. |
| Azul primario | `#01689b` | Enlaces, botones primarios, acentos. |
| Azul oscuro | `#154273` | Cabecera, pie, títulos de página. |
| Amarillo acento | `#f9e11e` | Franja de identidad, badges destacados. |
| Verde éxito | `#39870c` | Estados positivos, fuentes activas. |
| Rojo advertencia | `#d52b1e` | Errores, sin datos, advertencias. |
| Borde suave | `#e5e5e5` | Bordes de tarjetas y tablas. |
| Borde medio | `#cccccc` | Bordes de inputs y botones secundarios. |
| Foco | `#2b7bb9` | Outline de foco visible. |

### Tipografía

- **Familia**: `system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif`.
- **Tamaños**:
  - Hero: `text-4xl sm:text-5xl`, negrita, tracking ligeramente ajustado.
  - H1 de página: `text-3xl sm:text-4xl`, color azul oscuro.
  - H2 de sección: `text-2xl`, color azul oscuro.
  - H3 / subtítulo: `text-lg`, color azul oscuro.
  - Cuerpo: tamaño base (`1rem`), color texto principal.
  - Metadatos: `text-sm` o `text-xs`, color texto secundario.
- **Interlineado**: `1.6` en el body para legibilidad.

### Espaciado y layout

- Contenedor principal: `mx-auto max-w-6xl px-4 sm:px-6 lg:px-8`.
- Padding vertical de secciones: `py-12` a `py-16`.
- Gap entre tarjetas y bloques: `gap-3`, `gap-4`, `gap-6` o `gap-8` según densidad.
- Bordes redondeados: `rounded` o `rounded-r` para cajas; `rounded` para tarjetas.

## Componentes

Todos los componentes están en `app/components/`.

### `Header`

- Fondo azul oscuro (`#154273`), texto blanco.
- Logo (`LogoHorizontalDark`) a la izquierda.
- Navegación principal (`NavPrincipal`, componente de cliente): Inicio, Convocatorias, Por puesto, Blog, Sobre el proyecto, Estado y GitHub, por orden de importancia.
- En móvil la navegación queda tras un botón «Menú» (`aria-expanded`) y se despliega a lo ancho bajo el logo; en escritorio va en línea. Cada enlace tiene 44 px de zona táctil en móvil.
- Franja amarilla de 4 px en la parte inferior como detalle de identidad institucional.

### `Footer`

- Fondo azul oscuro, texto blanco, tres columnas en escritorio.
- Columnas: descripción del proyecto con el botón «Invítanos a un café», enlaces del proyecto (convocatorias, por puesto, sobre, estado, blog, RSS, hoja de ruta, contribuir, código) y licencias.
- Nota final: «Proyecto cívico · Open source».

### `Container`

Contenedor centrado con padding responsive. Se usa para envolver el contenido de cada sección.

### `PageHeader`

- Breadcrumb simple (`Inicio / Página actual`).
- Título de página (`h1`) en azul oscuro.
- Descripción opcional (lead) en texto secundario.

### `NoticeBox`

Caja informativa con borde lateral de color para destacar avisos. Variantes:

- `info`: borde azul, fondo gris superficie.
- `warning`: borde rojo, fondo rojo muy claro.
- `success`: borde verde, fondo verde muy claro.

### `FeatureBlock`

Bloque de características con un número en un círculo azul, título y párrafo. Se usa para explicar "Cómo funciona".

### `ConvocatoriaCard`

Tarjeta de convocatoria con:

- Badge de fuente (`BOE`, `BOJA`…), ámbito/CCAA y fecha de publicación.
- Título oficial recortado a 4 líneas (`line-clamp-4`; el completo en `title` y en la ficha) y organismo a 2.
- Fila de etiquetas, solo si hay dato:
  - **Tipo de publicación** (`lib/tipo.ts`): Convocatoria, Bolsa, Admitidos, Tribunal, Resultado o Corrección, deducido del título. Borde gris, texto azul.
  - **Plazo hasta dd/mm/aaaa** (con `≈` si es estimado), fondo verde éxito. Es un hecho y no un estado («abierto»), porque las tarjetas viven en páginas que no caducan.
- Estado hover: borde dorado y sombra suave.

### `ConvocatoriaSearch`

Componente cliente (`"use client"`) que filtra en Postgres vía `/api/convocatorias`:

- Input de búsqueda con `label` oculto para lectores de pantalla.
- Desplegables de fuente, ámbito, comunidad y orden («Más recientes» / «Plazo cercano»). La fila de chips por fuente se quitó: duplicaba el desplegable.
- Botón «Limpiar» cuando hay filtros.
- Contador `aria-live` en «N convocatorias vigentes» (con separador de miles), para distinguirlo del total del archivo, que incluye las de plazo cerrado.
- Tarjetas por tandas de 24 con «Ver más». En «Más recientes» las fuentes se alternan dentro de cada día.
- Formulario de alerta por email o Telegram con los filtros activos.

### `EstadoTable`

Tabla de fuentes con columnas:

- Fuente (código + nombre).
- Convocatorias recogidas.
- Última ejecución (hora española) y nuevas de esa pasada.
- Badge de estado: OK (verde), Error (rojo), En curso, o «Sin leer +48 h» (ámbar) cuando la última lectura es más vieja que eso aunque terminara bien.

### `NavPrincipal`, `DiasRestantes` y `AnadirCalendario`

Componentes de cliente. `DiasRestantes` y `AnadirCalendario` dependen de la fecha de hoy y la ficha no caduca, así que se calculan en el navegador (guardia `useSyncExternalStore`, sin efecto). El `.ics` se genera en el navegador, sin ruta de servidor.

## Estructura de páginas

### `/` (home)

1. **Hero**: etiqueta «Proyecto cívico · Open source», título y descripción.
2. **Últimas convocatorias**: `ConvocatoriaSearch` + enlace al archivo completo.
3. **Cierran pronto**: hasta 6 convocatorias con fecha de fin exacta en los próximos 7 días (oculta si no hay).
4. **Cómo funciona**: 3 bloques (ingesta, normalización, alertas).
5. **Fuentes oficiales**: una tarjeta por fuente con su estado real, y la lista de comunidades sin boletín propio, sacada de la base.
6. **Open source y contribución**.
7. **FAQ**.

### `/convocatorias`

Archivo completo (también plazo cerrado), 50 por página. Paginación con ventana (`1 … 6 7 [8] 9 10 … 428`) y la lista completa de páginas plegada en un `<details>` para que los rastreadores lleguen a cualquiera.

### `/convocatoria/[id]`

H1 con el título oficial a `text-2xl sm:text-3xl`; datos en tarjetas (ámbito, fuente con su nombre, publicación, fin de plazo con días restantes, y cuerpo/grupo/plazas/acceso/titulación cuando constan); botones «Ver convocatoria oficial», «Añadir el plazo al calendario» y «Volver al buscador».

### `/estado`

1. Breadcrumb.
2. Título y descripción.
3. Resumen de totales (fuentes y convocatorias recogidas, plazo cerrado incluido).
4. Tabla de estado de fuentes.
5. Mensaje de aviso si no hay conexión a base de datos.

## Accesibilidad

- `html lang="es"`.
- Navegación con `<nav aria-label="Principal">` y `<nav aria-label="Breadcrumb">`.
- Inputs con `label` asociado (visualmente oculto si es necesario).
- Foco visible en enlaces, botones e inputs mediante `focus-visible` con outline de 3 px.
- Contraste de colores compatible con WCAG AA.
- Uso de elementos semánticos: `<header>`, `<main>`, `<footer>`, `<section>`, `<table>`, `<thead>`, `<tbody>`.

## Decisiones de diseño tomadas

- **Tema claro en lugar de oscuro**: se alinea con el estilo de servicios públicos neerlandeses y mejora la legibilidad en exteriores y pantallas de bajo brillo.
- **Sin dark mode por ahora**: simplifica el mantenimiento. Se puede añadir más adelante si hay demanda.
- **Sin iconos externos**: se usan solo elementos tipográficos y formas geométricas (círculos, badges) para evitar dependencias y mantener la carga ligera.
- **Buscador en cliente**: filtra las 30 convocatorias cargadas sin añadir backend, manteniendo la página principal como Server Component para el fetch inicial.
- **Layout compartido**: Header y Footer se incluyen en `layout.tsx` para no repetir código en cada página.
- **Estilos globales con baja especificidad**: en `globals.css` los estilos base de enlaces (`:where(a)`) y código (`:where(code)`) usan `:where()` para no anular las clases utilitarias de Tailwind (por ejemplo, `text-white` o `no-underline` en la cabecera).
- **ESLint flat config nativa**: en Next.js 16 se eliminó `next lint`, por lo que `eslint.config.mjs` usa directamente los paquetes `eslint-config-next` y `eslint-config-next/typescript` sin `FlatCompat`.
- **Next.js gestiona `tsconfig.json`**: el build de Next.js 16 añade automáticamente `jsx: react-jsx` e include `.next/dev/types/**/*.ts` en `tsconfig.json`.

## Cómo probar el diseño

```bash
cd apps/web
pnpm install
pnpm lint        # eslint directamente (next lint se eliminó en Next.js 16)
pnpm build
pnpm dev
```

Y para verificar que no se rompe nada antes de subir cambios:

```bash
pnpm lint
pnpm build
```

## Mantenimiento futuro

Cuando se añadan nuevas páginas o secciones:

1. Usar `Container` para centrar el contenido.
2. Usar `PageHeader` para títulos de página.
3. Usar `NoticeBox` para avisos importantes.
4. Mantener la paleta de colores; no introducir nuevos colores sin consenso.
5. Asegurar que los nuevos componentes pasan `pnpm lint` y `pnpm build`.

## Accesibilidad

Checklist para cualquier componente nuevo o modificado. Los ratios están
calculados sobre la paleta de `globals.css`; si cambias un token, recalcúlalos.

### Contraste

| Uso | Mínimo WCAG AA | Cómo cumplirlo aquí |
| :--- | :--- | :--- |
| Texto normal (< 18.66px o no negrita) | 4.5:1 | `text-ink` o `text-navy-700` sobre blanco/crema |
| Texto grande (≥ 24px, o ≥ 18.66px negrita) | 3:1 | `text-slate` vale; por debajo de ese tamaño, no |
| Borde de un control, iconos con significado | 3:1 | `border-border-strong`, nunca `border-border` |
| Indicador de foco | 3:1 | `ring-focus` |

**El dorado no admite texto blanco.** `#D9A62B` con blanco da 2.22:1, que no
llega ni al mínimo de texto grande. Sobre dorado va `text-navy` (5.68:1). Si
necesitas un botón dorado con texto claro, oscurece el fondo, no aclares el
texto.

Tres tokens se corrigieron por esto y conviene no revertirlos:

- `--color-slate` pasó de `#8792A2` a `#5F6B7A`. El anterior daba 3.15:1 sobre
  blanco y se usaba para el contador de resultados y los placeholder. El tono
  claro sigue disponible como `--color-slate-light`, solo para decoración que
  no transporte texto.
- `--color-border-strong` pasó de `#cccccc` (1.61:1) a `#949494` (3.03:1). Es el
  borde de todos los inputs y selects, y WCAG 1.4.11 le exige 3:1.
- `--color-focus` pasó del dorado (2.22:1) al navy (12.64:1). Un indicador de
  foco que no se distingue del fondo es justo el que necesita quien navega con
  teclado.

### Teclado

- Todo control accionable con ratón lo es con `Tab` + `Enter`/`Espacio`. Usa
  `<button type="button">`, no un `<div onClick>`.
- Anillo de foco visible en **todos** los controles, incluidos los chips y los
  botones de paginación: `focus:ring-2 focus:ring-focus focus:ring-offset-1
  focus:outline-none`. Quitar el `outline` sin poner un `ring` deja la página
  inutilizable con teclado.
- El orden del DOM es el orden de tabulación. No reordenes visualmente con
  `order-*` sin comprobarlo.

### Estado y anuncios

- Un botón que alterna un filtro lleva `aria-pressed`. El color no basta: sin
  él, un lector de pantalla no distingue el chip activo del resto.
- Un grupo de filtros va en `<div role="group" aria-label="…">`, para que se
  anuncie como un conjunto y no como botones sueltos.
- Si un cambio actualiza resultados **sin mover el foco ni navegar**, el
  recuento va en `role="status" aria-live="polite"`. Filtrar en el buscador no
  producía ninguna señal audible antes de esto.
- Todo `<input>` y `<select>` lleva `<label>`, aunque sea `sr-only`. Un
  `placeholder` no es una etiqueta: desaparece al escribir.

### Cómo comprobarlo

Sin dependencias nuevas:

1. Navega la página entera con `Tab`. Si en algún punto no sabes dónde estás,
   falta un anillo de foco.
2. En las DevTools, panel Accessibility, revisa que los chips expongan
   `pressed: true/false` y que el contador tenga `live: polite`.
3. Para el contraste, calcula el ratio con los valores de `globals.css` en vez
   de fiarte del ojo: el dorado sobre blanco parece legible y no lo es.
