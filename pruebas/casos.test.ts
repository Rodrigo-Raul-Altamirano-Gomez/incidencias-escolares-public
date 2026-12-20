import { and, desc, eq } from "drizzle-orm";
import { beforeEach, expect, test } from "vitest";
import { registrar } from "@/bitacora";
import { db } from "@/db";
import {
  atencion,
  bitacora,
  incidencia as tabla,
  matricula,
  participante,
  tipoIncidencia,
} from "@/db/esquema";
import { adjuntar, adjuntosDe, descargar, formatoDe } from "@/modulos/adjuntos";
import {
  actuacionesDe,
  actualizarActuacion,
  crearActuacion,
  datosActuacion,
  pendientesDe,
  tiposActuacionPara,
} from "@/modulos/actuaciones";
import {
  abrirAtencion,
  agregarIncidencia,
  cambiarACargo,
  cerrarAtencion,
  contarAtenciones,
  listarAtenciones,
  quitarIncidencia,
  reabrirAtencion,
  reenviarAvisoAlComite,
  verAtencion,
} from "@/modulos/atenciones";
import { destinatarios } from "@/modulos/avisos";
import { cambiosDe } from "@/modulos/cambios";
import {
  corregirIncidencia,
  crearIncidencia,
  datosIncidencia,
  listarIncidencias,
  relacionadas,
  sugerirClasificacion,
  terminarIncidencia,
  verIncidencia,
} from "@/modulos/incidencias";
import { hoy } from "@/textos";
import { crearEstudiante, crearUsuario, incidencia, vaciar } from "./datos";

type U = Awaited<ReturnType<typeof crearUsuario>>;
let docente: U, auxiliar: U, directivo: U, admin: U, toe: U, toe2: U, director: U;
let comiteDocente: U, comiteAuxiliar: U;

beforeEach(async () => {
  await vaciar();
  docente = await crearUsuario();
  auxiliar = await crearUsuario({ funcion: "auxiliar" });
  directivo = await crearUsuario({ funcion: "directivo" });
  admin = await crearUsuario({ funcion: "directivo", esAdmin: true });
  toe = await crearUsuario({ funcion: "toe" });
  toe2 = await crearUsuario({ funcion: "toe" });
  director = await crearUsuario({ funcion: "director" });
  comiteDocente = await crearUsuario({ esComite: true });
  comiteAuxiliar = await crearUsuario({ funcion: "auxiliar", esComite: true });
});

const nombres = () => ({
  docente,
  auxiliar,
  directivo,
  admin,
  toe,
  toe2,
  director,
  comiteDocente,
  comiteAuxiliar,
});

/** Quiénes ven la incidencia, comprobando que la lista y el detalle coinciden. */
async function venIncidencia(id: number) {
  const ven: string[] = [];
  for (const [nombre, u] of Object.entries(nombres())) {
    const detalle = Boolean(await verIncidencia(u, id));
    const lista = (await listarIncidencias(u, {})).filas.some((i) => i.id === id);
    expect(lista, `${nombre}: lista y detalle deben coincidir`).toBe(detalle);
    if (detalle) ven.push(nombre);
  }
  return ven;
}
async function venAtencion(id: number) {
  const ven: string[] = [];
  for (const [nombre, u] of Object.entries(nombres())) {
    const detalle = Boolean(await verAtencion(u, id));
    const lista = (await listarAtenciones(u)).some((a) => a.id === id);
    expect(lista, `${nombre}: lista y detalle deben coincidir`).toBe(detalle);
    if (detalle) ven.push(nombre);
  }
  return ven;
}
const gestionanAtencion = async (id: number) => {
  const r: string[] = [];
  for (const [nombre, u] of Object.entries(nombres()))
    if ((await verAtencion(u, id))?.gestiona) r.push(nombre);
  return r;
};
const es = (u: U, papel = "presunto_responsable") => [{ personaId: u.personaId, papel }];
const actuacion = (cambios = {}) =>
  datosActuacion.parse({
    tipo: "Reunión",
    estado: "realizada",
    fecha: hoy(),
    descripcion: "Se conversó",
    ...cambios,
  });

// ---------- Quién ve ----------

test("una incidencia la ven su autor, TOE y el director", async () => {
  expect(await venIncidencia(await incidencia(docente))).toEqual([
    "docente",
    "toe",
    "toe2",
    "director",
  ]);
});

test("el implicado no la ve, salvo si la registró; el testigo sí", async () => {
  expect(await venIncidencia(await incidencia(docente, "grave", es(toe)))).toEqual([
    "docente",
    "toe2",
    "director",
  ]);
  for (const papel of ["afectado", "otro", "por_confirmar"])
    expect(await venIncidencia(await incidencia(docente, "grave", es(toe, papel)))).not.toContain(
      "toe",
    );
  expect(await venIncidencia(await incidencia(docente, "grave", es(toe, "testigo")))).toContain(
    "toe",
  );
  expect(await venIncidencia(await incidencia(toe, "grave", es(toe, "afectado")))).toContain("toe");
});

test("si todo TOE está implicado, el comité la ve y el director la lleva", async () => {
  const id = await incidencia(docente, "grave", [...es(toe), ...es(toe2)]);
  expect(await venIncidencia(id)).toEqual([
    "docente",
    "director",
    "comiteDocente",
    "comiteAuxiliar",
  ]);
  const a = await abrirAtencion(director, [id], "grave");
  expect(await gestionanAtencion(a)).toEqual(["director"]);
});

test("si TOE y el director están implicados, el comité ve el caso y lo lleva", async () => {
  const id = await incidencia(docente, "grave", [...es(toe), ...es(toe2), ...es(director)]);
  expect(await venIncidencia(id)).toEqual(["docente", "comiteDocente", "comiteAuxiliar"]);
  const a = await abrirAtencion(comiteDocente, [id], "grave");
  expect(await venAtencion(a)).toEqual(["comiteDocente", "comiteAuxiliar"]);
  expect(await gestionanAtencion(a)).toEqual(["comiteDocente", "comiteAuxiliar"]);
});

