import { and, asc, count, desc, eq, inArray, sql } from "drizzle-orm";
import { registrar } from "@/bitacora";
import { db } from "@/db";
import { asistencia, matricula, persona } from "@/db/esquema";
import { ErrorDeUsuario } from "@/errores";
import {
  bimestreVigente,
  listarBimestres,
  type NumeroBimestre,
} from "@/modulos/calendario";
import { puede, type Usuario } from "@/permisos";
import { ASISTENCIA, aula, BIMESTRES, hoy } from "@/textos";

/** DS 021-2026-MINEDU, num. 10.4: recordatorio visible en el registro de puerta. */
export const NOTA_PROHIBICION_INGRESO =
  "Por protección del estudiante, está prohibido impedir o restringir su ingreso al colegio por tardanza, inasistencia o presentación personal (DS 021-2026-MINEDU, num. 10.4).";

type Estado = keyof typeof ASISTENCIA;
export type Seccion = { grado: number; seccion: string };
const anioDe = (fecha: string) => Number(fecha.slice(0, 4));

const exigirAuxiliar = (u: Usuario) => {
  if (!puede(u, "pasar_asistencia")) throw new ErrorDeUsuario("Solo los auxiliares pasan lista");
};

/**
 * Quién va en la lista de un día: si ya tiene registro, en la sección donde se le registró; si no,
 * en la actual. Así quien cambia de sección conserva un solo estado por día (RN-12).
 */
const enLista = (fecha: string) =>
  and(
    eq(matricula.anio, anioDe(fecha)),
    sql`(${asistencia.id} is not null or (${matricula.activa} and ${matricula.personaId} not in (
      select m.persona_id from asistencia a join matricula m on m.id = a.matricula_id
      where a.fecha = ${fecha})))`,
  );
const deLaSeccion = (s: Seccion) =>
  and(eq(matricula.grado, s.grado), eq(matricula.seccion, s.seccion));

/** Orden alfabético en español, con la Ñ después de la N, como en SIAGIE. */
const porNombre = (a: { nombre: string }, b: { nombre: string }) =>
  a.nombre.localeCompare(b.nombre, "es");

/** Secciones del año, con cuántos estudiantes tienen y si ese día ya se pasó lista. */
export const seccionesDe = (fecha: string) =>
  db
    .select({
      grado: matricula.grado,
      seccion: matricula.seccion,
      estudiantes: count(),
      // Una tardanza anotada en la entrada no cuenta como haber pasado lista.
      tomada: sql<boolean>`bool_or(${asistencia.estado} is not null and ${asistencia.estado} <> 'tardanza')`,
    })
    .from(matricula)
    .leftJoin(
      asistencia,
      and(eq(asistencia.matriculaId, matricula.id), eq(asistencia.fecha, fecha)),
    )
    .where(enLista(fecha))
    .groupBy(matricula.grado, matricula.seccion)
    .orderBy(asc(matricula.grado), asc(matricula.seccion));

/** Estudiantes de la sección con lo registrado ese día. */
export const listaDe = (s: Seccion, fecha: string) =>
  db
    .select({
      matriculaId: matricula.id,
      nombre: persona.nombre,
      estado: asistencia.estado,
      justificada: asistencia.justificada,
      horaLlegada: asistencia.horaLlegada,
      motivo: asistencia.motivo,
    })
    .from(matricula)
    .innerJoin(persona, eq(persona.id, matricula.personaId))
    .leftJoin(
      asistencia,
      and(eq(asistencia.matriculaId, matricula.id), eq(asistencia.fecha, fecha)),
    )
    .where(and(deLaSeccion(s), enLista(fecha)))
    .then((filas) => filas.sort(porNombre));

export type Marca = {
  matriculaId: number;
  estado: Estado;
  justificada: boolean;
  motivo?: string;
  /** Lo que mostraba la pantalla al abrirse. Vacío si no había registro. */
  antes?: Estado;
};

