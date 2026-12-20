"use server";

import { createHmac } from "node:crypto";
import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/auth";
import { db } from "@/db";
import { matricula, persona, usuario } from "@/db/esquema";
import { hoy } from "@/textos";

const PRUEBAS = {
  docente: { funcion: "docente" },
  auxiliar: { funcion: "auxiliar" },
  toe: { funcion: "toe" },
  director: { funcion: "director" },
  comite: { funcion: "docente", esComite: true },
  directivo: { funcion: "directivo" },
  admin: { funcion: "directivo", esAdmin: true },
} as const;

/** Entra como un usuario inventado. Solo en desarrollo: en la versión publicada no existe. */
export async function entrarComoPrueba(datos: FormData) {
  if (process.env.NODE_ENV !== "development") return notFound();
  const quien = String(datos.get("quien")) as keyof typeof PRUEBAS;
  if (!Object.hasOwn(PRUEBAS, quien)) notFound();

  const correo = `${quien}@prueba.local`;
  let u = await db.query.usuario.findFirst({ where: eq(usuario.correo, correo) });
  if (!u) {
    const nombre = `PRUEBA ${quien.toUpperCase()}`;
    const [p] = await db.insert(persona).values({ tipo: "trabajador", nombre }).returning();
    [u] = await db
      .insert(usuario)
      .values({ personaId: p.id, nombre, correo, ...PRUEBAS[quien] })
      .returning();
  }
  if (!(await db.query.persona.findFirst({ where: eq(persona.nombre, "PRUEBA ESTUDIANTE 1") }))) {
    const alumnos = await db
      .insert(persona)
      .values(
        [1, 2, 3, 4].map((n) => ({ tipo: "estudiante" as const, nombre: `PRUEBA ESTUDIANTE ${n}` })),
      )
      .returning();
    await db.insert(matricula).values(
      alumnos.map((a) => ({
        personaId: a.id,
        anio: Number(hoy().slice(0, 4)),
        grado: 1,
        seccion: "A",
      })),
    );
  }

  const { internalAdapter, secret } = await auth.$context;
  const { token } = await internalAdapter.createSession(u.id);
  const firma = createHmac("sha256", secret).update(token).digest("base64");
  (await cookies()).set("better-auth.session_token", `${token}.${firma}`, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
  });
  redirect("/");
}