test("una atención de TOE la ven TOE y el director; una del comité, también el comité", async () => {
  const deToe = await abrirAtencion(toe, [await incidencia(docente, "grave")], "grave");
  expect(await venAtencion(deToe)).toEqual(["toe", "toe2", "director"]);
  expect(await gestionanAtencion(deToe)).toEqual(["toe", "toe2", "director"]);

  const leveDeToe = await abrirAtencion(toe, [await incidencia(docente)], "leve");
  expect(await gestionanAtencion(leveDeToe)).toEqual(["toe", "toe2"]);

  const id = await incidencia(docente, "muy_grave");
  const delComite = await abrirAtencion(toe, [id], "muy_grave");
  const todos = ["toe", "toe2", "director", "comiteDocente", "comiteAuxiliar"];
  expect(await venAtencion(delComite)).toEqual(todos);
  expect(await gestionanAtencion(delComite)).toEqual(["director"]);
  expect(await venIncidencia(id)).toEqual(["docente", ...todos]);
});

test("con el director implicado, el comité gestiona la atención muy grave", async () => {
  const a = await abrirAtencion(
    toe,
    [await incidencia(docente, "muy_grave", es(director))],
    "muy_grave",
  );
  expect(await venAtencion(a)).toEqual(["toe", "toe2", "comiteDocente", "comiteAuxiliar"]);
  expect(await gestionanAtencion(a)).toEqual(["comiteDocente", "comiteAuxiliar"]);
});

test("basta estar implicado en una incidencia para no ver toda la atención", async () => {
  const a = await abrirAtencion(toe, [await incidencia(docente, "grave")], "grave");
  await agregarIncidencia(toe, a, await incidencia(docente, "grave", es(toe2)), false);
  expect(await venAtencion(a)).toEqual(["toe", "director"]);
});

test("una referencia que implica a alguien se le oculta, pero no la atención", async () => {
  const a = await abrirAtencion(toe, [await incidencia(docente, "grave")], "grave");
  const ref = await incidencia(docente, "grave", es(toe2));
  await agregarIncidencia(toe, a, ref, true);
  expect((await verAtencion(toe, a))?.incidencias.map((i) => i.id)).toContain(ref);
  expect((await verAtencion(toe2, a))?.incidencias.map((i) => i.id)).not.toContain(ref);
  // Tampoco se entera por la lista de cambios, ni después de quitarla.
  await quitarIncidencia(toe, a, ref);
  expect(await cambiosDe(toe, "atencion", a)).toHaveLength(2);
  expect(await cambiosDe(toe2, "atencion", a)).toEqual([]);
});

// ---------- Incidencias ----------

test("la bandeja muestra a cada quien lo que le toca atender", async () => {
  const leve = await incidencia(docente);
  const grave = await incidencia(docente, "grave");
  const muyGrave = await incidencia(auxiliar, "muy_grave");
  const contraToe = await incidencia(auxiliar, "grave", [...es(toe), ...es(toe2)]);
  const atender = async (u: U) =>
    (await listarIncidencias(u, { vista: "atender" })).filas.map((i) => i.id).sort();

  expect(await atender(docente)).toEqual([leve]);
  expect(await atender(toe)).toEqual([grave, muyGrave]);
  expect(await atender(director)).toEqual([grave, muyGrave, contraToe]);
  expect(await atender(comiteDocente)).toEqual([]);
  expect(await atender(admin)).toEqual([]);

  // Una leve de un año anterior que nadie cerró ya no espera nada, pero sigue en «Todas».
  const haceUnAnio = new Date(Date.now() - 366 * 86_400_000);
  await db.update(tabla).set({ creadoEn: haceUnAnio }).where(eq(tabla.id, leve));
  expect(await atender(docente)).toEqual([]);
  expect((await listarIncidencias(docente, {})).filas.map((i) => i.id)).toContain(leve);
});

test("los filtros encuentran por persona sin tildes, grado y fecha", async () => {
  const e = await crearEstudiante("QUISPE ÑAHUI María José", 3, "B");
  const id = await incidencia(docente, "leve", [{ personaId: e.id, papel: "afectado" }]);
  await incidencia(docente);
  const buscar = async (f: object) =>
    (await listarIncidencias(toe, f)).filas.map((i) => i.id);

  expect(await buscar({ texto: "maria nahui" })).toEqual([id]);
  expect(await buscar({ grado: 3, seccion: "B" })).toEqual([id]);
  expect(await buscar({ personaId: e.id, desde: hoy(), hasta: hoy() })).toEqual([id]);
  expect(await buscar({ personaId: e.id, hasta: "2020-01-01" })).toEqual([]);
  expect(await buscar({ texto: "100%" })).toEqual([]);
  // Por código, con o sin el prefijo.
  expect(await buscar({ texto: `INC-${id}` })).toEqual([id]);
  expect(await buscar({ texto: ` inc ${id} ` })).toEqual([id]);
  expect(await buscar({ texto: String(id) })).toEqual([id]);
  expect(await buscar({ texto: "INC-999999999" })).toEqual([]);
});

test("las atenciones se buscan por nombre o código y se cuentan por página", async () => {
  const e = await crearEstudiante("PEÑA ROJAS Ana", 2, "C");
  const i = await incidencia(docente, "grave", [{ personaId: e.id, papel: "afectado" }]);
  const a = await abrirAtencion(toe, [i], "grave");
  const otra = await abrirAtencion(toe, [await incidencia(docente)], "leve");
  const buscar = async (texto: string) =>
    (await listarAtenciones(toe, { texto })).map((x) => x.id);

  expect(await buscar("ana pena")).toEqual([a]);
  expect(await buscar(`ATE-${a}`)).toEqual([a]);
  expect(await buscar(`INC-${i}`)).toEqual([a]);
  expect(await buscar(String(otra))).toEqual([otra]);
  expect(await contarAtenciones(toe, { texto: "ana pena" })).toBe(1);
  expect(await contarAtenciones(docente, {})).toBe(0);
  expect((await listarAtenciones(toe, {}, 1)).map((x) => x.id)).toEqual([otra, a]);
  expect(await listarAtenciones(toe, {}, 2)).toEqual([]);
  expect((await listarAtenciones(toe, { texto: "ana" }))[0].tipos).toHaveLength(1);
});

