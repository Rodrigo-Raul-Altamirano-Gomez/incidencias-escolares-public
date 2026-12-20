import { and, desc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { bitacora, incidencia, usuario } from "@/db/esquema";
import { incidenciaVisible } from "@/modulos/acceso";
import type { Usuario } from "@/permisos";

/**
 * Cambios de un caso, con lo que decía antes. El llamador ya comprobó que el usuario puede verlo.
 * Se omiten los que nombran otra incidencia que no puede ver (RN-10).
 */
export const cambiosDe = (u: Usuario, tabla: "incidencia" | "atencion", id: number) =>
  db
    .select({
      id: bitacora.id,
      fecha: bitacora.fecha,
      detalle: bitacora.detalle,
      nombre: usuario.nombre,
    })
    .from(bitacora)
    .leftJoin(usuario, eq(usuario.id, bitacora.usuarioId))
    .where(
      and(
        eq(bitacora.tabla, tabla),
        eq(bitacora.registroId, String(id)),
        eq(bitacora.accion, "modificar"),
        sql`(${bitacora.detalle}->>'incidenciaId' is null or exists (
          select 1 from ${incidencia}
          where ${incidencia.id} = (${bitacora.detalle}->>'incidenciaId')::int
            and ${incidenciaVisible(u)}))`,
      ),
    )
    .orderBy(desc(bitacora.id));
