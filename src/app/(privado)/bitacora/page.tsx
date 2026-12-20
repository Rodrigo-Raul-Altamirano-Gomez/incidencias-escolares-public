import type { Metadata } from "next";
import { and, count, desc, eq, sql } from "drizzle-orm";
import { registrar, type Accion } from "@/bitacora";
import { Opciones, Vacio } from "@/componentes/campos";
import { Paginas } from "@/componentes/lista-incidencias";
import { db } from "@/db";
import { bitacora, usuario } from "@/db/esquema";
import { contiene } from "@/modulos/incidencias";
import { exigir } from "@/sesion";
import { fechaHora, normalizar } from "@/textos";

const ACCIONES: Record<Accion, string> = {
  ingreso: "ingresó",
  ingreso_rechazado: "intentó ingresar y no pudo",
  salida: "salió",
  acceso_denegado: "intentó abrir sin permiso",
  ver: "consultó",
  crear: "creó",
  modificar: "modificó",
  importar: "importó",
  imprimir: "imprimió",
  avisar: "envió un aviso de",
  anonimizar: "anonimizó a",
  revisar: "revisó los textos de",
  revisar_accesos: "revisó los accesos",
};

const COSAS: Record<string, string> = {
  incidencia: "la incidencia",
  atencion: "la atención",
  actuacion: "la actuación",
  adjunto: "el archivo",
  persona: "la persona",
  usuario: "el acceso de un usuario",
  anotacion: "la anotación",
  tipo_incidencia: "el tipo de incidencia",
  bimestre: "los bimestres",
  matricula: "la matrícula",
  asistencia: "la asistencia",
  estadisticas: "las estadísticas",
  bitacora: "la bitácora",
};
const POR_PAGINA = 50;

export const metadata: Metadata = { title: "Bitácora" };

export default async function Bitacora({ searchParams }: PageProps<"/bitacora">) {
  const actual = await exigir("ver_bitacora");
  await registrar({ accion: "ver", usuarioId: actual.id, tabla: "bitacora" });

  const p = Object.fromEntries(
    Object.entries(await searchParams).filter(([, v]) => typeof v === "string" && v),
  ) as Record<string, string>;
  const pagina = Math.max(1, Number(p.pagina) || 1);
  const donde = and(
    p.texto
      ? and(...normalizar(p.texto).split(" ").map((x) => contiene(sql`${usuario.nombre}`, x)))
      : undefined,
    p.accion ? eq(bitacora.accion, p.accion) : undefined,
    /^\d{4}-\d{2}-\d{2}$/.test(p.dia ?? "")
      ? sql`(${bitacora.fecha} at time zone 'America/Lima')::date = ${p.dia}`
      : undefined,
  );

  const registros = await db
    .select({
      id: bitacora.id,
      fecha: bitacora.fecha,
      accion: bitacora.accion,
      tabla: bitacora.tabla,
      registroId: bitacora.registroId,
      detalle: bitacora.detalle,
      nombre: usuario.nombre,
    })
    .from(bitacora)
    .leftJoin(usuario, eq(usuario.id, bitacora.usuarioId))
    .where(donde)
    .orderBy(desc(bitacora.id))
    .limit(POR_PAGINA)
    .offset((pagina - 1) * POR_PAGINA);
  const [{ total }] = await db
    .select({ total: count() })
    .from(bitacora)
    .leftJoin(usuario, eq(usuario.id, bitacora.usuarioId))
    .where(donde);

  // Sin usuario: un correo que no está registrado o una tarea del propio sistema.
  const quien = (r: (typeof registros)[number]) =>
    r.nombre ?? (r.detalle as { correo?: string } | null)?.correo ?? "El sistema";

  const hizo = (r: (typeof registros)[number]) =>
    r.accion === "avisar" && (r.detalle as { enviado?: boolean } | null)?.enviado === false
      ? "no pudo enviar el aviso de"
      : (ACCIONES[r.accion as Accion] ?? r.accion);

  return (
    <>
      <h1 className="text-xl font-semibold">Bitácora</h1>
      <form className="tarjeta grid gap-3 sm:grid-cols-4">
        <input
          name="texto"
          type="search"
          placeholder="Nombre"
          aria-label="Nombre"
          defaultValue={p.texto}
          className="campo"
        />
        <select name="accion" aria-label="Acción" defaultValue={p.accion} className="campo">
          <Opciones de={ACCIONES} vacia="Todas las acciones" />
        </select>
        <input type="date" name="dia" aria-label="Día" defaultValue={p.dia} className="campo" />
        <button className="boton">Buscar</button>
      </form>
      {registros.length === 0 && <Vacio>No hay nada con ese filtro.</Vacio>}
      <ul className="lista" hidden={registros.length === 0}>
        {registros.map((r) => (
          <li
            key={r.id}
            className="flex flex-col gap-x-6 p-3 sm:flex-row sm:justify-between"
          >
            <span className="wrap-anywhere">
              <strong className="font-medium">{quien(r)}</strong>{" "}
              {hizo(r)} {r.tabla
                ? (COSAS[r.tabla] ?? r.tabla)
                : r.accion === "acceso_denegado" && "una página"}{" "}
              {/^\d+$/.test(r.registroId ?? "") && r.registroId}
            </span>
            <time className="text-sm whitespace-nowrap text-slate-600">
              {fechaHora(r.fecha)}
            </time>
          </li>
        ))}
      </ul>
      <Paginas
        pagina={pagina}
        total={total}
        porPagina={POR_PAGINA}
        enlace={(n) => `/bitacora?${new URLSearchParams({ ...p, pagina: String(n) })}`}
      />
    </>
  );
}
