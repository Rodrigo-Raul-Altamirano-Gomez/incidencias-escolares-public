import type { Metadata } from "next";
import { exigir } from "@/sesion";
import { hoy } from "@/textos";
import { Importador } from "./importador";

export const metadata: Metadata = { title: "Importar Excel" };

export default async function Importar() {
  await exigir("administrar");
  return (
    <>
      <h1>Importar Excel</h1>
      <Importador anioActual={Number(hoy().slice(0, 4))} />
    </>
  );
}
