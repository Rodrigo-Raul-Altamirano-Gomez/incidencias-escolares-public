"use client";

import { useState } from "react";
import { Opciones } from "@/componentes/campos";
import { ASISTENCIA, MOTIVOS_TARDANZA } from "@/textos";

type Estado = keyof typeof ASISTENCIA;
type Alumno = {
  matriculaId: number;
  nombre: string;
  estado: Estado | null;
  justificada: boolean | null;
  motivo: string | null;
};

const COLOR = {
  presente: "has-checked:bg-green-100 has-checked:text-green-950",
  ausente: "has-checked:bg-red-100 has-checked:text-red-950",
  tardanza: "has-checked:bg-amber-100 has-checked:text-amber-950",
};

/** Viaja como JSON, con lo que se mostraba al abrir para no pisar una tardanza recién anotada. */
export function Alumnos({ alumnos, tomada }: { alumnos: Alumno[]; tomada: boolean }) {
  const [marcas, setMarcas] = useState(() =>
    alumnos.map((a) => ({
      matriculaId: a.matriculaId,
      // En una lista ya pasada, quien no tiene registro llegó después: no se le supone presente.
      estado: a.estado ?? (tomada ? undefined : ("presente" as Estado)),
      justificada: a.justificada ?? false,
      motivo: a.motivo ?? undefined,
      antes: a.estado ?? undefined,
    })),
  );
  const cambiar = (i: number, c: Partial<(typeof marcas)[number]>) =>
    setMarcas(marcas.map((m, n) => (n === i ? { ...m, ...c } : m)));
  const total = (e: Estado) => marcas.filter((m) => m.estado === e).length;

  return (
    <>
      <input type="hidden" name="marcas" value={JSON.stringify(marcas.filter((m) => m.estado))} />
      <ol className="lista">
        {alumnos.map((a, i) => {
          const m = marcas[i];
          return (
            <li key={a.matriculaId} className="space-y-2 p-3">
              <fieldset>
                <legend className="mb-1">
                  {i + 1}. {a.nombre}
                </legend>
                <div className="grid grid-cols-3 gap-1">
                  {(Object.keys(ASISTENCIA) as Estado[]).map((e) => (
                    <label
                      key={e}
                      className={`flex min-h-11 cursor-pointer items-center justify-center rounded-lg border border-slate-300 text-sm has-checked:border-current has-checked:font-medium has-focus-visible:outline-3 ${COLOR[e]}`}
                    >
                      <input
                        type="radio"
                        name={`estado-${a.matriculaId}`}
                        checked={m.estado === e}
                        onChange={() => cambiar(i, { estado: e })}
                        className="sr-only"
                      />
                      {ASISTENCIA[e]}
                    </label>
                  ))}
                </div>
              </fieldset>
              {m.estado && m.estado !== "presente" && (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  <label className="flex min-h-11 items-center gap-2">
                    <input
                      type="checkbox"
                      checked={m.justificada}
                      onChange={(e) => cambiar(i, { justificada: e.target.checked })}
                      className="size-5"
                    />
                    Justificada
                  </label>
                  {m.estado === "tardanza" && (
                    <select
                      aria-label={`Motivo de la tardanza de ${a.nombre}`}
                      value={m.motivo ?? ""}
                      onChange={(e) => cambiar(i, { motivo: e.target.value || undefined })}
                      className="campo w-auto flex-1"
                    >
                      <Opciones
                        de={
                          m.motivo && !(MOTIVOS_TARDANZA as readonly string[]).includes(m.motivo)
                            ? [...MOTIVOS_TARDANZA, m.motivo]
                            : MOTIVOS_TARDANZA
                        }
                        vacia="Motivo"
                      />
                    </select>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ol>
      <p className="font-medium">
        {total("presente")} presentes · {total("ausente")} ausentes · {total("tardanza")} tardanzas
        {marcas.some((m) => !m.estado) && ` · ${marcas.filter((m) => !m.estado).length} sin marcar`}
      </p>
    </>
  );
}
