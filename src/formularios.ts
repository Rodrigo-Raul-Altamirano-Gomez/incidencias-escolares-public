import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { Usuario } from "@/permisos";
import { usuarioActual } from "@/sesion";
import { ErrorDeUsuario } from "@/errores";

export type Resultado = { ok?: string; error?: string };

/** Ejecuta una acción del usuario actual y convierte los errores esperables en mensajes. */
export async function ejecutar(
  accion: (u: Usuario) => Promise<string | void>,
): Promise<Resultado> {
  const u = await usuarioActual();
  try {
    const ok = await accion(u);
    revalidatePath("/", "layout");
    return { ok: ok ?? "Guardado" };
  } catch (e) {
    if (e instanceof ErrorDeUsuario) return { error: e.message };
    if (e instanceof z.ZodError) return { error: e.issues[0].message };
    throw e;
  }
}

/** Lee un formulario con el esquema dado. Los campos vacíos cuentan como no enviados. */
export function leer<T extends z.ZodType>(esquema: T, datos: FormData): z.output<T> {
  const campos = [...datos.entries()].filter(
    ([, valor]) => typeof valor === "string" && valor.trim() !== "",
  );
  return esquema.parse(Object.fromEntries(campos));
}

export const archivos = (datos: FormData) =>
  datos.getAll("archivos").filter((a): a is File => a instanceof File && a.size > 0);
