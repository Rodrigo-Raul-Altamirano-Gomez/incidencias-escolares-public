import Link from "next/link";
import { Gravedad, Insignia } from "@/componentes/campos";
import type { FilaAtencion } from "@/modulos/atenciones";
import { codigoAtencion, fechaHora, INSTANCIAS } from "@/textos";

/** Atenciones con lo necesario para reconocerlas: de qué tratan, quiénes, quién la lleva y desde cuándo. */
export function ListaAtenciones({ atenciones }: { atenciones: FilaAtencion[] }) {
  return (
    <ul className="lista">
      {atenciones.map((a) => (
        <li key={a.id}>
          <Link
            href={`/atenciones/${a.id}`}
            className="block space-y-2 p-4 transition-colors hover:bg-slate-50/90"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="rounded bg-marca-suave px-1.5 py-0.5 font-mono text-xs font-semibold text-marca">
                  {codigoAtencion(a.id)}
                </span>
                <strong className="text-sm font-semibold text-slate-900">
                  {a.tipos.join(" · ") || "Atención"}
                </strong>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <Gravedad valor={a.gravedad} />
                <Insignia tono={a.estado === "abierta" ? "marca" : "exito"}>
                  {a.estado === "abierta" ? "Abierta" : "Cerrada"}
                </Insignia>
                {a.sinMovimiento && <Insignia tono="urgente">15+ días sin movimiento</Insignia>}
              </div>
            </div>

            <p className="text-sm text-slate-700">
              {[...new Set(a.participantes.map((p) => p.nombre ?? p.detalle))].join(" · ") || (
                <span className="apagado">Sin personas identificadas</span>
              )}
            </p>

            <p className="apagado text-xs">
              {INSTANCIAS[a.aCargo]} ·{" "}
              {a.estado === "cerrada" && a.cerradaEn
                ? `Cerrada el ${fechaHora(a.cerradaEn)}`
                : `Abierta el ${fechaHora(a.creadoEn)}`}
            </p>
          </Link>
        </li>
      ))}
    </ul>
  );
}
