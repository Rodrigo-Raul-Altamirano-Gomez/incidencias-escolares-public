import type { Metadata } from "next";
import Link from "next/link";
import { guardarCalendarioBimestres } from "@/app/(privado)/acciones";
import { Campo, Insignia } from "@/componentes/campos";
import { Formulario } from "@/componentes/formulario";
import { listarBimestres } from "@/modulos/calendario";
import { exigir } from "@/sesion";
import { BIMESTRES, hoy } from "@/textos";

export const metadata: Metadata = { title: "Calendario de bimestres" };

export default async function Bimestres({
  searchParams,
}: PageProps<"/administracion/bimestres">) {
  await exigir("administrar");
  const actual = Number(hoy().slice(0, 4));
  const p = await searchParams;
  const n = Number(p.anio);
  const anio = Number.isInteger(n) && n >= 2024 && n <= 2100 ? n : actual;
  const { bimestres, configurados } = await listarBimestres(anio);
  const anios = [actual - 1, actual, actual + 1];

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1>Calendario de bimestres · {anio}</h1>
          <p className="apagado">
            Define los tramos con los que el sistema evalúa tardanzas (&gt;3 por bimestre),
            acumulación de faltas leves y el resumen de conducta (DS 021-2026-MINEDU).
          </p>
        </div>
        <Link href="/administracion" className="enlace text-sm">
          Volver a Administración
        </Link>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1.5">
          {anios.map((a) => (
            <Link
              key={a}
              href={`/administracion/bimestres?anio=${a}`}
              className={a === anio ? "boton" : "boton-2"}
            >
              {a}
            </Link>
          ))}
        </div>
        <Insignia tono={configurados ? "exito" : "grave"}>
          {configurados
            ? "Fechas institucionales guardadas"
            : "Usando fechas referenciales por defecto"}
        </Insignia>
      </div>

      <div className="tarjeta">
        <Formulario
          key={anio}
          accion={guardarCalendarioBimestres}
          boton={`Guardar bimestres de ${anio}`}
        >
          <input type="hidden" name="anio" value={anio} />
          <div className="space-y-4">
            {bimestres.map((b) => (
              <fieldset
                key={b.numero}
                className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 sm:grid-cols-12 sm:items-end"
              >
                <div className="sm:col-span-4">
                  <strong className="block text-sm font-semibold text-slate-900">
                    {BIMESTRES[b.numero]}
                  </strong>
                  <span className="apagado text-xs">Año escolar {anio}</span>
                </div>
                <div className="sm:col-span-4">
                  <Campo texto="Fecha de inicio">
                    <input
                      type="date"
                      name={`inicio${b.numero}`}
                      required
                      defaultValue={b.inicio}
                      className="campo text-sm"
                    />
                  </Campo>
                </div>
                <div className="sm:col-span-4">
                  <Campo texto="Fecha de término">
                    <input
                      type="date"
                      name={`fin${b.numero}`}
                      required
                      defaultValue={b.fin}
                      className="campo text-sm"
                    />
                  </Campo>
                </div>
              </fieldset>
            ))}
          </div>
        </Formulario>
      </div>
    </div>
  );
}
