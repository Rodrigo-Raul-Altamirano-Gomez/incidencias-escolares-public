// Crea el primer administrador. Los demás usuarios se crean desde la aplicación.
// Uso: npm run crear-admin -- correo@gmail.com "APELLIDOS Nombres" [función]
import { existsSync } from "node:fs";
import { z } from "zod";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");

const entrada = z
  .tuple([
    z.email("El primer dato debe ser un correo"),
    z.string().trim().min(3, "Falta el nombre"),
    z.enum(["docente", "auxiliar", "directivo", "toe", "director"]).default("directivo"),
  ])
  .safeParse(process.argv.slice(2));

if (!entrada.success) {
  console.error(z.prettifyError(entrada.error));
  console.error('\nUso: npm run crear-admin -- correo@gmail.com "APELLIDOS Nombres" [función]');
  process.exit(1);
}

// Se importa después de cargar .env.local, porque la conexión se crea al importar.
const { db } = await import("../src/db");
const { persona, usuario } = await import("../src/db/esquema");
const { registrar } = await import("../src/bitacora");

const [correo, nombre, funcion] = entrada.data;

await db.transaction(async (tx) => {
  const [p] = await tx.insert(persona).values({ tipo: "trabajador", nombre }).returning();
  const [u] = await tx
    .insert(usuario)
    .values({ personaId: p.id, nombre, correo: correo.toLowerCase(), funcion, esAdmin: true })
    .returning();
  await registrar({ accion: "crear", tabla: "usuario", registroId: u.id }, tx);
});

console.log(`Listo. ${nombre} ya puede ingresar con ${correo.toLowerCase()}.`);
process.exit(0);
