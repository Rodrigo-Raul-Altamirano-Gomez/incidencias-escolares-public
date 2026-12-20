import { and, eq } from "drizzle-orm";
import { beforeEach, expect, test } from "vitest";
import { db } from "@/db";
import {
  actuacion,
  adjunto,
  anotacion,
  asistencia,
  bitacora,
  incidencia as tabla,
  matricula,
  persona,
  tipoIncidencia,
  usuario,
} from "@/db/esquema";
import { crearActuacion, datosActuacion } from "@/modulos/actuaciones";
import { adjuntar } from "@/modulos/adjuntos";
import {
  anonimizar,
  guardarRevision,
  paraRevisar,
  plazoCumplido,
  porRevisar,
} from "@/modulos/anonimizacion";
import { abrirAtencion, cerrarAtencion } from "@/modulos/atenciones";
import { estadisticas } from "@/modulos/estadisticas";
import {
  corregirIncidencia,
  crearIncidencia,
  datosIncidencia,
  terminarIncidencia,
  verIncidencia,
} from "@/modulos/incidencias";
import { anotar, guardarPersona, listarPersonas } from "@/modulos/personas";
import { hoy } from "@/textos";
import { crearEstudiante, crearUsuario, vaciar } from "./datos";

type U = Awaited<ReturnType<typeof crearUsuario>>;
let docente: U, toe: U, director: U, directivo: U, admin: U;
const anio = Number(hoy().slice(0, 4));
const MOTIVO = "Cumplió el plazo de conservación";

beforeEach(async () => {
  await vaciar();
  docente = await crearUsuario();
  toe = await crearUsuario({ funcion: "toe" });
  director = await crearUsuario({ funcion: "director" });
  directivo = await crearUsuario({ funcion: "directivo" });
  admin = await crearUsuario({ funcion: "directivo", esAdmin: true });
});

const TAREAS = "Incumplimiento de tareas o deberes académicos";
const AGRESION = "Agresión física leve sin lesión o agresión psicológica";
const VIOLENCIA_TRABAJADOR = "Violencia de trabajador hacia estudiante";

const tipo = async (nombre: string) =>
  (await db.select().from(tipoIncidencia).where(eq(tipoIncidencia.nombre, nombre)))[0];

async function registrar(
  u: U,
  nombreTipo: string,
  gente: object[],
  mas: Record<string, string> = {},
) {
  const t = await tipo(nombreTipo);
  return crearIncidencia(
    u,
    datosIncidencia.parse({
      tipoIds: JSON.stringify([t.id]),
      gravedad: t.gravedad,
      relato: "Relato con nombres inventados",
      participantes: JSON.stringify(gente),
      ...mas,
    }),
  );
}
const es = (p: { id: number }, papel = "presunto_responsable") => ({ personaId: p.id, papel });

/** Deja a un estudiante como si se hubiera ido hace años. */
async function egresado(nombre: string, ultimo = anio - 6) {
  const e = await crearEstudiante(nombre);
  await db.update(matricula).set({ anio: ultimo }).where(eq(matricula.personaId, e.id));
  return e;
}

// ---------- Estadísticas ----------

test("cuenta por tipo, gravedad y sección, sin lo anulado", async () => {
  const [a, b] = [await crearEstudiante("A", 1, "A"), await crearEstudiante("B", 2, "C")];
  await registrar(docente, TAREAS, [es(a)]);
  await registrar(docente, AGRESION, [es(a), es(b, "afectado")]);
  const anulada = await registrar(docente, TAREAS, [es(b)]);
  await terminarIncidencia(docente, anulada, "anulada", "error");

  const e = await estadisticas(director, { anio });
  expect(e.total).toBe(2);
  expect(e.porTipo).toEqual({ [TAREAS]: 1, [AGRESION]: 1 });
  expect(e.porGravedad).toEqual({ leve: 1, grave: 1 });
  expect(e.porAula.map((x) => [x.grado, x.seccion, x.n]).sort()).toEqual([
    [1, "A", 2],
    [2, "C", 1],
  ]);
  expect((await estadisticas(director, { anio, grado: 2 })).total).toBe(1);
  expect((await estadisticas(director, { anio: anio - 1 })).total).toBe(0);
});

test("no cuenta los casos en los que participa quien consulta", async () => {
  const a = await crearEstudiante();
  const dir = await db.query.persona.findFirst({ where: eq(persona.id, director.personaId) });
  await registrar(docente, VIOLENCIA_TRABAJADOR, [es(dir!), es(a, "afectado")]);
  await registrar(docente, TAREAS, [es(a)]);
  expect((await estadisticas(director, { anio })).total).toBe(1);
  expect((await estadisticas(directivo, { anio })).total).toBe(2);
});

