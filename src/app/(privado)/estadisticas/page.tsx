import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { registrar } from "@/bitacora";
import { Opciones, Vacio } from "@/componentes/campos";
import { Imprimir } from "@/componentes/imprimir";
import type { NumeroBimestre } from "@/modulos/calendario";
import { aniosConDatos, estadisticas, type Periodo } from "@/modulos/estadisticas";
import { exigir } from "@/sesion";
import {
  aula,
  BIMESTRES,
  etiquetaActuacion,
  GRAVEDADES,
  hoy,
  INSTANCIAS,
  SUBTIPOS_CORRECTIVA,
  SUBTIPOS_SANCION,
  type SubtipoCorrectiva,
  type SubtipoSancion,
} from "@/textos";

const MESES = {
  1: "Enero",
  2: "Febrero",
  3: "Marzo",
  4: "Abril",
  5: "Mayo",
  6: "Junio",
  7: "Julio",
  8: "Agosto",
  9: "Setiembre",
  10: "Octubre",
  11: "Noviembre",
  12: "Diciembre",
};
const DIAS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];

const suma = <T,>(filas: T[], valor: (f: T) => number) => filas.reduce((s, f) => s + valor(f), 0);
const porcentaje = (parte: number, todo: number) =>
  todo ? `${((parte / todo) * 100).toFixed(1).replace(".", ",")} %` : "—";

export const metadata: Metadata = { title: "Estadísticas" };

