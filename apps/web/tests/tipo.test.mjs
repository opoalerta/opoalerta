import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import ts from "typescript";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function load(file) {
  const source = ts.transpileModule(readFileSync(resolve(root, file), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const mod = { exports: {} };
  new Function("module", "exports", source)(mod, mod.exports);
  return mod.exports;
}

const { tipoPublicacion } = load("lib/tipo.ts");

// Títulos reales de la portada del 29/11/2026 y del archivo.
const CASOS = [
  ["Adjudicación de plazas por concurso oposición abierto", "resultado"],
  [
    "Resolución de la consejera de Trabajo, Función Pública y Diálogo Social por la que se aprueba la lista de aspirantes que han superado las pruebas selectivas",
    "resultado",
  ],
  [
    "Resolución del consejero de Hacienda por la cual se aprueba la constitución de la bolsa de trabajo mediante concurso de méritos",
    "bolsa",
  ],
  [
    "Por acuerdo de la Junta de Gobierno Local se aprueban la convocatoria y bases para constituir una bolsa de trabajo de personal funcionario interino",
    "bolsa",
  ],
  [
    "Convocatoria para cubrir diez plazas vacantes de limpiador/a, personal laboral fijo, del Consell Insular de Formentera",
    "convocatoria",
  ],
  [
    "Resolución de 24 de noviembre de 2026, de la Universidad de Jaén, por la que se corrigen errores en la de 8 de julio de 2026",
    "correccion",
  ],
  [
    "Corrección de errores de la convocatoria de una plaza de auxiliar administrativo",
    "correccion",
  ],
  [
    "Resolución por la que se aprueba la lista provisional de personas admitidas y excluidas en la bolsa de enfermería",
    "admitidos",
  ],
  [
    "Resolución por la que se modifica la composición de la Comisión de selección del concurso",
    "tribunal",
  ],
  ["Constitución de una bolsa de movilidad interna de la categoría de auxiliar administrativo", "bolsa"],
  ["Anuncio sin pistas sobre el tipo", null],
];

for (const [titulo, esperado] of CASOS) {
  test(`tipo de «${titulo.slice(0, 60)}…» es ${esperado}`, () => {
    assert.equal(tipoPublicacion(titulo), esperado);
  });
}
