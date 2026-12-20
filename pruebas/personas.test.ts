import { eq } from "drizzle-orm";
import { beforeEach, expect, test } from "vitest";
import { db } from "@/db";
import { cuenta, matricula, sesion, usuario } from "@/db/esquema";
import { abrirAtencion, verAtencion } from "@/modulos/atenciones";
import { verIncidencia } from "@/modulos/incidencias";
import {
  anotacionesDe,
  anotar,
  anularAnotacion,
  buscarPersonas,
  datosPersona,
  guardarPersona,
  listarPersonas,
  seccionesActivas,
  veHistorial,
} from "@/modulos/personas";
import { datosTipo, datosUsuario, guardarTipo, guardarUsuario, ultimaRevision } from "@/modulos/usuarios";
import { registrar } from "@/bitacora";
import { crearEstudiante, crearUsuario, incidencia, vaciar } from "./datos";

type U = Awaited<ReturnType<typeof crearUsuario>>;
let admin: U, docente: U, toe: U, director: U, comite: U;

beforeEach(async () => {
  await vaciar();
  admin = await crearUsuario({ funcion: "directivo", esAdmin: true });
  docente = await crearUsuario({ correo: "docente@gmail.com" });
  toe = await crearUsuario({ funcion: "toe" });
  director = await crearUsuario({ funcion: "director" });
  comite = await crearUsuario({ esComite: true });
});

const anotacion = { clase: "reconocimiento", texto: "Mejoró mucho", fecha: "2026-01-01" } as const;
const acceso = (d: object) =>
  datosUsuario.parse({ correo: "docente@gmail.com", funcion: "docente", activo: "on", ...d });

test("quién ve el historial de una persona", async () => {
  const e = await crearEstudiante();
  const ven = async () => {
    const r: string[] = [];
    for (const [n, u] of Object.entries({ admin, docente, toe, director, comite }))
      if (await veHistorial(u, e.id)) r.push(n);
    return r;
  };
  expect(await ven()).toEqual(["toe", "director"]);

  // El comité, solo cuando la persona participa en uno de sus casos.
  const con = [{ personaId: e.id, papel: "afectado" }];
  const grave = await incidencia(docente, "grave", con);
  await abrirAtencion(toe, [grave], "grave");
  expect(await ven()).toEqual(["toe", "director"]);
  await incidencia(comite, "leve", con);
  expect(await ven()).toEqual(["toe", "director"]);
  await abrirAtencion(toe, [await incidencia(docente, "muy_grave", con)], "muy_grave");
  expect(await ven()).toEqual(["toe", "director", "comite"]);
});

test("nadie ve ni anota su propio historial", async () => {
  expect(await veHistorial(toe, toe.personaId)).toBe(false);
  await expect(anotar(toe, toe.personaId, anotacion)).rejects.toThrow("No puedes");
});

test("las anotaciones las escriben TOE y el director, y se anulan sin borrarse", async () => {
  const e = await crearEstudiante();
  for (const u of [admin, docente, comite])
    await expect(anotar(u, e.id, anotacion)).rejects.toThrow("No puedes");
  await anotar(toe, e.id, anotacion);
  const [a] = await anotacionesDe(e.id);
  expect(a).toMatchObject({ texto: "Mejoró mucho", autor: toe.nombre });
  await anularAnotacion(director, a.id);
  expect(await anotacionesDe(e.id)).toEqual([]);
});

test("buscar personas pide 3 letras sin salón, o lista el salón completo al elegir grado y sección", async () => {
  await crearEstudiante("QUISPE Luis", 2, "B");
  await crearEstudiante("ÁLVAREZ Ana", 2, "B");
  await crearEstudiante("HUAMÁN Rosa", 4, "B");
  expect(await buscarPersonas("hu")).toEqual([]);
  const r = await buscarPersonas("rosa huaman");
  expect(r).toEqual([{ id: expect.any(Number), nombre: "HUAMÁN Rosa", detalle: "4.° B" }]);
  expect((await listarPersonas({ grado: 4, seccion: "B" })).total).toBe(1);

  // Al elegir grado y sección devuelve todo el salón ordenado, y permite filtrar desde 1 letra.
  const salon = await buscarPersonas("", { grado: 2, seccion: "b" });
  expect(salon.map((p) => p.nombre)).toEqual(["ÁLVAREZ Ana", "QUISPE Luis"]);
  expect((await buscarPersonas("q", { grado: 2, seccion: "B" })).map((p) => p.nombre)).toEqual([
    "QUISPE Luis",
  ]);
  expect(
    (await buscarPersonas("docente", { tipo: "trabajador" })).every((p) => !p.detalle.includes("°")),
  ).toBe(true);
  expect(await seccionesActivas()).toEqual([
    { grado: 2, seccion: "B" },
    { grado: 4, seccion: "B" },
  ]);
});

