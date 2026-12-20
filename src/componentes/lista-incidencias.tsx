import Link from "next/link";
import { Gravedad, InsigniaEstado, InsigniaPlazo } from "@/componentes/campos";
import type { listarIncidencias } from "@/modulos/incidencias";
import { DIAS_DIRIMENCIA_COMITE, estadoPlazo, plazo24Horas } from "@/plazos";
import { aula, codigoIncidencia, fechaCorta, fechaHora, PAPELES } from "@/textos";

type Filas = Awaited<ReturnType<typeof listarIncidencias>>["filas"];

function ChipPlazoIncidencia({ fila: i }: { fila: Filas[number] }) {
  if (i.estado !== "registrada") return null;
  if (i.dudaGravedad) {
    const p = estadoPlazo(i.creadoEn, DIAS_DIRIMENCIA_COMITE);
    return (
      <InsigniaPlazo
        texto={`Dirimencia · vence ${fechaCorta(p.vence)}`}
        estado={p.vencido ? "vencido" : p.restantes <= 1 ? "por_vencer" : "vigente"}
      />
    );
  }
  if (i.gravedad !== "leve" || i.urgente) {
    const p24 = plazo24Horas(i.creadoEn);
    return (
      <InsigniaPlazo
        texto={p24.vencido ? "Plazo 24 h vencido" : `Plazo 24 h · quedan ${p24.horasRestantes} h`}
        estado={p24.vencido ? "vencido" : p24.horasRestantes <= 6 ? "por_vencer" : "vigente"}
      />
    );
  }
  return null;
}

/** En el perfil de una persona (soloDe) se muestra su papel y no quiénes más participaron. */
export function ListaIncidencias({ filas, soloDe }: { filas: Filas; soloDe?: number }) {
  return (
    <ul className="lista">
      {filas.map((i) => {
        const personas = soloDe
          ? i.participantes.filter((p) => p.personaId === soloDe)
          : i.participantes;
        return (
          <li key={i.id}>
            <Link
              href={`/incidencias/${i.id}`}
              className="block space-y-2 p-4 transition-colors hover:bg-slate-50/90"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs font-semibold text-slate-700">
                      {codigoIncidencia(i.id)}
                    </span>
                    {i.tipos.map((t) => (
                      <span key={t} className="text-sm font-semibold text-slate-900">
                        {t}
                      </span>
                    )).reduce<React.ReactNode[]>((acc, el, idx) => {
                      if (idx > 0)
                        acc.push(
                          <span key={`sep-${idx}`} className="text-slate-400">
                            ·
                          </span>,
                        );
                      acc.push(el);
                      return acc;
                    }, [])}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Gravedad
                    valor={i.gravedad}
                    urgente={i.urgente}
                    dudaGravedad={i.dudaGravedad}
                    ambito={i.ambito}
                  />
                  <InsigniaEstado estado={i.estado} />
                  {!soloDe && <ChipPlazoIncidencia fila={i} />}
                </div>
              </div>

              <p className="text-sm text-slate-700">
                {personas
                  .map((p) =>
                    soloDe
                      ? [PAPELES[p.papel], aula(p.grado, p.seccion)].filter(Boolean).join(" · ")
                      : [p.nombre ?? p.detalle, aula(p.grado, p.seccion)]
                          .filter(Boolean)
                          .join(" "),
                  )
                  .join(" · ") || <span className="apagado">Sin personas identificadas</span>}
              </p>

              <p className="apagado text-xs">
                {i.fecha ? `Hecho: ${fechaCorta(i.fecha)}` : "Fecha del hecho sin precisar"}
                {!soloDe && ` · Registró ${i.autor} el ${fechaHora(i.creadoEn)}`}
              </p>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export function Paginas({
  pagina,
  total,
  porPagina,
  enlace,
}: {
  pagina: number;
  total: number;
  porPagina: number;
  enlace: (pagina: number) => string;
}) {
  const ultima = Math.ceil(total / porPagina);
  if (ultima <= 1) return null;
  return (
    <nav className="flex items-center justify-between gap-4 pt-1" aria-label="Páginas">
      {pagina > 1 ? (
        <Link href={enlace(pagina - 1)} className="boton-2">
          ← Anterior
        </Link>
      ) : (
        <span />
      )}
      <span className="text-sm text-slate-600">
        Página <strong className="font-semibold text-slate-900">{pagina}</strong> de {ultima}
      </span>
      {pagina < ultima ? (
        <Link href={enlace(pagina + 1)} className="boton-2">
          Siguiente →
        </Link>
      ) : (
        <span />
      )}
    </nav>
  );
}
