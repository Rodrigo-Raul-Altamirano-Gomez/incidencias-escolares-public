import { and, asc, count, desc, eq, inArray, sql, type SQL } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import { z } from "zod";
import { registrar } from "@/bitacora";
import { db, type Conexion } from "@/db";
import {
  actuacion,
  atencion,
  atencionIncidencia,
  incidencia,
  incidenciaTipo,
  matricula,
  participante,
  persona,
  tipoIncidencia,
  usuario,
} from "@/db/esquema";
import { ErrorDeUsuario } from "@/errores";
import { casoDeIncidencia, incidenciaVisible } from "@/modulos/acceso";
import { avisarIncidencia } from "@/modulos/avisos";
import { listarBimestres, type NumeroBimestre } from "@/modulos/calendario";
import { apoyosVigentesDe } from "@/modulos/personas";
import { corrige, gestiona, imprimeCaso, type Usuario } from "@/permisos";
import {
  hoy,
  normalizar,
  SUBTIPOS_CORRECTIVA,
  type SubtipoCorrectiva,
} from "@/textos";
import { casilla, fechaPasada, hora, id, opcional, texto } from "@/validacion";

const NIVEL_GRAVEDAD = { leve: 1, grave: 2, muy_grave: 3 } as const;

/**
 * Sugiere la clasificación de una incidencia a partir de los tipos elegidos:
 * toma la gravedad más alta, activa urgente si alguno lo es, y solo marca ámbito
 * de protección cuando ningún tipo elegido es falta disciplinaria (RN-15).
 */
export function sugerirClasificacion(
  tipos: readonly {
    gravedad: "leve" | "grave" | "muy_grave";
    urgente: boolean;
    ambito?: "disciplina" | "proteccion";
  }[],
) {
  let gravedad: "leve" | "grave" | "muy_grave" = "leve";
  for (const t of tipos)
    if (NIVEL_GRAVEDAD[t.gravedad] > NIVEL_GRAVEDAD[gravedad]) gravedad = t.gravedad;
  return {
    gravedad,
    urgente: tipos.some((t) => t.urgente),
    ambito: tipos.length > 0 && tipos.every((t) => t.ambito === "proteccion")
      ? ("proteccion" as const)
      : ("disciplina" as const),
  };
}

const subtiposCorrectiva = Object.keys(SUBTIPOS_CORRECTIVA) as [
  SubtipoCorrectiva,
  ...SubtipoCorrectiva[],
];

export const datosIncidencia = z
  .object({
    // Como los participantes, viaja en un solo campo como lista JSON de ids.
    tipoIds: z
      .string({ error: "Falta el tipo" })
      .transform((t) => JSON.parse(t) as unknown)
      .pipe(z.array(id).min(1, "Falta el tipo"))
      .transform((ids) => [...new Set(ids)]),
    gravedad: z.enum(["leve", "grave", "muy_grave"], { error: "Falta la gravedad" }),
    urgente: casilla,
    dudaGravedad: casilla,
    relato: texto("Falta contar qué pasó"),
    fecha: fechaPasada.optional(),
    hora,
    fechaAproximada: opcional,
    lugar: opcional,
    // RF-30: intervención o medida inmediata opcional, con cierre en un paso para leves resueltas.
    medidaInmediata: texto("", 2000).optional(),
    subtipoCorrectiva: z.enum(subtiposCorrectiva).optional(),
    comunicadoFamilia: casilla,
    medioComunicacion: opcional,
    cerrarInmediatamente: casilla,
    participantes: z
      .string()
      .default("[]")
      .transform((t) => JSON.parse(t) as unknown)
      .pipe(
        z.array(
          z
            .object({
              personaId: z.number().int().positive().optional(),
              papel: z.enum(["afectado", "presunto_responsable", "testigo", "otro", "por_confirmar"]),
              detalle: opcional,
            })
            .refine((p) => p.personaId || p.detalle, "Describe a la persona no identificada"),
        ),
      ),
  })
  .refine((d) => !d.cerrarInmediatamente || (d.gravedad === "leve" && !d.dudaGravedad), {
    error: "Solo una falta leve sin duda de gravedad puede cerrarse al registrarla",
  })
  .refine(
    (d) => !d.cerrarInmediatamente || Boolean(d.medidaInmediata || d.subtipoCorrectiva),
    { error: "Indica qué medida inmediata se aplicó para darla por resuelta" },
  );
export type DatosIncidencia = z.output<typeof datosIncidencia>;

