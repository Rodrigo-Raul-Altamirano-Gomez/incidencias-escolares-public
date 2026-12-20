import { sql } from "drizzle-orm";
import { db } from "@/db";
import { matricula, persona, tipoIncidencia, usuario } from "@/db/esquema";
import { crearIncidencia, datosIncidencia } from "@/modulos/incidencias";
import type { Usuario } from "@/permisos";

/** Deja la base como recién instalada: solo con los tipos de incidencia. */
export const vaciar = () =>
  db.execute(sql`truncate persona, usuario, bitacora, incidencia, atencion, bimestre cascade`);

let n = 0;

export async function crearUsuario(datos: Partial<typeof usuario.$inferInsert> = {}) {
  n++;
  const [p] = await db
    .insert(persona)
    .values({ tipo: "trabajador", nombre: datos.nombre ?? `TRABAJADOR ${n}`, cargo: "Docente" })
    .returning();
  const [u] = await db
    .insert(usuario)
    .values({
      personaId: p.id,
      nombre: p.nombre,
      correo: `persona${n}@gmail.com`,
      funcion: "docente",
      ...datos,
    })
    .returning();
  return u;
}

export async function crearEstudiante(nombre = `ESTUDIANTE ${++n}`, grado = 1, seccion = "A") {
  const [p] = await db.insert(persona).values({ tipo: "estudiante", nombre }).returning();
  const anio = new Date().getFullYear();
  await db.insert(matricula).values({ personaId: p.id, anio, grado, seccion });
  return p;
}

export async function incidencia(
  u: Usuario,
  gravedad: "leve" | "grave" | "muy_grave" = "leve",
  participantes: { personaId?: number; papel: string; detalle?: string }[] = [],
) {
  const [tipo] = await db.select().from(tipoIncidencia).limit(1);
  return crearIncidencia(
    u,
    datosIncidencia.parse({
      tipoIds: JSON.stringify([tipo.id]),
      gravedad,
      relato: "Relato de prueba",
      participantes: JSON.stringify(participantes),
    }),
  );
}
