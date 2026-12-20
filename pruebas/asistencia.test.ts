import { eq } from "drizzle-orm";
import { beforeEach, expect, test } from "vitest";
import { db } from "@/db";
import { asistencia, incidencia as tabla, matricula, tipoIncidencia } from "@/db/esquema";
import { crearActuacion, datosActuacion } from "@/modulos/actuaciones";
import { alertasPara } from "@/modulos/alertas";
import {
  asistenciaDe,
  listaDe,
  matrizDe,
  NOTA_PROHIBICION_INGRESO,
  pasarLista,
  registrarTardanza,
  seccionesDe,
  tardanzasEnBimestre,
  type Marca,
} from "@/modulos/asistencia";
import { abrirAtencion } from "@/modulos/atenciones";
import { bimestreVigente, listarBimestres } from "@/modulos/calendario";
import { crearIncidencia, datosIncidencia, terminarIncidencia } from "@/modulos/incidencias";
import { buscarPersonas } from "@/modulos/personas";
import { hoy } from "@/textos";
import { crearEstudiante, crearUsuario, vaciar } from "./datos";

type U = Awaited<ReturnType<typeof crearUsuario>>;
type P = Awaited<ReturnType<typeof crearEstudiante>>;
let auxiliar: U, docente: U, toe: U, director: U, ana: P, luis: P;
const S = { grado: 1, seccion: "A" };
const hace = (dias: number) => hoy(new Date(Date.now() - dias * 86_400_000));

beforeEach(async () => {
  await vaciar();
  auxiliar = await crearUsuario({ funcion: "auxiliar" });
  docente = await crearUsuario();
  toe = await crearUsuario({ funcion: "toe" });
  director = await crearUsuario({ funcion: "director" });
  ana = await crearEstudiante("ANA");
  luis = await crearEstudiante("LUIS");
});

const idDe = async (p: P) =>
  (await db.select().from(matricula).where(eq(matricula.personaId, p.id)))[0].id;
const marca = async (p: P, estado: Marca["estado"], mas: Partial<Marca> = {}): Promise<Marca> => ({
  matriculaId: await idDe(p),
  estado,
  justificada: false,
  ...mas,
});
const estados = async (fecha = hoy()) => (await listaDe(S, fecha)).map((a) => a.estado);
const tarde = { horaLlegada: "08:15", motivo: "Transporte" };
/** Registra directamente, para no depender de que los días caigan en el mismo año. */
const registrar = async (p: P, estado: Marca["estado"], dias: number[], justificada = false) =>
  db.insert(asistencia).values(
    await Promise.all(
      dias.map(async (d) => ({
        matriculaId: await idDe(p),
        fecha: hace(d),
        estado,
        justificada,
        creadoPor: auxiliar.id,
      })),
    ),
  );

test("pasar lista guarda a todos y marca la sección como tomada", async () => {
  expect(await seccionesDe(hoy())).toEqual([{ ...S, estudiantes: 2, tomada: false }]);
  await pasarLista(auxiliar, S, hoy(), [await marca(ana, "presente"), await marca(luis, "ausente")]);
  expect(await estados()).toEqual(["presente", "ausente"]);
  expect((await seccionesDe(hoy()))[0].tomada).toBe(true);
});

test("solo los auxiliares pasan lista, y nunca de un día futuro", async () => {
  for (const u of [docente, toe, director])
    await expect(pasarLista(u, S, hoy(), [])).rejects.toThrow("Solo los auxiliares");
  await expect(registrarTardanza(toe, ana.id, tarde)).rejects.toThrow("Solo los auxiliares");
  await expect(pasarLista(auxiliar, S, hace(-1), [])).rejects.toThrow("futuro");
});

test("ausente y luego tarde queda solo como tardanza", async () => {
  await pasarLista(auxiliar, S, hoy(), [await marca(ana, "ausente")]);
  await registrarTardanza(auxiliar, ana.id, tarde);
  expect(await estados()).toEqual(["tardanza", null]);
  await expect(registrarTardanza(auxiliar, ana.id, tarde)).rejects.toThrow("ya tiene");
});

test("una tardanza en la entrada no se pierde al guardar la lista, pero se puede corregir", async () => {
  await registrarTardanza(auxiliar, ana.id, tarde);
  expect((await seccionesDe(hoy()))[0].tomada).toBe(false);
  // La lista se abrió antes de que llegara.
  await pasarLista(auxiliar, S, hoy(), [await marca(ana, "ausente"), await marca(luis, "presente")]);
  expect(await estados()).toEqual(["tardanza", "presente"]);
  // Ahora la pantalla sí la mostraba: el cambio es a propósito.
  await pasarLista(auxiliar, S, hoy(), [await marca(ana, "presente", { antes: "tardanza" })]);
  expect(await estados()).toEqual(["presente", "presente"]);
});

