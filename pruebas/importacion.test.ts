import { eq } from "drizzle-orm";
import { beforeEach, expect, test } from "vitest";
import { db } from "@/db";
import { bitacora, matricula, persona, sesion, usuario } from "@/db/esquema";
import { importar, revisar, type Opciones } from "@/modulos/importacion/aplicar";
import {
  detectarBloques,
  funcionDeCargo,
  leerAula,
  leerFilas,
  type Celda,
} from "@/modulos/importacion/lectura";
import { crearUsuario, vaciar } from "./datos";

beforeEach(vaciar);

// Hojas inventadas con la misma forma que las del colegio.
const MATRICULA: Celda[][] = [
  ["ACTUALIZACIÓN DE DATOS 2027", null, null, null, null, null, null, null, null, null],
  ["N°", null, "DATOS DEL ESTUDIANTE", null, null, null, "DATOS DEL APODERADO", null, null, null],
  [null, "Grado/Sección", "Apellidos y Nombres", "DNI", "NRO DE CELULAR", "Enfermedad (Doc.)", null, null, null, null],
  [null, null, null, null, null, null, "Apellidos y Nombres", "DNI", "# de Celular", "OCUPACION"],
  [null, null, "1ra. ETAPA MATRICULA", null, null, null, null, null, null, null],
  [1, '1° "A"', "PRUEBA UNO Ana", 70000001, null, "asma", "PRUEBA Madre", 40000001, 900000001, "docente"],
  [2, "1B", "PRUEBA  DOS  Luis", "70000002", 900000022, "no", "PRUEBA Padre", 40000002, 900000002, "chofer"],
  [null, null, null, null, null, null, null, null, null, null],
  [3, null, "PRUEBA TRES Eva", 1234567, null, "no", "PRUEBA Tía", 40000003, 900000003, "otro"],
  [4, "1A", "PRUEBA CUATRO Leo", "7000000X", null, "no", null, null, null, null],
  [5, "1A", "PRUEBA CINCO Sol", 70000001, null, "no", null, null, null, null],
];
const PERSONAL: Celda[][] = [
  [null, null, null, null, null, null],
  ["DIRECTORIO - TURNO MAÑANA", null, null, null, null, null],
  [null, null, null, null, null, null],
  ["Nº", "Apellidos y Nombres", "Celular", "DNI", "CARGO", "CORREO ELECTRONICO"],
  [null, null, null, null, null, null],
  [1, "JEFA Prueba", 900000001, 30000001, "Directora General", "Jefa@gmail.com"],
  [2, "PROFE Prueba", 900000002, "30000002", "Docente", null],
  [3, "LIMPIEZA Prueba", 900000003, 30000003, "Personal de servicio", null],
  ["DIRECTORIO - TURNO TARDE", null, null, null, null, null],
  ["N°", "Apellidos y Nombres", "Celular", "DNI", "CARGO", "CORREO ELECTRONICO"],
  [1, "TARDE Prueba", 900000004, 30000004, "Docente", "tarde@gmail.com"],
];

const matriculaLeida = (hoja = MATRICULA) => {
  const [b] = detectarBloques(hoja, "matricula");
  return leerFilas(hoja, b, b.propuesta);
};
const personalLeido = (hoja = PERSONAL) => {
  const [b] = detectarBloques(hoja, "personal");
  return leerFilas(hoja, b, b.propuesta);
};
const opMatricula: Opciones = { clase: "matricula", anio: 2027, funciones: {} };
const opPersonal: Opciones = {
  clase: "personal",
  anio: 2027,
  funciones: { "directora general": "director", docente: "docente" },
};

test("reconoce los encabezados en dos filas y separa estudiante de apoderado", () => {
  const [b, ...otros] = detectarBloques(MATRICULA, "matricula");
  expect(otros).toEqual([]);
  expect(b.propuesta).toEqual({
    nombre: 2,
    dni: 3,
    gradoSeccion: 1,
    telefono: 4,
    apoderadoNombre: 6,
    apoderadoTelefono: 8,
  });
});

test("lee las filas, ignora títulos intermedios y no toma datos de salud", () => {
  const filas = matriculaLeida();
  expect(filas.map((f) => f.nombre)).toEqual([
    "PRUEBA UNO Ana",
    "PRUEBA DOS Luis",
    "PRUEBA TRES Eva",
    "PRUEBA CUATRO Leo",
    "PRUEBA CINCO Sol",
  ]);
  expect(filas[0]).toMatchObject({ fila: 6, dni: "70000001", grado: 1, seccion: "A" });
  expect(filas[2].dni).toBe("01234567");
  expect(filas[3].problema).toContain("DNI no válido");
  expect(filas[4].problema).toContain("fila 6");
  expect(JSON.stringify(filas)).not.toMatch(/asma|chofer|4000000/);
});

test("separa los bloques de personal por turno", () => {
  const bloques = detectarBloques(PERSONAL, "personal");
  expect(bloques.map((b) => b.titulo)).toEqual([
    "DIRECTORIO - TURNO MAÑANA",
    "DIRECTORIO - TURNO TARDE",
  ]);
  expect(personalLeido().map((f) => f.nombre)).toEqual([
    "JEFA Prueba",
    "PROFE Prueba",
    "LIMPIEZA Prueba",
  ]);
});

