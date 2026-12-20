"use server";

import { revalidatePath } from "next/cache";
import leerExcel from "read-excel-file/node";
import { z } from "zod";
import { ErrorDeUsuario } from "@/errores";
import { importar, revisar, type Opciones, type Revision } from "@/modulos/importacion/aplicar";
import {
  detectarBloques,
  funcionDeCargo,
  leerFilas,
  type Bloque,
  type Celda,
} from "@/modulos/importacion/lectura";
import { exigir } from "@/sesion";
import { normalizar } from "@/textos";

// El archivo se envía en cada paso y solo se lee en memoria: nunca se guarda.

type Respuesta<T> = { error: string } | { datos: T };
export type Analisis = { hoja: string; bloques: Bloque[] }[];

const clase = z.enum(["matricula", "personal"]);
const funcion = z.enum(["docente", "auxiliar", "directivo", "toe", "director"]);
const configuracion = z.object({
  clase,
  hoja: z.string(),
  bloque: z.number().int().min(0),
  columnas: z.record(z.string(), z.number().int().min(0).optional()),
  anio: z.number().int().min(2020, "Año no válido").max(2100, "Año no válido"),
  aulaPorDefecto: z
    .object({ grado: z.number().int().min(1).max(5), seccion: z.string().regex(/^[A-Z]$/) })
    .optional(),
  /** Vacío la primera vez: se proponen las que suelen corresponder a cada cargo. */
  funciones: z.record(z.string(), funcion.optional()).optional(),
});
export type Configuracion = z.input<typeof configuracion>;

async function responder<T>(fn: () => Promise<T>): Promise<Respuesta<T>> {
  try {
    return { datos: await fn() };
  } catch (e) {
    if (e instanceof ErrorDeUsuario) return { error: e.message };
    if (e instanceof z.ZodError) return { error: e.issues[0].message };
    throw e;
  }
}

async function abrir(datos: FormData) {
  const archivo = datos.get("archivo");
  if (!(archivo instanceof File) || archivo.size === 0)
    throw new ErrorDeUsuario("Elige un archivo de Excel");
  if (archivo.size > 10 * 1024 * 1024) throw new ErrorDeUsuario("El archivo pesa más de 10 MB");
  try {
    const hojas = await leerExcel(Buffer.from(await archivo.arrayBuffer()));
    return hojas.map((h) => ({ nombre: h.sheet, filas: h.data as Celda[][] }));
  } catch {
    throw new ErrorDeUsuario("No se pudo leer. Guárdalo como Libro de Excel (.xlsx) e inténtalo otra vez");
  }
}

export async function analizar(datos: FormData): Promise<Respuesta<Analisis>> {
  await exigir("administrar");
  return responder(async () => {
    const c = clase.parse(datos.get("clase"));
    const hojas = (await abrir(datos))
      .map((h) => ({ hoja: h.nombre, bloques: detectarBloques(h.filas, c) }))
      .filter((h) => h.bloques.length > 0);
    if (hojas.length === 0)
      throw new ErrorDeUsuario("No se encontró una columna llamada «Apellidos y Nombres»");
    return hojas;
  });
}

async function preparar(datos: FormData) {
  const c = configuracion.parse(JSON.parse(String(datos.get("configuracion"))));
  const hoja = (await abrir(datos)).find((h) => h.nombre === c.hoja);
  const bloque = hoja && detectarBloques(hoja.filas, c.clase)[c.bloque];
  if (!hoja || !bloque) throw new ErrorDeUsuario("Vuelve a elegir el archivo");
  if (c.columnas.nombre === undefined)
    throw new ErrorDeUsuario("Indica qué columna tiene los nombres");

  const filas = leerFilas(hoja.filas, bloque, c.columnas);
  const cargos = [...new Map(filas.flatMap((f) => (f.cargo ? [[normalizar(f.cargo), f.cargo]] : [])))];
  const funciones =
    c.funciones ?? Object.fromEntries(cargos.map(([clave, cargo]) => [clave, funcionDeCargo(cargo)]));
  const opciones: Opciones = { ...c, funciones };
  return { filas, opciones, cargos };
}

export async function revisarArchivo(datos: FormData): Promise<
  Respuesta<
    Revision & { cargos: [string, string][]; funciones: Opciones["funciones"] }
  >
> {
  await exigir("administrar");
  return responder(async () => {
    const { filas, opciones, cargos } = await preparar(datos);
    return {
      ...(await revisar(filas, opciones)),
      cargos: cargos as [string, string][],
      funciones: opciones.funciones,
    };
  });
}

export async function importarArchivo(datos: FormData) {
  const u = await exigir("administrar");
  return responder(async () => {
    const { filas, opciones } = await preparar(datos);
    const retirar = z.array(z.number().int()).parse(JSON.parse(String(datos.get("retirar") ?? "[]")));
    const resultado = await importar(u, filas, opciones, retirar);
    revalidatePath("/", "layout");
    return resultado;
  });
}