const requiereAviso = (i: { gravedad: string; urgente: boolean; dudaGravedad?: boolean }) =>
  i.gravedad !== "leve" || i.urgente || Boolean(i.dudaGravedad);

async function guardarParticipantes(tx: Conexion, incidenciaId: number, datos: DatosIncidencia) {
  if (datos.participantes.length === 0) return;
  const cuando = datos.fecha ?? hoy();
  const ids = datos.participantes.flatMap((p) => p.personaId ?? []);
  const matriculas = ids.length
    ? await tx
        .select()
        .from(matricula)
        .where(
          and(inArray(matricula.personaId, ids), eq(matricula.anio, Number(cuando.slice(0, 4)))),
        )
        .orderBy(desc(matricula.creadoEn), desc(matricula.id))
    : [];

  await tx.insert(participante).values(
    datos.participantes.map((p) => {
      // RN-06: la sección que tenía ese día. Si cambió en el año, la última anterior al hecho.
      const suyas = matriculas.filter((m) => m.personaId === p.personaId);
      const m = suyas.find((s) => hoy(s.creadoEn) <= cuando) ?? suyas.at(-1);
      return {
        incidenciaId,
        personaId: p.personaId,
        papel: p.papel,
        detalle: p.detalle,
        grado: m?.grado,
        seccion: m?.seccion,
      };
    }),
  );
}

async function guardarTipos(tx: Conexion, incidenciaId: number, tipoIds: number[]) {
  await tx.insert(incidenciaTipo).values(tipoIds.map((tipoId) => ({ incidenciaId, tipoId })));
}

async function avisar(i: typeof incidencia.$inferSelect) {
  const correoEnviado = await avisarIncidencia(i);
  await db.update(incidencia).set({ correoEnviado }).where(eq(incidencia.id, i.id));
}

function personaObjetivo(participantes: DatosIncidencia["participantes"]) {
  const responsables = participantes.flatMap((p) =>
    p.papel === "presunto_responsable" && p.personaId ? [p.personaId] : [],
  );
  if (responsables.length === 1) return responsables[0];
  const identificados = participantes.flatMap((p) => (p.personaId ? [p.personaId] : []));
  return identificados.length === 1 ? identificados[0] : undefined;
}

export async function crearIncidencia(u: Usuario, datos: DatosIncidencia): Promise<number> {
  const {
    participantes: _,
    tipoIds,
    medidaInmediata,
    subtipoCorrectiva,
    comunicadoFamilia,
    medioComunicacion,
    cerrarInmediatamente,
    ...campos
  } = datos;
  if (subtipoCorrectiva && campos.gravedad !== "leve" && u.funcion !== "director" && u.funcion !== "toe")
    throw new ErrorDeUsuario("En faltas graves o muy graves, las medidas correctivas las determina dirección");

  const tiposElegidos = await db
    .select({ id: tipoIncidencia.id, ambito: tipoIncidencia.ambito })
    .from(tipoIncidencia)
    .where(and(inArray(tipoIncidencia.id, tipoIds), eq(tipoIncidencia.activo, true)));
  if (tiposElegidos.length !== tipoIds.length)
    throw new ErrorDeUsuario("Alguno de los tipos elegidos ya no está disponible");
  if (subtipoCorrectiva && tiposElegidos.every((t) => t.ambito === "proteccion"))
    throw new ErrorDeUsuario(
      "En un caso de protección y bienestar no corresponde aplicar medidas correctivas disciplinarias",
    );

  const estado = cerrarInmediatamente ? ("cerrada" as const) : ("registrada" as const);
  const creada = await db.transaction(async (tx) => {
    const [i] = await tx
      .insert(incidencia)
      .values({
        ...campos,
        estado,
        creadoPor: u.id,
        correoEnviado: requiereAviso(campos) ? false : null,
      })
      .returning();
    await guardarTipos(tx, i.id, tipoIds);
    await guardarParticipantes(tx, i.id, datos);

    const tieneActuacion = Boolean(medidaInmediata || subtipoCorrectiva || comunicadoFamilia);
    if (tieneActuacion) {
      const tipo = subtipoCorrectiva
        ? "medida_correctiva"
        : medidaInmediata
          ? "intervencion_inmediata"
          : "comunicacion_familia";
      const descripcion =
        medidaInmediata ??
        (subtipoCorrectiva
          ? SUBTIPOS_CORRECTIVA[subtipoCorrectiva]
          : "Se comunicó lo ocurrido a la familia");
      const detalleActuacion = subtipoCorrectiva
        ? { subtipo: subtipoCorrectiva }
        : medidaInmediata
          ? { accionInmediata: medidaInmediata }
          : null;
      const [act] = await tx
        .insert(actuacion)
        .values({
          incidenciaId: i.id,
          tipo,
          personaId: personaObjetivo(datos.participantes) ?? null,
          comunicadoFamilia,
          datos: detalleActuacion,
          estado: "realizada",
          fecha: campos.fecha ?? hoy(),
          hora: campos.hora,
          medio: medioComunicacion,
          descripcion,
          creadoPor: u.id,
        })
        .returning({ id: actuacion.id });
      await registrar(
        {
          accion: "crear",
          usuarioId: u.id,
          tabla: "actuacion",
          registroId: act.id,
          detalle: { incidenciaId: i.id },
        },
        tx,
      );
    }

    await registrar(
      {
        accion: "crear",
        usuarioId: u.id,
        tabla: "incidencia",
        registroId: i.id,
        detalle: cerrarInmediatamente ? { cerradaAlRegistrar: true } : undefined,
      },
      tx,
    );
    return i;
  });
  if (requiereAviso(creada)) await avisar(creada);
  return creada.id;
}

