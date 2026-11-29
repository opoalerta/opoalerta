/**
 * Qué clase de publicación es una convocatoria, a partir de su título.
 *
 * La sección de oposiciones de un boletín no trae solo convocatorias: también
 * listas de admitidos, nombramientos, tribunales y correcciones de errores del
 * mismo proceso. En las tarjetas todas pesaban igual, y quien busca plazas
 * abiertas tenía que leer quince líneas de «RESOLUCIÓN de…» para descubrir que
 * era una lista de aprobados. Esto le pone una etiqueta corta a cada una.
 *
 * Es una heurística sobre el título, y el orden de las reglas importa: una
 * «corrección de errores de la convocatoria» es una corrección, no una
 * convocatoria, y una «lista de admitidos de la bolsa» es una lista, no una
 * bolsa. Si nada encaja devuelve `null` y la tarjeta no pinta etiqueta: mejor
 * sin etiqueta que con una inventada.
 */

export type TipoPublicacion =
  | "correccion"
  | "admitidos"
  | "resultado"
  | "tribunal"
  | "bolsa"
  | "convocatoria";

export const TIPO_LABEL: Record<TipoPublicacion, string> = {
  correccion: "Corrección",
  admitidos: "Admitidos",
  resultado: "Resultado",
  tribunal: "Tribunal",
  bolsa: "Bolsa",
  convocatoria: "Convocatoria",
};

const sinTildes = (t: string) =>
  t
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");

const REGLAS: [TipoPublicacion, RegExp][] = [
  ["correccion", /\b(correccion de errores?|se corrige[n]?|se rectifica|rectificacion|modifica(?:cion)? (?:de )?(?:la|las) bases)\b/],
  [
    "admitidos",
    /\b(admitid[oa]s|excluid[oa]s|lista (?:provisional|definitiva) de (?:personas )?aspirantes|relacion (?:provisional|definitiva) de aspirantes)\b/,
  ],
  [
    "resultado",
    /\b(nombra(?:miento)?s?|se nombra|adjudica(?:cion)?|toma de posesion|aprobad[oa]s|han superado|calificaciones|puntuaciones|seleccionad[oa]s|propuesta de (?:contratacion|nombramiento)|lista definitiva de (?:la )?bolsa)\b/,
  ],
  ["tribunal", /\b(tribunal(?:es)? calificador|comision de seleccion|composicion del tribunal|designa(?:cion)? (?:de )?(?:los )?miembros)\b/],
  ["bolsa", /\b(bolsa(?:s)? de (?:trabajo|empleo)|bolsa (?:ordinaria|extraordinaria)|constitu(?:ir|cion) (?:de )?una bolsa)\b/],
  ["convocatoria", /\b(convoca|convocatoria|bases (?:especificas|generales|reguladoras)|proceso selectivo|oferta de empleo)\b/],
];

export function tipoPublicacion(titulo: string): TipoPublicacion | null {
  const t = sinTildes(titulo);
  for (const [tipo, re] of REGLAS) if (re.test(t)) return tipo;
  return null;
}
