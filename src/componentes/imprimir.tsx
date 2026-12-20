"use client";

import { useRouter } from "next/navigation";
import { anotarImpresion } from "@/app/(privado)/acciones";
import {
  hayResguardo,
  parametroModoImpresion,
  type ModoImpresion,
} from "@/modulos/impresion";

export function Imprimir({
  tabla,
  id,
}: {
  tabla: "incidencia" | "atencion" | "persona" | "asistencia" | "estadisticas";
  id?: number;
}) {
  return (
    <button
      type="button"
      className="boton-2 print:hidden"
      onClick={async () => {
        await anotarImpresion(tabla, id);
        window.print();
      }}
    >
      Imprimir o guardar PDF
    </button>
  );
}

export function BarraImpresion({
  tabla,
  id,
  ruta,
  modo,
  estudiantes,
}: {
  tabla: "incidencia" | "atencion";
  id: number;
  ruta: string;
  modo: ModoImpresion;
  estudiantes: { personaId: number; nombre: string; aula: string }[];
}) {
  const router = useRouter();
  const valorActual = parametroModoImpresion(modo);

  return (
    <>
      <div className="flex flex-wrap items-center gap-2 print:hidden">
        <label className="sr-only" htmlFor={`modo-impresion-${tabla}-${id}`}>
          Formato de copia para imprimir
        </label>
        <select
          id={`modo-impresion-${tabla}-${id}`}
          aria-label="Formato de copia para imprimir"
          value={valorActual}
          onChange={(e) => {
            const v = e.target.value;
            router.replace(v ? `${ruta}?ocultar=${encodeURIComponent(v)}` : ruta, {
              scroll: false,
            });
          }}
          className="campo w-auto max-w-full"
        >
          <option value="">Informe institucional completo</option>
          {estudiantes.map((e) => (
            <option key={e.personaId} value={`para-${e.personaId}`}>
              Copia para apoderado de {e.nombre}
              {e.aula ? ` (${e.aula})` : ""}
            </option>
          ))}
          <option value="todos">Ocultar todos los nombres</option>
        </select>
        <button
          type="button"
          className="boton-2"
          onClick={async () => {
            await anotarImpresion(tabla, id, valorActual || undefined);
            window.print();
          }}
        >
          Imprimir o guardar PDF
        </button>
      </div>
      {hayResguardo(modo) && (
        <p className="w-full rounded-lg bg-amber-50 p-3 text-sm text-amber-950 print:hidden">
          Revisa el relato y las descripciones antes de entregar la copia: si el texto menciona por
          su nombre a otro estudiante, cúbrelo o edítalo para resguardar su identidad (DS N.°
          021-2026-MINEDU, num. 8.2).
        </p>
      )}
    </>
  );
}