export async function pasarLista(u: Usuario, s: Seccion, fecha: string, marcas: Marca[]) {
  exigirAuxiliar(u);
  if (fecha > hoy()) throw new ErrorDeUsuario("No se puede pasar lista de un día futuro");

  await db.transaction(async (tx) => {
    const actuales = new Map(
      (
        await tx
          .select({ registro: asistencia, matriculaId: matricula.id })
          .from(matricula)
          .leftJoin(
            asistencia,
            and(eq(asistencia.matriculaId, matricula.id), eq(asistencia.fecha, fecha)),
          )
          .where(and(deLaSeccion(s), enLista(fecha)))
      ).map((f) => [f.matriculaId, f.registro]),
    );

    const filas = marcas.flatMap((m) => {
      if (!actuales.has(m.matriculaId)) return [];
      const actual = actuales.get(m.matriculaId);
      // RN-12: si llegó tarde mientras la lista estaba abierta, se conserva la tardanza.
      if (actual?.estado === "tardanza" && m.antes !== "tardanza") return [];
      const tarde = m.estado === "tardanza";
      const fila = {
        matriculaId: m.matriculaId,
        fecha,
        estado: m.estado,
        justificada: m.estado !== "presente" && m.justificada,
        motivo: tarde ? (m.motivo ?? null) : null,
        horaLlegada: tarde ? (actual?.horaLlegada ?? null) : null,
        creadoPor: u.id,
      };
      const igual =
        actual &&
        actual.estado === fila.estado &&
        actual.justificada === fila.justificada &&
        actual.motivo === fila.motivo;
      return igual ? [] : [fila];
    });
    if (filas.length === 0) return;

    await tx
      .insert(asistencia)
      .values(filas)
      .onConflictDoUpdate({
        target: [asistencia.matriculaId, asistencia.fecha],
        set: {
          estado: sql`excluded.estado`,
          justificada: sql`excluded.justificada`,
          motivo: sql`excluded.motivo`,
          horaLlegada: sql`excluded.hora_llegada`,
        },
      });
    const antes = filas.flatMap((f) => {
      const a = actuales.get(f.matriculaId);
      return a ? [{ matriculaId: a.matriculaId, estado: a.estado, justificada: a.justificada }] : [];
    });
    await registrar(
      {
        accion: antes.length ? "modificar" : "crear",
        usuarioId: u.id,
        tabla: "asistencia",
        detalle: { aula: aula(s.grado, s.seccion), fecha, cambios: filas.length, antes },
      },
      tx,
    );
  });
}

/**
 * Tardanzas sin justificar que acumula el estudiante en el bimestre vigente (DS 021-2026, 7.3.1.d).
 * Con 3 corresponde comunicar formalmente a la familia; con más de 3 configura falta grave.
 */
export async function tardanzasEnBimestre(personaId: number, fechaRef = hoy()) {
  const anio = anioDe(fechaRef);
  const { bimestres } = await listarBimestres(anio);
  const actual = bimestreVigente(bimestres, fechaRef);
  const filas = await db
    .select({ fecha: asistencia.fecha })
    .from(asistencia)
    .innerJoin(matricula, eq(matricula.id, asistencia.matriculaId))
    .where(
      and(
        eq(matricula.personaId, personaId),
        eq(matricula.anio, anio),
        eq(asistencia.estado, "tardanza"),
        eq(asistencia.justificada, false),
        sql`${asistencia.fecha} between ${actual.inicio} and ${actual.fin}`,
      ),
    );
  return {
    bimestre: actual.numero as NumeroBimestre,
    nombreBimestre: BIMESTRES[actual.numero],
    inicio: actual.inicio,
    fin: actual.fin,
    injustificadas: filas.length,
    yaRegistradaHoy: filas.some((f) => f.fecha === fechaRef),
  };
}

