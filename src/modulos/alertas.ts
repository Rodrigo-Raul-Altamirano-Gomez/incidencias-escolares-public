import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { atencion, incidencia, tipoIncidencia, usuario } from "@/db/esquema";
import { atencionVisible, incidenciaVisible } from "@/modulos/acceso";
import { bimestreVigente, listarBimestres } from "@/modulos/calendario";
import type { Usuario } from "@/permisos";
import { BIMESTRES, hoy } from "@/textos";

export type Alerta = {
  personaId: number;
  nombre: string;
  tipoId: number | null;
  tipo: string;
  clase: "tipo" | "tardanzas_bimestre" | "leves_acumuladas" | "suspensiones_acumuladas";
  cuenta: "incidencias" | "tardanzas" | "faltas" | "suspensiones";
  papel: "presunto_responsable" | "afectado" | null;
  veces: number;
  dias: number | null;
  periodo: string;
  comunicadasFamilia: number;
  preventiva: boolean;
  detalle: string;
  /** La más reciente, para abrir la atención desde ella. */
  incidenciaId: number | null;
  /** Atención relacionada cuando la alerta proviene de sanciones ya impuestas. */
  atencionId: number | null;
};

const FECHA_INC = sql`coalesce(${incidencia.fecha}, (${incidencia.creadoEn} at time zone 'America/Lima')::date)`;

/**
 * Alertas dinámicas de reiteración y escalamiento según el DS 021-2026-MINEDU (RF-25, RN-13, RN-15):
 * 1. Reiteraciones configuradas por tipo (en días, bimestre o año escolar).
 * 2. Tardanzas injustificadas en el bimestre vigente: 3 (aviso preventivo) y 4+ (falta grave 7.3.1.d).
 * 3. Acumulación de 3+ faltas leves disciplinarias en el bimestre (8.3.2.a) o en el año (7.3.1.b),
 *    excluyendo siempre los hechos de Protección (RN-15) e indicando cuántas tienen aviso a familia.
 * 4. Acumulación de 2 o 3+ suspensiones temporales en el año escolar (8.3.2.b y 8.3.2.c).
 *
 * No se guardan en disco: desaparecen solas al atender el caso o cambiar el periodo.
 */
