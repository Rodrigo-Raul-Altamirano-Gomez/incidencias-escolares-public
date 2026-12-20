import { sql, type SQL } from "drizzle-orm";
import { atencion, incidencia } from "@/db/esquema";
import type { Usuario } from "@/permisos";

// Traducción a SQL de las reglas de acceso. Toda lectura de incidencias o atenciones
// pasa por incidenciaVisible() o atencionVisible().

/** La persona participa, salvo como testigo, en alguna de esas incidencias (RN-10). */
const implicado = (persona: SQL | number, incidencias: SQL) => sql`exists (
  select 1 from participante p
  where p.incidencia_id in (${incidencias})
    and p.persona_id = ${persona} and p.papel <> 'testigo')`;

const hayLibre = (funcion: "toe" | "director", incidencias: SQL) => sql<boolean>`exists (
  select 1 from usuario l
  where l.activo and l.funcion = ${funcion}
    and not ${implicado(sql`l.persona_id`, incidencias)})`;

/** Incidencias que forman parte de una atención (no las de referencia). */
const objetos = (atencionId: SQL) => sql`
  select o.incidencia_id from atencion_incidencia o
  where o.atencion_id = ${atencionId} and not o.es_referencia`;

const ID_INCIDENCIA = sql`"incidencia"."id"`;
const ID_ATENCION = sql`"atencion"."id"`;

/** La incidencia y, si está en una atención, las demás de ese caso. */
const delMismoCaso = sql`
  select ${ID_INCIDENCIA}
  union select b.incidencia_id from atencion_incidencia a
  join atencion_incidencia b on b.atencion_id = a.atencion_id and not b.es_referencia
  where a.incidencia_id = ${ID_INCIDENCIA} and not a.es_referencia`;

const dudaEnAtencion = (atencionId: SQL) => sql<boolean>`exists (
  select 1 from incidencia d
  where d.id in (${objetos(atencionId)}) and d.duda_gravedad)`;

/** Está en un caso del comité, tiene duda de gravedad (7.2.a), o le toca porque nadie de TOE puede llevarlo. */
export const incidenciaDelComite = sql`(
  ${incidencia.dudaGravedad}
  or not ${hayLibre("toe", delMismoCaso)}
  or exists (
    select 1 from atencion_incidencia v join atencion w on w.id = v.atencion_id
    where v.incidencia_id = ${ID_INCIDENCIA} and w.a_cargo = 'comite'))`;

export function incidenciaVisible(u: Usuario): SQL {
  const propia = sql`${incidencia.creadoPor} = ${u.id}`;
  const todas = u.funcion === "toe" || u.funcion === "director";
  const porFuncion = todas ? sql`true` : u.esComite ? incidenciaDelComite : sql`false`;

  return sql`(${propia} or (not ${implicado(u.personaId, sql`${ID_INCIDENCIA}`)} and ${porFuncion}))`;
}

export function atencionVisible(u: Usuario): SQL {
  const todas = u.funcion === "toe" || u.funcion === "director";
  const porFuncion = todas
    ? sql`true`
    : u.esComite
      ? sql`(${atencion.aCargo} = 'comite' or ${dudaEnAtencion(ID_ATENCION)} or not ${hayLibre("toe", objetos(ID_ATENCION))})`
      : sql`false`;
  return sql`(not ${implicado(u.personaId, objetos(ID_ATENCION))} and ${porFuncion})`;
}

/** Columnas que completan un Caso (ver permisos.ts) al consultar incidencias. */
export const casoDeIncidencia = (u: Usuario) => ({
  aCargo: sql<"toe" | "comite" | null>`(
    select w.a_cargo from atencion_incidencia v join atencion w on w.id = v.atencion_id
    where v.incidencia_id = ${ID_INCIDENCIA} and not v.es_referencia)`,
  implicado: sql<boolean>`${implicado(u.personaId, delMismoCaso)}`,
  hayToe: hayLibre("toe", delMismoCaso),
  hayDirector: hayLibre("director", delMismoCaso),
});

/** Columnas que completan un Caso al consultar atenciones. */
export const casoDeAtencion = (u: Usuario) => ({
  dudaGravedad: dudaEnAtencion(ID_ATENCION),
  implicado: sql<boolean>`${implicado(u.personaId, objetos(ID_ATENCION))}`,
  hayToe: hayLibre("toe", objetos(ID_ATENCION)),
  hayDirector: hayLibre("director", objetos(ID_ATENCION)),
});
