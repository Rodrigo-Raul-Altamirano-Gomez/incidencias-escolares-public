import { expect, test } from "vitest";
import {
  abreAtencion,
  corrige,
  dictaSancion,
  gestiona,
  imprimeCaso,
  llevaElCaso,
  puede,
  type Caso,
  type Permiso,
  type Usuario,
} from "@/permisos";

const FUNCIONES = ["docente", "auxiliar", "directivo", "toe", "director"] as const;

const usuario = (datos: Partial<Usuario>) =>
  ({ funcion: "docente", esAdmin: false, esComite: false, activo: true, ...datos }) as Usuario;

// ERS v3.0, sección 4: qué funciones tienen cada permiso, sin ser administrador ni comité.
const MATRIZ: Record<Permiso, (typeof FUNCIONES)[number][]> = {
  administrar: [],
  ver_bitacora: ["director"],
  buscar_personas: ["toe", "director"],
  ver_personas: ["toe", "director"],
  ver_atenciones: ["toe", "director"],
  escribir_anotaciones: ["toe", "director"],
  pasar_asistencia: ["auxiliar"],
  ver_asistencia: ["auxiliar", "toe", "director"],
  ver_estadisticas: ["directivo", "toe", "director"],
};
const PERMISOS = Object.keys(MATRIZ) as Permiso[];

for (const permiso of PERMISOS) {
  for (const funcion of FUNCIONES) {
    const esperado = MATRIZ[permiso].includes(funcion);
    test(`${funcion} ${esperado ? "puede" : "no puede"} ${permiso}`, () => {
      expect(puede(usuario({ funcion }), permiso)).toBe(esperado);
    });
  }
}

test("ser administrador solo añade administrar, ver la bitácora y las personas", () => {
  const extra = PERMISOS.filter((p) => puede(usuario({ esAdmin: true }), p));
  expect(extra).toEqual(["administrar", "ver_bitacora", "buscar_personas", "ver_personas"]);
});

test("integrar el comité solo añade ver personas, atenciones y estadísticas", () => {
  const extra = PERMISOS.filter((p) => puede(usuario({ esComite: true }), p));
  expect(extra).toEqual(["ver_personas", "ver_atenciones", "ver_estadisticas"]);
});

test("un usuario inactivo no puede nada", () => {
  const inactivo = usuario({ funcion: "director", esAdmin: true, esComite: true, activo: false });
  expect(PERMISOS.filter((p) => puede(inactivo, p))).toEqual([]);
});

// Quién gestiona un caso: RN-07, RN-10 y RN-11 (DS 021-2026, 6.1, 7.2.a y IX.b).
const caso: Caso = {
  gravedad: "grave",
  aCargo: null,
  dudaGravedad: false,
  implicado: false,
  hayToe: true,
  hayDirector: true,
};
const QUIENES = {
  docente: usuario({}),
  comite: usuario({ esComite: true }),
  directivo: usuario({ funcion: "directivo" }),
  administrador: usuario({ funcion: "directivo", esAdmin: true }),
  toe: usuario({ funcion: "toe" }),
  director: usuario({ funcion: "director" }),
};

test.each<[string, Partial<Caso>, (keyof typeof QUIENES)[]]>([
  ["leve", { gravedad: "leve" }, ["toe"]],
  ["grave (TOE instruye y el director también interviene)", {}, ["toe", "director"]],
  ["leve con duda de gravedad (dirime el comité)", { gravedad: "leve", dudaGravedad: true }, ["director"]],
  [
    "con duda de gravedad y el director implicado",
    { gravedad: "leve", dudaGravedad: true, hayDirector: false },
    ["comite", "director"],
  ],
  ["muy grave", { gravedad: "muy_grave" }, ["director"]],
  ["grave, pero ya a cargo del comité", { aCargo: "comite" }, ["director"]],
  ["muy grave con el director implicado", { gravedad: "muy_grave", hayDirector: false }, ["comite", "director"]],
  ["grave con todo TOE implicado", { hayToe: false }, ["director"]],
  ["a cargo de TOE con todo TOE implicado", { aCargo: "toe", hayToe: false }, ["director"]],
  ["grave con TOE y director implicados", { hayToe: false, hayDirector: false }, ["comite", "director"]],
  ["con el propio usuario implicado", { implicado: true }, []],
])("gestiona un caso %s", (_, cambios, esperados) => {
  const quienes = Object.entries(QUIENES)
    .filter(([, u]) => gestiona(u, { ...caso, ...cambios }))
    .map(([nombre]) => nombre);
  expect(quienes).toEqual(esperados);
});

test("la cola operativa de un caso grave sigue en TOE mientras haya TOE sin conflicto", () => {
  const quienesLlevan = (cambios: Partial<Caso>) =>
    Object.entries(QUIENES)
      .filter(([, u]) => llevaElCaso(u, { ...caso, ...cambios }))
      .map(([nombre]) => nombre);
  expect(quienesLlevan({ aCargo: "toe" })).toEqual(["toe"]);
  expect(quienesLlevan({ dudaGravedad: true })).toEqual(["director"]);
  expect(quienesLlevan({ hayToe: false })).toEqual(["director"]);
});

test("solo el director dicta medidas sancionadoras, o el comité cuando él está implicado", () => {
  const quienesSancionan = (cambios: Partial<Caso>) =>
    Object.entries(QUIENES)
      .filter(([, u]) => dictaSancion(u, { ...caso, ...cambios }))
      .map(([nombre]) => nombre);
  expect(quienesSancionan({})).toEqual(["director"]);
  expect(quienesSancionan({ hayDirector: false })).toEqual(["comite", "director"]);
  expect(quienesSancionan({ implicado: true })).toEqual([]);
});

test("TOE abre atenciones muy graves aunque luego no las gestione", () => {
  const muyGrave: Caso = { ...caso, gravedad: "muy_grave" };
  expect(abreAtencion(QUIENES.toe, muyGrave)).toBe(true);
  expect(gestiona(QUIENES.toe, muyGrave)).toBe(false);
  expect(abreAtencion(QUIENES.toe, { ...muyGrave, implicado: true })).toBe(false);
  expect(abreAtencion(QUIENES.docente, muyGrave)).toBe(false);
});

test("el autor corrige sus leves registradas salvo si pidió dirimir la gravedad, e imprime sus leves", () => {
  const autor = usuario({ id: "autor" });
  const suya = { ...caso, gravedad: "leve" as const, creadoPor: "autor", estado: "registrada" };
  expect(corrige(autor, suya)).toBe(true);
  expect(corrige(autor, { ...suya, dudaGravedad: true })).toBe(false);
  expect(corrige(QUIENES.director, { ...suya, dudaGravedad: true })).toBe(true);
  expect(corrige(autor, { ...suya, gravedad: "grave" })).toBe(false);
  expect(corrige(autor, { ...suya, estado: "en_atencion" })).toBe(false);
  expect(corrige(autor, { ...suya, implicado: true })).toBe(false);
  expect(corrige(autor, { ...suya, creadoPor: "otro" })).toBe(false);
  expect(corrige(QUIENES.toe, { ...suya, estado: "anulada" })).toBe(false);

  expect(imprimeCaso(autor, suya)).toBe(true);
  expect(imprimeCaso(autor, { ...suya, estado: "cerrada" })).toBe(true);
  expect(imprimeCaso(autor, { ...suya, estado: "anulada" })).toBe(false);
  expect(imprimeCaso(autor, { ...suya, gravedad: "grave" })).toBe(false);
  expect(imprimeCaso(QUIENES.director, { ...suya, gravedad: "grave" })).toBe(true);
});
