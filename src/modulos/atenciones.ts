import { and, asc, count, desc, eq, inArray, or, sql, type SQL } from "drizzle-orm";
import { registrar } from "@/bitacora";
import { db, type Conexion } from "@/db";
import {
  actuacion,
  atencion,
  atencionIncidencia,
  incidencia,
  usuario,
} from "@/db/esquema";
import { ErrorDeUsuario } from "@/errores";
import { casoDeAtencion, atencionVisible, incidenciaVisible } from "@/modulos/acceso";
import { avisarComite } from "@/modulos/avisos";
import {
  ambitoDe,
  contiene,
  numeroDe,
  participantesDe,
  tiposDe,
  verIncidencia,
} from "@/modulos/incidencias";
import { abreAtencion, dictaSancion, gestiona, llevaElCaso, type Usuario } from "@/permisos";
import { codigoIncidencia, normalizar } from "@/textos";

type Gravedad = "leve" | "grave" | "muy_grave";
const NIVEL = { leve: 1, grave: 2, muy_grave: 3 };

const ID_ATENCION = sql`"atencion"."id"`;
/** Las incidencias que forman parte de la atención, sin las de referencia. */
const objetos = (atencionId: SQL | number) => sql`select v.incidencia_id from atencion_incidencia v
  where v.atencion_id = ${atencionId} and not v.es_referencia`;

// El envío de avisos y quién pasó el caso a quién ya están en la bitácora: se leen de ahí.

/** El último aviso al comité no salió. */
const avisoFallido = sql<boolean>`("atencion"."a_cargo" = 'comite' and "atencion"."estado" = 'abierta'
  and coalesce((
    select not (b.detalle->>'enviado')::boolean from bitacora b
    where b.tabla = 'atencion' and b.registro_id = "atencion"."id"::text and b.accion = 'avisar'
    order by b.id desc limit 1), true))`;

/** Otra persona se la pasó a quien hoy la lleva, que todavía no anotó ninguna actuación. */
const porIniciar = (u: Usuario) => sql<boolean>`("atencion"."estado" = 'abierta' and exists (
  select 1 from (
    select b.fecha, b.usuario_id, b.accion from bitacora b
    where b.tabla = 'atencion' and b.registro_id = "atencion"."id"::text
      and (b.accion = 'crear' or b.detalle->'ahora'->>'aCargo' is not null)
    order by b.id desc limit 1) pase
  where pase.usuario_id <> ${u.id}
    and (pase.accion = 'modificar' or "atencion"."a_cargo" = 'comite')
    and not exists (select 1 from actuacion c
      where c.atencion_id = "atencion"."id" and c.creado_en >= pase.fecha)))`;

/** La atención con sus incidencias, o undefined si no existe o no la puede ver. */
export async function verAtencion(u: Usuario, atencionId: number) {
  const [fila] = await db
    .select({ atencion, autor: usuario.nombre, avisoFallido, ...casoDeAtencion(u) })
    .from(atencion)
    .innerJoin(usuario, eq(usuario.id, atencion.creadoPor))
    .where(and(eq(atencion.id, atencionId), atencionVisible(u)));
  if (!fila) return;

  // Las de referencia se ocultan una por una si el usuario no puede verlas.
  const incidencias = await db
    .select({
      id: incidencia.id,
      tipos: tiposDe,
      ambito: ambitoDe,
      gravedad: incidencia.gravedad,
      relato: incidencia.relato,
      fecha: incidencia.fecha,
      esReferencia: atencionIncidencia.esReferencia,
    })
    .from(atencionIncidencia)
    .innerJoin(incidencia, eq(incidencia.id, atencionIncidencia.incidenciaId))
    .where(and(eq(atencionIncidencia.atencionId, atencionId), incidenciaVisible(u)))
    .orderBy(asc(incidencia.id));

  const { atencion: a, autor, avisoFallido: fallido, ...caso } = fila;
  const casoCompleto = { ...caso, gravedad: a.gravedad, aCargo: a.aCargo };
  return {
    ...a,
    autor,
    avisoFallido: fallido,
    hayToe: caso.hayToe,
    dudaGravedad: caso.dudaGravedad,
    caso: casoCompleto,
    incidencias,
    participantes: await participantesDe(
      incidencias.filter((i) => !i.esReferencia).map((i) => i.id),
      true,
    ),
    gestiona: gestiona(u, casoCompleto),
    dictaSancion: dictaSancion(u, casoCompleto),
  };
}