test("no se puede marcar a un estudiante de otra sección", async () => {
  const otro = await crearEstudiante("OTRO", 2, "B");
  await pasarLista(auxiliar, S, hoy(), [await marca(otro, "ausente")]);
  expect(await db.select().from(asistencia)).toHaveLength(0);
});

test("la matriz cuenta bien y conserva a quien cambió de sección", async () => {
  await pasarLista(auxiliar, S, hoy(), [
    await marca(ana, "ausente", { justificada: true }),
    await marca(luis, "presente", { justificada: true }),
  ]);
  await db.update(matricula).set({ activa: false }).where(eq(matricula.personaId, ana.id));
  const { filas } = await matrizDe(S, hoy().slice(0, 7));
  expect(filas.map((f) => [f.nombre, f.presentes, f.ausentes, f.tardanzas])).toEqual([
    ["ANA", 0, 1, 0],
    ["LUIS", 1, 0, 0],
  ]);
  expect(filas[1].dias[Number(hoy().slice(8))].justificada).toBe(false);
  expect(await asistenciaDe(ana.id)).toMatchObject({
    presentes: 0,
    ausentes: 1,
    tardanzas: 0,
    novedades: [{ fecha: hoy(), estado: "ausente", justificada: true }],
  });
});

/** Cambia de sección como lo hace la aplicación: la anterior queda inactiva. */
async function mudar(p: P, seccion: string) {
  await db.update(matricula).set({ activa: false }).where(eq(matricula.personaId, p.id));
  await db
    .insert(matricula)
    .values({ personaId: p.id, anio: Number(hoy().slice(0, 4)), grado: 1, seccion });
}

test("quien cambia de sección conserva un solo estado por día", async () => {
  const B = { grado: 1, seccion: "B" };
  await pasarLista(auxiliar, S, hoy(), [await marca(ana, "ausente"), await marca(luis, "presente")]);
  await mudar(ana, "B");

  // Ese día sigue en la lista donde se le registró, y no en la nueva.
  expect((await listaDe(S, hoy())).map((a) => a.nombre)).toEqual(["ANA", "LUIS"]);
  expect(await listaDe(B, hoy())).toEqual([]);
  await registrarTardanza(auxiliar, ana.id, tarde);
  expect(await estados()).toEqual(["tardanza", "presente"]);
  expect(await db.select().from(asistencia)).toHaveLength(2);

  // Un día sin registros, está en la sección actual.
  await db.delete(asistencia);
  expect((await listaDe(B, hoy())).map((a) => a.nombre)).toEqual(["ANA"]);
  expect((await listaDe(S, hoy())).map((a) => a.nombre)).toEqual(["LUIS"]);
});

test("quien vuelve a su sección ocupa una sola fila del mes", async () => {
  await pasarLista(auxiliar, S, hoy(), [await marca(ana, "ausente")]);
  await mudar(ana, "B");
  await mudar(ana, "A");
  const { filas } = await matrizDe(S, hoy().slice(0, 7));
  expect(filas.map((f) => [f.nombre, f.ausentes])).toEqual([
    ["ANA", 1],
    ["LUIS", 0],
  ]);
});

test("la lista va en orden alfabético español", async () => {
  await crearEstudiante("ÑAHUI");
  await crearEstudiante("NAVARRO");
  await crearEstudiante("OCHOA");
  expect((await listaDe(S, hoy())).map((a) => a.nombre)).toEqual([
    "ANA",
    "LUIS",
    "NAVARRO",
    "ÑAHUI",
    "OCHOA",
  ]);
});

test("para anotar una tardanza solo se busca entre los matriculados", async () => {
  await crearUsuario({ nombre: "ANA MARÍA Docente" });
  expect((await buscarPersonas("ana")).map((p) => p.nombre)).toEqual(["ANA", "ANA MARÍA Docente"]);
  expect((await buscarPersonas("ana", true)).map((p) => p.nombre)).toEqual(["ANA"]);
});

