import type { Metadata } from "next";
import { crearAtencion } from "@/app/(privado)/acciones";
import { Campo, Gravedad, Opciones } from "@/componentes/campos";
import { Formulario } from "@/componentes/formulario";
import { relacionadas, verIncidencia } from "@/modulos/incidencias";
import { abreAtencion } from "@/permisos";
import { idDeRuta, negar, usuarioActual } from "@/sesion";
import { codigoIncidencia, fechaCorta, GRAVEDADES } from "@/textos";

export const metadata: Metadata = { title: "Abrir atención" };

export default async function NuevaAtencion({ searchParams }: PageProps<"/atenciones/nueva">) {
  const u = await usuarioActual();
  const { incidencia, repite } = await searchParams;
  const id = idDeRuta(String(incidencia));
  const i = await verIncidencia(u, id);
  if (!i || i.atencionId || i.estado === "anulada" || !abreAtencion(u, i.caso))
    return negar(u, { tabla: "incidencia", registroId: id });
  const otras = await relacionadas(u, id);

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <h1>Abrir atención</h1>
      <div className="tarjeta">
        <Formulario accion={crearAtencion} boton="Abrir atención">
          <input type="hidden" name="incidencias" value={id} />
          <p>
            Para <strong className="font-medium">{codigoIncidencia(id)}</strong>, {i.tipos.join(" · ")}.
          </p>
          {otras.length > 0 && (
            <fieldset>
              <legend className="mb-1 font-medium">Otras incidencias con las mismas personas</legend>
              <p className="apagado mb-2">Marca las que correspondan al mismo caso.</p>
              <ul className="lista">
                {otras.map((o) => (
                  <li key={o.id}>
                    <label className="flex min-h-11 items-center gap-3 p-3">
                      <input
                        type="checkbox"
                        name="incidencias"
                        value={o.id}
                        // Desde una alerta, las del mismo tipo ya vienen marcadas.
                        defaultChecked={repite === "1" && o.tipoIds.some((t) => i.tipoIds.includes(t))}
                        className="size-5"
                      />
                      <span className="flex-1">
                        {o.tipos.join(" · ")}{" "}
                        <span className="apagado">
                          {codigoIncidencia(o.id)} {fechaCorta(o.fecha)}
                        </span>
                      </span>
                      <Gravedad valor={o.gravedad} />
                    </label>
                  </li>
                ))}
              </ul>
            </fieldset>
          )}
          <Campo
            texto="Gravedad del caso"
            ayuda="Si es muy grave, pasa al Comité de Gestión del Bienestar y se le avisa por correo."
          >
            <select
              name="gravedad"
              defaultValue={repite === "1" && i.gravedad === "leve" ? "grave" : i.gravedad}
              className="campo"
            >
              <Opciones de={GRAVEDADES} />
            </select>
          </Campo>
        </Formulario>
      </div>
    </div>
  );
}
