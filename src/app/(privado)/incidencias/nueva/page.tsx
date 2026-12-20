import type { Metadata } from "next";
import { registrarIncidencia } from "@/app/(privado)/acciones";
import { EntradaArchivos } from "@/componentes/actuaciones";
import { Formulario } from "@/componentes/formulario";
import { CamposIncidencia } from "@/componentes/incidencia-campos";
import { alertasPara } from "@/modulos/alertas";
import { seccionesActivas } from "@/modulos/personas";
import { listarTipos } from "@/modulos/usuarios";
import { usuarioActual } from "@/sesion";
import { hoy } from "@/textos";

export const metadata: Metadata = { title: "Registrar incidencia" };

export default async function NuevaIncidencia({ searchParams }: PageProps<"/incidencias/nueva">) {
  const u = await usuarioActual();
  const { tipo, persona } = await searchParams;
  const [tipos, aulas] = await Promise.all([listarTipos(true), seccionesActivas()]);

  const alerta = persona
    ? (await alertasPara(u)).find(
        (a) =>
          a.personaId === Number(persona) && (!tipo || a.tipoId === Number(tipo)),
      )
    : undefined;
  const elegido =
    alerta?.tipoId !== null && alerta?.tipoId !== undefined
      ? tipos.find((t) => t.id === alerta.tipoId)
      : undefined;

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div>
        <h1>Registrar incidencia</h1>
        <p className="apagado">
          Registra faltas disciplinarias o situaciones de protección. Las faltas leves atendidas en
          el momento pueden cerrarse en un solo paso.
        </p>
      </div>
      <div className="tarjeta">
        <Formulario accion={registrarIncidencia} boton="Guardar incidencia">
          <CamposIncidencia
            tipos={tipos}
            aulas={aulas}
            hoy={hoy()}
            permitirAccionInmediata
            desdeAlerta={
              alerta && {
                tipo: elegido,
                persona: {
                  personaId: alerta.personaId,
                  nombre: alerta.nombre,
                  papel: alerta.papel ?? "presunto_responsable",
                },
              }
            }
          />
          <div className="border-t border-slate-200 pt-4">
            <EntradaArchivos />
          </div>
        </Formulario>
      </div>
    </div>
  );
}