test("se guarda el grado y la sección del momento aunque después cambie", async () => {
  const e = await crearEstudiante("CAMBIA Sección", 2, "A");
  const id = await incidencia(docente, "leve", [{ personaId: e.id, papel: "afectado" }]);
  await db.update(matricula).set({ activa: false }).where(eq(matricula.personaId, e.id));
  await db
    .insert(matricula)
    .values({ personaId: e.id, anio: new Date().getFullYear(), grado: 2, seccion: "C" });
  const [p] = await db.select().from(participante).where(eq(participante.incidenciaId, id));
  expect([p.grado, p.seccion]).toEqual([2, "A"]);
});

test("no se puede registrar a alguien sin decir quién es, ni una fecha futura", () => {
  const base = { tipoIds: "[1]", gravedad: "leve", relato: "x" };
  const valida = (d: object) => datosIncidencia.safeParse({ ...base, ...d }).success;
  expect(valida({})).toBe(true);
  expect(valida({ participantes: '[{"papel":"testigo"}]' })).toBe(false);
  expect(valida({ participantes: '[{"papel":"testigo","detalle":"un vecino"}]' })).toBe(true);
  expect(valida({ fecha: "2999-01-01" })).toBe(false);
});

test("al corregir se conserva lo que decía antes", async () => {
  const id = await incidencia(docente, "leve", [{ papel: "testigo", detalle: "un vecino" }]);
  const datos = datosIncidencia.parse({ tipoIds: "[2]", gravedad: "grave", relato: "Corregido" });
  await corregirIncidencia(docente, id, datos, "Me equivoqué de tipo");

  expect(await verIncidencia(docente, id)).toMatchObject({
    relato: "Corregido",
    gravedad: "grave",
    corrige: false,
    participantes: [],
  });
  const [b] = await db
    .select()
    .from(bitacora)
    .where(and(eq(bitacora.tabla, "incidencia"), eq(bitacora.accion, "modificar")));
  expect(b.detalle).toMatchObject({
    motivo: "Me equivoqué de tipo",
    antes: { relato: "Relato de prueba", participantes: [{ detalle: "un vecino" }] },
  });
});

test("nadie corrige ni cierra lo que no le corresponde", async () => {
  const datos = datosIncidencia.parse({ tipoIds: "[1]", gravedad: "leve", relato: "Otro" });
  const id = await incidencia(docente, "grave");
  for (const u of [docente, auxiliar, directivo, admin, comiteDocente])
    await expect(corregirIncidencia(u, id, datos, "x")).rejects.toThrow("No puedes");
  await expect(terminarIncidencia(toe, id, "cerrada", "x")).rejects.toThrow("Solo una incidencia leve");

  const leve = await incidencia(docente);
  await terminarIncidencia(docente, leve, "cerrada", "Se conversó");
  await expect(terminarIncidencia(docente, leve, "anulada", "x")).rejects.toThrow("No puedes");
  expect((await verIncidencia(docente, leve))?.estado).toBe("cerrada");
});

test("el aviso sin correo configurado queda marcado para reenviar", async () => {
  expect((await verIncidencia(toe, await incidencia(docente, "grave")))?.correoEnviado).toBe(false);
  expect((await verIncidencia(toe, await incidencia(docente)))?.correoEnviado).toBeNull();
});

// ---------- Actuaciones y adjuntos ----------

test("el autor de una grave agrega actuaciones, pero no ve las de TOE", async () => {
  const id = await incidencia(docente, "grave");
  await crearActuacion(docente, { incidenciaId: id }, actuacion());
  await crearActuacion(toe, { incidenciaId: id }, actuacion({ descripcion: "Reservado" }));
  await expect(crearActuacion(auxiliar, { incidenciaId: id }, actuacion())).rejects.toThrow();

  expect((await verIncidencia(docente, id))?.veTodo).toBe(false);
  expect(await actuacionesDe({ incidenciaId: id }, docente.id)).toHaveLength(1);

  const [, deToe] = await actuacionesDe({ incidenciaId: id });
  await expect(
    actualizarActuacion(docente, deToe.id, { estado: "no_realizada", fecha: hoy() }),
  ).rejects.toThrow("No puedes");
});

test("una actuación futura solo puede quedar pendiente", () => {
  expect(() => actuacion({ fecha: "2999-01-01" })).toThrow("pendiente");
  expect(actuacion({ fecha: "2999-01-01", estado: "pendiente" }).estado).toBe("pendiente");
  expect(() => actuacion({ tipo: "Derivación" })).toThrow("entidad");
  // Cerrar con una derivación pendiente la daría por no realizada.
  const derivar = { tipo: "Derivación", entidad: "Fiscalía", cerrar: "on" };
  expect(() => actuacion({ ...derivar, estado: "pendiente" })).toThrow("realizada");
});

test("cada quien ve sus pendientes", async () => {
  const grave = await incidencia(docente, "grave");
  const a = await abrirAtencion(toe, [grave], "grave");
  const pendiente = actuacion({ estado: "pendiente", tipo: "Compromiso" });
  const leve = await incidencia(docente);
  await crearActuacion(toe, { atencionId: a }, pendiente);
  await crearActuacion(docente, { incidenciaId: leve }, pendiente);
  await crearActuacion(docente, { incidenciaId: grave }, pendiente);

  const cuantas = async (u: U) => (await pendientesDe(u)).length;
  expect(await cuantas(docente)).toBe(2);
  // Los compromisos de una leve fuera de una atención son de su autor, no de TOE.
  expect(await cuantas(toe2)).toBe(2);
  expect(await cuantas(director)).toBe(0);
  expect(await cuantas(auxiliar)).toBe(0);

  // Lo anulado ya no se puede actualizar, así que deja de estar pendiente.
  await terminarIncidencia(docente, leve, "anulada", "Error");
  expect(await cuantas(docente)).toBe(1);
});

