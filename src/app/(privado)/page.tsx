import type { Metadata } from "next";
import Link from "next/link";
import { Insignia, Opciones, Pestanas, Vacio } from "@/componentes/campos";
import { ListaAtenciones } from "@/componentes/lista-atenciones";
import { ListaIncidencias, Paginas } from "@/componentes/lista-incidencias";
import { pendientesDe } from "@/modulos/actuaciones";
import { alertasPara, type Alerta } from "@/modulos/alertas";
import { porRevisar } from "@/modulos/anonimizacion";
import { listarAtenciones, type FilaAtencion } from "@/modulos/atenciones";
import type { NumeroBimestre } from "@/modulos/calendario";
import { listarIncidencias, POR_PAGINA, type Filtros } from "@/modulos/incidencias";
import { listarTipos } from "@/modulos/usuarios";
import { puede, type Usuario } from "@/permisos";
import { usuarioActual } from "@/sesion";
import {
  AMBITOS,
  BIMESTRES,
  codigoAtencion,
  codigoIncidencia,
  ESTADOS,
  etiquetaActuacion,
  fechaCorta,
  FUNCIONES,
  GRAVEDADES,
  hoy,
} from "@/textos";

export const metadata: Metadata = { title: "Bandeja" };

const VISTAS = { atender: "Por atender", pendientes: "Pendientes", todas: "Todas" } as const;

export default async function Bandeja({ searchParams }: PageProps<"/">) {
  const u = await usuarioActual();
  const parametros = Object.fromEntries(
    Object.entries(await searchParams).flatMap(([c, v]) =>
      typeof v === "string" && v ? [[c, v]] : [],
    ),
  ) as Record<string, string>;
  const vista = parametros.vista in VISTAS ? (parametros.vista as keyof typeof VISTAS) : "atender";
  const pagina = Math.max(1, Number(parametros.pagina) || 1);

  const abiertas = puede(u, "ver_atenciones") ? await listarAtenciones(u, { estado: "abierta" }) : [];
  const [atender, pendientes] = await Promise.all([
    porAtender(u, abiertas, vista === "atender" ? pagina : 1),
    pendientesPara(u, abiertas),
  ]);

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1>Bandeja de trabajo</h1>
          <p className="apagado">
            {u.nombre} ·{" "}
            {[FUNCIONES[u.funcion], u.esComite && "Comité", u.esAdmin && "Administrador"]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
        <Link href="/incidencias/nueva" className="boton md:hidden">
          + Registrar incidencia
        </Link>
      </div>

      <Pestanas
        etiqueta="Vistas"
        actual={`/?vista=${vista}`}
        opciones={[
          ["/?vista=atender", VISTAS.atender, atender.cuantas],
          ["/?vista=pendientes", VISTAS.pendientes, pendientes.cuantas],
          ["/?vista=todas", VISTAS.todas],
        ]}
      />

      {vista === "atender" && <PorAtender {...atender} pagina={pagina} />}
      {vista === "pendientes" && <Pendientes {...pendientes} />}
      {vista === "todas" && <Todas u={u} pagina={pagina} parametros={parametros} />}
    </>
  );
}

async function porAtender(u: Usuario, abiertas: FilaAtencion[], pagina: number) {
  const [{ filas, total }, alertas] = await Promise.all([
    listarIncidencias(u, { vista: "atender", pagina }),
    alertasPara(u),
  ]);
  const recibidas = abiertas.filter((a) => a.lleva && a.porIniciar);
  return { filas, total, alertas, recibidas, cuantas: total + alertas.length + recibidas.length };
}

async function pendientesPara(u: Usuario, abiertas: FilaAtencion[]) {
  const [actuaciones, revisiones] = await Promise.all([
    pendientesDe(u),
    puede(u, "ver_atenciones") ? porRevisar(u) : [],
  ]);
  const quietas = abiertas.filter((a) => a.lleva && a.sinMovimiento);
  return {
    actuaciones,
    revisiones,
    quietas,
    cuantas: actuaciones.length + revisiones.length + quietas.length,
  };
}

function PorAtender({
  filas,
  total,
  alertas,
  recibidas,
  cuantas,
  pagina,
}: Awaited<ReturnType<typeof porAtender>> & { pagina: number }) {
  if (cuantas === 0) return <Vacio>No tienes casos ni alertas pendientes por atender.</Vacio>;
  return (
    <>
      {recibidas.length > 0 && (
        <section className="space-y-2">
          <h2>Casos derivados a tu cargo ({recibidas.length})</h2>
          <ListaAtenciones atenciones={recibidas} />
        </section>
      )}
      <Alertas alertas={alertas} />
      {filas.length > 0 && (
        <section className="space-y-2">
          {recibidas.length + alertas.length > 0 && <h2>Incidencias por atender ({total})</h2>}
          <ListaIncidencias filas={filas} />
        </section>
      )}
      <Paginas
        pagina={pagina}
        total={total}
        porPagina={POR_PAGINA}
        enlace={(n) => `/?vista=atender&pagina=${n}`}
      />
    </>
  );
}