export async function alertasPara(u: Usuario, fechaRef = hoy()): Promise<Alerta[]> {
  if (!u.activo) return [];
  const esToe = u.funcion === "toe";
  const esDirector = u.funcion === "director";
  if (!esToe && !esDirector) return [];

  let veOperativas = esToe;
  if (!esToe && esDirector) {
    const [toeActivo] = await db
      .select({ id: usuario.id })
      .from(usuario)
      .where(and(eq(usuario.funcion, "toe"), eq(usuario.activo, true)))
      .limit(1);
    veOperativas = !toeActivo;
  }

  const anio = Number(fechaRef.slice(0, 4));
  const { bimestres } = await listarBimestres(anio);
  const bim = bimestreVigente(bimestres, fechaRef);
  const inicioAnio = `${anio}-01-01`;
  const finAnio = `${anio}-12-31`;
  const nombreBim = BIMESTRES[bim.numero];

  const [tiposEspeciales, porTipo, tardanzas, leves, suspensiones] = await Promise.all([
    db
      .select({ id: tipoIncidencia.id, nombre: tipoIncidencia.nombre, codigo: tipoIncidencia.codigoNorma })
      .from(tipoIncidencia)
      .where(sql`${tipoIncidencia.codigoNorma} in ('7.3.1.b', '7.3.1.d')`),
    veOperativas ? alertasPorTipo(u, fechaRef, bim, inicioAnio, finAnio) : Promise.resolve([]),
    veOperativas ? alertasTardanzasBimestre(u, bim) : Promise.resolve([]),
    veOperativas ? alertasLevesAcumuladas(u, bim, inicioAnio, finAnio) : Promise.resolve([]),
    alertasSuspensionesAnuales(u, inicioAnio, finAnio),
  ]);

  const tipoTardanza = tiposEspeciales.find((t) => t.codigo === "7.3.1.d");
  const tipoReincidenciaLeve = tiposEspeciales.find((t) => t.codigo === "7.3.1.b");

  const resultado: Alerta[] = [
    ...porTipo.map((r): Alerta => {
      const periodo =
        r.ventana === "dias"
          ? `${r.dias} días`
          : r.ventana === "bimestre"
            ? `el ${nombreBim}`
            : `el año escolar ${anio}`;
      const que =
        r.cuenta === "incidencias"
          ? `${r.papel === "afectado" ? "Afectado" : "Presunto responsable"} ${r.veces} veces`
          : `${r.veces} ${r.cuenta} sin justificar`;
      return {
        personaId: r.personaId,
        nombre: r.nombre,
        tipoId: r.tipoId,
        tipo: r.tipo,
        clase: "tipo",
        cuenta: r.cuenta,
        papel: r.papel,
        veces: r.veces,
        dias: r.ventana === "dias" ? r.dias : null,
        periodo,
        comunicadasFamilia: 0,
        preventiva: false,
        detalle: `${que} en ${periodo}`,
        incidenciaId: r.incidenciaId,
        atencionId: null,
      };
    }),
    ...tardanzas.flatMap((t): Alerta[] => {
      const preventiva = t.veces === 3;
      if (preventiva && t.comunicadasFamilia > 0) return [];
      const avisoFamilia =
        t.comunicadasFamilia > 0
          ? "con comunicación previa a la familia"
          : "sin constancia de aviso previo a la familia";
      return [
        {
          personaId: t.personaId,
          nombre: t.nombre,
          tipoId: tipoTardanza?.id ?? null,
          tipo: preventiva
            ? "Tardanzas en el bimestre (aviso preventivo)"
            : (tipoTardanza?.nombre ?? "Tardanza reiterada injustificada"),
          clase: "tardanzas_bimestre",
          cuenta: "tardanzas",
          papel: "presunto_responsable",
          veces: t.veces,
          dias: null,
          periodo: `el ${nombreBim}`,
          comunicadasFamilia: t.comunicadasFamilia,
          preventiva,
          detalle: preventiva
            ? `3 tardanzas sin justificar en el ${nombreBim}: comunica formalmente a la familia (7.3.1.d)`
            : `${t.veces} tardanzas sin justificar en el ${nombreBim} (${avisoFamilia})`,
          incidenciaId: null,
          atencionId: null,
        },
      ];
    }),
    ...leves.map((l): Alerta => {
      const enBimestre = l.enBimestre >= 3;
      const periodo = enBimestre ? `el ${nombreBim}` : `el año escolar ${anio}`;
      const cuantas = enBimestre ? l.enBimestre : l.enAnio;
      const aviso =
        l.comunicadasFamilia > 0
          ? `${l.comunicadasFamilia} con aviso a familia`
          : "sin constancia de aviso a familia";
      return {
        personaId: l.personaId,
        nombre: l.nombre,
        tipoId: tipoReincidenciaLeve?.id ?? null,
        tipo: enBimestre
          ? "Acumulación de faltas leves en el bimestre (8.3.2.a)"
          : (tipoReincidenciaLeve?.nombre ?? "Reincidencia en faltas leves (7.3.1.b)"),
        clase: "leves_acumuladas",
        cuenta: "incidencias",
        papel: "presunto_responsable",
        veces: cuantas,
        dias: null,
        periodo,
        comunicadasFamilia: l.comunicadasFamilia,
        preventiva: false,
        detalle: `${cuantas} faltas leves disciplinarias en ${periodo} (${aviso})`,
        incidenciaId: l.incidenciaId,
        atencionId: null,
      };
    }),
    ...suspensiones.map((s): Alerta => {
      const paraExpulsion = s.veces >= 3;
      return {
        personaId: s.personaId,
        nombre: s.nombre,
        tipoId: null,
        tipo: paraExpulsion
          ? "Acumulación de 3 suspensiones en el año (8.3.2.c)"
          : "Acumulación de 2 suspensiones en el año (8.3.2.b)",
        clase: "suspensiones_acumuladas",
        cuenta: "suspensiones",
        papel: "presunto_responsable",
        veces: s.veces,
        dias: null,
        periodo: `el año escolar ${anio}`,
        comunicadasFamilia: 0,
        preventiva: false,
        detalle: paraExpulsion
          ? `${s.veces} suspensiones temporales en ${anio}: corresponde evaluar separación definitiva`
          : `2 suspensiones temporales en ${anio}: corresponde evaluar matrícula condicional`,
        incidenciaId: s.incidenciaId,
        atencionId: s.atencionId,
      };
    }),
  ];

  const orden = (a: Alerta, b: Alerta) =>
    a.tipo.localeCompare(b.tipo, "es") || a.nombre.localeCompare(b.nombre, "es");
  return resultado.sort(orden);
}

type FilaPorTipo = {
  personaId: number;
  nombre: string;
  tipoId: number;
  tipo: string;
  cuenta: "incidencias" | "tardanzas" | "faltas";
  ventana: "dias" | "bimestre" | "anio";
  papel: "presunto_responsable" | "afectado" | null;
  veces: number;
  dias: number | null;
  incidenciaId: number | null;
};