/** La incidencia con todo lo necesario para mostrarla, o undefined si no existe o no la puede ver. */
export async function verIncidencia(u: Usuario, incidenciaId: number) {
  const [fila] = await db
    .select({
      incidencia,
      tipos: tiposDe,
      tipoIds: idsDeTipos,
      ambito: ambitoDe,
      autor: usuario.nombre,
      atencionId: sql<number | null>`(
        select v.atencion_id from atencion_incidencia v
        where v.incidencia_id = "incidencia"."id" and not v.es_referencia)`,
      ...casoDeIncidencia(u),
    })
    .from(incidencia)
    .innerJoin(usuario, eq(usuario.id, incidencia.creadoPor))
    .where(and(eq(incidencia.id, incidenciaId), incidenciaVisible(u)));
  if (!fila) return;

  const { incidencia: i, aCargo, implicado, hayToe, hayDirector, ...resto } = fila;
  const caso = { ...i, aCargo, implicado, hayToe, hayDirector };
  const veTodo =
    !implicado &&
    (u.funcion === "toe" ||
      u.funcion === "director" ||
      (u.esComite && (aCargo === "comite" || i.dudaGravedad)) ||
      gestiona(u, caso));
  const puedeCorregir = corrige(u, caso);
  return {
    ...i,
    ...resto,
    caso,
    participantes: await participantesDe([i.id], veTodo || puedeCorregir),
    /** Gestiona el caso: ve las actuaciones y los adjuntos de todos, no solo los suyos. */
    veTodo,
    gestiona: gestiona(u, caso),
    corrige: puedeCorregir,
    imprime: imprimeCaso(u, caso),
  };
}

export async function participantesDe(incidenciaIds: number[], incluirApoyos = false) {
  if (incidenciaIds.length === 0) return [];
  const filas = await db
    .select({
      id: participante.id,
      incidenciaId: participante.incidenciaId,
      personaId: participante.personaId,
      papel: participante.papel,
      detalle: participante.detalle,
      grado: participante.grado,
      seccion: participante.seccion,
      nombre: persona.nombre,
      tipo: persona.tipo,
      cargo: persona.cargo,
      anonimizadaEn: persona.anonimizadaEn,
    })
    .from(participante)
    .leftJoin(persona, eq(persona.id, participante.personaId))
    .where(inArray(participante.incidenciaId, incidenciaIds))
    .orderBy(asc(participante.id));
  const apoyos = incluirApoyos
    ? await apoyosVigentesDe(filas.flatMap((f) => f.personaId ?? []))
    : new Map<number, string[]>();
  return filas.map((f) => ({
    ...f,
    apoyos: f.personaId ? (apoyos.get(f.personaId) ?? []) : [],
  }));
}

async function paraCorregir(u: Usuario, incidenciaId: number) {
  const i = await verIncidencia(u, incidenciaId);
  if (!i?.corrige) throw new ErrorDeUsuario("No puedes modificar esta incidencia");
  return i;
}

