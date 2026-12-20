import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { enviar } from "@/correo";
import { avisarComite, avisarIncidencia } from "@/modulos/avisos";
import { crearUsuario, incidencia, vaciar } from "./datos";

// Un relé de mentira en este equipo, en lugar del Apps Script del colegio.
let respuesta = "ok";
let recibido: { clave: string; para: string[]; asunto: string; cuerpo: string } | undefined;
const rele = createServer((pedido, contestar) => {
  let cuerpo = "";
  pedido.on("data", (parte) => (cuerpo += parte));
  pedido.on("end", () => {
    recibido = JSON.parse(cuerpo);
    contestar.end(respuesta);
  });
});

beforeAll(async () => {
  await new Promise<void>((listo) => rele.listen(0, "127.0.0.1", listo));
  process.env.CORREO_RELE = `http://127.0.0.1:${(rele.address() as AddressInfo).port}/`;
  process.env.CORREO_CLAVE = "clave-de-prueba";
});
afterAll(() => {
  rele.close();
  delete process.env.CORREO_RELE;
  delete process.env.CORREO_CLAVE;
});
beforeEach(() => {
  respuesta = "ok";
  recibido = undefined;
});

test("el relé recibe el aviso con su clave y confirma el envío", async () => {
  expect(await enviar(["toe@prueba.local"], "INC-1 · Grave", "Ingresa para verlo")).toBe(true);
  expect(recibido).toEqual({
    clave: "clave-de-prueba",
    para: ["toe@prueba.local"],
    asunto: "INC-1 · Grave",
    cuerpo: "Ingresa para verlo",
  });
});

test("si el relé no confirma, o no hay a quién avisar, el aviso queda sin enviar", async () => {
  respuesta = "no";
  expect(await enviar(["toe@prueba.local"], "INC-1 · Grave", "Ingresa")).toBe(false);
  respuesta = "ok";
  expect(await enviar([], "INC-1 · Grave", "Ingresa")).toBe(false);
});

test("una falta grave avisa a TOE y al director, y una dirimencia o derivación al Comité de Gestión del Bienestar", async () => {
  await vaciar();
  const docente = await crearUsuario();
  const toe = await crearUsuario({ funcion: "toe" });
  const director = await crearUsuario({ funcion: "director" });
  const comite = await crearUsuario({ esComite: true });
  const id = await incidencia(docente, "grave");

  expect(recibido?.para).toEqual([toe.correo, director.correo]);
  expect(recibido?.asunto).toBe(`INC-${id} · Grave`);

  expect(await avisarIncidencia({ id, gravedad: "leve", urgente: false, dudaGravedad: true })).toBe(
    true,
  );
  expect(recibido?.para).toEqual([director.correo, comite.correo]);
  expect(recibido?.asunto).toBe(`INC-${id} · Leve · Dirimir gravedad`);

  expect(await avisarComite(7, [id])).toBe(true);
  expect(recibido?.para).toEqual([director.correo, comite.correo]);
  expect(recibido?.asunto).toBe("ATE-7 · Caso para el Comité de Gestión del Bienestar");
});
