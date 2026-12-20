import type { Metadata } from "next";
import Link from "next/link";
import { Pestanas, Vacio } from "@/componentes/campos";
import { ListaAtenciones } from "@/componentes/lista-atenciones";
import { Paginas } from "@/componentes/lista-incidencias";
import { ATENCIONES_POR_PAGINA, contarAtenciones, listarAtenciones } from "@/modulos/atenciones";
import { exigir } from "@/sesion";

export const metadata: Metadata = { title: "Atenciones" };

export default async function Atenciones({ searchParams }: PageProps<"/atenciones">) {
  const u = await exigir("ver_atenciones");
  const p = Object.fromEntries(
    Object.entries(await searchParams).filter(([, v]) => typeof v === "string" && v),
  ) as Record<string, string>;
  const estado = p.estado === "cerrada" ? "cerrada" : "abierta";
  const pagina = Math.max(1, Number(p.pagina) || 1);
  const filtros = { estado, texto: p.texto?.slice(0, 100) } as const;
  const [atenciones, total] = await Promise.all([
    listarAtenciones(u, filtros, pagina),
    contarAtenciones(u, filtros),
  ]);

  return (
    <>
      <h1>Atenciones</h1>
      <Pestanas
        etiqueta="Estado"
        actual={estado === "cerrada" ? "/atenciones?estado=cerrada" : "/atenciones"}
        opciones={[
          ["/atenciones", "Abiertas"],
          ["/atenciones?estado=cerrada", "Cerradas"],
        ]}
      />
      <form className="flex gap-2">
        {estado === "cerrada" && <input type="hidden" name="estado" value="cerrada" />}
        <input
          name="texto"
          type="search"
          placeholder="Nombre o código (ATE-12, INC-30)"
          aria-label="Buscar por nombre o código"
          defaultValue={p.texto}
          className="campo"
        />
        <button className="boton-2 shrink-0">Buscar</button>
      </form>
      {p.texto && (
        <p className="apagado">
          {total === 1 ? "1 atención" : `${total} atenciones`} con «{p.texto}».{" "}
          <Link href={estado === "cerrada" ? "/atenciones?estado=cerrada" : "/atenciones"} className="enlace">
            Ver todas
          </Link>
        </p>
      )}
      {atenciones.length > 0 ? (
        <ListaAtenciones atenciones={atenciones} />
      ) : (
        <Vacio>
          {p.texto
            ? "Ninguna atención coincide con la búsqueda."
            : estado === "cerrada"
              ? "Todavía no se ha cerrado ninguna atención."
              : "No hay atenciones abiertas. Se abren desde una incidencia."}
        </Vacio>
      )}
      <Paginas
        pagina={pagina}
        total={total}
        porPagina={ATENCIONES_POR_PAGINA}
        enlace={(n) => `/atenciones?${new URLSearchParams({ ...p, pagina: String(n) })}`}
      />
    </>
  );
}