async function alertasPorTipo(
  u: Usuario,
  dia: string,
  bim: { inicio: string; fin: string },
  inicioAnio: string,
  finAnio: string,
): Promise<FilaPorTipo[]> {
  const enVentana = (fechaCol: ReturnType<typeof sql>) => sql`(
    (t.ventana = 'dias' and ${fechaCol} > ${dia}::date - t.dias)
    or (t.ventana = 'bimestre' and ${fechaCol} between ${bim.inicio} and ${bim.fin})
    or (t.ventana = 'anio' and ${fechaCol} between ${inicioAnio} and ${finAnio}))`;

  const { rows } = await db.execute(sql`
    select p.persona_id "personaId", q.nombre, t.id "tipoId", t.nombre tipo, t.cuenta::text,
      t.ventana::text, p.papel::text, count(distinct ${incidencia.id})::int veces, t.dias,
      max(${incidencia.id}) "incidenciaId"
    from ${incidencia}
    join incidencia_tipo it on it.incidencia_id = ${incidencia.id}
    join tipo_incidencia t on t.id = it.tipo_id
    join participante p on p.incidencia_id = ${incidencia.id}
    join persona q on q.id = p.persona_id
    where t.cuenta = 'incidencias' and t.veces is not null
      and coalesce(t.codigo_norma, '') not in ('7.3.1.b', '7.3.1.d')
      and ${incidencia.estado} in ('registrada', 'cerrada')
      and p.papel in ('presunto_responsable', 'afectado')
      and p.persona_id <> ${u.personaId}
      and ${enVentana(FECHA_INC)}
      and not exists (select 1 from atencion_incidencia v
        where v.incidencia_id = ${incidencia.id} and not v.es_referencia)
      and ${incidenciaVisible(u)}
    group by p.persona_id, q.nombre, t.id, p.papel
    having count(distinct ${incidencia.id}) >= t.veces
    union all
    select m.persona_id, q.nombre, t.id, t.nombre, t.cuenta::text,
      t.ventana::text, null, count(*)::int, t.dias, null
    from asistencia a
    join matricula m on m.id = a.matricula_id
    join persona q on q.id = m.persona_id
    join tipo_incidencia t on t.activo and t.veces is not null
      and coalesce(t.codigo_norma, '') <> '7.3.1.d'
      and ((t.cuenta = 'tardanzas' and a.estado = 'tardanza')
        or (t.cuenta = 'faltas' and a.estado = 'ausente'))
    where not a.justificada
      and m.persona_id <> ${u.personaId}
      and ${enVentana(sql`a.fecha`)}
      and not exists (select 1 from incidencia i
        join incidencia_tipo it on it.incidencia_id = i.id
        join participante p on p.incidencia_id = i.id
        where it.tipo_id = t.id and p.persona_id = m.persona_id and i.estado <> 'anulada'
          and ${enVentana(sql`coalesce(i.fecha, (i.creado_en at time zone 'America/Lima')::date)`)})
    group by m.persona_id, q.nombre, t.id
    having count(*) >= t.veces`);
  return rows as FilaPorTipo[];
}

async function alertasTardanzasBimestre(
  u: Usuario,
  bim: { inicio: string; fin: string },
): Promise<{ personaId: number; nombre: string; veces: number; comunicadasFamilia: number }[]> {
  const { rows } = await db.execute(sql`
    select m.persona_id "personaId", q.nombre, count(*)::int veces,
      (select count(*)::int from actuacion c
        where c.comunicado_familia and c.estado = 'realizada'
          and c.fecha between ${bim.inicio} and ${bim.fin}
          and (c.persona_id = m.persona_id
            or exists (select 1 from participante p where p.incidencia_id = c.incidencia_id and p.persona_id = m.persona_id))) "comunicadasFamilia"
    from asistencia a
    join matricula m on m.id = a.matricula_id
    join persona q on q.id = m.persona_id
    where a.estado = 'tardanza' and not a.justificada
      and m.persona_id <> ${u.personaId}
      and a.fecha between ${bim.inicio} and ${bim.fin}
      and not exists (
        select 1 from incidencia i
        join incidencia_tipo it on it.incidencia_id = i.id
        join tipo_incidencia t on t.id = it.tipo_id
        join participante p on p.incidencia_id = i.id
        where t.codigo_norma = '7.3.1.d' and p.persona_id = m.persona_id and i.estado <> 'anulada'
          and coalesce(i.fecha, (i.creado_en at time zone 'America/Lima')::date)
            between ${bim.inicio} and ${bim.fin})
    group by m.persona_id, q.nombre
    having count(*) >= 3`);
  return rows as { personaId: number; nombre: string; veces: number; comunicadasFamilia: number }[];
}

