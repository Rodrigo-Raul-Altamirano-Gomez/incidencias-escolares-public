import type { Metadata } from "next";
import { guardarDatosPersona } from "@/app/(privado)/acciones";
import { Formulario } from "@/componentes/formulario";
import { CamposPersona } from "@/componentes/persona-campos";
import { exigir } from "@/sesion";

export const metadata: Metadata = { title: "Registrar persona" };

export default async function NuevaPersona() {
  await exigir("administrar");
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <h1>Registrar persona</h1>
      <div className="tarjeta">
        <Formulario accion={guardarDatosPersona.bind(null, undefined)}>
          <CamposPersona />
        </Formulario>
      </div>
    </div>
  );
}