test("avisa de faltas reiteradas, sin contar las justificadas ni las antiguas", async () => {
  await registrar(ana, "ausente", [1, 2]);
  await registrar(ana, "ausente", [3], true);
  await registrar(ana, "ausente", [40]);
  expect(await alertasPara(toe)).toEqual([]);
  await registrar(ana, "ausente", [4]);
  const [a] = await alertasPara(toe);
  expect(a).toMatchObject({ nombre: "ANA", cuenta: "faltas", veces: 3, dias: 30 });

  // Al registrar la incidencia «reiteradas», la alerta termina.
  const participantes = JSON.stringify([{ personaId: ana.id, papel: "presunto_responsable" }]);
  await crearIncidencia(
    toe,
    datosIncidencia.parse({
      tipoIds: JSON.stringify([a.tipoId]),
      gravedad: "leve",
      relato: "x",
      participantes,
    }),
  );
  expect(await alertasPara(toe)).toEqual([]);
});

/** Deja un tipo con la alerta indicada, en días: es lo que hoy evaluan las alertas. */
async function alertaPor(nombre: string, veces: number, dias: number) {
  const [t] = await db
    .update(tipoIncidencia)
    .set({ veces, dias, ventana: "dias" })
    .where(eq(tipoIncidencia.nombre, nombre))
    .returning();
  return t;
}

test("avisa de incidencias repetidas, también de quien es afectado, hasta que se atienden", async () => {
  const acoso = await alertaPor("Agresión física leve sin lesión o agresión psicológica", 2, 60);
  const nueva = () =>
    crearIncidencia(
      docente,
      datosIncidencia.parse({
        tipoIds: JSON.stringify([acoso.id]),
        gravedad: "grave",
        relato: "x",
        participantes: JSON.stringify([
          { personaId: luis.id, papel: "presunto_responsable" },
          { personaId: ana.id, papel: "afectado" },
        ]),
      }),
    );
  const primera = await nueva();
  expect(await alertasPara(toe)).toEqual([]);
  const segunda = await nueva();
  expect((await alertasPara(toe)).map((a) => [a.nombre, a.papel, a.veces, a.incidenciaId])).toEqual([
    ["ANA", "afectado", 2, segunda],
    ["LUIS", "presunto_responsable", 2, segunda],
  ]);
  for (const u of [docente, auxiliar, director]) expect(await alertasPara(u)).toEqual([]);

  await abrirAtencion(toe, [primera, segunda], "grave");
  expect(await alertasPara(toe)).toEqual([]);
});

test("lo anulado o fuera del periodo no cuenta", async () => {
  const tareas = await alertaPor("Incumplimiento de tareas o deberes académicos", 3, 30);
  const anio = Number(hoy().slice(0, 4));
  const nueva = () =>
    crearIncidencia(
      docente,
      datosIncidencia.parse({
        tipoIds: JSON.stringify([tareas.id]),
        gravedad: "leve",
        relato: "x",
        participantes: JSON.stringify([{ personaId: ana.id, papel: "presunto_responsable" }]),
      }),
    );
  const [x, y] = [await nueva(), await nueva(), await nueva()];
  expect((await alertasPara(toe)).map((a) => a.clase).sort()).toEqual([
    "leves_acumuladas",
    "tipo",
  ]);
  // A los 45 días sale de la ventana de 30 días del tipo, pero sigue en el año escolar si es del mismo año.
  await db.update(tabla).set({ fecha: hace(45) }).where(eq(tabla.id, x));
  expect((await alertasPara(toe)).filter((a) => a.clase === "tipo")).toEqual([]);
  // Si pertenece al año escolar anterior, tampoco cuenta en la acumulación anual.
  await db.update(tabla).set({ fecha: `${anio - 1}-11-10` }).where(eq(tabla.id, x));
  expect(await alertasPara(toe)).toEqual([]);
  await db.update(tabla).set({ fecha: null }).where(eq(tabla.id, x));
  await terminarIncidencia(docente, y, "anulada", "error");
  expect(await alertasPara(toe)).toEqual([]);
});