test.each([
  ['1° "A"', 1, "A"],
  ["3B", 3, "B"],
  ["2do - c", 2, "C"],
  ["5 º D", 5, "D"],
  ["6A", undefined, undefined],
  ["primero", undefined, undefined],
])("entiende el aula %s", (texto, grado, seccion) => {
  expect(leerAula(texto)).toEqual(grado ? { grado, seccion } : {});
});

test.each([
  ["Directora General", "director"],
  ["Sub Directora", "directivo"],
  ["Sub Dir.", "directivo"],
  ["Apoyo de TOE", "toe"],
  ["Auxiliar de Educacion", "auxiliar"],
  ["Auxiliar de Laboratorio", undefined],
  ["Auxiliar de Biblioteca", undefined],
  ["Docente de CYT", "docente"],
  ["Coordinado Pedagogico", "docente"],
  ["P.Administrativo", undefined],
])("el cargo %s corresponde a %s", (cargo, funcion) => {
  expect(funcionDeCargo(cargo)).toBe(funcion);
});

test("importa la matrícula y repetirla no cambia nada", async () => {
  const admin = await crearUsuario({ esAdmin: true });
  const leidas = matriculaLeida();
  expect(await importar(admin, leidas, opMatricula, [])).toEqual({
    nuevas: 2,
    cambiadas: 0,
    conProblema: 3,
    retiradas: 0,
  });
  const [p] = await db.select().from(persona).where(eq(persona.dni, "70000001"));
  expect(p).toMatchObject({ tipo: "estudiante", apoderadoNombre: "PRUEBA Madre" });

  const otra = await revisar(leidas, opMatricula);
  expect(otra.filas.filter((f) => f.estado === "igual")).toHaveLength(2);
  expect(await importar(admin, leidas, opMatricula, [])).toMatchObject({ nuevas: 0, cambiadas: 0 });
});

test("asigna una sección a las filas que no la traen", async () => {
  const { filas } = await revisar(matriculaLeida(), {
    ...opMatricula,
    aulaPorDefecto: { grado: 2, seccion: "C" },
  });
  expect(filas.find((f) => f.nombre.includes("TRES"))).toMatchObject({
    estado: "nueva",
    grado: 2,
    seccion: "C",
  });
});

test("cambiar de sección conserva la anterior y pasar de año conserva la persona", async () => {
  const admin = await crearUsuario({ esAdmin: true });
  await importar(admin, matriculaLeida(), opMatricula, []);
  const cambiada = MATRICULA.map((f) => (f[3] === 70000001 && f[0] === 1 ? ["1", "1C", ...f.slice(2)] : f));
  await importar(admin, matriculaLeida(cambiada), opMatricula, []);
  await importar(admin, matriculaLeida(), { ...opMatricula, anio: 2028 }, []);

  const [p, ...mas] = await db.select().from(persona).where(eq(persona.dni, "70000001"));
  expect(mas).toEqual([]);
  const m = await db.select().from(matricula).where(eq(matricula.personaId, p.id));
  expect(m.map((x) => [x.anio, x.seccion, x.activa])).toEqual([
    [2027, "A", false],
    [2027, "C", true],
    [2028, "A", true],
  ]);
});

test("lista a quien ya no aparece y solo lo retira si se elige", async () => {
  const admin = await crearUsuario({ esAdmin: true });
  await importar(admin, matriculaLeida(), opMatricula, []);
  const sinAna = MATRICULA.filter((f) => f[0] !== 1);
  // Queda alguien de 1.° A en el archivo, así que esa sección se compara.
  sinAna.push([9, "1A", "PRUEBA NUEVE Iris", 70000009, null, "no", null, null, null, null]);
  const leidas = matriculaLeida(sinAna);
  const filas = leidas.filter((f) => f.dni !== "70000001");

  const { ausentes } = await revisar(filas, opMatricula);
  expect(ausentes.map((a) => a.nombre)).toEqual(["PRUEBA UNO Ana"]);
  expect(await importar(admin, filas, opMatricula, [])).toMatchObject({ retiradas: 0 });
  expect(await importar(admin, filas, opMatricula, [ausentes[0].id])).toMatchObject({
    retiradas: 1,
  });
  const activas = await db.select().from(matricula).where(eq(matricula.activa, true));
  expect(activas.map((m) => m.personaId)).not.toContain(ausentes[0].id);
});

test("da acceso según el cargo y avisa a quién le falta el correo", async () => {
  const admin = await crearUsuario({ esAdmin: true });
  const { filas } = await revisar(personalLeido(), opPersonal);
  expect(filas.map((f) => f.aviso)).toEqual([undefined, "Sin correo: no podrá ingresar", undefined]);

  await importar(admin, personalLeido(), opPersonal, []);
  const [jefa] = await db.select().from(usuario).where(eq(usuario.correo, "jefa@gmail.com"));
  expect(jefa).toMatchObject({ funcion: "director", esAdmin: false, activo: true });
  expect(await db.select().from(usuario)).toHaveLength(2);
});

