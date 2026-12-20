import { desc } from "drizzle-orm";
import { afterEach, expect, test, vi } from "vitest";
import { auth } from "@/auth";
import { db } from "@/db";
import { bitacora, cuenta, persona, sesion, usuario } from "@/db/esquema";

const URL_BASE = "http://localhost:3000";

const base64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
const cookies = (r: Response) =>
  r.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");

/** Recorre el ingreso completo. Solo se simula la respuesta de Google. */
async function ingresarCon(correo: string, verificado = true) {
  const inicio = await auth.handler(
    new Request(`${URL_BASE}/api/auth/sign-in/social`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: URL_BASE },
      body: JSON.stringify({
        provider: "google",
        callbackURL: "/",
        errorCallbackURL: "/ingresar",
        disableRedirect: true,
      }),
    }),
  );
  const { url } = await inicio.json();
  const state = new URL(url).searchParams.get("state");

  const ahora = Math.floor(Date.now() / 1000);
  const perfil = {
    iss: "https://accounts.google.com",
    aud: "cliente",
    sub: `google-${correo}`,
    email: correo,
    email_verified: verificado,
    name: "Nombre en Google",
    iat: ahora,
    exp: ahora + 3600,
  };
  vi.stubGlobal("fetch", async () =>
    Response.json({
      access_token: "llave",
      refresh_token: "llave-larga",
      id_token: `${base64({ alg: "RS256" })}.${base64(perfil)}.firma`,
      expires_in: 3600,
      token_type: "Bearer",
    }),
  );

  return auth.handler(
    new Request(`${URL_BASE}/api/auth/callback/google?code=abc&state=${state}`, {
      headers: { cookie: cookies(inicio) },
    }),
  );
}

async function crearUsuario(correo: string, datos: Partial<typeof usuario.$inferInsert> = {}) {
  const [p] = await db
    .insert(persona)
    .values({ tipo: "trabajador", nombre: "PRUEBA Persona" })
    .returning();
  const [u] = await db
    .insert(usuario)
    .values({ personaId: p.id, nombre: p.nombre, correo, funcion: "docente", ...datos })
    .returning();
  return u;
}

const ultimaAccion = async () =>
  (await db.select().from(bitacora).orderBy(desc(bitacora.id)).limit(1))[0];

afterEach(async () => {
  vi.unstubAllGlobals();
  await db.delete(bitacora);
  await db.delete(usuario);
  await db.delete(persona);
});

test("un usuario registrado ingresa y queda en la bitácora", async () => {
  const u = await crearUsuario("docente@gmail.com");
  const r = await ingresarCon("docente@gmail.com");

  expect(r.headers.get("location")).toBe("/");
  expect(cookies(r)).toContain("session_token");
  expect(await ultimaAccion()).toMatchObject({ accion: "ingreso", usuarioId: u.id });
});

test("el correo se reconoce aunque Google lo devuelva con mayúsculas", async () => {
  await crearUsuario("docente@gmail.com");
  const r = await ingresarCon("Docente@Gmail.com");
  expect(cookies(r)).toContain("session_token");
});

test("no se guardan las llaves de la cuenta de Google ni se cambia el nombre", async () => {
  await crearUsuario("docente@gmail.com");
  await ingresarCon("docente@gmail.com");
  await ingresarCon("docente@gmail.com");

  const [c] = await db.select().from(cuenta);
  expect(c).toMatchObject({ accessToken: null, refreshToken: null, idToken: null });
  const [u] = await db.select().from(usuario);
  expect(u.nombre).toBe("PRUEBA Persona");
});

test("un correo que no está registrado no entra ni crea un usuario", async () => {
  const r = await ingresarCon("ajeno@gmail.com");

  expect(r.headers.get("location")).toContain("/ingresar?error=");
  expect(await db.select().from(sesion)).toHaveLength(0);
  expect(await db.select().from(usuario)).toHaveLength(0);
  expect(await ultimaAccion()).toMatchObject({
    accion: "ingreso_rechazado",
    detalle: { correo: "ajeno@gmail.com" },
  });
});

test("un usuario inactivo no entra", async () => {
  const u = await crearUsuario("cesado@gmail.com", { activo: false });
  const r = await ingresarCon("cesado@gmail.com");

  expect(r.headers.get("location")).toContain("/ingresar?error=");
  expect(await db.select().from(sesion)).toHaveLength(0);
  expect(await ultimaAccion()).toMatchObject({ accion: "ingreso_rechazado", usuarioId: u.id });
});

test("un correo que Google no confirma no entra", async () => {
  await crearUsuario("docente@gmail.com");
  const r = await ingresarCon("docente@gmail.com", false);

  expect(r.headers.get("location")).toContain("/ingresar?error=");
  expect(await db.select().from(sesion)).toHaveLength(0);
});

test("al salir se borra la sesión y queda en la bitácora", async () => {
  const u = await crearUsuario("docente@gmail.com");
  const r = await ingresarCon("docente@gmail.com");
  await auth.handler(
    new Request(`${URL_BASE}/api/auth/sign-out`, {
      method: "POST",
      headers: { cookie: cookies(r), origin: URL_BASE },
    }),
  );

  expect(await db.select().from(sesion)).toHaveLength(0);
  expect(await ultimaAccion()).toMatchObject({ accion: "salida", usuarioId: u.id });
});

test("la sesión vence a los 60 minutos sin uso", async () => {
  await crearUsuario("docente@gmail.com");
  const headers = new Headers({ cookie: cookies(await ingresarCon("docente@gmail.com")) });

  expect(await auth.api.getSession({ headers })).not.toBeNull();
  vi.useFakeTimers({ now: Date.now() + 61 * 60_000, toFake: ["Date"] });
  expect(await auth.api.getSession({ headers })).toBeNull();
  vi.useRealTimers();
});

test("nadie puede cambiar sus propios datos por la API de la librería", async () => {
  await crearUsuario("docente@gmail.com");
  const r = await ingresarCon("docente@gmail.com");
  const cambio = await auth.handler(
    new Request(`${URL_BASE}/api/auth/update-user`, {
      method: "POST",
      headers: { cookie: cookies(r), origin: URL_BASE, "content-type": "application/json" },
      body: JSON.stringify({ name: "Otro", funcion: "director" }),
    }),
  );
  expect(cambio.status).toBe(404);
});