test("cuenta a quienes llegaron a las repeticiones, en su periodo", async () => {
  await db
    .update(tipoIncidencia)
    .set({ veces: 3, dias: 30, ventana: "dias" })
    .where(eq(tipoIncidencia.nombre, TAREAS));
  const a = await crearEstudiante();
  const fechas = [`${anio}-03-02`, `${anio}-03-10`, `${anio}-03-20`];
  for (const fecha of fechas) await registrar(docente, TAREAS, [es(a)], { fecha });
  const lejos = await crearEstudiante();
  for (const fecha of [`${anio}-03-02`, `${anio}-04-10`, `${anio}-05-20`])
    await registrar(docente, TAREAS, [es(lejos)], { fecha });

  expect((await estadisticas(director, { anio })).reiteradas).toEqual([
    { tipo: "Acumulación de faltas leves disciplinarias (3+ en el año)", personas: 2 },
    { tipo: TAREAS, personas: 1 },
  ]);
  expect((await estadisticas(director, { anio, mes: 3 })).reiteradas).toEqual([
    { tipo: "Acumulación de faltas leves disciplinarias (3+ en el año)", personas: 1 },
    { tipo: TAREAS, personas: 1 },
  ]);
  expect((await estadisticas(director, { anio, mes: 4 })).reiteradas).toEqual([]);
  expect((await estadisticas(director, { anio, mes: 5 })).reiteradas).toEqual([
    { tipo: "Acumulación de faltas leves disciplinarias (3+ en el año)", personas: 1 },
  ]);
});

test("filtra estadísticas por bimestre y desglosa ámbito y medidas aplicadas", async () => {
  const [a, b] = [await crearEstudiante("A", 1, "A"), await crearEstudiante("B", 2, "B")];
  const incBim1 = await registrar(docente, TAREAS, [es(a)], {
    fecha: `${anio}-04-10`,
    medidaInmediata: "Conversación reflexiva",
    subtipoCorrectiva: "amonestacion_verbal",
  });
  expect(incBim1).toBeGreaterThan(0);
  await registrar(docente, "Situación de riesgo socioemocional o de salud", [es(b, "afectado")], {
    fecha: `${anio}-04-15`,
  });
  const incBim2 = await registrar(docente, AGRESION, [es(a), es(b, "afectado")], {
    fecha: `${anio}-06-10`,
  });
  const ate = await abrirAtencion(toe, [incBim2], "grave");
  await crearActuacion(
    director,
    { atencionId: ate },
    datosActuacion.parse({
      tipo: "medida_sancionadora",
      subtipo: "suspension_temporal",
      personaId: a.id,
      diasHabiles: "2",
      fechaInicio: `${anio}-06-12`,
      sinDescargoMotivo: "Descargo en acta",
      estado: "realizada",
      fecha: `${anio}-06-11`,
      descripcion: "Suspensión por agresión",
    }),
  );

  // TOE también tiene acceso a estadísticas agregadas (C-03).
  const bim1 = await estadisticas(toe, { anio, bimestre: 1 });
  expect(bim1.total).toBe(2);
  expect(bim1.porAmbito).toEqual({ disciplina: 1, proteccion: 1 });
  expect(bim1.medidas).toEqual({
    correctivas: { amonestacion_verbal: 1 },
    sancionadoras: {},
  });

  const bim2 = await estadisticas(director, { anio, bimestre: 2 });
  expect(bim2.total).toBe(1);
  expect(bim2.porAmbito).toEqual({ disciplina: 1, proteccion: 0 });
  expect(bim2.medidas).toEqual({
    correctivas: {},
    sancionadoras: { suspension_temporal: 1 },
  });
});

test("resume la asistencia y las actuaciones del periodo", async () => {
  const a = await crearEstudiante();
  const [m] = await db.select().from(matricula).where(eq(matricula.personaId, a.id));
  const auxiliar = await crearUsuario({ funcion: "auxiliar" });
  await db.insert(asistencia).values(
    (["presente", "ausente", "tardanza", "presente"] as const).map((estado, i) => ({
      matriculaId: m.id,
      fecha: `${anio}-03-0${i + 2}`,
      estado,
      justificada: estado === "ausente",
      creadoPor: auxiliar.id,
    })),
  );
  const id = await registrar(docente, TAREAS, [es(a)]);
  await crearActuacion(
    docente,
    { incidenciaId: id },
    datosActuacion.parse({
      tipo: "Compromiso",
      estado: "pendiente",
      fecha: `${anio}-01-01`,
      descripcion: "x",
    }),
  );

  const e = await estadisticas(director, { anio });
  expect(e.asistencia).toEqual([
    { grado: 1, seccion: "A", mes: 3, registros: 4, faltas: 1, tardanzas: 1, justificadas: 1 },
  ]);
  expect(e.actuaciones).toEqual([
    { tipo: "reunion_compromiso", estado: "pendiente", vencida: true, n: 1 },
  ]);
});

