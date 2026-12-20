import type { Metadata } from "next";
import { registrar } from "@/bitacora";
import { Opciones, Vacio } from "@/componentes/campos";
import { Imprimir } from "@/componentes/imprimir";
import { matrizDe, seccionesDe } from "@/modulos/asistencia";
import { exigir } from "@/sesion";
import { aula, hoy } from "@/textos";

const LETRA = { presente: "P", ausente: "F", tardanza: "T" };
const COLOR = { presente: "", ausente: "bg-red-100", tardanza: "bg-amber-100" };
const DIAS = ["D", "L", "M", "M", "J", "V", "S"];

export const metadata: Metadata = { title: "Asistencia del mes" };

export default async function Matriz({ searchParams }: PageProps<"/asistencia/matriz">) {
  const u = await exigir("ver_asistencia");
  const { mes: m, aula: a } = await searchParams;
  const mes = typeof m === "string" && /^20\d\d-(0[1-9]|1[0-2])$/.test(m) ? m : hoy().slice(0, 7);
  const aulas = (await seccionesDe(`${mes}-01`)).map((s) => aula(s.grado, s.seccion));
  const elegida = aulas.find((x) => x === a) ?? aulas[0];
  const partes = elegida?.split(".° ");
  const s = partes && { grado: Number(partes[0]), seccion: partes[1] };
  if (s) await registrar({ accion: "ver", usuarioId: u.id, tabla: "asistencia", detalle: { mes, aula: elegida } });
  const matriz = s && (await matrizDe(s, mes));
  const dias = Array.from({ length: matriz?.dias ?? 0 }, (_, i) => i + 1);
  const semana = (d: number) => new Date(Number(mes.slice(0, 4)), Number(mes.slice(5)) - 1, d).getDay();

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1>
          Asistencia del mes{elegida && ` · ${elegida} · ${mes.split("-").reverse().join("/")}`}
        </h1>
        {matriz && <Imprimir tabla="asistencia" />}
      </div>
      <form className="flex flex-wrap items-end gap-2 print:hidden">
        <input type="month" name="mes" aria-label="Mes" defaultValue={mes} className="campo w-auto" />
        <select name="aula" aria-label="Sección" defaultValue={elegida} className="campo w-auto">
          <Opciones de={aulas} />
        </select>
        <button className="boton">Ver</button>
      </form>
      {!matriz || matriz.filas.length === 0 ? (
        <Vacio>No hay estudiantes con matrícula en ese año.</Vacio>
      ) : (
        <>
          <p className="apagado">
            P: presente · F: falta · T: tardanza · un asterisco indica que está justificada.{" "}
            <span className="print:hidden">Toca un nombre para resaltar su fila.</span>
          </p>
          <div className="max-h-[75vh] overflow-auto rounded-xl border border-slate-200 bg-white print:max-h-none print:overflow-visible">
            <table className="w-full border-collapse text-center text-xs print:text-[8px]">
              <thead className="sticky top-0 z-10 bg-slate-100">
                <tr>
                  <th className="sticky left-0 min-w-36 bg-slate-100 p-2 text-left">Estudiante</th>
                  {dias.map((d) => (
                    <th key={d} className="p-1 print:px-0">
                      <span className="block font-normal text-slate-600">{DIAS[semana(d)]}</span>
                      {d}
                    </th>
                  ))}
                  <th className="p-1 print:px-0">P</th>
                  <th className="p-1 print:px-0">F</th>
                  <th className="p-1 print:px-0">T</th>
                </tr>
              </thead>
              <tbody>
                {matriz.filas.map((f, i) => (
                  <tr
                    key={f.id}
                    className="group border-t border-slate-200 has-checked:bg-yellow-100"
                  >
                    <th className="sticky left-0 bg-white p-0 text-left font-normal group-has-checked:bg-yellow-100">
                      <label className="block cursor-pointer p-2 print:px-1 print:py-0.5">
                        <input type="radio" name="fila" className="sr-only" />
                        {i + 1}. {f.nombre}
                      </label>
                    </th>
                    {dias.map((d) => {
                      const r = f.dias[d];
                      return (
                        <td key={d} className={r ? COLOR[r.estado] : "text-slate-300"}>
                          {r ? LETRA[r.estado] + (r.justificada ? "*" : "") : "·"}
                        </td>
                      );
                    })}
                    <td className="p-1 font-medium print:p-0">{f.presentes}</td>
                    <td className="p-1 font-medium print:p-0">{f.ausentes}</td>
                    <td className="p-1 font-medium print:p-0">{f.tardanzas}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}