test("en puerta cuenta las tardanzas del bimestre, avisa a las 3 y 4+, y recuerda no impedir el ingreso", async () => {
  expect(NOTA_PROHIBICION_INGRESO).toMatch(/10\.4/);
  expect(NOTA_PROHIBICION_INGRESO).toMatch(/prohibido impedir.*ingreso/i);

  const fechaRef = `${hoy().slice(0, 4)}-04-15`;
  const { bimestres } = await listarBimestres(Number(fechaRef.slice(0, 4)));
  const bim1 = bimestreVigente(bimestres, fechaRef);
  const anio = bim1.inicio.slice(0, 4);
  const matAna = await idDe(ana);

  // Una tardanza justificada y otra de otro bimestre no suman.
  await db.insert(asistencia).values([
    {
      matriculaId: matAna,
      fecha: `${anio}-03-20`,
      estado: "tardanza",
      justificada: true,
      creadoPor: auxiliar.id,
    },
    {
      matriculaId: matAna,
      fecha: `${anio}-06-10`,
      estado: "tardanza",
      justificada: false,
      creadoPor: auxiliar.id,
    },
    {
      matriculaId: matAna,
      fecha: `${anio}-04-02`,
      estado: "tardanza",
      justificada: false,
      creadoPor: auxiliar.id,
    },
    {
      matriculaId: matAna,
      fecha: `${anio}-04-08`,
      estado: "tardanza",
      justificada: false,
      creadoPor: auxiliar.id,
    },
  ]);

  expect((await tardanzasEnBimestre(ana.id, fechaRef)).injustificadas).toBe(2);
  expect(await alertasPara(toe, fechaRef)).toEqual([]);

  // Tercera tardanza injustificada en el I Bimestre: alerta preventiva para avisar a la familia.
  await db.insert(asistencia).values({
    matriculaId: matAna,
    fecha: `${anio}-04-10`,
    estado: "tardanza",
    justificada: false,
    creadoPor: auxiliar.id,
  });
  const preventiva = await alertasPara(toe, fechaRef);
  expect(preventiva).toMatchObject([
    {
      personaId: ana.id,
      clase: "tardanzas_bimestre",
      veces: 3,
      preventiva: true,
      comunicadasFamilia: 0,
    },
  ]);

  // Al dejar constancia de comunicación a la familia en el bimestre, la alerta preventiva se apaga.
  const [tipoUniforme] = await db
    .select()
    .from(tipoIncidencia)
    .where(eq(tipoIncidencia.codigoNorma, "6.7"));
  const incLeve = await crearIncidencia(
    docente,
    datosIncidencia.parse({
      tipoIds: JSON.stringify([tipoUniforme.id]),
      gravedad: "leve",
      fecha: `${anio}-04-11`,
      relato: "Conversación y llamada por puntualidad",
      participantes: JSON.stringify([{ personaId: ana.id, papel: "presunto_responsable" }]),
    }),
  );
  await crearActuacion(
    docente,
    { incidenciaId: incLeve },
    datosActuacion.parse({
      tipo: "comunicacion_familia",
      personaId: ana.id,
      estado: "realizada",
      fecha: `${anio}-04-11`,
      descripcion: "Se comunicó a la madre las 3 tardanzas del bimestre",
    }),
  );
  expect(await alertasPara(toe, fechaRef)).toEqual([]);

  // Cuarta tardanza (> 3 en el bimestre): alerta de falta grave 7.3.1.d con constancia de aviso previo.
  await db.insert(asistencia).values({
    matriculaId: matAna,
    fecha: `${anio}-04-14`,
    estado: "tardanza",
    justificada: false,
    creadoPor: auxiliar.id,
  });
  const grave = await alertasPara(toe, fechaRef);
  expect(grave).toMatchObject([
    {
      personaId: ana.id,
      clase: "tardanzas_bimestre",
      veces: 4,
      preventiva: false,
      comunicadasFamilia: 1,
    },
  ]);

  // En puerta hoy también informa el contador bimestral al auxiliar.
  const msgPuerta = await registrarTardanza(auxiliar, luis.id, tarde);
  expect(msgPuerta).toMatch(/1 en el .* Bimestre/);

  // Al registrar la incidencia de tardanza reiterada (7.3.1.d), la alerta queda atendida.
  await crearIncidencia(
    toe,
    datosIncidencia.parse({
      tipoIds: JSON.stringify([grave[0].tipoId]),
      gravedad: "grave",
      fecha: fechaRef,
      relato: "Acumuló 4 tardanzas injustificadas en el I Bimestre",
      participantes: JSON.stringify([{ personaId: ana.id, papel: "presunto_responsable" }]),
    }),
  );
  expect(await alertasPara(toe, fechaRef)).toEqual([]);
});

