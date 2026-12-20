import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { auth } from "@/auth";
import { registrar } from "@/bitacora";
import { db } from "@/db";
import { usuario } from "@/db/esquema";
import { puede, type Permiso, type Usuario } from "@/permisos";

/** El usuario que hace la solicitud. Si no hay sesión o está inactivo, va a la página de ingreso. */
export const usuarioActual = cache(async () => {
  const sesion = await auth.api.getSession({ headers: await headers() });
  if (!sesion) redirect("/ingresar");

  const actual = await db.query.usuario.findFirst({
    where: eq(usuario.id, sesion.user.id),
  });
  if (!actual?.activo) redirect("/ingresar");
  return actual;
});

/** Responde «no encontrado», para no revelar si algo existe, y lo anota. */
export async function negar(u: Usuario, que: { tabla?: string; registroId?: number; detalle?: Record<string, unknown> }): Promise<never> {
  await registrar({ accion: "acceso_denegado", usuarioId: u.id, ...que });
  notFound();
}

/** Toda página o acción restringida empieza aquí. Sin permiso responde «no encontrado». */
export async function exigir(permiso: Permiso) {
  const actual = await usuarioActual();
  if (!puede(actual, permiso)) return negar(actual, { detalle: { permiso } });
  return actual;
}

/** El id de la ruta, o «no encontrado» si no es un número. */
export function idDeRuta(valor: string) {
  const id = Number(valor);
  if (!Number.isInteger(id) || id < 1 || id > 2 ** 31 - 1) notFound();
  return id;
}