test("un adjunto solo lo descarga quien puede ver ese adjunto", async () => {
  const id = await incidencia(docente, "grave");
  const pdf = new File(["%PDF-1.7 prueba"], "prueba.pdf");
  await adjuntar(toe, { incidenciaId: id }, [pdf]);
  const [{ id: adjuntoId }] = await adjuntosDe({ incidenciaId: id });

  expect((await descargar(toe2, adjuntoId))?.contenido.toString()).toBe("%PDF-1.7 prueba");
  expect(await descargar(docente, adjuntoId)).toBeUndefined();
  expect(await descargar(auxiliar, adjuntoId)).toBeUndefined();
  expect(await descargar(admin, adjuntoId)).toBeUndefined();

  const falso = new File(["<script>alert(1)</script>"], "foto.jpg");
  await expect(adjuntar(toe, { incidenciaId: id }, [falso])).rejects.toThrow("solo se admiten");
  expect(formatoDe(Buffer.from("ffd8ffe0", "hex"))).toBe("image/jpeg");
});

test("la atención reúne lo anotado en sus incidencias, pero no en las de referencia", async () => {
  const [propia, referencia] = [await incidencia(docente, "grave"), await incidencia(docente)];
  const pdf = new File(["%PDF-1.7 prueba"], "prueba.pdf");
  for (const id of [propia, referencia]) {
    await crearActuacion(docente, { incidenciaId: id }, actuacion());
    await adjuntar(docente, { incidenciaId: id }, [pdf]);
  }
  const a = await abrirAtencion(toe, [propia], "grave");
  await agregarIncidencia(toe, a, referencia, true);
  await crearActuacion(toe, { atencionId: a }, actuacion());
  expect(await actuacionesDe({ atencionId: a })).toHaveLength(2);
  expect(await adjuntosDe({ atencionId: a })).toHaveLength(1);
});

// ---------- Atenciones ----------

test("recorrido completo: abrir, actuar, cerrar y reabrir", async () => {
  const id = await incidencia(docente, "grave");
  const a = await abrirAtencion(toe, [id], "grave");
  expect((await verIncidencia(docente, id))?.estado).toBe("en_atencion");
  // Lo pendiente en la incidencia también es del caso.
  await crearActuacion(docente, { incidenciaId: id }, actuacion({ estado: "pendiente" }));

  const cierre = { motivo: "Resuelta", resultado: "Se acordó", descartarPendientes: false };
  await expect(cerrarAtencion(toe, a, cierre)).rejects.toThrow("pendientes");
  await crearActuacion(toe, { atencionId: a }, actuacion({ estado: "pendiente" }));
  await cerrarAtencion(toe, a, { ...cierre, descartarPendientes: true });
  expect((await verIncidencia(docente, id))?.estado).toBe("cerrada");
  expect((await actuacionesDe({ atencionId: a })).map((x) => x.estado)).toEqual([
    "no_realizada",
    "no_realizada",
  ]);
  expect(await pendientesDe(docente)).toEqual([]);
  await expect(crearActuacion(toe, { atencionId: a }, actuacion())).rejects.toThrow();

  await reabrirAtencion(toe, a, "Se cerró por error");
  expect((await verIncidencia(docente, id))?.estado).toBe("en_atencion");
  expect((await verAtencion(toe, a))?.resultado).toBeNull();
});

test("TOE deriva al comité y el comité devuelve", async () => {
  const a = await abrirAtencion(toe, [await incidencia(docente, "grave")], "grave");
  await cambiarACargo(toe, a, "muy_grave", "Empeoró");
  expect(await gestionanAtencion(a)).toEqual(["director"]);
  await expect(cambiarACargo(toe, a, "grave", "x")).rejects.toThrow("No puedes");
  await cambiarACargo(director, a, "grave", "Bajó la gravedad");
  expect(await gestionanAtencion(a)).toEqual(["toe", "toe2", "director"]);
  expect(await venAtencion(a)).not.toContain("comiteDocente");
});

test("no se devuelve a TOE un caso con una incidencia muy grave", async () => {
  const id = await incidencia(docente, "muy_grave");
  const a = await abrirAtencion(toe, [id], "muy_grave");
  await expect(cambiarACargo(director, a, "grave", "x")).rejects.toThrow("Primero corrige");
  const datos = datosIncidencia.parse({ tipoIds: "[1]", gravedad: "grave", relato: "Era menos" });
  await corregirIncidencia(director, id, datos, "Se aclaró");
  await cambiarACargo(director, a, "grave", "Le toca a TOE");
  expect(await gestionanAtencion(a)).toEqual(["toe", "toe2", "director"]);
});

test("una incidencia está en una sola atención, pero puede ser referencia", async () => {
  const id = await incidencia(docente, "grave");
  await abrirAtencion(toe, [id], "grave");
  await expect(abrirAtencion(toe, [id], "grave")).rejects.toThrow("ya está en una atención");

  const otra = await abrirAtencion(toe, [await incidencia(docente)], "leve");
  await expect(agregarIncidencia(toe, otra, id, false)).rejects.toThrow("otra atención");
  await agregarIncidencia(toe, otra, id, true);
  expect((await verAtencion(toe, otra))?.gravedad).toBe("leve");
  await expect(terminarIncidencia(toe, id, "anulada", "x")).rejects.toThrow("atención");
});

test("quitar una incidencia la devuelve a registrada y siempre queda una", async () => {
  const [x, y] = [await incidencia(docente), await incidencia(docente)];
  const a = await abrirAtencion(toe, [x, y], "leve");
  await quitarIncidencia(toe, a, x);
  expect((await verIncidencia(toe, x))?.estado).toBe("registrada");
  await expect(quitarIncidencia(toe, a, y)).rejects.toThrow("al menos una");
});

