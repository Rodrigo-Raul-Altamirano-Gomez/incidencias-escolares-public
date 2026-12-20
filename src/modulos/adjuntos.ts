import { and, asc, eq } from "drizzle-orm";
import { registrar } from "@/bitacora";
import { db } from "@/db";
import { adjunto } from "@/db/esquema";
import { ErrorDeUsuario } from "@/errores";
import { delCaso, puedeAgregar, type Destino } from "@/modulos/actuaciones";
import { verAtencion } from "@/modulos/atenciones";
import { verIncidencia } from "@/modulos/incidencias";
import type { Usuario } from "@/permisos";

const MAXIMO = 5 * 1024 * 1024;

/** Reconoce el formato por el contenido, no por el nombre. */
export function formatoDe(b: Buffer): string | undefined {
  const empieza = (hex: string) => b.subarray(0, hex.length / 2).toString("hex") === hex;
  if (empieza("ffd8ff")) return "image/jpeg";
  if (empieza("89504e470d0a1a0a")) return "image/png";
  if (empieza("52494646") && b.subarray(8, 12).toString() === "WEBP") return "image/webp";
  if (empieza("255044462d")) return "application/pdf";
  if (empieza("d0cf11e0a1b11ae1")) return "application/msword";
  // Un .docx es un zip que contiene la carpeta word/.
  if (empieza("504b0304") && b.includes("word/document"))
    return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
}

export async function adjuntar(u: Usuario, destino: Destino, archivos: File[]) {
  if (archivos.length === 0) return;
  if (!(await puedeAgregar(u, destino)))
    throw new ErrorDeUsuario("No puedes adjuntar archivos a este caso");

  const listos = await Promise.all(
    archivos.map(async (a) => {
      if (a.size > MAXIMO) throw new ErrorDeUsuario(`${a.name} pesa más de 5 MB`);
      const contenido = Buffer.from(await a.arrayBuffer());
      const formato = formatoDe(contenido);
      if (!formato)
        throw new ErrorDeUsuario(`${a.name}: solo se admiten imágenes, PDF o Word`);
      return { nombre: a.name.slice(0, 200), formato, tamano: a.size, contenido };
    }),
  );
  await db.transaction(async (tx) => {
    for (const a of listos) {
      const [{ id }] = await tx
        .insert(adjunto)
        .values({ ...destino, ...a, creadoPor: u.id })
        .returning({ id: adjunto.id });
      await registrar(
        {
          accion: "crear",
          usuarioId: u.id,
          tabla: "adjunto",
          registroId: id,
          detalle: { ...destino, nombre: a.nombre },
        },
        tx,
      );
    }
  });
}

/** Lista sin el contenido. El llamador ya comprobó que el usuario puede ver el caso. */
export const adjuntosDe = (destino: Destino, soloDe?: string) =>
  db
    .select({ id: adjunto.id, nombre: adjunto.nombre, tamano: adjunto.tamano })
    .from(adjunto)
    .where(
      and(
        delCaso(adjunto, destino),
        soloDe ? eq(adjunto.creadoPor, soloDe) : undefined,
      ),
    )
    .orderBy(asc(adjunto.id));

export async function descargar(u: Usuario, adjuntoId: number) {
  const [a] = await db.select().from(adjunto).where(eq(adjunto.id, adjuntoId));
  if (!a) return;
  if (a.atencionId) {
    if (!(await verAtencion(u, a.atencionId))) return;
  } else {
    const i = await verIncidencia(u, a.incidenciaId!);
    if (!i || (!i.veTodo && a.creadoPor !== u.id)) return;
  }
  await registrar({
    accion: "ver",
    usuarioId: u.id,
    tabla: "adjunto",
    registroId: a.id,
  });
  return a;
}