export async function corregirIncidencia(
  u: Usuario,
  incidenciaId: number,
  datos: DatosIncidencia,
  motivo: string,
) {
  const antes = await paraCorregir(u, incidenciaId);
  const {
    participantes: _,
    tipoIds,
    medidaInmediata: _m,
    subtipoCorrectiva: _s,
    comunicadoFamilia: _cf,
    medioComunicacion: _mc,
    cerrarInmediatamente: _ci,
    ...campos
  } = datos;
  const opcionales = { fecha: null, hora: null, fechaAproximada: null, lugar: null };
  const porAvisar =
    requiereAviso(campos) &&
    (!requiereAviso(antes) ||
      (campos.gravedad === "muy_grave" && antes.gravedad !== "muy_grave") ||
      (campos.dudaGravedad && !antes.dudaGravedad));

  const nueva = await db.transaction(async (tx) => {
    const [i] = await tx
      .update(incidencia)
      .set({ ...opcionales, ...campos, ...(porAvisar && { correoEnviado: false }) })
      .where(eq(incidencia.id, incidenciaId))
      .returning();
    await tx.delete(incidenciaTipo).where(eq(incidenciaTipo.incidenciaId, incidenciaId));
    await guardarTipos(tx, incidenciaId, tipoIds);
    await tx.delete(participante).where(eq(participante.incidenciaId, incidenciaId));
    await guardarParticipantes(tx, incidenciaId, datos);
    // La atención nunca es menos grave que sus incidencias.
    if (antes.atencionId)
      await tx
        .update(atencion)
        .set({ gravedad: sql`greatest(${atencion.gravedad}, ${i.gravedad}::gravedad)` })
        .where(eq(atencion.id, antes.atencionId));
    await registrar(
      {
        accion: "modificar",
        usuarioId: u.id,
        tabla: "incidencia",
        registroId: incidenciaId,
        detalle: {
          motivo,
          antes: {
            tipos: antes.tipos,
            gravedad: antes.gravedad,
            urgente: antes.urgente,
            dudaGravedad: antes.dudaGravedad,
            relato: antes.relato,
            fecha: antes.fecha,
            hora: antes.hora,
            fechaAproximada: antes.fechaAproximada,
            lugar: antes.lugar,
            participantes: antes.participantes.map(({ personaId, nombre, papel, detalle }) => ({
              personaId,
              nombre,
              papel,
              detalle,
            })),
          },
        },
      },
      tx,
    );
    return i;
  });
  if (porAvisar) await avisar(nueva);
}

/** Cierra una leve que no necesitó atención, o anula una incidencia equivocada. */
export async function terminarIncidencia(
  u: Usuario,
  incidenciaId: number,
  estado: "cerrada" | "anulada",
  motivo: string,
) {
  const i = await paraCorregir(u, incidenciaId);
  if (i.atencionId) throw new ErrorDeUsuario("Está en una atención: se cierra desde ahí");
  if (estado === "cerrada" && i.gravedad !== "leve")
    throw new ErrorDeUsuario("Solo una incidencia leve se cierra sin abrir una atención");
  if (estado === i.estado) throw new ErrorDeUsuario("Ya estaba así");

  await db.transaction(async (tx) => {
    await tx.update(incidencia).set({ estado }).where(eq(incidencia.id, incidenciaId));
    await registrar(
      {
        accion: "modificar",
        usuarioId: u.id,
        tabla: "incidencia",
        registroId: incidenciaId,
        detalle: { motivo, antes: { estado: i.estado }, ahora: { estado } },
      },
      tx,
    );
  });
}

export async function reenviarAviso(u: Usuario, incidenciaId: number) {
  const i = await verIncidencia(u, incidenciaId);
  if (!i || i.correoEnviado !== false) throw new ErrorDeUsuario("No hay un aviso pendiente");
  await avisar(i.caso);
  const [{ enviado }] = await db
    .select({ enviado: incidencia.correoEnviado })
    .from(incidencia)
    .where(eq(incidencia.id, incidenciaId));
  if (!enviado) throw new ErrorDeUsuario("No se pudo enviar. Avisa en persona o por teléfono.");
}

export type Filtros = {
  texto?: string;
  /** Incidencias que incluyen este tipo, entre otros. */
  tipoId?: number;
  ambito?: "disciplina" | "proteccion";
  gravedad?: "leve" | "grave" | "muy_grave";
  estado?: "registrada" | "en_atencion" | "cerrada" | "anulada";
  grado?: number;
  seccion?: string;
  anio?: number;
  bimestre?: NumeroBimestre;
  desde?: string;
  hasta?: string;
  personaId?: number;
};

export const POR_PAGINA = 30;
const ORDEN_URGENCIA = [
  desc(incidencia.urgente),
  desc(incidencia.gravedad),
  asc(incidencia.creadoEn),
];