test("quién puede abrir una atención", async () => {
  const id = await incidencia(docente, "grave");
  for (const u of [docente, auxiliar, directivo, admin, comiteDocente])
    await expect(abrirAtencion(u, [id], "grave")).rejects.toThrow("No puedes");
  await expect(abrirAtencion(toe, [id], "leve")).rejects.toThrow("menos grave");

  // Si el director abre una grave habiendo TOE libre, queda a cargo de TOE y ambos la gestionan.
  const abiertaPorDirector = await abrirAtencion(director, [id], "grave");
  expect((await verAtencion(toe, abiertaPorDirector))?.aCargo).toBe("toe");
  expect(await gestionanAtencion(abiertaPorDirector)).toEqual(["toe", "toe2", "director"]);
});

test("la atención nunca queda menos grave que sus incidencias", async () => {
  const id = await incidencia(docente);
  const a = await abrirAtencion(toe, [id], "leve");
  const datos = datosIncidencia.parse({ tipoIds: "[1]", gravedad: "grave", relato: "Era peor" });
  await corregirIncidencia(toe, id, datos, "Nueva información");
  expect((await db.select().from(atencion).where(eq(atencion.id, a)))[0].gravedad).toBe("grave");
});

test("derivar a Fiscalía puede cerrar la atención en el mismo paso", async () => {
  const id = await incidencia(docente, "muy_grave");
  const a = await abrirAtencion(toe, [id], "muy_grave");
  const derivacion = { tipo: "Derivación", entidad: "Fiscalía", cerrar: "on" };
  await crearActuacion(director, { atencionId: a }, actuacion(derivacion));
  expect(await verAtencion(director, a)).toMatchObject({
    estado: "cerrada",
    motivoCierre: "Derivada a Fiscalía",
  });
});

test("sugiere incidencias con las mismas personas que aún no se atienden", async () => {
  const e = await crearEstudiante();
  const con = [{ personaId: e.id, papel: "presunto_responsable" }];
  const [x, y] = [await incidencia(docente, "leve", con), await incidencia(docente, "leve", con)];
  await incidencia(docente);
  expect((await relacionadas(toe, x)).map((i) => i.id)).toEqual([y]);
  await abrirAtencion(toe, [y], "leve");
  expect(await relacionadas(toe, x)).toEqual([]);
});

test("señala las atenciones con 15 días sin movimiento", async () => {
  const a = await abrirAtencion(toe, [await incidencia(docente)], "leve");
  expect((await listarAtenciones(toe))[0].sinMovimiento).toBe(false);
  const hace16Dias = new Date(Date.now() - 16 * 86_400_000);
  await db.update(atencion).set({ creadoEn: hace16Dias }).where(eq(atencion.id, a));
  expect((await listarAtenciones(toe))[0].sinMovimiento).toBe(true);
  await crearActuacion(toe, { atencionId: a }, actuacion());
  expect((await listarAtenciones(toe))[0].sinMovimiento).toBe(false);
});

test("un caso derivado aparece a quien lo recibe hasta que actúa", async () => {
  const porIniciar = async (u: U) =>
    (await listarAtenciones(u)).filter((a) => a.gestiona && a.porIniciar).map((a) => a.id);
  const a = await abrirAtencion(toe, [await incidencia(docente, "grave")], "grave");
  for (const u of [toe, toe2, director]) expect(await porIniciar(u)).toEqual([]);

  await crearActuacion(toe, { atencionId: a }, actuacion());
  await cambiarACargo(toe, a, "muy_grave", "Empeoró");
  expect(await porIniciar(director)).toEqual([a]);
  expect(await porIniciar(toe)).toEqual([]);
  await crearActuacion(director, { atencionId: a }, actuacion());
  expect(await porIniciar(director)).toEqual([]);

  await cambiarACargo(director, a, "grave", "Bajó la gravedad");
  expect(await porIniciar(toe)).toEqual([a]);

  // También cuando TOE la abre ya como muy grave, pero no si la abre quien la lleva.
  const directa = await abrirAtencion(toe, [await incidencia(docente, "muy_grave")], "muy_grave");
  expect(await porIniciar(director)).toEqual([directa]);
  const propia = await abrirAtencion(director, [await incidencia(docente, "muy_grave")], "muy_grave");
  expect(await porIniciar(director)).not.toContain(propia);
});

test("si el aviso al comité no sale, la atención lo muestra y permite reenviarlo", async () => {
  const a = await abrirAtencion(toe, [await incidencia(docente, "grave")], "grave");
  expect((await verAtencion(toe, a))?.avisoFallido).toBe(false);
  await expect(reenviarAvisoAlComite(toe, a)).rejects.toThrow("No hay un aviso");

  await cambiarACargo(toe, a, "muy_grave", "Empeoró");
  for (const u of [toe, director, comiteDocente])
    expect((await verAtencion(u, a))?.avisoFallido).toBe(true);
  await expect(reenviarAvisoAlComite(toe, a)).rejects.toThrow("No se pudo enviar");
  await expect(reenviarAvisoAlComite(docente, a)).rejects.toThrow("No hay un aviso");

  await registrar({ accion: "avisar", tabla: "atencion", registroId: a, detalle: { enviado: true } });
  expect((await verAtencion(toe, a))?.avisoFallido).toBe(false);
});

test("todo cambio queda en la bitácora con su autor", async () => {
  const id = await incidencia(docente, "grave");
  await abrirAtencion(toe, [id], "grave");
  const registros = await db.select().from(bitacora).orderBy(desc(bitacora.id));
  expect(registros.find((r) => r.tabla === "atencion")).toMatchObject({
    accion: "crear",
    usuarioId: toe.id,
  });
  expect(registros.some((r) => r.tabla === "incidencia" && r.usuarioId === docente.id)).toBe(true);
  expect((await db.select().from(tabla))[0].creadoPor).toBe(docente.id);
});

// ---------- Avisos ----------

