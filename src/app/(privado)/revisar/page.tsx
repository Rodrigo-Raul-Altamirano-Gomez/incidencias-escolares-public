import type { Metadata } from "next";
import { terminarRevision } from "@/app/(privado)/acciones";
import { registrar } from "@/bitacora";
import { Campo } from "@/componentes/campos";
import { Formulario } from "@/componentes/formulario";
import type { Destino } from "@/modulos/actuaciones";
import { claveDe, paraRevisar } from "@/modulos/anonimizacion";
import { exigir, idDeRuta, negar } from "@/sesion";
import { codigoAtencion, codigoIncidencia } from "@/textos";

/** Revisión a mano de un caso en el que se anonimizó a alguien y participa alguien más. */
export const metadata: Metadata = { title: "Revisar textos" };

export default async function Revisar({ searchParams }: PageProps<"/revisar">) {
  const u = await exigir("ver_atenciones");
  const p = await searchParams;
  const tabla = p.incidencia ? "incidencia" : "atencion";
  const id = idDeRuta(String(p[tabla]));
  const destino: Destino = tabla === "incidencia" ? { incidenciaId: id } : { atencionId: id };
  const caso = await paraRevisar(u, destino);
  if (!caso) return negar(u, { tabla, registroId: id });
  await registrar({ accion: "ver", usuarioId: u.id, tabla, registroId: id });

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <h1>
        Revisar los textos de {tabla === "incidencia" ? codigoIncidencia(id) : codigoAtencion(id)}
      </h1>
      <p>
        Se anonimizó a alguien de este caso. Quita de los textos su nombre y cualquier dato que
        permita reconocerle. Lo que decían antes no se guarda.
      </p>
      <p>Pueden seguir apareciendo: {caso.identificables.join(" · ")}.</p>
      <div className="tarjeta">
        <Formulario
          accion={terminarRevision.bind(null, destino)}
          boton="Ya no se le puede reconocer"
          confirmar="¿Terminaste de revisar los textos y archivos? No se puede deshacer."
        >
          {caso.textos.map((t) => (
            <Campo key={claveDe(t)} texto={t.titulo}>
              <textarea
                name={claveDe(t)}
                defaultValue={t.valor}
                rows={t.valor.length > 120 ? 5 : 2}
                className="campo"
              />
            </Campo>
          ))}
          {caso.adjuntos.length > 0 && (
            <fieldset>
              <legend className="mb-1 font-medium">Archivos: marca los que haya que borrar</legend>
              {caso.adjuntos.map((a) => (
                <div key={a.id} className="flex min-h-11 items-center gap-3">
                  <input
                    type="checkbox"
                    name="borrar"
                    value={a.id}
                    aria-label={`Borrar ${a.nombre}`}
                    className="size-5"
                  />
                  <a href={`/adjuntos/${a.id}`} target="_blank" className="enlace wrap-anywhere">
                    {a.nombre}
                  </a>
                </div>
              ))}
            </fieldset>
          )}
        </Formulario>
      </div>
    </div>
  );
}