export async function paraGestionar(u: Usuario, atencionId: number, estado?: "abierta") {
  const a = await verAtencion(u, atencionId);
  if (!a?.gestiona) throw new ErrorDeUsuario("No puedes modificar esta atención");
  if (estado && a.estado !== estado) throw new ErrorDeUsuario("La atención está cerrada");
  return a;
}

const anotar = (
  u: Usuario,
  atencionId: number,
  detalle: Record<string, unknown>,
  tx: Conexion,
) =>
  registrar(
    { accion: "modificar", usuarioId: u.id, tabla: "atencion", registroId: atencionId, detalle },
    tx,
  );

export async function abrirAtencion(
  u: Usuario,
  incidenciaIds: number[],
  gravedad: Gravedad,
): Promise<number> {
  const ids = [...new Set(incidenciaIds)];
  const casos = await Promise.all(ids.map((i) => verIncidencia(u, i)));
  if (casos.length === 0) throw new ErrorDeUsuario("Elige al menos una incidencia");

  for (const i of casos) {
    if (!i || !abreAtencion(u, i.caso))
      throw new ErrorDeUsuario("No puedes abrir una atención con esas incidencias");
    if (i.atencionId) throw new ErrorDeUsuario(`${codigoIncidencia(i.id)} ya está en una atención`);
    if (i.estado === "anulada") throw new ErrorDeUsuario(`${codigoIncidencia(i.id)} está anulada`);
    if (NIVEL[gravedad] < NIVEL[i.gravedad])
      throw new ErrorDeUsuario("La atención no puede ser menos grave que sus incidencias");
  }

  const alComite =
    gravedad === "muy_grave" || casos.some((i) => !i!.caso.hayToe || i!.dudaGravedad);
  const aCargo = alComite ? "comite" : "toe";
  const nueva = await db.transaction(async (tx) => {
    const [a] = await tx
      .insert(atencion)
      .values({ aCargo, gravedad, creadoPor: u.id })
      .returning();
    await tx
      .insert(atencionIncidencia)
      .values(ids.map((incidenciaId) => ({ atencionId: a.id, incidenciaId })));
    await tx.update(incidencia).set({ estado: "en_atencion" }).where(inArray(incidencia.id, ids));
    await registrar(
      {
        accion: "crear",
        usuarioId: u.id,
        tabla: "atencion",
        registroId: a.id,
        detalle: { incidencias: ids, aCargo },
      },
      tx,
    );
    return a;
  });
  if (aCargo === "comite") await avisarComite(nueva.id, ids);
  return nueva.id;
}

export async function agregarIncidencia(
  u: Usuario,
  atencionId: number,
  incidenciaId: number,
  esReferencia: boolean,
) {
  const a = await paraGestionar(u, atencionId, "abierta");
  const i = await verIncidencia(u, incidenciaId);
  if (!i || i.estado === "anulada")
    throw new ErrorDeUsuario(`No se encontró ${codigoIncidencia(incidenciaId)}`);
  if (a.incidencias.some((x) => x.id === incidenciaId))
    throw new ErrorDeUsuario("Esa incidencia ya está en la atención");
  if (!esReferencia && i.atencionId)
    throw new ErrorDeUsuario("Ya pertenece a otra atención. Agrégala como referencia.");
  if (!esReferencia && a.aCargo === "toe" && i.gravedad === "muy_grave")
    throw new ErrorDeUsuario("Es muy grave: primero deriva la atención al comité");

  await db.transaction(async (tx) => {
    await tx.insert(atencionIncidencia).values({ atencionId, incidenciaId, esReferencia });
    if (!esReferencia) {
      await tx
        .update(incidencia)
        .set({ estado: "en_atencion" })
        .where(eq(incidencia.id, incidenciaId));
      if (NIVEL[i.gravedad] > NIVEL[a.gravedad])
        await tx.update(atencion).set({ gravedad: i.gravedad }).where(eq(atencion.id, atencionId));
    }
    await anotar(
      u,
      atencionId,
      {
        motivo: `Agregó ${codigoIncidencia(incidenciaId)}${esReferencia ? " como referencia" : ""}`,
        incidenciaId,
      },
      tx,
    );
  });
}

export async function quitarIncidencia(u: Usuario, atencionId: number, incidenciaId: number) {
  const a = await paraGestionar(u, atencionId, "abierta");
  const i = a.incidencias.find((x) => x.id === incidenciaId);
  if (!i) throw new ErrorDeUsuario("Esa incidencia no está en la atención");
  if (!i.esReferencia && a.incidencias.filter((x) => !x.esReferencia).length === 1)
    throw new ErrorDeUsuario("Debe quedar al menos una incidencia");

  await db.transaction(async (tx) => {
    await tx
      .delete(atencionIncidencia)
      .where(
        and(
          eq(atencionIncidencia.atencionId, atencionId),
          eq(atencionIncidencia.incidenciaId, incidenciaId),
        ),
      );
    if (!i.esReferencia)
      await tx
        .update(incidencia)
        .set({ estado: "registrada" })
        .where(eq(incidencia.id, incidenciaId));
    await anotar(u, atencionId, { motivo: `Quitó ${codigoIncidencia(incidenciaId)}`, incidenciaId }, tx);
  });
}

