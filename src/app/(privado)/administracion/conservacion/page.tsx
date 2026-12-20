import type { Metadata } from "next";
import { anonimizarPersonas } from "@/app/(privado)/acciones";
import { Vacio } from "@/componentes/campos";
import { Formulario } from "@/componentes/formulario";
import { CamposAnonimizar } from "@/componentes/persona-campos";
import { ANIOS_CONSERVACION, plazoCumplido } from "@/modulos/anonimizacion";
import { exigir } from "@/sesion";

export const metadata: Metadata = { title: "Conservación de datos" };

export default async function Conservacion({
  searchParams,
}: PageProps<"/administracion/conservacion">) {
  await exigir("administrar");
  const { resultado } = await searchParams;
  const personas = await plazoCumplido();

  return (
    <>
      <h1>Conservación de datos</h1>
      <p>
        Los datos de un estudiante se conservan {ANIOS_CONSERVACION} años después de su último año en
        el colegio. Aquí aparecen quienes ya cumplieron ese plazo.
      </p>
      {typeof resultado === "string" && (
        <p role="status" className="rounded-lg bg-green-50 p-3 text-green-900">
          {resultado.slice(0, 2000)}
        </p>
      )}
      {personas.length === 0 ? (
        <Vacio>Nadie ha cumplido el plazo todavía.</Vacio>
      ) : (
        <div className="tarjeta">
          <Formulario
            accion={anonimizarPersonas}
            boton="Anonimizar a los marcados"
            confirmar="¿Borrar para siempre los datos de las personas marcadas? No se puede deshacer."
          >
            <input type="hidden" name="lista" value="1" />
            <fieldset>
              <legend className="mb-1 font-medium">Plazo cumplido ({personas.length})</legend>
              <p className="apagado">Desmarca a quien todavía deba conservarse.</p>
              <ul className="max-h-96 overflow-y-auto">
                {personas.map((p) => (
                  <li key={p.id}>
                    <label className="flex min-h-11 items-center gap-3">
                      <input
                        type="checkbox"
                        name="personas"
                        value={p.id}
                        defaultChecked
                        className="size-5"
                      />
                      <span>
                        {p.nombre} <span className="apagado">Último año: {p.ultimo}</span>
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            </fieldset>
            <CamposAnonimizar />
          </Formulario>
        </div>
      )}
    </>
  );
}