export default async function Estadisticas({ searchParams }: PageProps<"/estadisticas">) {
  const u = await exigir("ver_estadisticas");
  const p = await searchParams;
  const numero = (v: unknown, min: number, max: number) => {
    const n = Number(v);
    return Number.isInteger(n) && n >= min && n <= max ? n : undefined;
  };
  const f: Periodo = {
    anio: numero(p.anio, 2020, 2100) ?? Number(hoy().slice(0, 4)),
    bimestre: numero(p.bimestre, 1, 4) as NumeroBimestre | undefined,
    mes: numero(p.mes, 1, 12),
    grado: numero(p.grado, 1, 5),
    seccion: /^[a-z]{1,2}$/i.test(String(p.seccion ?? ""))
      ? String(p.seccion).toUpperCase()
      : undefined,
  };
  await registrar({ accion: "ver", usuarioId: u.id, tabla: "estadisticas", detalle: { ...f } });
  const [e, anios] = await Promise.all([estadisticas(u, f), aniosConDatos()]);

  const que = [
    f.bimestre && BIMESTRES[f.bimestre],
    f.mes && MESES[f.mes as keyof typeof MESES],
    f.anio,
    f.grado && f.seccion
      ? aula(f.grado, f.seccion)
      : f.grado
        ? `${f.grado}.° grado`
        : f.seccion && `Sección ${f.seccion}`,
  ].filter(Boolean);

  const atenciones = (estado: string) =>
    suma(
      e.atenciones.filter((a) => a.estado === estado),
      (a) => a.n,
    );
  const compromisos = e.actuaciones.filter((a) => a.tipo === "reunion_compromiso");
  const registros = suma(e.asistencia, (a) => a.registros);
  const faltas = suma(e.asistencia, (a) => a.faltas);
  const tardanzas = suma(e.asistencia, (a) => a.tardanzas);
  const meses = Object.keys(MESES).filter(
    (m) => f.anio < Number(hoy().slice(0, 4)) || Number(m) <= Number(hoy().slice(5, 7)),
  );

  const filasCorrectivas = Object.entries(e.medidas.correctivas)
    .map(([k, n]): [string, number] => [
      SUBTIPOS_CORRECTIVA[k as SubtipoCorrectiva] ?? k,
      n,
    ])
    .sort((a, b) => b[1] - a[1]);
  const filasSancionadoras = Object.entries(e.medidas.sancionadoras)
    .map(([k, n]): [string, number] => [SUBTIPOS_SANCION[k as SubtipoSancion] ?? k, n])
    .sort((a, b) => b[1] - a[1]);

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1>Estadísticas de convivencia · {que.join(" · ")}</h1>
          <p className="apagado">
            Datos agregados sin nombres. Excluye registros anulados y casos con conflicto de
            interés.
          </p>
        </div>
        <Imprimir tabla="estadisticas" />
      </div>

      <form className="tarjeta grid grid-cols-2 gap-3 sm:grid-cols-6 print:hidden">
        <select name="anio" aria-label="Año" defaultValue={f.anio} className="campo text-sm">
          <Opciones de={anios.map(String)} />
        </select>
        <select
          name="bimestre"
          aria-label="Bimestre"
          defaultValue={f.bimestre ?? ""}
          className="campo text-sm"
        >
          <Opciones de={BIMESTRES} vacia="Todos los bimestres" />
        </select>
        <select name="mes" aria-label="Mes" defaultValue={f.mes ?? ""} className="campo text-sm">
          <Opciones de={MESES} vacia="Todos los meses" />
        </select>
        <select
          name="grado"
          aria-label="Grado"
          defaultValue={f.grado ?? ""}
          className="campo text-sm"
        >
          <Opciones de={["1", "2", "3", "4", "5"]} vacia="Todos los grados" />
        </select>
        <input
          name="seccion"
          maxLength={2}
          placeholder="Sección"
          aria-label="Sección"
          defaultValue={f.seccion}
          className="campo text-sm"
        />
        <div className="col-span-2 flex items-center gap-3 sm:col-span-1">
          <button className="boton w-full">Filtrar</button>
          {(f.bimestre || f.mes || f.grado || f.seccion) && (
            <Link href={`/estadisticas?anio=${f.anio}`} className="enlace text-xs whitespace-nowrap">
              Limpiar
            </Link>
          )}
        </div>
      </form>

      <Grupo titulo="Incidencias por ámbito y gravedad">
        <Cifras
          cifras={[
            ["Total periodo", e.total],
            [
              f.bimestre
                ? "Mismo bimestre año anterior"
                : f.mes
                  ? "Mismo mes año anterior"
                  : "Año anterior",
              e.antes,
            ],
            ["Ámbito: Disciplina", e.porAmbito.disciplina],
            ["Ámbito: Protección", e.porAmbito.proteccion],
            ...Object.entries(GRAVEDADES).map(
              ([g, texto]) => [texto, e.porGravedad[g] ?? 0] as [string, number],
            ),
          ]}
        />
        {e.total > 0 && (
          <div className="grid gap-4 lg:grid-cols-2">
            <Barras
              titulo="Por tipo de incidencia"
              filas={Object.entries(e.porTipo).sort((a, b) => b[1] - a[1])}
            />
            {!f.mes && (
              <Barras
                titulo="Por mes"
                filas={meses.map((m) => [
                  MESES[Number(m) as keyof typeof MESES],
                  e.porMes[m] ?? 0,
                ])}
              />
            )}
            <Barras
              titulo="Por día de la semana"
              nota="Solo las que tienen fecha exacta del hecho."
              filas={[1, 2, 3, 4, 5, 6, 0]
                .filter((d) => (d > 0 && d < 6) || e.porDia[d])
                .map((d) => [DIAS[d], e.porDia[d] ?? 0])}
            />
            <Barras
              titulo="Por franja horaria"
              nota="Solo las que tienen hora registrada."
              filas={Object.entries(e.porHora)
                .sort((a, b) => a[0].localeCompare(b[0]))
                .map(([h, n]) => [`${h}:00 a ${h}:59`, n])}
            />
          </div>
        )}
      </Grupo>

      <Grupo titulo="Expedientes de atención, actuaciones y medidas">
        <Cifras
          cifras={[
            ["Atenciones abiertas", atenciones("abierta")],
            ["Atenciones cerradas", atenciones("cerrada")],
            ...Object.entries(INSTANCIAS).map(
              ([a, texto]) =>
                [
                  a === "comite" ? "A cargo del Comité" : `A cargo de ${texto}`,
                  suma(
                    e.atenciones.filter((x) => x.aCargo === a),
                    (x) => x.n,
                  ),
                ] as [string, number],
            ),
          ]}
        />
        <Cifras
          cifras={[
            [
              "Compromisos cumplidos",
              suma(
                compromisos.filter((c) => c.estado === "realizada"),
                (c) => c.n,
              ),
            ],
            [
              "Incumplidos",
              suma(
                compromisos.filter((c) => c.estado === "no_realizada"),
                (c) => c.n,
              ),
            ],
            [
              "Pendientes en plazo",
              suma(
                compromisos.filter((c) => c.estado === "pendiente" && !c.vencida),
                (c) => c.n,
              ),
            ],
            [
              "Vencidos",
              suma(
                compromisos.filter((c) => c.vencida),
                (c) => c.n,
              ),
            ],
          ]}
        />
        {(filasCorrectivas.length > 0 || filasSancionadoras.length > 0) && (
          <div className="grid gap-4 lg:grid-cols-2">
            <Barras
              titulo="Medidas correctivas aplicadas (8.3.1)"
              filas={filasCorrectivas}
            />
            <Barras
              titulo="Medidas sancionadoras aplicadas (8.3.2)"
              filas={filasSancionadoras}
            />
          </div>
        )}
        {e.actuaciones.length > 0 && (
          <Barras
            titulo="Actuaciones por tipo"
            filas={[...new Set(e.actuaciones.map((a) => a.tipo))]
              .map((t): [string, number] => [
                etiquetaActuacion(t),
                suma(
                  e.actuaciones.filter((a) => a.tipo === t),
                  (a) => a.n,
                ),
              ])
              .sort((a, b) => b[1] - a[1])}
          />
        )}
      </Grupo>

      <Grupo titulo="Reiteraciones y acumulación normativa">
        {e.reiteradas.length > 0 ? (
          <Barras
            titulo="Estudiantes que alcanzaron umbrales de reiteración en el periodo"
            filas={e.reiteradas.map((r) => [r.tipo, r.personas])}
          />
        ) : (
          <Vacio>Ningún estudiante superó los umbrales de reiteración en este periodo.</Vacio>
        )}
      </Grupo>

      <Grupo titulo="Asistencia escolar">
        {registros > 0 ? (
          <>
            <Cifras
              cifras={[
                ["Presentes", porcentaje(registros - faltas - tardanzas, registros)],
                ["Faltas", porcentaje(faltas, registros)],
                ["Tardanzas", porcentaje(tardanzas, registros)],
                [
                  "Justificadas",
                  porcentaje(
                    suma(e.asistencia, (a) => a.justificadas),
                    faltas + tardanzas,
                  ),
                ],
              ]}
            />
            <p className="apagado text-xs">
              «Justificadas» indica la proporción de faltas y tardanzas con justificación
              acreditada.
            </p>
          </>
        ) : (
          <Vacio>No hay registros de asistencia en este periodo.</Vacio>
        )}
      </Grupo>

      <Comparacion e={e} porMes={!f.mes} />
    </>
  );
}