/** TOE deriva al comité, o el comité devuelve a TOE bajando la gravedad (RN-07). */
export async function cambiarACargo(
  u: Usuario,
  atencionId: number,
  gravedad: Gravedad,
  motivo: string,
) {
  const a = await paraGestionar(u, atencionId, "abierta");
  const aCargo = gravedad === "muy_grave" ? "comite" : "toe";
  if (aCargo === a.aCargo) throw new ErrorDeUsuario("Ya está a su cargo");
  if (aCargo === "toe" && a.dudaGravedad)
    throw new ErrorDeUsuario("Primero registra el pronunciamiento del Comité que dirime la gravedad");
  if (aCargo === "toe" && !a.hayToe)
    throw new ErrorDeUsuario("Nadie de TOE puede llevar este caso");
  const masGrave = a.incidencias.find((i) => !i.esReferencia && NIVEL[i.gravedad] > NIVEL[gravedad]);
  if (masGrave)
    throw new ErrorDeUsuario(`Primero corrige la gravedad de ${codigoIncidencia(masGrave.id)}`);

  await db.transaction(async (tx) => {
    await tx.update(atencion).set({ aCargo, gravedad }).where(eq(atencion.id, atencionId));
    await anotar(
      u,
      atencionId,
      {
        motivo,
        antes: { aCargo: a.aCargo, gravedad: a.gravedad },
        ahora: { aCargo, gravedad },
      },
      tx,
    );
  });
  if (aCargo === "comite") await avisarComite(atencionId, objetosDe(a));
}

/** Las incidencias que forman parte del caso, sin las de referencia. */
const objetosDe = (a: { incidencias: { id: number; esReferencia: boolean }[] }) =>
  a.incidencias.filter((i) => !i.esReferencia).map((i) => i.id);

export async function reenviarAvisoAlComite(u: Usuario, atencionId: number) {
  const a = await verAtencion(u, atencionId);
  if (!a?.avisoFallido) throw new ErrorDeUsuario("No hay un aviso pendiente");
  if (!(await avisarComite(atencionId, objetosDe(a))))
    throw new ErrorDeUsuario("No se pudo enviar. Avisa en persona o por teléfono.");
}

async function cambiarEstadoDeSusIncidencias(
  tx: Conexion,
  atencionId: number,
  estado: "cerrada" | "en_atencion",
) {
  await tx
    .update(incidencia)
    .set({ estado })
    .where(
      sql`${incidencia.id} in (select incidencia_id from atencion_incidencia
        where atencion_id = ${atencionId} and not es_referencia)`,
    );
}

/** RN-09: al cerrar, lo que quedó pendiente se da por no realizado si así se indica. */
export async function cerrarAtencion(
  u: Usuario,
  atencionId: number,
  datos: { motivo: string; resultado: string; descartarPendientes: boolean },
) {
  await paraGestionar(u, atencionId, "abierta");
  await db.transaction(async (tx) => {
    // Las de la atención y las de sus incidencias: la atención reúne a ambas.
    const pendientes = and(
      or(
        eq(actuacion.atencionId, atencionId),
        sql`${actuacion.incidenciaId} in (${objetos(atencionId)})`,
      ),
      eq(actuacion.estado, "pendiente"),
    );
    if (datos.descartarPendientes)
      await tx
        .update(actuacion)
        .set({ estado: "no_realizada", resultado: "Sin realizar al cerrar la atención" })
        .where(pendientes);
    else if ((await tx.select({ id: actuacion.id }).from(actuacion).where(pendientes)).length)
      throw new ErrorDeUsuario("Quedan actuaciones pendientes: resuélvelas o dalas por no realizadas");

    await tx
      .update(atencion)
      .set({
        estado: "cerrada",
        motivoCierre: datos.motivo,
        resultado: datos.resultado,
        cerradaEn: new Date(),
      })
      .where(eq(atencion.id, atencionId));
    await cambiarEstadoDeSusIncidencias(tx, atencionId, "cerrada");
    await anotar(
      u,
      atencionId,
      { motivo: datos.motivo, antes: { estado: "abierta" }, ahora: { estado: "cerrada" } },
      tx,
    );
  });
}