test("volver a importar no deshace la función puesta a mano, salvo que cambie el cargo", async () => {
  const admin = await crearUsuario({ esAdmin: true });
  await importar(admin, personalLeido(), opPersonal, []);
  await db.update(usuario).set({ funcion: "toe" }).where(eq(usuario.correo, "jefa@gmail.com"));
  const con = (cambios: Partial<Record<number, Celda>>) =>
    personalLeido(
      PERSONAL.map((f) => (f[1] === "JEFA Prueba" ? f.map((c, i) => cambios[i] ?? c) : f)),
    );
  const funcion = async () =>
    (await db.select().from(usuario).where(eq(usuario.correo, "jefa@gmail.com")))[0].funcion;

  await importar(admin, con({ 2: 911111111 }), opPersonal, []);
  expect(await funcion()).toBe("toe");
  await importar(admin, con({ 4: "Docente" }), opPersonal, []);
  expect(await funcion()).toBe("docente");
});

test("retirar a un trabajador le quita el acceso y cierra sus sesiones", async () => {
  const admin = await crearUsuario({ esAdmin: true });
  await importar(admin, personalLeido(), opPersonal, []);
  const [jefa] = await db.select().from(usuario).where(eq(usuario.correo, "jefa@gmail.com"));
  await db
    .insert(sesion)
    .values({ id: "s", userId: jefa.id, token: "t", expiresAt: new Date(Date.now() + 9e6) });
  const sinJefa = personalLeido().filter((f) => f.nombre !== "JEFA Prueba");

  await expect(importar(admin, sinJefa, opPersonal, [admin.personaId])).rejects.toThrow("a ti");
  await importar(admin, sinJefa, opPersonal, [jefa.personaId]);
  expect((await db.select().from(usuario).where(eq(usuario.id, jefa.id)))[0].activo).toBe(false);
  expect(await db.select().from(sesion)).toHaveLength(0);
});

test("quien regresa recupera el acceso según su cargo, sin el comité ni la administración", async () => {
  const admin = await crearUsuario({ esAdmin: true });
  await importar(admin, personalLeido(), opPersonal, []);
  const jefa = async () =>
    (await db.select().from(usuario).where(eq(usuario.correo, "jefa@gmail.com")))[0];
  await db.update(usuario).set({ esComite: true, esAdmin: true }).where(eq(usuario.id, (await jefa()).id));
  const sinJefa = personalLeido().filter((f) => f.nombre !== "JEFA Prueba");
  await importar(admin, sinJefa, opPersonal, [(await jefa()).personaId]);
  expect((await jefa()).activo).toBe(false);

  const { filas } = await revisar(personalLeido(), opPersonal);
  expect(filas.find((f) => f.nombre === "JEFA Prueba")?.cambios).toEqual([
    "vuelve a estar activo",
    "recupera el acceso como Director",
  ]);
  await importar(admin, personalLeido(), opPersonal, []);
  expect(await jefa()).toMatchObject({
    activo: true,
    funcion: "director",
    esComite: false,
    esAdmin: false,
  });

  // A quien el administrador le quitó el acceso a mano, la importación no se lo devuelve.
  await db.update(usuario).set({ activo: false }).where(eq(usuario.id, (await jefa()).id));
  await importar(admin, personalLeido(), opPersonal, []);
  expect((await jefa()).activo).toBe(false);
});

test("si quien regresa tiene un cargo sin acceso, se avisa", async () => {
  const admin = await crearUsuario({ esAdmin: true });
  await importar(admin, personalLeido(), opPersonal, []);
  const [jefa] = await db.select().from(usuario).where(eq(usuario.correo, "jefa@gmail.com"));
  const sinJefa = personalLeido().filter((f) => f.nombre !== "JEFA Prueba");
  await importar(admin, sinJefa, opPersonal, [jefa.personaId]);

  const otroCargo = personalLeido().map((f) =>
    f.nombre === "JEFA Prueba" ? { ...f, cargo: "Auxiliar de Biblioteca" } : f,
  );
  const { filas } = await revisar(otroCargo, opPersonal);
  expect(filas.find((f) => f.nombre === "JEFA Prueba")?.aviso).toContain("no da acceso");
  await importar(admin, otroCargo, opPersonal, []);
  expect((await db.select().from(usuario).where(eq(usuario.id, jefa.id)))[0].activo).toBe(false);
});

test("la importación queda en la bitácora con lo que había antes", async () => {
  const admin = await crearUsuario({ esAdmin: true });
  await importar(admin, personalLeido(), opPersonal, []);
  const cambiado = PERSONAL.map((f) => (f[1] === "PROFE Prueba" ? [2, f[1], 922222222, ...f.slice(3)] : f));
  await importar(admin, personalLeido(cambiado), opPersonal, []);
  const registros = await db.select().from(bitacora).where(eq(bitacora.accion, "importar"));
  expect(registros[1].detalle).toMatchObject({ antes: [{ telefono: "900000002" }] });
});