function Comparacion({
  e,
  porMes,
}: {
  e: Awaited<ReturnType<typeof estadisticas>>;
  porMes: boolean;
}) {
  const tabla = (
    titulo: string,
    filas: { texto: string; incidencias: number; dias: typeof e.asistencia }[],
  ) => (
    <div className="tarjeta overflow-x-auto p-0">
      <table className="w-full text-right text-sm [&_td]:px-3 [&_td]:py-2 [&_th]:px-3 [&_th]:py-2">
        <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600">
          <tr>
            <th className="w-full text-left font-semibold">{titulo}</th>
            <th>Incidencias</th>
            <th>Faltas</th>
            <th>Tardanzas</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200">
          {filas.map((x) => {
            const n = suma(x.dias, (d) => d.registros);
            return (
              <tr key={x.texto}>
                <th className="text-left font-medium whitespace-nowrap">{x.texto}</th>
                <td className="tabular-nums">{x.incidencias}</td>
                <td className="whitespace-nowrap tabular-nums">
                  {porcentaje(
                    suma(x.dias, (d) => d.faltas),
                    n,
                  )}
                </td>
                <td className="whitespace-nowrap tabular-nums">
                  {porcentaje(
                    suma(x.dias, (d) => d.tardanzas),
                    n,
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );

  const aulas = [
    ...new Set([...e.porAula, ...e.asistencia].map((a) => aula(a.grado, a.seccion))),
  ].sort();
  if (aulas.length === 0) return null;

  return (
    <Grupo titulo="Comparación por sección y mes">
      <div className="grid items-start gap-4 lg:grid-cols-2">
        {tabla(
          "Sección",
          aulas.map((texto) => ({
            texto,
            incidencias: suma(
              e.porAula.filter((a) => aula(a.grado, a.seccion) === texto),
              (a) => a.n,
            ),
            dias: e.asistencia.filter((a) => aula(a.grado, a.seccion) === texto),
          })),
        )}
        {porMes &&
          tabla(
            "Mes",
            Object.entries(MESES)
              .map(([m, texto]) => ({
                texto,
                incidencias: e.porMes[m] ?? 0,
                dias: e.asistencia.filter((a) => a.mes === Number(m)),
              }))
              .filter((x) => x.incidencias > 0 || x.dias.length > 0),
          )}
      </div>
      <p className="apagado text-xs">
        Una incidencia con estudiantes de varias secciones se contabiliza en cada sección
        involucrada.
      </p>
    </Grupo>
  );
}

const Grupo = ({ titulo, children }: { titulo: string; children: ReactNode }) => (
  <section className="space-y-3">
    <h2>{titulo}</h2>
    {children}
  </section>
);

const Cifras = ({ cifras }: { cifras: [string, number | string][] }) => (
  <dl className="grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fit,minmax(8.5rem,1fr))]">
    {cifras.map(([texto, valor]) => (
      <div key={texto} className="tarjeta flex flex-col-reverse justify-end p-3.5">
        <dt className="apagado text-xs">{texto}</dt>
        <dd className="text-2xl font-semibold tabular-nums">{valor}</dd>
      </div>
    ))}
  </dl>
);

function Barras({
  titulo,
  nota,
  filas,
}: {
  titulo: string;
  nota?: string;
  filas: [string, number][];
}) {
  const mayor = Math.max(1, ...filas.map(([, n]) => n));
  return (
    <figure className="tarjeta break-inside-avoid">
      <figcaption className="mb-3 text-sm font-semibold text-slate-900">{titulo}</figcaption>
      {filas.length === 0 && <p className="apagado">Sin datos en este periodo.</p>}
      <ul className="space-y-2 text-sm">
        {filas.map(([texto, n]) => (
          <li key={texto} className="grid grid-cols-[minmax(0,13rem)_1fr] items-center gap-x-3">
            <span className="text-xs sm:text-sm">{texto}</span>
            <span className="flex items-center gap-2">
              <span
                aria-hidden
                className="h-3 rounded-r bg-marca print:border-y-6 print:border-marca"
                style={{ width: `${(n / mayor) * 85}%`, minWidth: n ? 3 : 0 }}
              />
              <span className="text-xs font-medium tabular-nums">{n}</span>
            </span>
          </li>
        ))}
      </ul>
      {nota && <p className="apagado mt-3 text-xs">{nota}</p>}
    </figure>
  );
}