/** Tardanza en la entrada, hoy. Si estaba ausente, pasa a tardanza. */
export async function registrarTardanza(
  u: Usuario,
  personaId: number,
  datos: { horaLlegada: string; motivo: string },
): Promise<string> {
  exigirAuxiliar(u);
  const fecha = hoy();
  const [m] = await db
    .select({ id: matricula.id, nombre: persona.nombre })
    .from(matricula)
    .innerJoin(persona, eq(persona.id, matricula.personaId))
    .where(
      and(
        eq(matricula.personaId, personaId),
        eq(matricula.anio, anioDe(fecha)),
        eq(matricula.activa, true),
      ),
    );
  if (!m) throw new ErrorDeUsuario("Esa persona no tiene matrícula este año");

  await db.transaction(async (tx) => {
    // Si hoy cambió de sección, su registro puede estar en la anterior.
    const [antes] = await tx
      .select({ matriculaId: asistencia.matriculaId, estado: asistencia.estado })
      .from(asistencia)
      .innerJoin(matricula, eq(matricula.id, asistencia.matriculaId))
      .where(and(eq(matricula.personaId, personaId), eq(asistencia.fecha, fecha)));
    if (antes?.estado === "tardanza")
      throw new ErrorDeUsuario(`${m.nombre} ya tiene una tardanza hoy`);
    const campos = { ...datos, estado: "tardanza" as const, justificada: false };
    const [a] = await tx
      .insert(asistencia)
      .values({ ...campos, matriculaId: antes?.matriculaId ?? m.id, fecha, creadoPor: u.id })
      .onConflictDoUpdate({ target: [asistencia.matriculaId, asistencia.fecha], set: campos })
      .returning();
    await registrar(
      {
        accion: antes ? "modificar" : "crear",
        usuarioId: u.id,
        tabla: "asistencia",
        registroId: a.id,
        detalle: antes && { antes: { estado: antes.estado } },
      },
      tx,
    );
  });

  const resumen = await tardanzasEnBimestre(personaId, fecha);
  const n = resumen.injustificadas;
  if (n >= 4)
    return `Tardanza de ${m.nombre} registrada (${n} sin justificar en el ${resumen.nombreBimestre}: supera las 3 permitidas, falta grave 7.3.1.d)`;
  if (n === 3)
    return `Tardanza de ${m.nombre} registrada (3 sin justificar en el ${resumen.nombreBimestre}: corresponde avisar formalmente a la familia)`;
  return `Tardanza de ${m.nombre} registrada (${n} en el ${resumen.nombreBimestre})`;
}

/** Matriz del mes para transcribir a SIAGIE. Incluye a quien cambió de sección en el mes. */
export async function matrizDe(s: Seccion, mes: string) {
  const desde = `${mes}-01`;
  const dias = new Date(Number(mes.slice(0, 4)), Number(mes.slice(5)), 0).getDate();
  const alumnos = await db
    .select({
      id: matricula.id,
      personaId: matricula.personaId,
      nombre: persona.nombre,
      activa: matricula.activa,
    })
    .from(matricula)
    .innerJoin(persona, eq(persona.id, matricula.personaId))
    .where(and(eq(matricula.anio, anioDe(desde)), deLaSeccion(s)));
  const registros = alumnos.length
    ? await db
        .select()
        .from(asistencia)
        .where(
          and(
            inArray(
              asistencia.matriculaId,
              alumnos.map((a) => a.id),
            ),
            sql`${asistencia.fecha} between ${desde} and ${`${mes}-${dias}`}`,
          ),
        )
    : [];

  // Una fila por persona, aunque haya salido de la sección y vuelto a ella.
  const filas = [...Map.groupBy(alumnos, (a) => a.personaId)].flatMap(([id, suyas]) => {
    const suyos = registros.filter((r) => suyas.some((m) => m.id === r.matriculaId));
    if (!suyas.some((m) => m.activa) && suyos.length === 0) return [];
    const total = (e: Estado) => suyos.filter((r) => r.estado === e).length;
    return [
      {
        id,
        nombre: suyas[0].nombre,
        dias: Object.fromEntries(suyos.map((r) => [Number(r.fecha.slice(8)), r])),
        presentes: total("presente"),
        ausentes: total("ausente"),
        tardanzas: total("tardanza"),
      },
    ];
  });
  return { dias, filas: filas.sort(porNombre) };
}

/** Faltas y tardanzas del año de un estudiante, las más recientes primero, para su historial. */
export async function asistenciaDe(personaId: number) {
  const registros = await db
    .select({
      id: asistencia.id,
      fecha: asistencia.fecha,
      estado: asistencia.estado,
      justificada: asistencia.justificada,
      horaLlegada: asistencia.horaLlegada,
      motivo: asistencia.motivo,
    })
    .from(asistencia)
    .innerJoin(matricula, eq(matricula.id, asistencia.matriculaId))
    .where(and(eq(matricula.personaId, personaId), eq(matricula.anio, anioDe(hoy()))))
    .orderBy(desc(asistencia.fecha));
  const total = (e: Estado) => registros.filter((r) => r.estado === e).length;
  return {
    presentes: total("presente"),
    ausentes: total("ausente"),
    tardanzas: total("tardanza"),
    novedades: registros.filter((r) => r.estado !== "presente"),
  };
}