test("a quién llega cada aviso", () => {
  const c = (correo: string, funcion: string, esComite = false, implicado = false) => ({
    correo,
    funcion,
    esComite,
    implicado,
  });
  const toe = c("toe", "toe");
  const dir = c("dir", "director");
  const com = c("com", "docente", true);
  const no = (x: typeof toe) => ({ ...x, implicado: true });
  const grave = { gravedad: "grave", urgente: false } as const;
  const muyGrave = { gravedad: "muy_grave", urgente: false } as const;

  expect(destinatarios([toe, dir, com], grave)).toEqual(["toe", "dir"]);
  expect(destinatarios([toe, dir, com], muyGrave)).toEqual(["toe", "dir"]);
  expect(destinatarios([toe, dir, com], { gravedad: "leve", urgente: true })).toEqual(["toe", "dir"]);
  expect(destinatarios([toe, dir, com], { gravedad: "leve", urgente: false, dudaGravedad: true })).toEqual([
    "dir",
    "com",
  ]);
  expect(destinatarios([no(toe), dir, com], grave)).toEqual(["dir"]);
  expect(destinatarios([toe, no(dir), com], grave)).toEqual(["toe", "com"]);
  expect(destinatarios([toe, no(dir), com], muyGrave)).toEqual(["toe", "com"]);
  expect(destinatarios([no(toe), no(dir), com], grave)).toEqual(["com"]);
  expect(destinatarios([toe, dir, com], { ...muyGrave, alComite: true })).toEqual(["dir", "com"]);
  expect(destinatarios([no(toe), no(dir), no(com)], muyGrave)).toEqual([]);
});

// ---------- Múltiples tipos, catálogo DS 021-2026 y duda de gravedad ----------

test("una incidencia admite varios tipos, filtra por cualquiera y guarda los anteriores al corregir", async () => {
  const tipos = await db.select().from(tipoIncidencia).where(eq(tipoIncidencia.activo, true));
  expect(tipos).toHaveLength(36);
  expect(tipos.filter((t) => t.ambito === "proteccion")).toHaveLength(4);

  const [t1, t2, t3] = tipos;
  const id = await crearIncidencia(
    docente,
    datosIncidencia.parse({
      tipoIds: JSON.stringify([t1.id, t2.id, t1.id]),
      gravedad: "leve",
      relato: "Dos faltas en el mismo hecho",
    }),
  );
  const creada = await verIncidencia(docente, id);
  expect(creada?.tipoIds).toEqual([t1.id, t2.id].sort((a, b) => a - b));
  expect(creada?.imprime).toBe(true);
  expect((await listarIncidencias(toe, { tipoId: t2.id })).filas.map((f) => f.id)).toEqual([id]);
  expect((await listarIncidencias(toe, { tipoId: t3.id })).filas).toEqual([]);

  await corregirIncidencia(
    docente,
    id,
    datosIncidencia.parse({
      tipoIds: JSON.stringify([t3.id]),
      gravedad: "leve",
      relato: "Corregido a un tipo",
    }),
    "Ajuste de clasificación",
  );
  expect((await verIncidencia(docente, id))?.tipoIds).toEqual([t3.id]);
  const [cambio] = await cambiosDe(toe, "incidencia", id);
  expect((cambio.detalle as { antes: { tipos: string[] } }).antes.tipos).toHaveLength(2);
});

test("una incidencia con duda de gravedad pasa al comité para dirimirla", async () => {
  const [tipo] = await db.select().from(tipoIncidencia).limit(1);
  const id = await crearIncidencia(
    docente,
    datosIncidencia.parse({
      tipoIds: JSON.stringify([tipo.id]),
      gravedad: "leve",
      dudaGravedad: "on",
      relato: "Conducta no tipificada cuya gravedad genera duda",
    }),
  );
  expect(await venIncidencia(id)).toEqual([
    "docente",
    "toe",
    "toe2",
    "director",
    "comiteDocente",
    "comiteAuxiliar",
  ]);
  expect((await verIncidencia(docente, id))?.corrige).toBe(false);
  expect((await verIncidencia(director, id))?.gestiona).toBe(true);
  expect((await listarIncidencias(director, { vista: "atender" })).filas.map((f) => f.id)).toEqual([id]);
  expect((await listarIncidencias(toe, { vista: "atender" })).filas).toEqual([]);
});

