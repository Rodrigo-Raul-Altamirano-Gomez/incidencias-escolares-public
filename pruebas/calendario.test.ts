import { eq } from "drizzle-orm";
import { beforeEach, expect, test } from "vitest";
import { db } from "@/db";
import { bitacora } from "@/db/esquema";
import {
  bimestreDeFecha,
  bimestresPorDefecto,
  bimestreVigente,
  datosBimestres,
  guardarBimestres,
  listarBimestres,
} from "@/modulos/calendario";
import { anotar } from "@/modulos/personas";
import {
  DIAS_DIRIMENCIA_COMITE,
  DIAS_RESOLVER_RECONSIDERACION,
  diasHabilesEntre,
  esDiaHabil,
  estadoPlazo,
  finDeSuspension,
  plazo24Horas,
  sumarDiasHabiles,
} from "@/plazos";
import { hoy } from "@/textos";
import { crearEstudiante, crearUsuario, vaciar } from "./datos";

beforeEach(vaciar);

test("cómputo de días hábiles, suspensiones y plazos de 24 horas del DS 021-2026", () => {
  // 2026-03-06 es viernes; 07 sábado; 08 domingo; 09 lunes.
  expect(esDiaHabil("2026-03-06")).toBe(true);
  expect(esDiaHabil("2026-03-07")).toBe(false);
  expect(esDiaHabil("2026-03-08")).toBe(false);
  expect(esDiaHabil("2026-03-09")).toBe(true);

  // Dirimencia (3 días hábiles) pedida un viernes vence el miércoles siguiente.
  expect(sumarDiasHabiles("2026-03-06", DIAS_DIRIMENCIA_COMITE)).toBe("2026-03-11");
  // Reconsideración (5 días hábiles) presentada un viernes vence el viernes siguiente.
  expect(sumarDiasHabiles("2026-03-06", DIAS_RESOLVER_RECONSIDERACION)).toBe("2026-03-13");

  // Suspensión temporal (1 a 3 días hábiles): el día de inicio ya cuenta como primer día.
  expect(finDeSuspension("2026-03-09", 1)).toBe("2026-03-09");
  expect(finDeSuspension("2026-03-06", 3)).toBe("2026-03-10");
  expect(finDeSuspension("2026-03-07", 2)).toBe("2026-03-10");

  expect(diasHabilesEntre("2026-03-06", "2026-03-11")).toBe(3);
  expect(diasHabilesEntre("2026-03-11", "2026-03-06")).toBe(-3);

  expect(estadoPlazo("2026-03-06", 3, "2026-03-09")).toEqual({
    vence: "2026-03-11",
    restantes: 2,
    vencido: false,
  });
  expect(estadoPlazo("2026-03-06", 3, "2026-03-11")).toEqual({
    vence: "2026-03-11",
    restantes: 0,
    vencido: false,
  });
  expect(estadoPlazo("2026-03-06", 3, "2026-03-12")).toEqual({
    vence: "2026-03-11",
    restantes: -1,
    vencido: true,
  });

  const inicio = new Date("2026-05-04T13:00:00Z");
  expect(plazo24Horas(inicio, new Date("2026-05-04T23:00:00Z"))).toEqual({
    horasTranscurridas: 10,
    horasRestantes: 14,
    vencido: false,
  });
  expect(plazo24Horas(inicio, new Date("2026-05-05T14:01:00Z"))).toEqual({
    horasTranscurridas: 25,
    horasRestantes: 0,
    vencido: true,
  });
});

test("calendario de bimestres: valores por defecto, validaciones, permisos y bitácora", async () => {
  const admin = await crearUsuario({ funcion: "directivo", esAdmin: true });
  const toe = await crearUsuario({ funcion: "toe" });

  const inicial = await listarBimestres(2027);
  expect(inicial.configurados).toBe(false);
  expect(inicial.bimestres).toEqual(bimestresPorDefecto(2027));
  expect(bimestreDeFecha(inicial.bimestres, "2027-04-10")?.numero).toBe(1);
  expect(bimestreDeFecha(inicial.bimestres, "2027-07-30")).toBeUndefined();
  expect(bimestreVigente(inicial.bimestres, "2027-07-30").numero).toBe(2);
  expect(bimestreVigente(inicial.bimestres, "2027-01-15").numero).toBe(1);

  const formulario = {
    anio: "2027",
    inicio1: "2027-03-08",
    fin1: "2027-05-14",
    inicio2: "2027-05-17",
    fin2: "2027-07-23",
    inicio3: "2027-08-09",
    fin3: "2027-10-15",
    inicio4: "2027-10-18",
    fin4: "2027-12-20",
  };
  expect(() => datosBimestres.parse({ ...formulario, fin1: "2027-02-01" })).toThrow("posterior");
  expect(() => datosBimestres.parse({ ...formulario, inicio2: "2027-05-14" })).toThrow("cruzarse");
  expect(() => datosBimestres.parse({ ...formulario, fin4: "2028-01-05" })).toThrow("2027");

  const validos = datosBimestres.parse(formulario);
  await expect(guardarBimestres(toe, validos)).rejects.toThrow("administrador");
  await guardarBimestres(admin, validos);

  const guardados = await listarBimestres(2027);
  expect(guardados.configurados).toBe(true);
  expect(guardados.bimestres[0].inicio).toBe("2027-03-08");

  await guardarBimestres(admin, datosBimestres.parse({ ...formulario, fin4: "2027-12-22" }));
  const registros = await db.select().from(bitacora).where(eq(bitacora.tabla, "bimestre"));
  expect(registros.map((r) => r.accion)).toEqual(["crear", "modificar"]);
});

test("admite registrar anotaciones de apoyo o autorización acreditada (num. 6.9)", async () => {
  const toe = await crearUsuario({ funcion: "toe" });
  const estudiante = await crearEstudiante();
  await anotar(toe, estudiante.id, {
    clase: "apoyo_acreditado",
    texto: "Autorización acreditada por dirección para uso de dispositivo por motivo de salud",
    fecha: hoy(),
  });
});