test("acumula 3 faltas leves disciplinarias de distintos tipos y excluye protección (RN-15)", async () => {
  const fechaRef = `${hoy().slice(0, 4)}-09-10`;
  const anio = fechaRef.slice(0, 4);
  const todos = await db.select().from(tipoIncidencia);
  const uniforme = todos.find((t) => t.codigoNorma === "6.7")!;
  const tareas = todos.find((t) => t.nombre.startsWith("Incumplimiento de tareas"))!;
  const aulaTipo = todos.find((t) => t.nombre.startsWith("Interrupción de clase"))!;
  const inasistencias = todos.find((t) => t.ambito === "proteccion" && t.gravedad === "leve")!;

  // Dos leves disciplinarias (una en abril con aviso a familia, otra en septiembre) + hechos de protección o afectado.
  await crearIncidencia(
    docente,
    datosIncidencia.parse({
      tipoIds: JSON.stringify([uniforme.id]),
      gravedad: "leve",
      fecha: `${anio}-04-10`,
      relato: "Sin uniforme",
      participantes: JSON.stringify([{ personaId: ana.id, papel: "presunto_responsable" }]),
      medidaInmediata: "Amonestación verbal",
      comunicadoFamilia: "on",
      cerrarInmediatamente: "on",
    }),
  );
  await crearIncidencia(
    docente,
    datosIncidencia.parse({
      tipoIds: JSON.stringify([tareas.id]),
      gravedad: "leve",
      fecha: `${anio}-09-02`,
      relato: "No presentó deberes",
      participantes: JSON.stringify([{ personaId: ana.id, papel: "presunto_responsable" }]),
    }),
  );
  await crearIncidencia(
    docente,
    datosIncidencia.parse({
      tipoIds: JSON.stringify([inasistencias.id]),
      gravedad: "leve",
      fecha: `${anio}-09-04`,
      relato: "Inasistencias por seguimiento de bienestar",
      participantes: JSON.stringify([{ personaId: ana.id, papel: "presunto_responsable" }]),
    }),
  );
  await crearIncidencia(
    docente,
    datosIncidencia.parse({
      tipoIds: JSON.stringify([aulaTipo.id]),
      gravedad: "leve",
      fecha: `${anio}-09-05`,
      relato: "Fue afectada por interrupción de otro",
      participantes: JSON.stringify([
        { personaId: luis.id, papel: "presunto_responsable" },
        { personaId: ana.id, papel: "afectado" },
      ]),
    }),
  );

  // Aún solo lleva 2 faltas leves disciplinarias como presunta responsable.
  expect(await alertasPara(toe, fechaRef)).toEqual([]);

  // La tercera falta leve disciplinaria en el año dispara la alerta anual 7.3.1.b.
  const tercera = await crearIncidencia(
    docente,
    datosIncidencia.parse({
      tipoIds: JSON.stringify([aulaTipo.id]),
      gravedad: "leve",
      fecha: `${anio}-09-09`,
      relato: "Interrumpió la sesión",
      participantes: JSON.stringify([{ personaId: ana.id, papel: "presunto_responsable" }]),
    }),
  );
  const alertasAnio = await alertasPara(toe, fechaRef);
  expect(alertasAnio).toMatchObject([
    {
      personaId: ana.id,
      clase: "leves_acumuladas",
      veces: 3,
      comunicadasFamilia: 1,
      incidenciaId: tercera,
    },
  ]);
  expect(alertasAnio[0].tipo).toMatch(/Reincidencia en faltas leves/);

  // Si suma una más en septiembre (3 dentro del mismo III Bimestre), pasa a alertar acumulación bimestral (8.3.2.a).
  await crearIncidencia(
    docente,
    datosIncidencia.parse({
      tipoIds: JSON.stringify([uniforme.id]),
      gravedad: "leve",
      fecha: `${anio}-09-10`,
      relato: "Accesorios prohibidos en clase",
      participantes: JSON.stringify([{ personaId: ana.id, papel: "presunto_responsable" }]),
    }),
  );
  const alertasBim = await alertasPara(toe, fechaRef);
  expect(alertasBim[0].tipo).toMatch(/8\.3\.2\.a/);
  expect(alertasBim[0].veces).toBe(3);
});