export async function reabrirAtencion(u: Usuario, atencionId: number, motivo: string) {
  const a = await paraGestionar(u, atencionId);
  if (a.estado === "abierta") throw new ErrorDeUsuario("La atención ya está abierta");
  await db.transaction(async (tx) => {
    await tx
      .update(atencion)
      .set({ estado: "abierta", motivoCierre: null, resultado: null, cerradaEn: null })
      .where(eq(atencion.id, atencionId));
    await cambiarEstadoDeSusIncidencias(tx, atencionId, "en_atencion");
    await anotar(
      u,
      atencionId,
      {
        motivo,
        antes: { estado: "cerrada", motivoCierre: a.motivoCierre, resultado: a.resultado },
        ahora: { estado: "abierta" },
      },
      tx,
    );
  });
}

export type FiltrosAtencion = {
  estado?: "abierta" | "cerrada";
  personaId?: number;
  /** Nombre de alguien del caso, o el código de la atención o de una de sus incidencias. */
  texto?: string;
};

function dondeAtenciones(u: Usuario, { estado, personaId, texto }: FiltrosAtencion) {
  const conParticipante = (condicion: SQL) => sql`exists (select 1 from participante p
    left join persona q on q.id = p.persona_id
    where p.incidencia_id in (${objetos(ID_ATENCION)}) and ${condicion})`;
  const palabras = normalizar(texto).split(" ").filter(Boolean);
  const ate = numeroDe(texto, "ate");
  const inc = numeroDe(texto, "inc");
  return and(
    atencionVisible(u),
    estado && eq(atencion.estado, estado),
    personaId ? conParticipante(sql`p.persona_id = ${personaId}`) : undefined,
    /^\s*inc/i.test(texto ?? "") && inc !== undefined
      ? sql`${inc} in (${objetos(ID_ATENCION)})`
      : ate !== undefined
        ? eq(atencion.id, ate)
        : palabras.length
          ? conParticipante(
              sql.join(
                palabras.map((x) => contiene(sql`coalesce(q.nombre, p.detalle)`, x)),
                sql` and `,
              ),
            )
          : undefined,
  );
}

export const ATENCIONES_POR_PAGINA = 30;

/** Las atenciones que el usuario puede ver, las más recientes primero. Con página, de 30 en 30. */
export async function listarAtenciones(u: Usuario, f: FiltrosAtencion = {}, pagina?: number) {
  const consulta = db
    .select({
      id: atencion.id,
      aCargo: atencion.aCargo,
      gravedad: atencion.gravedad,
      estado: atencion.estado,
      creadoEn: atencion.creadoEn,
      cerradaEn: atencion.cerradaEn,
      ultimoMovimiento: sql<string>`greatest(${atencion.creadoEn}, (select max(c.creado_en)
        from actuacion c where c.atencion_id = "atencion"."id"
          or c.incidencia_id in (${objetos(ID_ATENCION)})))`,
      incidenciaIds: sql<number[]>`array(${objetos(ID_ATENCION)})`,
      tipos: sql<string[]>`array(select distinct t.nombre from incidencia_tipo it
        join tipo_incidencia t on t.id = it.tipo_id
        where it.incidencia_id in (${objetos(ID_ATENCION)}))`,
      porIniciar: porIniciar(u),
      ...casoDeAtencion(u),
    })
    .from(atencion)
    .where(dondeAtenciones(u, f))
    .orderBy(desc(atencion.id))
    .$dynamic();
  const filas = await (pagina
    ? consulta.limit(ATENCIONES_POR_PAGINA).offset((pagina - 1) * ATENCIONES_POR_PAGINA)
    : consulta);

  const personas = await participantesDe(filas.flatMap((a) => a.incidenciaIds));
  const haceQuinceDias = Date.now() - 15 * 24 * 60 * 60 * 1000;
  return filas.map((a) => ({
    ...a,
    participantes: personas.filter((p) => a.incidenciaIds.includes(p.incidenciaId)),
    gestiona: gestiona(u, a),
    lleva: llevaElCaso(u, a),
    sinMovimiento:
      a.estado === "abierta" && new Date(a.ultimoMovimiento).getTime() < haceQuinceDias,
  }));
}
export type FilaAtencion = Awaited<ReturnType<typeof listarAtenciones>>[number];

export async function contarAtenciones(u: Usuario, f: FiltrosAtencion) {
  const [{ total }] = await db
    .select({ total: count() })
    .from(atencion)
    .where(dondeAtenciones(u, f));
  return total;
}
