import { and, count, desc, eq, gte, lte, sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import {
  actuacion,
  asistencia,
  atencion,
  incidencia,
  matricula,
  participante,
} from "@/db/esquema";
import { casoDeAtencion, casoDeIncidencia } from "@/modulos/acceso";
import { listarBimestres, type NumeroBimestre } from "@/modulos/calendario";
import { ambitoDe, tiposDe } from "@/modulos/incidencias";
import type { Usuario } from "@/permisos";
import { hoy } from "@/textos";

// Solo totales: ninguna consulta de este archivo devuelve nombres ni relatos.

export type Periodo = {
  anio: number;
  bimestre?: NumeroBimestre;
  mes?: number;
  grado?: number;
  seccion?: string;
};

type Rango = { desde: string; hasta: string };

/** La fecha del hecho; si no se conoce, la de registro. */
const FECHA = sql`coalesce("incidencia"."fecha", ("incidencia"."creado_en" at time zone 'America/Lima')::date)`;

async function resolverRango({ anio, bimestre, mes }: Periodo): Promise<Rango> {
  const dos = (n: number) => String(n).padStart(2, "0");
  let desde = `${anio}-${dos(mes ?? 1)}-01`;
  let hasta = `${anio}-${dos(mes ?? 12)}-${dos(new Date(anio, mes ?? 12, 0).getDate())}`;
  if (bimestre) {
    const tramo = (await listarBimestres(anio)).bimestres.find((b) => b.numero === bimestre);
    if (tramo) {
      if (!mes) return { desde: tramo.inicio, hasta: tramo.fin };
      if (tramo.inicio > desde) desde = tramo.inicio;
      if (tramo.fin < hasta) hasta = tramo.fin;
    }
  }
  return { desde, hasta };
}

const entre = (fecha: SQL, r: Rango) => sql`${fecha} between ${r.desde} and ${r.hasta}`;

/** Filtro de grado y sección sobre un alias que tenga esas columnas. */
const delAula = (alias: "p" | "m", f: Periodo) =>
  sql`(${f.grado ?? null}::int is null or ${sql.raw(alias)}.grado = ${f.grado ?? null}::int)
    and (${f.seccion ?? null}::text is null or ${sql.raw(alias)}.seccion = ${f.seccion ?? null}::text)`;

/**
 * Lo anulado no cuenta (RN-05). Tampoco los casos en los que el propio usuario participa: un
 * total también podría revelarle que existen (RN-10).
 */
const incidenciaContada = (u: Usuario, f: Periodo) =>
  and(
    sql`"incidencia"."estado" <> 'anulada'`,
    sql`("incidencia"."creado_por" = ${u.id} or not ${casoDeIncidencia(u).implicado})`,
    f.grado || f.seccion
      ? sql`exists (select 1 from participante p
          where p.incidencia_id = "incidencia"."id" and ${delAula("p", f)})`
      : undefined,
  );

const atencionContada = (u: Usuario, f: Periodo) =>
  and(
    sql`not ${casoDeAtencion(u).implicado}`,
    f.grado || f.seccion
      ? sql`exists (select 1 from participante p
          join atencion_incidencia v on v.incidencia_id = p.incidencia_id and not v.es_referencia
          where v.atencion_id = "atencion"."id" and ${delAula("p", f)})`
      : undefined,
  );

const contar = (valores: string[]) => {
  const n: Record<string, number> = {};
  for (const v of valores) n[v] = (n[v] ?? 0) + 1;
  return n;
};

export async function estadisticas(u: Usuario, f: Periodo) {
  const [rango, rangoAnterior] = await Promise.all([
    resolverRango(f),
    resolverRango({ ...f, anio: f.anio - 1 }),
  ]);

  const [filas, [{ antes }], porAula, atenciones, actuaciones, medidasAplicadas, reiteradas, dias] =
    await Promise.all([
      db
        .select({
          tipos: tiposDe,
          ambito: ambitoDe,
          gravedad: incidencia.gravedad,
          fecha: sql<string>`${FECHA}::text`,
          conFecha: sql<boolean>`"incidencia"."fecha" is not null`,
          hora: incidencia.hora,
        })
        .from(incidencia)
        .where(and(incidenciaContada(u, f), entre(FECHA, rango))),
      db
        .select({ antes: count() })
        .from(incidencia)
        .where(and(incidenciaContada(u, f), entre(FECHA, rangoAnterior))),
      db
        .select({
          grado: participante.grado,
          seccion: participante.seccion,
          n: sql<number>`count(distinct "incidencia"."id")::int`,
        })
        .from(incidencia)
        .innerJoin(participante, eq(participante.incidenciaId, incidencia.id))
        .where(
          and(
            incidenciaContada(u, f),
            entre(FECHA, rango),
            sql`"participante"."grado" is not null`,
            f.grado ? eq(participante.grado, f.grado) : undefined,
            f.seccion ? eq(participante.seccion, f.seccion) : undefined,
          ),
        )
        .groupBy(participante.grado, participante.seccion),
      db
        .select({ estado: atencion.estado, aCargo: atencion.aCargo, n: count() })
        .from(atencion)
        .where(
          and(
            atencionContada(u, f),
            entre(sql`("atencion"."creado_en" at time zone 'America/Lima')::date`, rango),
          ),
        )
        .groupBy(atencion.estado, atencion.aCargo),
      actuacionesDelPeriodo(u, f, rango),
      medidasDelPeriodo(u, f, rango),
      reiteraciones(u, f, rango),
      asistenciaDelPeriodo(f, rango),
    ]);

  const ambitos = contar(filas.map((i) => i.ambito));
  const correctivas: Record<string, number> = {};
  const sancionadoras: Record<string, number> = {};
  for (const m of medidasAplicadas) {
    if (!m.subtipo) continue;
    if (m.tipo === "medida_correctiva") correctivas[m.subtipo] = m.n;
    else if (m.tipo === "medida_sancionadora") sancionadoras[m.subtipo] = m.n;
  }

  return {
    total: filas.length,
    antes,
    porTipo: contar(filas.flatMap((i) => i.tipos)),
    porAmbito: {
      disciplina: ambitos.disciplina ?? 0,
      proteccion: ambitos.proteccion ?? 0,
    },
    porGravedad: contar(filas.map((i) => i.gravedad)),
    porMes: contar(filas.map((i) => String(Number(i.fecha.slice(5, 7))))),
    /** 0 es domingo. Solo las que tienen la fecha del hecho. */
    porDia: contar(
      filas.filter((i) => i.conFecha).map((i) => String(new Date(`${i.fecha}T12:00:00Z`).getUTCDay())),
    ),
    porHora: contar(filas.flatMap((i) => (i.hora ? [i.hora.slice(0, 2)] : []))),
    porAula,
    atenciones,
    actuaciones,
    medidas: { correctivas, sancionadoras },
    reiteradas,
    asistencia: dias,
  };
}

const actuacionesContadas = (u: Usuario, f: Periodo, r: Rango) =>
  and(
    gte(actuacion.fecha, r.desde),
    lte(actuacion.fecha, r.hasta),
    sql`("actuacion"."incidencia_id" in
        (select "incidencia"."id" from ${incidencia} where ${incidenciaContada(u, f)})
      or "actuacion"."atencion_id" in
        (select "atencion"."id" from ${atencion} where ${atencionContada(u, f)}))`,
  );

const actuacionesDelPeriodo = (u: Usuario, f: Periodo, r: Rango) =>
  db
    .select({
      tipo: actuacion.tipo,
      estado: actuacion.estado,
      vencida: sql<boolean>`("actuacion"."estado" = 'pendiente' and "actuacion"."fecha" < ${hoy()})`,
      n: count(),
    })
    .from(actuacion)
    .where(actuacionesContadas(u, f, r))
    .groupBy(sql`1, 2, 3`)
    .orderBy(desc(count()));

const medidasDelPeriodo = (u: Usuario, f: Periodo, r: Rango) =>
  db
    .select({
      tipo: actuacion.tipo,
      subtipo: sql<string | null>`"actuacion"."datos"->>'subtipo'`,
      n: count(),
    })
    .from(actuacion)
    .where(
      and(
        actuacionesContadas(u, f, r),
        eq(actuacion.estado, "realizada"),
        sql`"actuacion"."tipo" in ('medida_correctiva', 'medida_sancionadora')`,
      ),
    )
    .groupBy(sql`1, 2`);

/**
 * Cuántas personas llegaron en el periodo a las repeticiones configuradas (en días, bimestre o año),
 * incluidas las acumulaciones normativas de tardanzas por bimestre (> 3) y faltas leves en el año (3+).
 */
async function reiteraciones(u: Usuario, f: Periodo, r: Rango) {
  const { bimestres } = await listarBimestres(f.anio);
  const bims = sql.join(
    bimestres.map((b) => sql`(${b.numero}::int, ${b.inicio}::date, ${b.fin}::date)`),
    sql`, `,
  );

  const { rows } = await db.execute(sql`
    with tramos(numero, inicio, fin) as (values ${bims})
    select tipo, count(distinct persona)::int personas from (
      select t.nombre tipo, p.persona_id persona, ${FECHA} fecha,
        case t.ventana
          when 'dias' then ${FECHA} - lag(${FECHA}, t.veces - 1)
            over (partition by p.persona_id, t.id, p.papel order by ${FECHA}) < t.dias
          when 'bimestre' then tb.numero is not null and row_number()
            over (partition by p.persona_id, t.id, p.papel, tb.numero order by ${FECHA}) >= t.veces
          when 'anio' then row_number()
            over (partition by p.persona_id, t.id, p.papel, extract(year from ${FECHA}) order by ${FECHA}) >= t.veces
        end seguidas
      from ${incidencia}
      join incidencia_tipo it on it.incidencia_id = "incidencia"."id"
      join tipo_incidencia t on t.id = it.tipo_id
      join participante p on p.incidencia_id = "incidencia"."id"
      left join tramos tb on ${FECHA} between tb.inicio and tb.fin
      where t.cuenta = 'incidencias' and t.veces is not null
        and p.persona_id is not null
        and p.papel in ('presunto_responsable', 'afectado')
        and ${delAula("p", f)} and ${incidenciaContada(u, f)}
      union all
      select t.nombre, m.persona_id, a.fecha,
        case t.ventana
          when 'dias' then a.fecha - lag(a.fecha, t.veces - 1)
            over (partition by m.persona_id, t.id order by a.fecha) < t.dias
          when 'bimestre' then tb.numero is not null and row_number()
            over (partition by m.persona_id, t.id, tb.numero order by a.fecha) >= t.veces
          when 'anio' then row_number()
            over (partition by m.persona_id, t.id, m.anio order by a.fecha) >= t.veces
        end
      from asistencia a
      join matricula m on m.id = a.matricula_id
      join tipo_incidencia t on t.activo and t.veces is not null and
        ((t.cuenta = 'tardanzas' and a.estado = 'tardanza') or (t.cuenta = 'faltas' and a.estado = 'ausente'))
      left join tramos tb on a.fecha between tb.inicio and tb.fin
      where not a.justificada and ${delAula("m", f)}
      union all
      select 'Acumulación de faltas leves disciplinarias (3+ en el año)', p.persona_id, ${FECHA},
        dense_rank() over (
          partition by p.persona_id, extract(year from ${FECHA})
          order by "incidencia"."id") >= 3
      from ${incidencia}
      join participante p on p.incidencia_id = "incidencia"."id"
      where "incidencia"."gravedad" = 'leve'
        and p.persona_id is not null and p.papel = 'presunto_responsable'
        and exists (select 1 from incidencia_tipo it join tipo_incidencia t on t.id = it.tipo_id
          where it.incidencia_id = "incidencia"."id" and t.ambito = 'disciplina')
        and ${delAula("p", f)} and ${incidenciaContada(u, f)}
    ) x where seguidas and ${entre(sql`fecha`, r)}
    group by tipo order by 2 desc, 1`);
  return rows as { tipo: string; personas: number }[];
}

const asistenciaDelPeriodo = (f: Periodo, r: Rango) =>
  db
    .select({
      grado: matricula.grado,
      seccion: matricula.seccion,
      mes: sql<number>`extract(month from "asistencia"."fecha")::int`,
      registros: count(),
      faltas: sql<number>`(count(*) filter (where "asistencia"."estado" = 'ausente'))::int`,
      tardanzas: sql<number>`(count(*) filter (where "asistencia"."estado" = 'tardanza'))::int`,
      justificadas: sql<number>`(count(*) filter (where "asistencia"."justificada"))::int`,
    })
    .from(asistencia)
    .innerJoin(matricula, eq(matricula.id, asistencia.matriculaId))
    .where(
      and(
        gte(asistencia.fecha, r.desde),
        lte(asistencia.fecha, r.hasta),
        f.grado ? eq(matricula.grado, f.grado) : undefined,
        f.seccion ? eq(matricula.seccion, f.seccion) : undefined,
      ),
    )
    .groupBy(sql`1, 2, 3`);

/** Años con matrícula, y el actual. */
export async function aniosConDatos() {
  const filas = await db.selectDistinct({ anio: matricula.anio }).from(matricula);
  const actual = Number(hoy().slice(0, 4));
  return [...new Set([actual, ...filas.map((f) => f.anio)])].sort((a, b) => b - a);
}