test("evalúa ventanas bimestrales por tipo y avisa a TOE y Director por 2 o 3 suspensiones anuales", async () => {
  const fechaRef = `${hoy().slice(0, 4)}-09-15`;
  const anio = fechaRef.slice(0, 4);
  const [celular] = await db
    .select()
    .from(tipoIncidencia)
    .where(eq(tipoIncidencia.codigoNorma, "7.3.1.c"));

  // Una en abril (I Bimestre) y otra en septiembre (III Bimestre): no repite dentro del mismo bimestre.
  const incAbril = await crearIncidencia(
    docente,
    datosIncidencia.parse({
      tipoIds: JSON.stringify([celular.id]),
      gravedad: "grave",
      fecha: `${anio}-04-12`,
      relato: "Uso de celular en clase",
      participantes: JSON.stringify([{ personaId: ana.id, papel: "presunto_responsable" }]),
    }),
  );
  const incSep1 = await crearIncidencia(
    docente,
    datosIncidencia.parse({
      tipoIds: JSON.stringify([celular.id]),
      gravedad: "grave",
      fecha: `${anio}-09-03`,
      relato: "Uso de celular en laboratorio",
      participantes: JSON.stringify([{ personaId: ana.id, papel: "presunto_responsable" }]),
    }),
  );
  expect(await alertasPara(toe, fechaRef)).toEqual([]);

  // Segunda en el mismo III Bimestre: dispara alerta bimestral del tipo 7.3.1.c.
  const incSep2 = await crearIncidencia(
    docente,
    datosIncidencia.parse({
      tipoIds: JSON.stringify([celular.id]),
      gravedad: "grave",
      fecha: `${anio}-09-12`,
      relato: "Uso reiterado de celular",
      participantes: JSON.stringify([{ personaId: ana.id, papel: "presunto_responsable" }]),
    }),
  );
  expect(await alertasPara(toe, fechaRef)).toMatchObject([
    { personaId: ana.id, clase: "tipo", tipoId: celular.id, veces: 2 },
  ]);

  // Se atienden los casos y Dirección impone 2 suspensiones temporales en el año.
  const ate1 = await abrirAtencion(toe, [incAbril], "grave");
  const ate2 = await abrirAtencion(toe, [incSep1, incSep2], "grave");
  await crearActuacion(
    director,
    { atencionId: ate1 },
    datosActuacion.parse({
      tipo: "medida_sancionadora",
      subtipo: "suspension_temporal",
      personaId: ana.id,
      diasHabiles: "1",
      fechaInicio: `${anio}-04-15`,
      sinDescargoMotivo: "Se recibió versión verbal en reunión",
      estado: "realizada",
      fecha: `${anio}-04-14`,
      descripcion: "Primera suspensión temporal",
    }),
  );
  await crearActuacion(
    director,
    { atencionId: ate2 },
    datosActuacion.parse({
      tipo: "medida_sancionadora",
      subtipo: "suspension_temporal",
      personaId: ana.id,
      diasHabiles: "2",
      fechaInicio: `${anio}-09-14`,
      sinDescargoMotivo: "Se recibió versión verbal en reunión",
      estado: "realizada",
      fecha: `${anio}-09-13`,
      descripcion: "Segunda suspensión temporal",
    }),
  );

  // Con 2 suspensiones, tanto TOE como Director reciben la alerta para evaluar matrícula condicional (8.3.2.b).
  for (const u of [toe, director]) {
    expect(await alertasPara(u, fechaRef)).toMatchObject([
      {
        personaId: ana.id,
        clase: "suspensiones_acumuladas",
        veces: 2,
        atencionId: ate2,
      },
    ]);
  }

  // Al dictar matrícula condicional, la alerta de 2 suspensiones queda atendida.
  await crearActuacion(
    director,
    { atencionId: ate2 },
    datosActuacion.parse({
      tipo: "medida_sancionadora",
      subtipo: "matricula_condicional",
      personaId: ana.id,
      sinDescargoMotivo: "Ya consta en acta",
      estado: "realizada",
      fecha: `${anio}-09-14`,
      descripcion: "Matrícula condicional con compromiso familiar",
    }),
  );
  expect(await alertasPara(director, fechaRef)).toEqual([]);

  // Una tercera suspensión temporal en el año activa la alerta de separación definitiva (8.3.2.c).
  await crearActuacion(
    director,
    { atencionId: ate2 },
    datosActuacion.parse({
      tipo: "medida_sancionadora",
      subtipo: "suspension_temporal",
      personaId: ana.id,
      diasHabiles: "3",
      fechaInicio: `${anio}-09-16`,
      sinDescargoMotivo: "Ya consta en acta",
      estado: "realizada",
      fecha: `${anio}-09-15`,
      descripcion: "Tercera suspensión temporal",
    }),
  );
  const alertaTres = await alertasPara(director, fechaRef);
  expect(alertaTres).toMatchObject([
    { personaId: ana.id, clase: "suspensiones_acumuladas", veces: 3 },
  ]);
  expect(alertaTres[0].tipo).toMatch(/8\.3\.2\.c/);
});