test("sugiere clasificación multi-tipo y permite cerrar una leve en un solo paso con medida inmediata", async () => {
  expect(
    sugerirClasificacion([
      { gravedad: "leve", urgente: false, ambito: "proteccion" },
      { gravedad: "grave", urgente: true, ambito: "proteccion" },
    ]),
  ).toEqual({ gravedad: "grave", urgente: true, ambito: "proteccion" });
  expect(
    sugerirClasificacion([
      { gravedad: "leve", urgente: false, ambito: "proteccion" },
      { gravedad: "muy_grave", urgente: false, ambito: "disciplina" },
    ]),
  ).toEqual({ gravedad: "muy_grave", urgente: false, ambito: "disciplina" });

  const tipos = await db.select().from(tipoIncidencia).where(eq(tipoIncidencia.activo, true));
  const leve = tipos.find((t) => t.gravedad === "leve" && t.ambito === "disciplina")!;
  const proteccion = tipos.find((t) => t.ambito === "proteccion")!;
  const alumno = await crearEstudiante("ESTUDIANTE Leve", 1, "B");

  // No permite cerrar al registrar si es grave, tiene duda de gravedad o no indica medida.
  expect(() =>
    datosIncidencia.parse({
      tipoIds: JSON.stringify([leve.id]),
      gravedad: "leve",
      relato: "Sin tarea",
      cerrarInmediatamente: "on",
    }),
  ).toThrow("medida inmediata");
  expect(() =>
    datosIncidencia.parse({
      tipoIds: JSON.stringify([leve.id]),
      gravedad: "grave",
      relato: "Grave",
      subtipoCorrectiva: "amonestacion_verbal",
      cerrarInmediatamente: "on",
    }),
  ).toThrow("Solo una falta leve");

  const anio = Number(hoy().slice(0, 4));
  const id = await crearIncidencia(
    docente,
    datosIncidencia.parse({
      tipoIds: JSON.stringify([leve.id]),
      gravedad: "leve",
      relato: "Usó gorra no permitida en laboratorio",
      fecha: `${anio}-04-10`,
      lugar: "Laboratorio",
      subtipoCorrectiva: "amonestacion_verbal",
      comunicadoFamilia: "on",
      medioComunicacion: "Teléfono",
      cerrarInmediatamente: "on",
      participantes: JSON.stringify([{ personaId: alumno.id, papel: "presunto_responsable" }]),
    }),
  );
  const cerrada = await verIncidencia(docente, id);
  expect(cerrada?.estado).toBe("cerrada");
  expect((await listarIncidencias(docente, { vista: "atender" })).filas).toEqual([]);
  const [act] = await actuacionesDe({ incidenciaId: id });
  expect(act).toMatchObject({
    tipo: "medida_correctiva",
    personaId: alumno.id,
    comunicadoFamilia: true,
    estado: "realizada",
    datos: { subtipo: "amonestacion_verbal" },
  });

  // Filtros de bandeja por bimestre, ámbito y texto en lugar/relato/tipo.
  const idProt = await crearIncidencia(
    docente,
    datosIncidencia.parse({
      tipoIds: JSON.stringify([proteccion.id]),
      gravedad: proteccion.gravedad,
      relato: "Riesgo detectado en patio",
      fecha: `${anio}-09-05`,
    }),
  );
  expect((await listarIncidencias(toe, { anio, bimestre: 1 })).filas.map((f) => f.id)).toEqual([id]);
  expect((await listarIncidencias(toe, { anio, bimestre: 3 })).filas.map((f) => f.id)).toEqual([idProt]);
  expect((await listarIncidencias(toe, { ambito: "proteccion" })).filas.map((f) => f.id)).toEqual([
    idProt,
  ]);
  expect((await listarIncidencias(toe, { texto: "gorra laboratorio" })).filas.map((f) => f.id)).toEqual([
    id,
  ]);
});