export async function listarIncidencias(
  u: Usuario,
  { vista = "todas", pagina = 1, ...f }: Filtros & { vista?: "atender" | "todas"; pagina?: number },
) {
  const conParticipante = (condicion: SQL) => sql`exists (
    select 1 from participante p left join persona q on q.id = p.persona_id
    where p.incidencia_id = "incidencia"."id" and ${condicion})`;
  // Se filtra por la fecha del hecho; si no se conoce, por la de registro.
  const fecha = sql`coalesce(${incidencia.fecha}, (${incidencia.creadoEn} at time zone 'America/Lima')::date)`;

  let desde = f.desde;
  let hasta = f.hasta;
  if (f.bimestre) {
    const anioBimestre = f.anio ?? Number((f.desde ?? hoy()).slice(0, 4));
    const tramo = (await listarBimestres(anioBimestre)).bimestres.find(
      (b) => b.numero === f.bimestre,
    );
    if (tramo) {
      desde = desde && desde > tramo.inicio ? desde : tramo.inicio;
      hasta = hasta && hasta < tramo.fin ? hasta : tramo.fin;
    }
  }

  const coincidePalabra = (p: string) => sql`(
    ${conParticipante(contiene(sql`coalesce(q.nombre, p.detalle)`, p))}
    or ${contiene(sql`coalesce(${incidencia.lugar}, '')`, p)}
    or ${contiene(sql`${incidencia.relato}`, p)}
    or exists (select 1 from incidencia_tipo it join tipo_incidencia t on t.id = it.tipo_id
      where it.incidencia_id = "incidencia"."id" and ${contiene(sql`t.nombre`, p)}))`;

  const palabras = normalizar(f.texto).split(" ").filter(Boolean);
  const codigo = numeroDe(f.texto, "inc");
  const condiciones = [
    incidenciaVisible(u),
    vista === "atender" ? porAtender(u) : undefined,
    f.tipoId
      ? sql`exists (select 1 from incidencia_tipo it
          where it.incidencia_id = "incidencia"."id" and it.tipo_id = ${f.tipoId})`
      : undefined,
    f.ambito ? eq(ambitoDe, f.ambito) : undefined,
    f.gravedad ? eq(incidencia.gravedad, f.gravedad) : undefined,
    f.estado ? eq(incidencia.estado, f.estado) : undefined,
    f.anio && !f.bimestre ? sql`extract(year from ${fecha}) = ${f.anio}` : undefined,
    desde ? sql`${fecha} >= ${desde}` : undefined,
    hasta ? sql`${fecha} <= ${hasta}` : undefined,
    f.grado ? conParticipante(sql`p.grado = ${f.grado}`) : undefined,
    f.seccion ? conParticipante(sql`p.seccion = ${f.seccion}`) : undefined,
    f.personaId ? conParticipante(sql`p.persona_id = ${f.personaId}`) : undefined,
    codigo !== undefined
      ? eq(incidencia.id, codigo)
      : palabras.length
        ? sql.join(palabras.map(coincidePalabra), sql` and `)
        : undefined,
  ];
  const donde = and(...condiciones);

  const [filas, [{ total }]] = await Promise.all([
    db
      .select({
        id: incidencia.id,
        tipos: tiposDe,
        ambito: ambitoDe,
        gravedad: incidencia.gravedad,
        urgente: incidencia.urgente,
        dudaGravedad: incidencia.dudaGravedad,
        estado: incidencia.estado,
        fecha: incidencia.fecha,
        creadoEn: incidencia.creadoEn,
        autor: usuario.nombre,
      })
      .from(incidencia)
      .innerJoin(usuario, eq(usuario.id, incidencia.creadoPor))
      .where(donde)
      .orderBy(...(vista === "atender" ? ORDEN_URGENCIA : [desc(incidencia.id)]))
      .limit(POR_PAGINA)
      .offset((pagina - 1) * POR_PAGINA),
    db.select({ total: count() }).from(incidencia).where(donde),
  ]);

  const personas = await participantesDe(filas.map((i) => i.id));
  return {
    total,
    filas: filas.map((i) => ({
      ...i,
      participantes: personas.filter((p) => p.incidenciaId === i.id),
    })),
  };
}

/**
 * Registradas que esperan una decisión: las leves propias, y para quien gestiona,
 * las graves, muy graves o urgentes.
 */