async function Todas({
  u,
  pagina,
  parametros: p,
}: {
  u: Usuario;
  pagina: number;
  parametros: Record<string, string>;
}) {
  const uno = <T extends object>(valor: string | undefined, de: T) =>
    valor && valor in de ? (valor as keyof T) : undefined;
  const fecha = (valor?: string) => (/^\d{4}-\d{2}-\d{2}$/.test(valor ?? "") ? valor : undefined);
  const bim = Number(p.bimestre);
  const filtros: Filtros = {
    texto: p.texto?.slice(0, 100),
    tipoId: Number(p.tipo) || undefined,
    ambito: uno(p.ambito, AMBITOS),
    bimestre: bim >= 1 && bim <= 4 ? (bim as NumeroBimestre) : undefined,
    gravedad: uno(p.gravedad, GRAVEDADES),
    estado: uno(p.estado, ESTADOS),
    grado: Number(p.grado) || undefined,
    seccion: p.seccion?.toUpperCase().slice(0, 2),
    desde: fecha(p.desde),
    hasta: fecha(p.hasta),
  };
  const [{ filas, total }, tipos] = await Promise.all([
    listarIncidencias(u, { ...filtros, pagina }),
    listarTipos(),
  ]);
  const filtrando = Object.values(filtros).some(Boolean);

  return (
    <>
      <details className="tarjeta" open={filtrando}>
        <summary className="text-sm font-semibold text-marca">
          Filtrar por persona, bimestre, ámbito o tipo
        </summary>
        <form className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <input type="hidden" name="vista" value="todas" />
          <input
            name="texto"
            type="search"
            placeholder="Persona, código (INC-12), lugar o palabra…"
            aria-label="Buscar por persona, código o texto"
            defaultValue={p.texto}
            className="campo col-span-2 text-sm"
          />
          <select
            name="tipo"
            aria-label="Tipo"
            defaultValue={p.tipo}
            className="campo col-span-2 text-sm"
          >
            <option value="">Todos los tipos</option>
            {tipos.map((t) => (
              <option key={t.id} value={t.id}>
                {t.nombre}
              </option>
            ))}
          </select>
          <select name="bimestre" aria-label="Bimestre" defaultValue={p.bimestre} className="campo text-sm">
            <Opciones de={BIMESTRES} vacia="Todos los bimestres" />
          </select>
          <select name="ambito" aria-label="Ámbito" defaultValue={p.ambito} className="campo text-sm">
            <Opciones de={AMBITOS} vacia="Todos los ámbitos" />
          </select>
          <select name="gravedad" aria-label="Gravedad" defaultValue={p.gravedad} className="campo text-sm">
            <Opciones de={GRAVEDADES} vacia="Toda gravedad" />
          </select>
          <select name="estado" aria-label="Estado" defaultValue={p.estado} className="campo text-sm">
            <Opciones de={ESTADOS} vacia="Todo estado" />
          </select>
          <select name="grado" aria-label="Grado" defaultValue={p.grado} className="campo text-sm">
            <Opciones de={["1", "2", "3", "4", "5"]} vacia="Grado" />
          </select>
          <input
            name="seccion"
            maxLength={2}
            placeholder="Sección (A, B…)"
            aria-label="Sección"
            defaultValue={p.seccion}
            className="campo text-sm"
          />
          <label className="col-span-1">
            <span className="apagado text-xs">Desde</span>
            <input type="date" name="desde" defaultValue={p.desde} className="campo text-sm" />
          </label>
          <label className="col-span-1">
            <span className="apagado text-xs">Hasta</span>
            <input type="date" name="hasta" defaultValue={p.hasta} className="campo text-sm" />
          </label>
          <div className="col-span-2 flex items-end gap-4 sm:col-span-4">
            <button className="boton">Aplicar filtros</button>
            {filtrando && (
              <Link href="/?vista=todas" className="enlace py-2 text-sm">
                Limpiar filtros
              </Link>
            )}
          </div>
        </form>
      </details>

      {filtrando && filas.length > 0 && (
        <p className="apagado">
          {total === 1 ? "1 incidencia encontrada" : `${total} incidencias encontradas`}.
        </p>
      )}

      {filas.length > 0 ? (
        <ListaIncidencias filas={filas} />
      ) : (
        <Vacio>
          {filtrando
            ? "Ninguna incidencia coincide con los filtros elegidos."
            : "Todavía no hay incidencias visibles. Usa «Registrar» para anotar la primera."}
        </Vacio>
      )}

      <Paginas
        pagina={pagina}
        total={total}
        porPagina={POR_PAGINA}
        enlace={(n) => `/?${new URLSearchParams({ ...p, vista: "todas", pagina: String(n) })}`}
      />
    </>
  );
}