test("filtra actuaciones por rol, verifica debido proceso en sanciones, dirime gravedad y reconsidera expulsión", async () => {
  const [alumno, victima] = [await crearEstudiante("ALUMNO Uno"), await crearEstudiante("ALUMNO Dos")];
  const participantes = [
    { personaId: alumno.id, papel: "presunto_responsable" },
    { personaId: victima.id, papel: "afectado" },
  ];

  // 1. Filtrado anti-burocracia (RN-19).
  const leveId = await incidencia(docente, "leve", participantes);
  const leve = (await verIncidencia(docente, leveId))!;
  expect(
    tiposActuacionPara(docente, { ...leve.caso, creadoPor: leve.creadoPor, estado: leve.estado }),
  ).toEqual([
    "intervencion_inmediata",
    "comunicacion_familia",
    "descargo",
    "reunion_compromiso",
    "medida_correctiva",
  ]);
  const graveId = await incidencia(docente, "grave", participantes);
  const graveDoc = (await verIncidencia(docente, graveId))!;
  expect(
    tiposActuacionPara(docente, { ...graveDoc.caso, creadoPor: graveDoc.creadoPor, estado: graveDoc.estado }),
  ).toEqual(["intervencion_inmediata", "medida_proteccion"]);
  const graveToe = (await verIncidencia(toe, graveId))!;
  expect(tiposActuacionPara(toe, graveToe.caso)).not.toContain("medida_sancionadora");
  expect(tiposActuacionPara(director, graveToe.caso)).toContain("medida_sancionadora");

  // 2. Dirimencia de gravedad por el Comité (7.2.a).
  const [tipo] = await db.select().from(tipoIncidencia).limit(1);
  const dudaId = await crearIncidencia(
    docente,
    datosIncidencia.parse({
      tipoIds: JSON.stringify([tipo.id]),
      gravedad: "leve",
      dudaGravedad: "on",
      relato: "Conducta ambigua",
      participantes: JSON.stringify(participantes),
    }),
  );
  const ateDuda = await abrirAtencion(toe, [dudaId], "leve");
  expect((await verAtencion(director, ateDuda))?.aCargo).toBe("comite");
  await expect(cambiarACargo(director, ateDuda, "grave", "Pasar a TOE")).rejects.toThrow(
    "pronunciamiento del Comité",
  );
  await crearActuacion(
    director,
    { atencionId: ateDuda },
    datosActuacion.parse({
      tipo: "pronunciamiento_comite",
      clase: "dirimencia_gravedad",
      gravedadDirimida: "grave",
      integrantes: "Director, docente y auxiliar del Comité",
      fecha: hoy(),
      descripcion: "Se dirime como falta grave",
    }),
  );
  expect(await verIncidencia(toe, dudaId)).toMatchObject({ gravedad: "grave", dudaGravedad: false });
  expect(await verAtencion(toe, ateDuda)).toMatchObject({ gravedad: "grave", aCargo: "toe" });

  // 3. Debido proceso en medidas sancionadoras (8.2, 7.4, 8.3.2) y reconsideración (9.2).
  const muyGraveId = await incidencia(docente, "muy_grave", participantes);
  const ate = await abrirAtencion(toe, [muyGraveId], "muy_grave");
  const destino = { atencionId: ate };

  const sancionSuspension = (extra: Record<string, unknown> = {}) =>
    datosActuacion.parse({
      tipo: "medida_sancionadora",
      personaId: alumno.id,
      subtipo: "suspension_temporal",
      diasHabiles: 3,
      fechaInicio: "2026-03-06", // viernes -> vence martes 2026-03-10
      fecha: "2026-03-06",
      criterios74: JSON.stringify(["historial", "grado_dano"]),
      descripcion: "Suspensión por 3 días hábiles",
      ...extra,
    });

  // Ni siquiera en una atención grave a cargo de TOE puede TOE dictar una medida sancionadora.
  await expect(
    crearActuacion(toe, { atencionId: ateDuda }, sancionSuspension({ sinDescargoMotivo: "x" })),
  ).rejects.toThrow("Solo dirección");
  await expect(crearActuacion(toe, destino, sancionSuspension({ sinDescargoMotivo: "x" }))).rejects.toThrow(
    "No puedes agregar actuaciones",
  );
  await expect(
    crearActuacion(director, destino, sancionSuspension({ personaId: victima.id, sinDescargoMotivo: "x" })),
  ).rejects.toThrow("afectado o testigo");
  // Sin descargo ni motivo en línea, advierte.
  await expect(crearActuacion(director, destino, sancionSuspension())).rejects.toThrow("descargo");

  // Registrando el descargo antes, la sanción procede y calcula fechaFin en días hábiles.
  await crearActuacion(
    director,
    destino,
    datosActuacion.parse({
      tipo: "descargo",
      personaId: alumno.id,
      declarante: "ambos",
      acompanadoPor: "Madre del estudiante",
      firmoActa: "on",
      fecha: "2026-03-05",
      descripcion: "Reconoció los hechos acompañado por su madre",
    }),
  );
  await crearActuacion(director, destino, sancionSuspension());
  const suspension = (await actuacionesDe(destino)).find((a) => a.tipo === "medida_sancionadora");
  expect(suspension?.datos).toMatchObject({
    subtipo: "suspension_temporal",
    diasHabiles: 3,
    fechaInicio: "2026-03-06",
    fechaFin: "2026-03-10",
    criterios74: ["historial", "grado_dano"],
  });

  // Antes de una expulsión no cabe reconsideración.
  await expect(
    crearActuacion(
      director,
      destino,
      datosActuacion.parse({
        tipo: "reconsideracion",
        etapa: "presentacion",
        solicitante: "Madre",
        fecha: "2026-03-09",
        descripcion: "Pide reconsiderar",
      }),
    ),
  ).rejects.toThrow("separación definitiva");

  // Con separación definitiva y atención cerrada, la reconsideración la reabre y calcula los 5 días hábiles.
  await crearActuacion(
    director,
    destino,
    datosActuacion.parse({
      tipo: "medida_sancionadora",
      personaId: alumno.id,
      subtipo: "separacion_definitiva",
      comunicadoUgel: "on",
      fecha: "2026-03-06",
      descripcion: "Separación definitiva comunicada a familia y UGEL",
    }),
  );
  await cerrarAtencion(director, ate, {
    motivo: "Separación definitiva emitida",
    resultado: "Se comunicó traslado con UGEL",
    descartarPendientes: true,
  });
  expect((await verAtencion(director, ate))?.estado).toBe("cerrada");

  await crearActuacion(
    director,
    destino,
    datosActuacion.parse({
      tipo: "reconsideracion",
      etapa: "presentacion",
      solicitante: "Madre de familia",
      fecha: "2026-03-10", // 2 días hábiles después del viernes 06 -> en plazo; vence 2026-03-17
      descripcion: "Presenta solicitud de reconsideración con compromiso familiar",
    }),
  );
  expect((await verAtencion(director, ate))?.estado).toBe("abierta");
  const solicitud = (await actuacionesDe(destino)).find((a) => a.tipo === "reconsideracion");
  expect(solicitud?.datos).toEqual({
    etapa: "presentacion",
    solicitante: "Madre de familia",
    venceResolucion: "2026-03-17",
  });

  await crearActuacion(
    director,
    destino,
    datosActuacion.parse({
      tipo: "reconsideracion",
      etapa: "resolucion",
      fallo: "fundada",
      medidaResultante: "Matrícula condicional",
      fecha: "2026-03-13",
      descripcion: "El Comité y Dirección declaran fundada la reconsideración",
      cerrar: "on",
    }),
  );
  expect(await verAtencion(director, ate)).toMatchObject({
    estado: "cerrada",
    motivoCierre: "Reconsideración declarada fundada",
  });

  // Un caso de protección no admite medida correctiva disciplinaria ni tipos inactivos/inexistentes.
  const [proteccion] = await db
    .select()
    .from(tipoIncidencia)
    .where(eq(tipoIncidencia.ambito, "proteccion"));
  await expect(
    crearIncidencia(
      docente,
      datosIncidencia.parse({
        tipoIds: JSON.stringify([proteccion.id]),
        gravedad: "leve",
        relato: "Caso de bienestar",
        subtipoCorrectiva: "amonestacion_verbal",
      }),
    ),
  ).rejects.toThrow("protección");
  await expect(
    crearIncidencia(
      docente,
      datosIncidencia.parse({
        tipoIds: JSON.stringify([999_999]),
        gravedad: "leve",
        relato: "Tipo inexistente",
      }),
    ),
  ).rejects.toThrow("disponible");

  // Un descargo todavía en estado "pendiente" no basta como descargo recibido para sancionar.
  const otroAlumno = await crearEstudiante("ALUMNO Tres");
  const incPend = await incidencia(docente, "grave", [
    { personaId: otroAlumno.id, papel: "presunto_responsable" },
  ]);
  const atePend = await abrirAtencion(toe, [incPend], "grave");
  await crearActuacion(
    toe,
    { atencionId: atePend },
    datosActuacion.parse({
      tipo: "descargo",
      personaId: otroAlumno.id,
      estado: "pendiente",
      fecha: hoy(),
      descripcion: "Citación a descargo pendiente",
    }),
  );
  await expect(
    crearActuacion(
      director,
      { atencionId: atePend },
      datosActuacion.parse({
        tipo: "medida_sancionadora",
        personaId: otroAlumno.id,
        subtipo: "suspension_temporal",
        diasHabiles: "1",
        fecha: hoy(),
        descripcion: "Intento de sanción con descargo aún pendiente",
      }),
    ),
  ).rejects.toThrow("descargo");
});
