import type { Metadata } from "next";
import Link from "next/link";
import { Vacio } from "@/componentes/campos";
import { seccionesDe } from "@/modulos/asistencia";
import { puede } from "@/permisos";
import { exigir } from "@/sesion";
import { aula, fechaCorta, hoy } from "@/textos";

export const metadata: Metadata = { title: "Asistencia" };

export default async function Asistencia({ searchParams }: PageProps<"/asistencia">) {
  const u = await exigir("ver_asistencia");
  const { fecha: f } = await searchParams;
  const dia = typeof f === "string" && /^\d{4}-\d{2}-\d{2}$/.test(f) && f <= hoy() ? f : hoy();
  const secciones = await seccionesDe(dia);
  const pasa = puede(u, "pasar_asistencia");
  const faltan = secciones.filter((s) => !s.tomada).length;

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1>Asistencia</h1>
        <div className="flex gap-2">
          {pasa && (
            <Link href="/asistencia/tardanza" className="boton">
              Anotar tardanza
            </Link>
          )}
          <Link href="/asistencia/matriz" className="boton-2">
            Ver mes
          </Link>
        </div>
      </div>
      <form className="flex items-end gap-2">
        <label className="flex-1 sm:flex-none">
          <span className="mb-1 block font-medium">Día</span>
          <input type="date" name="fecha" max={hoy()} defaultValue={dia} className="campo" />
        </label>
        <button className="boton-2">Ver</button>
      </form>
      {secciones.length === 0 ? (
        <Vacio>No hay secciones en {dia.slice(0, 4)}. Primero se importa la matrícula.</Vacio>
      ) : (
        <>
          <p>
            {faltan === 0
              ? `Todas las secciones tienen lista el ${fechaCorta(dia)}.`
              : `Faltan ${faltan} de ${secciones.length} secciones el ${fechaCorta(dia)}.`}
          </p>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {secciones.map((s) => {
              const contenido = (
                <>
                  <strong className="text-lg font-semibold">{aula(s.grado, s.seccion)}</strong>
                  <span className="apagado block">{s.estudiantes} estudiantes</span>
                  <span className={s.tomada ? "text-green-800" : "font-medium text-amber-900"}>
                    {s.tomada ? "Lista pasada" : "Falta la lista"}
                  </span>
                </>
              );
              return (
                <li key={aula(s.grado, s.seccion)}>
                  <Link
                    href={
                      pasa
                        ? `/asistencia/lista?fecha=${dia}&grado=${s.grado}&seccion=${s.seccion}`
                        : `/asistencia/matriz?mes=${dia.slice(0, 7)}&aula=${encodeURIComponent(aula(s.grado, s.seccion))}`
                    }
                    className="tarjeta block hover:bg-slate-50"
                  >
                    {contenido}
                  </Link>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </>
  );
}
