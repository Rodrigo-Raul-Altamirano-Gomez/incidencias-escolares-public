import type { Metadata } from "next";
import Link from "next/link";
import { Opciones, Vacio } from "@/componentes/campos";
import { Paginas } from "@/componentes/lista-incidencias";
import { listarPersonas } from "@/modulos/personas";
import { puede } from "@/permisos";
import { exigir } from "@/sesion";
import { aula, TIPOS_PERSONA } from "@/textos";

export const metadata: Metadata = { title: "Personas" };

export default async function Personas({ searchParams }: PageProps<"/personas">) {
  const u = await exigir("buscar_personas");
  const p = Object.fromEntries(
    Object.entries(await searchParams).filter(([, v]) => typeof v === "string" && v),
  ) as Record<string, string>;
  const pagina = Math.max(1, Number(p.pagina) || 1);
  const { filas, total, porPagina } = await listarPersonas({
    texto: p.texto?.slice(0, 100),
    tipo: p.tipo in TIPOS_PERSONA ? (p.tipo as keyof typeof TIPOS_PERSONA) : undefined,
    grado: Number(p.grado) || undefined,
    seccion: p.seccion?.toUpperCase().slice(0, 1),
    pagina,
  });

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1>Personas</h1>
        {puede(u, "administrar") && (
          <Link href="/personas/nueva" className="boton-2">
            Registrar persona
          </Link>
        )}
      </div>
      <form className="tarjeta grid grid-cols-2 gap-3 sm:grid-cols-6">
        <input
          name="texto"
          type="search"
          placeholder="Nombre"
          aria-label="Nombre"
          defaultValue={p.texto}
          className="campo col-span-2"
        />
        <select
          name="tipo"
          aria-label="Tipo"
          defaultValue={p.tipo}
          className="campo col-span-2 sm:col-span-1"
        >
          <Opciones de={TIPOS_PERSONA} vacia="Todos" />
        </select>
        <select name="grado" aria-label="Grado" defaultValue={p.grado} className="campo">
          <Opciones de={["1", "2", "3", "4", "5"]} vacia="Grado" />
        </select>
        <input
          name="seccion"
          maxLength={1}
          placeholder="Sección"
          aria-label="Sección"
          defaultValue={p.seccion}
          className="campo"
        />
        <button className="boton col-span-2 sm:col-span-1">Buscar</button>
      </form>
      {filas.length === 0 ? (
        <Vacio>No se encontró a nadie.</Vacio>
      ) : (
        <ul className="lista">
          {filas.map((x) => (
            <li key={x.id}>
              <Link
                href={`/personas/${x.id}`}
                className="flex flex-wrap justify-between gap-x-4 p-3 hover:bg-slate-50"
              >
                <span>
                  {x.nombre}
                  {!x.activo && <span className="apagado"> · Inactivo</span>}
                </span>
                <span className="apagado">
                  {aula(x.grado, x.seccion) || x.cargo || TIPOS_PERSONA[x.tipo]}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Paginas
        pagina={pagina}
        total={total}
        porPagina={porPagina}
        enlace={(n) => `/personas?${new URLSearchParams({ ...p, pagina: String(n) })}`}
      />
    </>
  );
}