/** Alertas normativas agrupadas por regla/tipo (RN-13: siempre orientativas, nunca sancionan solas). */
function Alertas({ alertas }: { alertas: Alerta[] }) {
  if (alertas.length === 0) return null;
  return (
    <details className="tarjeta border-amber-300 bg-amber-50/35" open={alertas.length <= 5}>
      <summary className="flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-900">
        <span>Alertas de reiteración y seguimiento ({alertas.length})</span>
        <span className="apagado font-normal">
          · DS 021-2026-MINEDU (orientativas: tú decides la atención)
        </span>
      </summary>
      <div className="mt-3 space-y-4">
        {[...Map.groupBy(alertas, (a) => a.tipo)].map(([tipo, lista]) => (
          <section key={tipo} className="rounded-xl border border-amber-200/80 bg-white p-3">
            <h3 className="mb-1 text-xs font-semibold tracking-wide text-slate-700 uppercase">
              {tipo} ({lista.length})
            </h3>
            <ul className="divide-y divide-slate-100">
              {lista.map((a) => {
                const destino = a.atencionId
                  ? `/atenciones/${a.atencionId}`
                  : a.incidenciaId
                    ? `/atenciones/nueva?incidencia=${a.incidenciaId}&repite=1`
                    : `/incidencias/nueva?${a.tipoId ? `tipo=${a.tipoId}&` : ""}persona=${a.personaId}`;
                const accion = a.atencionId
                  ? "Ver atención"
                  : a.incidenciaId
                    ? "Abrir atención"
                    : a.preventiva
                      ? "Registrar aviso"
                      : "Registrar caso";
                return (
                  <li
                    key={`${a.clase}-${a.personaId}-${a.tipoId}-${a.papel}`}
                    className="flex flex-wrap items-center justify-between gap-3 py-2.5"
                  >
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link href={`/personas/${a.personaId}`} className="enlace text-sm">
                          {a.nombre}
                        </Link>
                        {a.preventiva ? (
                          <Insignia tono="grave">Aviso preventivo</Insignia>
                        ) : a.clase === "suspensiones_acumuladas" ? (
                          <Insignia tono="urgente">Evaluar sanción mayor</Insignia>
                        ) : null}
                      </div>
                      <p className="apagado text-xs">{a.detalle}</p>
                    </div>
                    <Link href={destino} className="boton-2 text-xs">
                      {accion}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
    </details>
  );
}

function Pendientes({
  actuaciones,
  revisiones,
  quietas,
  cuantas,
}: Awaited<ReturnType<typeof pendientesPara>>) {
  const dia = hoy();
  const grupos = [
    ["Vencidas", actuaciones.filter((a) => a.fecha < dia)],
    ["Para hoy", actuaciones.filter((a) => a.fecha === dia)],
    ["Próximas", actuaciones.filter((a) => a.fecha > dia)],
  ] as const;

  if (cuantas === 0) return <Vacio>No tienes actuaciones ni revisiones pendientes.</Vacio>;
  return (
    <>
      {grupos.map(
        ([titulo, lista]) =>
          lista.length > 0 && (
            <section key={titulo} className="space-y-2">
              <h2 className={titulo === "Vencidas" ? "text-red-800" : ""}>
                {titulo} ({lista.length})
              </h2>
              <ul className="lista">
                {lista.map((a) => (
                  <li key={a.id}>
                    <Link
                      href={
                        a.atencionId
                          ? `/atenciones/${a.atencionId}`
                          : `/incidencias/${a.incidenciaId}`
                      }
                      className="block space-y-1 p-3.5 transition-colors hover:bg-slate-50"
                    >
                      <span className="flex flex-wrap justify-between gap-x-4 text-sm">
                        <strong className="font-semibold text-slate-900">
                          {etiquetaActuacion(a.tipo)}
                          {a.personaNombre && (
                            <span className="font-normal text-slate-600"> · {a.personaNombre}</span>
                          )}
                        </strong>
                        <span className={titulo === "Vencidas" ? "font-semibold text-red-800" : "text-slate-600"}>
                          {fechaCorta(a.fecha)}
                        </span>
                      </span>
                      <span className="line-clamp-2 block text-sm text-slate-700">
                        {a.descripcion}
                      </span>
                      <span className="apagado block text-xs">
                        {a.atencionId
                          ? codigoAtencion(a.atencionId)
                          : codigoIncidencia(a.incidenciaId!)}
                        {a.responsable && ` · ${a.responsable}`}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ),
      )}
      {revisiones.length > 0 && (
        <section className="space-y-2">
          <h2>Textos por revisar tras anonimización ({revisiones.length})</h2>
          <p className="apagado">
            Se anonimizó a una persona de estos casos compartidos. Elimina de los textos cualquier
            mención nominal restante.
          </p>
          <ul className="lista">
            {revisiones.map((d) => {
              const [tipo, id, codigo] =
                "incidenciaId" in d
                  ? (["incidencia", d.incidenciaId, codigoIncidencia(d.incidenciaId)] as const)
                  : (["atencion", d.atencionId, codigoAtencion(d.atencionId)] as const);
              return (
                <li key={codigo}>
                  <Link href={`/revisar?${tipo}=${id}`} className="block p-3.5 hover:bg-slate-50">
                    <span className="enlace">{codigo}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}
      {quietas.length > 0 && (
        <section className="space-y-2">
          <h2>Atenciones sin movimiento en 15 días ({quietas.length})</h2>
          <ListaAtenciones atenciones={quietas} />
        </section>
      )}
    </>
  );
}