function porAtender(u: Usuario): SQL {
  const { hayToe, hayDirector, implicado } = casoDeIncidencia(u);
  // Las leves de años anteriores que nadie cerró ya no esperan nada: siguen en «Todas».
  const propiaLeve = sql`(${incidencia.creadoPor} = ${u.id} and ${incidencia.gravedad} = 'leve'
    and not ${incidencia.dudaGravedad}
    and extract(year from ${incidencia.creadoEn} at time zone 'America/Lima') = ${Number(hoy().slice(0, 4))})`;
  const importante = sql`(${incidencia.gravedad} <> 'leve' or ${incidencia.urgente} or ${incidencia.dudaGravedad})`;
  const delComite = sql`(${incidencia.gravedad} = 'muy_grave' or ${incidencia.dudaGravedad} or not ${hayToe})`;
  const suya =
    u.funcion === "toe"
      ? sql`not ${incidencia.dudaGravedad}`
      : u.funcion === "director"
        ? sql`true`
        : u.esComite
          ? sql`(${delComite} and not ${hayDirector})`
          : sql`false`;
  return sql`(${incidencia.estado} = 'registrada' and not ${implicado}
    and (${propiaLeve} or (${importante} and ${suya})))`;
}

/**
 * Busca sin importar tildes ni mayúsculas. Las mayúsculas con tilde van aparte porque lower()
 * no las convierte en todas las bases de datos: depende de su configuración regional.
 */
export const contiene = (columna: SQL, palabra: string) =>
  sql`translate(lower(${columna}), 'áéíóúüñÁÉÍÓÚÜÑ', 'aeiouunaeiouun') like ${`%${palabra.replace(/[%_\\]/g, "")}%`}`;

/**
 * Orden alfabético en español aunque la base ordene por bytes (Neon usa C.UTF-8): las tildes no
 * cuentan y la Ñ va después de la N. La llave «{» es el primer carácter después de la «z».
 */
export const alfabetico = (columna: SQL | AnyPgColumn) =>
  sql`replace(replace(upper(translate(${columna}, 'áéíóúüÁÉÍÓÚÜ', 'aeiouuAEIOUU')), 'ñ', 'N{'), 'Ñ', 'N{')`;

/**
 * Nombres de los tipos de una incidencia en orden alfabético: úsese como columna al consultar
 * `incidencia`.
 */
export const tiposDe = sql<string[]>`array(select t.nombre from incidencia_tipo it
  join tipo_incidencia t on t.id = it.tipo_id
  where it.incidencia_id = "incidencia"."id" order by ${alfabetico(sql`t.nombre`)})`;

/** Ids de los tipos de una incidencia, para volver a elegirlos al corregirla. */
export const idsDeTipos = sql<number[]>`array(select it.tipo_id from incidencia_tipo it
  where it.incidencia_id = "incidencia"."id" order by it.tipo_id)`;

/**
 * Es de protección solo cuando ninguno de sus tipos es falta disciplinaria (RN-15).
 */
export const ambitoDe = sql<"disciplina" | "proteccion">`(case when exists (
  select 1 from incidencia_tipo it join tipo_incidencia t on t.id = it.tipo_id
  where it.incidencia_id = "incidencia"."id" and t.ambito = 'disciplina')
  then 'disciplina' else 'proteccion' end)`;

/** "INC-12", "inc 12" o "12" → 12, para buscar por código. */
export function numeroDe(texto: string | undefined, prefijo: "inc" | "ate"): number | undefined {
  const m = new RegExp(`^\\s*(?:${prefijo})?\\s*-?\\s*(\\d{1,9})\\s*$`, "i").exec(texto ?? "");
  return m ? Number(m[1]) : undefined;
}

/** Otras incidencias registradas con las mismas personas, para atenderlas juntas. */
export async function relacionadas(u: Usuario, incidenciaId: number) {
  return db
    .select({
      id: incidencia.id,
      tipos: tiposDe,
      tipoIds: idsDeTipos,
      fecha: incidencia.fecha,
      gravedad: incidencia.gravedad,
    })
    .from(incidencia)
    .where(
      and(
        incidenciaVisible(u),
        inArray(incidencia.estado, ["registrada", "cerrada"]),
        sql`${incidencia.id} <> ${incidenciaId}`,
        sql`not exists (select 1 from ${atencionIncidencia} v
          where v.incidencia_id = "incidencia"."id" and not v.es_referencia)`,
        sql`exists (select 1 from participante a join participante b on b.persona_id = a.persona_id
          where a.incidencia_id = ${incidenciaId} and b.incidencia_id = "incidencia"."id")`,
      ),
    )
    .orderBy(desc(incidencia.id))
    .limit(10);
}