test("el aviso de apoyo acreditado solo aparece a quien atiende o gestiona el caso, y no si se anuló", async () => {
  const e = await crearEstudiante("ESTUDIANTE Apoyo", 3, "A");
  await anotar(toe, e.id, {
    clase: "apoyo_acreditado",
    texto: "Autorización acreditada para portar glucómetro con celular",
    fecha: "2026-03-10",
  });
  await anotar(toe, e.id, {
    clase: "apoyo_acreditado",
    texto: "Autorización vencida",
    fecha: "2026-03-01",
  });
  const todas = await anotacionesDe(e.id);
  await anularAnotacion(toe, todas.find((a) => a.texto === "Autorización vencida")!.id);

  const con = [{ personaId: e.id, papel: "presunto_responsable" }];
  const levePropia = await incidencia(docente, "leve", con);
  expect((await verIncidencia(docente, levePropia))?.participantes[0].apoyos).toEqual([
    "Autorización acreditada para portar glucómetro con celular",
  ]);

  const grave = await incidencia(docente, "grave", con);
  // Quien solo reportó una grave no gestiona el caso: no recibe anotaciones reservadas del perfil.
  expect((await verIncidencia(docente, grave))?.participantes[0].apoyos).toEqual([]);
  expect((await verIncidencia(toe, grave))?.participantes[0].apoyos).toEqual([
    "Autorización acreditada para portar glucómetro con celular",
  ]);
  const ate = await abrirAtencion(toe, [grave], "grave");
  expect((await verAtencion(director, ate))?.participantes[0].apoyos).toEqual([
    "Autorización acreditada para portar glucómetro con celular",
  ]);
});

test("las listas van en orden alfabético español, con la Ñ después de la N", async () => {
  for (const n of ["OLIVA Ana", "ÑAHUI Luz", "NUÑEZ Eva", "ÁVILA Rosa", "ARCE Juan", "avalos Mía"])
    await crearEstudiante(n);
  const nombres = (await listarPersonas({ tipo: "estudiante" })).filas.map((p) => p.nombre);
  expect(nombres).toEqual(["ARCE Juan", "avalos Mía", "ÁVILA Rosa", "NUÑEZ Eva", "ÑAHUI Luz", "OLIVA Ana"]);
});

test("cambiar de sección a mano conserva la anterior; retirar deja sin matrícula activa", async () => {
  const e = await crearEstudiante("PRUEBA Sección", 2, "A");
  const datos = (d: object) =>
    datosPersona.parse({ tipo: "estudiante", nombre: e.nombre, activo: "on", ...d });
  const secciones = async () =>
    (await db.select().from(matricula).where(eq(matricula.personaId, e.id)).orderBy(matricula.id)).map(
      (m) => [m.seccion, m.activa],
    );

  await guardarPersona(admin, e.id, datos({ grado: "2", seccion: "b" }));
  expect(await secciones()).toEqual([["A", false], ["B", true]]);
  await guardarPersona(admin, e.id, datos({ grado: "2", seccion: "B" }));
  expect(await secciones()).toHaveLength(2);
  await guardarPersona(admin, e.id, datos({ activo: undefined }));
  expect(await secciones()).toEqual([["A", false], ["B", false]]);
});

test("no se repite un DNI", async () => {
  const datos = datosPersona.parse({ tipo: "externo", nombre: "UNA Persona", dni: "12345678" });
  await guardarPersona(admin, undefined, datos);
  await expect(guardarPersona(admin, undefined, datos)).rejects.toThrow("ya es de UNA Persona");
});

test("desactivar un usuario cierra sus sesiones; cambiar el correo desvincula su Google", async () => {
  const abrir = async () => {
    await db.insert(sesion).values({
      id: crypto.randomUUID(),
      userId: docente.id,
      token: crypto.randomUUID(),
      expiresAt: new Date(Date.now() + 9e6),
    });
  };
  await db
    .insert(cuenta)
    .values({ id: "c", userId: docente.id, providerId: "google", accountId: "1" });

  await abrir();
  await guardarUsuario(admin, docente.personaId, acceso({ esComite: "on" }));
  expect(await db.select().from(sesion)).toHaveLength(1);
  await guardarUsuario(admin, docente.personaId, acceso({ activo: undefined }));
  expect(await db.select().from(sesion)).toHaveLength(0);
  expect(await db.select().from(cuenta)).toHaveLength(1);

  await abrir();
  await guardarUsuario(admin, docente.personaId, acceso({ correo: "Otro@gmail.com" }));
  expect(await db.select().from(sesion)).toHaveLength(0);
  expect(await db.select().from(cuenta)).toHaveLength(0);
  const [u] = await db.select().from(usuario).where(eq(usuario.id, docente.id));
  expect(u.correo).toBe("otro@gmail.com");
});

test("siempre queda un administrador y no se comparten correos", async () => {
  const propio = acceso({ correo: admin.correo, funcion: "directivo" });
  await expect(guardarUsuario(admin, admin.personaId, propio)).rejects.toThrow("al menos un");
  expect((await db.select().from(usuario).where(eq(usuario.id, admin.id)))[0].esAdmin).toBe(true);
  await expect(guardarUsuario(admin, toe.personaId, acceso({}))).rejects.toThrow("ya lo usa");
  const e = await crearEstudiante();
  await expect(guardarUsuario(admin, e.id, acceso({ correo: "x@gmail.com" }))).rejects.toThrow(
    "Solo los trabajadores",
  );
});

test("la revisión de accesos vence a los 6 meses", async () => {
  expect(await ultimaRevision()).toEqual({ fecha: undefined, vencida: true });
  await registrar({ accion: "revisar_accesos", usuarioId: admin.id });
  expect((await ultimaRevision()).vencida).toBe(false);
});

test("los tipos de incidencia no se repiten y la alerta va completa", async () => {
  const tipo = (d: object) => datosTipo.parse({ nombre: "Nuevo", gravedad: "leve", activo: "on", ...d });
  await guardarTipo(admin, undefined, tipo({ veces: "3", dias: "30" }));
  await expect(guardarTipo(admin, undefined, tipo({}))).rejects.toThrow("Ya existe");
  expect(() => tipo({ veces: "3" })).toThrow("ambos vacíos");
});