async function alertasLevesAcumuladas(
  u: Usuario,
  bim: { inicio: string; fin: string },
  inicioAnio: string,
  finAnio: string,
): Promise<{
  personaId: number;
  nombre: string;
  enAnio: number;
  enBimestre: number;
  comunicadasFamilia: number;
  incidenciaId: number | null;
}[]> {
  const { rows } = await db.execute(sql`
    with acumuladas as (
      select p.persona_id "personaId", q.nombre,
        count(distinct ${incidencia.id})::int "enAnio",
        count(distinct ${incidencia.id}) filter (
          where ${FECHA_INC} between ${bim.inicio} and ${bim.fin})::int "enBimestre",
        count(distinct ${incidencia.id}) filter (where exists (
          select 1 from actuacion c where c.incidencia_id = ${incidencia.id}
            and c.comunicado_familia and c.estado = 'realizada'))::int "comunicadasFamilia",
        max(${incidencia.id}) filter (where not exists (
          select 1 from atencion_incidencia v
          where v.incidencia_id = ${incidencia.id} and not v.es_referencia)) "incidenciaId",
        max(${FECHA_INC}) "ultimaFecha"
      from ${incidencia}
      join participante p on p.incidencia_id = ${incidencia.id}
      join persona q on q.id = p.persona_id
      where ${incidencia.gravedad} = 'leve'
        and ${incidencia.estado} in ('registrada', 'cerrada')
        and p.papel = 'presunto_responsable'
        and p.persona_id <> ${u.personaId}
        and ${FECHA_INC} between ${inicioAnio} and ${finAnio}
        and exists (select 1 from incidencia_tipo it join tipo_incidencia t on t.id = it.tipo_id
          where it.incidencia_id = ${incidencia.id} and t.ambito = 'disciplina')
        and ${incidenciaVisible(u)}
      group by p.persona_id, q.nombre
      having count(distinct ${incidencia.id}) >= 3
    )
    select "personaId", nombre, "enAnio", "enBimestre", "comunicadasFamilia", "incidenciaId"
    from acumuladas
    where "incidenciaId" is not null
      and not exists (
        select 1 from incidencia r
        join incidencia_tipo rt on rt.incidencia_id = r.id
        join tipo_incidencia t on t.id = rt.tipo_id
        join participante rp on rp.incidencia_id = r.id
        where t.codigo_norma = '7.3.1.b' and rp.persona_id = acumuladas."personaId"
          and r.estado <> 'anulada'
          and coalesce(r.fecha, (r.creado_en at time zone 'America/Lima')::date) >= acumuladas."ultimaFecha")`);
  return rows as {
    personaId: number;
    nombre: string;
    enAnio: number;
    enBimestre: number;
    comunicadasFamilia: number;
    incidenciaId: number | null;
  }[];
}

async function alertasSuspensionesAnuales(
  u: Usuario,
  inicioAnio: string,
  finAnio: string,
): Promise<{
  personaId: number;
  nombre: string;
  veces: number;
  incidenciaId: number | null;
  atencionId: number | null;
}[]> {
  const casoVisible = sql`(
    (c.atencion_id is not null and exists (
      select 1 from ${atencion} where ${atencion.id} = c.atencion_id and ${atencionVisible(u)}))
    or (c.incidencia_id is not null and exists (
      select 1 from ${incidencia} where ${incidencia.id} = c.incidencia_id
        and ${incidencia.estado} <> 'anulada' and ${incidenciaVisible(u)})))`;

  const { rows } = await db.execute(sql`
    with acumuladas as (
      select c.persona_id "personaId", q.nombre, count(*)::int veces,
        max(c.incidencia_id) "incidenciaId", max(c.atencion_id) "atencionId",
        max(c.fecha) "ultimaFecha"
      from actuacion c
      join persona q on q.id = c.persona_id
      where c.tipo = 'medida_sancionadora' and c.estado = 'realizada'
        and c.datos->>'subtipo' = 'suspension_temporal'
        and c.persona_id is not null and c.persona_id <> ${u.personaId}
        and c.fecha between ${inicioAnio} and ${finAnio}
        and ${casoVisible}
      group by c.persona_id, q.nombre
      having count(*) >= 2
    )
    select "personaId", nombre, veces, "incidenciaId", "atencionId"
    from acumuladas
    where not exists (
      select 1 from actuacion s
      where s.persona_id = acumuladas."personaId"
        and s.tipo = 'medida_sancionadora' and s.estado = 'realizada'
        and s.fecha >= acumuladas."ultimaFecha"
        and (
          (acumuladas.veces = 2 and s.datos->>'subtipo' in ('matricula_condicional', 'separacion_definitiva'))
          or (acumuladas.veces >= 3 and s.datos->>'subtipo' = 'separacion_definitiva')))`);
  return rows as {
    personaId: number;
    nombre: string;
    veces: number;
    incidenciaId: number | null;
    atencionId: number | null;
  }[];
}