// ---------- Anonimización ----------

test("lista a quienes cumplieron el plazo", async () => {
  await egresado("SE FUE HACE SEIS");
  await egresado("SE FUE HACE CINCO", anio - 5);
  await crearEstudiante("SIGUE");
  expect((await plazoCumplido()).map((p) => p.nombre)).toEqual(["SE FUE HACE SEIS"]);
});

test("solo el administrador anonimiza, y nunca a quien sigue en el colegio", async () => {
  const sigue = await crearEstudiante();
  const e = await egresado("EGRESADO");
  await expect(anonimizar(toe, e.id, MOTIVO)).rejects.toThrow("administrador");
  await expect(anonimizar(admin, admin.personaId, MOTIVO)).rejects.toThrow("a ti");
  await expect(anonimizar(admin, sigue.id, MOTIVO)).rejects.toThrow("sigue en el colegio");
  await expect(anonimizar(admin, docente.personaId, MOTIVO)).rejects.toThrow("sigue en el colegio");

  const id = await registrar(docente, AGRESION, [es(e)]);
  await expect(anonimizar(admin, e.id, MOTIVO)).rejects.toThrow("asuntos en curso");
  const a = await abrirAtencion(toe, [id], "grave");
  await expect(anonimizar(admin, e.id, MOTIVO)).rejects.toThrow("asuntos en curso");
  await cerrarAtencion(toe, a, { motivo: "x", resultado: "y", descartarPendientes: true });
  await anonimizar(admin, e.id, MOTIVO);
  await expect(anonimizar(admin, e.id, MOTIVO)).rejects.toThrow("ya fue anonimizada");
});

test("borra sus datos y vacía los casos donde no queda nadie más", async () => {
  const e = await egresado("QUISPE Juan");
  await db
    .update(persona)
    .set({ dni: "70000001", apoderadoNombre: "QUISPE Madre", telefono: "987654321" })
    .where(eq(persona.id, e.id));
  await anotar(toe, e.id, { clase: "antecedente", texto: "Antecedente", fecha: hoy() });
  const id = await registrar(docente, TAREAS, [
    es(e),
    { papel: "testigo", detalle: "su vecino" },
  ]);
  const destino = { incidenciaId: id };
  await crearActuacion(
    docente,
    destino,
    datosActuacion.parse({
      tipo: "comunicacion_familia",
      personaId: e.id,
      familiar: "QUISPE Madre",
      parentesco: "Madre",
      estado: "realizada",
      fecha: hoy(),
      descripcion: "Se llamó a la madre de Juan",
    }),
  );
  await adjuntar(docente, destino, [new File(["%PDF-1.7 x"], "acta Juan Quispe.pdf")]);
  const datos = datosIncidencia.parse({
    tipoIds: JSON.stringify([(await tipo(TAREAS)).id]),
    gravedad: "leve",
    relato: "Juan no hizo la tarea",
    participantes: JSON.stringify([es(e)]),
  });
  await corregirIncidencia(docente, id, datos, "Faltaba el nombre");
  const antes = await estadisticas(director, { anio });

  await anonimizar(admin, e.id, MOTIVO);

  const [p] = await db.select().from(persona).where(eq(persona.id, e.id));
  expect(p).toMatchObject({ nombre: `Persona anonimizada ${e.id}`, dni: null, telefono: null });
  expect(p.apoderadoNombre).toBeNull();
  expect(await db.select().from(anotacion)).toEqual([]);
  expect((await db.select().from(tabla))[0].relato).toBe("Eliminado por anonimización");
  expect((await db.select().from(actuacion))[0]).toMatchObject({
    descripcion: "Eliminado por anonimización",
    personaId: null,
    datos: null,
  });
  expect(await db.select().from(adjunto)).toEqual([]);
  const rastro = JSON.stringify(await db.select().from(bitacora));
  const rastroActuaciones = JSON.stringify(await db.select().from(actuacion));
  expect(rastro + rastroActuaciones).not.toMatch(/Juan|QUISPE|70000001|987654321/);
  expect(await estadisticas(director, { anio })).toEqual(antes);
  expect((await listarPersonas({})).filas.map((x) => x.id)).not.toContain(e.id);
  await expect(anotar(toe, e.id, { clase: "seguimiento", texto: "x", fecha: hoy() })).rejects.toThrow();
  await expect(guardarPersona(admin, e.id, { tipo: "estudiante", nombre: "QUISPE Juan", activo: true }))
    .rejects.toThrow();
});

test("en un caso compartido, quien lo lleva revisa los textos a mano", async () => {
  const [ana, beto] = [await egresado("ANA"), await crearEstudiante("BETO")];
  const id = await registrar(docente, AGRESION, [es(ana), es(beto, "afectado")]);
  const a = await abrirAtencion(toe, [id], "grave");
  await crearActuacion(
    toe,
    { atencionId: a },
    datosActuacion.parse({
      tipo: "reunion_compromiso",
      personaId: ana.id,
      acuerdos: "Ana asistirá a tutoría con su madre",
      estado: "realizada",
      fecha: hoy(),
      descripcion: "Con la madre de Ana",
    }),
  );
  await cerrarAtencion(toe, a, { motivo: "Ana se disculpó", resultado: "Bien", descartarPendientes: true });

  await anonimizar(admin, ana.id, MOTIVO);
  expect((await db.select().from(actuacion))[0].personaId).toBeNull();
  expect((await verIncidencia(toe, id))?.relato).toBe("Relato con nombres inventados");
  expect(await porRevisar(toe)).toEqual([{ incidenciaId: id }, { atencionId: a }]);
  for (const u of [docente, director, directivo]) expect(await porRevisar(u)).toEqual([]);
  expect(await paraRevisar(docente, { incidenciaId: id })).toBeUndefined();

  const caso = await paraRevisar(toe, { atencionId: a });
  expect(caso?.identificables).toEqual(["BETO"]);
  expect(caso?.textos.map((t) => t.valor)).toEqual([
    "Ana se disculpó",
    "Bien",
    "Con la madre de Ana",
    "Ana asistirá a tutoría con su madre",
  ]);
  await expect(guardarRevision(toe, { atencionId: a }, {}, [])).rejects.toThrow("no puede quedar vacío");
  const [reunion] = await db.select().from(actuacion);
  const claves = {
    [`atencion-${a}-motivoCierre`]: "Se disculpó",
    [`atencion-${a}-resultado`]: "Bien",
    [`actuacion-${reunion.id}-descripcion`]: "Con su madre",
    [`actuacion-${reunion.id}-datos.acuerdos`]: "Asistirá a tutoría",
  };
  await guardarRevision(toe, { atencionId: a }, claves, []);
  expect((await db.select().from(actuacion))[0]).toMatchObject({
    descripcion: "Con su madre",
    datos: { acuerdos: "Asistirá a tutoría" },
  });
  expect(await porRevisar(toe)).toEqual([{ incidenciaId: id }]);
  await expect(guardarRevision(toe, { atencionId: a }, claves, [])).rejects.toThrow("no está pendiente");

  // Cuando también se va el último, el caso se vacía y ya no hay nada que revisar.
  await db.update(matricula).set({ anio: anio - 6 }).where(eq(matricula.personaId, beto.id));
  await anonimizar(admin, beto.id, MOTIVO);
  expect(await porRevisar(toe)).toEqual([]);
  expect((await db.select().from(tabla).where(eq(tabla.id, id)))[0].relato).toBe(
    "Eliminado por anonimización",
  );
  expect((await db.select().from(actuacion))[0].datos).toBeNull();
});

test("un trabajador anonimizado pierde el acceso y su correo", async () => {
  const ex = await crearUsuario({ nombre: "EX DOCENTE", activo: false });
  await db.update(persona).set({ activo: false }).where(eq(persona.id, ex.personaId));
  await anonimizar(admin, ex.personaId, "Lo pidió la persona o su apoderado");
  const [u] = await db.select().from(usuario).where(eq(usuario.id, ex.id));
  expect(u).toMatchObject({ activo: false, nombre: `Persona anonimizada ${ex.personaId}` });
  expect(u.correo).toBe(`persona-${ex.personaId}@anonimizada.invalid`);
  expect(
    await db.select().from(bitacora).where(and(eq(bitacora.accion, "anonimizar"))),
  ).toHaveLength(1);
});
