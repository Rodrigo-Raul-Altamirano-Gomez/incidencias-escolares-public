import { and, asc, eq, inArray, ne, or, sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import { registrar } from "@/bitacora";
import { db, type Conexion } from "@/db";
import {
  actuacion,
  adjunto,
  atencion,
  atencionIncidencia,
  incidencia,
  persona,
  usuario,
} from "@/db/esquema";
import { ErrorDeUsuario } from "@/errores";
import {
  atencionVisible,
  casoDeAtencion,
  casoDeIncidencia,
  incidenciaVisible,
} from "@/modulos/acceso";
import { cerrarAtencion, verAtencion } from "@/modulos/atenciones";
import { verIncidencia } from "@/modulos/incidencias";
import { corrige, dictaSancion, gestiona, llevaElCaso, type Caso, type Usuario } from "@/permisos";
import {
  DIAS_PEDIR_RECONSIDERACION,
  DIAS_RESOLVER_RECONSIDERACION,
  diasHabilesEntre,
  finDeSuspension,
  MAX_DIAS_SUSPENSION,
  sumarDiasHabiles,
} from "@/plazos";
import {
  CRITERIOS_PROPORCIONALIDAD,
  hoy,
  MODALIDADES_ACOMPANAMIENTO,
  SUBTIPOS_CORRECTIVA,
  SUBTIPOS_SANCION,
  TIPOS_ACTUACION,
  type CriterioProporcionalidad,
  type SubtipoCorrectiva,
  type SubtipoSancion,
  type TipoActuacion,
} from "@/textos";
import { casilla, fecha, hora, id, opcional, texto } from "@/validacion";

/** Una actuación o un adjunto pertenece a una incidencia o a una atención. */
export type Destino = { incidenciaId: number } | { atencionId: number };

const TIPOS_LEGADOS: Record<string, TipoActuacion> = {
  "Medida inmediata": "intervencion_inmediata",
  Conversación: "intervencion_inmediata",
  Llamada: "comunicacion_familia",
  "Aviso o citación al apoderado": "comunicacion_familia",
  Reunión: "reunion_compromiso",
  Compromiso: "reunion_compromiso",
  "Acuerdo del comité": "pronunciamiento_comite",
  Derivación: "derivacion",
  Otra: "intervencion_inmediata",
};

const subtiposCorrectiva = Object.keys(SUBTIPOS_CORRECTIVA) as [
  SubtipoCorrectiva,
  ...SubtipoCorrectiva[],
];
const subtiposSancion = Object.keys(SUBTIPOS_SANCION) as [SubtipoSancion, ...SubtipoSancion[]];
const criteriosKeys = Object.keys(CRITERIOS_PROPORCIONALIDAD) as [
  CriterioProporcionalidad,
  ...CriterioProporcionalidad[],
];
const modalidadesKeys = Object.keys(MODALIDADES_ACOMPANAMIENTO) as [
  keyof typeof MODALIDADES_ACOMPANAMIENTO,
  ...(keyof typeof MODALIDADES_ACOMPANAMIENTO)[],
];

const listaCriterios = z
  .union([
    z.string().transform((s) => (s.trim().startsWith("[") ? (JSON.parse(s) as unknown) : [s])),
    z.array(z.string()),
  ])
  .pipe(z.array(z.enum(criteriosKeys)))
  .transform((cs) => [...new Set(cs)])
  .optional();

const baseComun = {
  estado: z
    .enum(["pendiente", "realizada", "no_realizada"], { error: "Falta el estado" })
    .default("realizada"),
  fecha,
  hora,
  medio: opcional,
  personaId: id.optional(),
  comunicadoFamilia: casilla,
  responsable: opcional,
  asistentes: opcional,
  descripcion: texto("Falta la descripción"),
  resultado: texto("").optional(),
  entidad: opcional,
  documento: opcional,
  cerrar: casilla,
};

const variantesActuacion = z.discriminatedUnion("tipo", [
  z.object({
    ...baseComun,
    tipo: z.literal("intervencion_inmediata"),
    accionInmediata: opcional,
  }),
  z.object({
    ...baseComun,
    tipo: z.literal("medida_proteccion"),
    medidasResguardo: opcional,
  }),
  z.object({
    ...baseComun,
    tipo: z.literal("comunicacion_familia"),
    familiar: opcional,
    parentesco: opcional,
    fechaCitacion: fecha.optional(),
    horaCitacion: hora,
  }),
  z.object({
    ...baseComun,
    tipo: z.literal("descargo"),
    declarante: z.enum(["estudiante", "apoderado", "ambos"]).default("estudiante"),
    acompanadoPor: opcional,
    firmoActa: casilla,
  }),
  z.object({
    ...baseComun,
    tipo: z.literal("reunion_compromiso"),
    acuerdos: texto("", 2000).optional(),
    accionReparadora: opcional,
    fechaSeguimiento: fecha.optional(),
  }),
  z.object({
    ...baseComun,
    tipo: z.literal("medida_correctiva"),
    subtipo: z.enum(subtiposCorrectiva, { error: "Elige qué medida correctiva se aplica" }),
    duracionODetalle: opcional,
  }),
  z.object({
    ...baseComun,
    tipo: z.literal("medida_sancionadora"),
    personaId: id,
    subtipo: z.enum(subtiposSancion, { error: "Elige la medida sancionadora" }),
    diasHabiles: z.coerce
      .number()
      .int()
      .min(1, "La suspensión temporal es de 1 a 3 días hábiles")
      .max(MAX_DIAS_SUSPENSION, "La suspensión temporal no puede superar 3 días hábiles")
      .optional(),
    fechaInicio: fecha.optional(),
    causal: opcional,
    criterios74: listaCriterios,
    justificacionProporcionalidad: texto("", 1000).optional(),
    sinDescargoMotivo: opcional,
    comunicadoUgel: casilla,
  }),
  z.object({
    ...baseComun,
    tipo: z.literal("acompanamiento"),
    modalidad: z.enum(modalidadesKeys).default("interno_ie"),
    institucion: opcional,
  }),
  z.object({
    ...baseComun,
    tipo: z.literal("pronunciamiento_comite"),
    clase: z.enum(["dirimencia_gravedad", "acuerdo_colegiado"]).default("acuerdo_colegiado"),
    gravedadDirimida: z.enum(["leve", "grave", "muy_grave"]).optional(),
    integrantes: opcional,
  }),
  z.object({
    ...baseComun,
    tipo: z.literal("reconsideracion"),
    etapa: z.enum(["presentacion", "resolucion"], { error: "Indica la etapa de la reconsideración" }),
    solicitante: opcional,
    fallo: z.enum(["fundada", "infundada"]).optional(),
    medidaResultante: opcional,
  }),
  z.object({
    ...baseComun,
    tipo: z.literal("derivacion"),
    infraccionPenal: casilla,
  }),
]);

const limpio = (obj: Record<string, unknown>) => {
  const pares = Object.entries(obj).filter(
    ([, v]) => v !== undefined && v !== "" && !(Array.isArray(v) && v.length === 0),
  );
  return pares.length ? Object.fromEntries(pares) : null;
};

export const datosActuacion = z
  .preprocess((entrada) => {
    if (!entrada || typeof entrada !== "object") return entrada;
    const copia = { ...(entrada as Record<string, unknown>) };
    if (typeof copia.tipo === "string" && copia.tipo in TIPOS_LEGADOS)
      copia.tipo = TIPOS_LEGADOS[copia.tipo];
    return copia;
  }, variantesActuacion)
  .superRefine((a, ctx) => {
    const error = (message: string) => ctx.addIssue({ code: "custom", message });
    if (a.estado !== "pendiente" && a.fecha > hoy())
      error("Si aún no ocurre, márcala como pendiente");
    if (a.cerrar && a.estado !== "realizada")
      error("Para cerrar la atención, la actuación debe estar realizada");
    if (a.tipo === "derivacion" && !a.entidad) error("Indica a qué entidad se deriva");
    if (
      a.tipo === "medida_sancionadora" &&
      a.subtipo === "suspension_temporal" &&
      a.diasHabiles === undefined
    )
      error("Indica cuántos días hábiles dura la suspensión (1 a 3)");
    if (
      a.tipo === "pronunciamiento_comite" &&
      a.clase === "dirimencia_gravedad" &&
      !a.gravedadDirimida
    )
      error("Indica la gravedad determinada por el Comité");
    if (a.tipo === "reconsideracion") {
      if (a.etapa === "presentacion" && !a.solicitante)
        error("Indica quién solicita la reconsideración");
      if (a.etapa === "resolucion" && !a.fallo)
        error("Indica si la reconsideración es fundada o infundada");
    }
  })
  .transform((a) => {
    let especificos: Record<string, unknown> = {};
    let comunicadoFamilia = a.comunicadoFamilia;
    switch (a.tipo) {
      case "intervencion_inmediata":
        especificos = { accionInmediata: a.accionInmediata };
        break;
      case "medida_proteccion":
        especificos = { medidasResguardo: a.medidasResguardo };
        break;
      case "comunicacion_familia":
        comunicadoFamilia = true;
        especificos = {
          familiar: a.familiar,
          parentesco: a.parentesco,
          fechaCitacion: a.fechaCitacion,
          horaCitacion: a.horaCitacion,
        };
        break;
      case "descargo":
        especificos = {
          declarante: a.declarante,
          acompanadoPor: a.acompanadoPor,
          firmoActa: a.firmoActa || undefined,
        };
        break;
      case "reunion_compromiso":
        especificos = {
          acuerdos: a.acuerdos,
          accionReparadora: a.accionReparadora,
          fechaSeguimiento: a.fechaSeguimiento,
        };
        break;
      case "medida_correctiva":
        especificos = { subtipo: a.subtipo, duracionODetalle: a.duracionODetalle };
        break;
      case "medida_sancionadora": {
        const inicio = a.subtipo === "suspension_temporal" ? (a.fechaInicio ?? a.fecha) : undefined;
        const dias =
          a.subtipo === "suspension_temporal" ? (a.diasHabiles as 1 | 2 | 3) : undefined;
        especificos = {
          subtipo: a.subtipo,
          diasHabiles: dias,
          fechaInicio: inicio,
          fechaFin: inicio && dias ? finDeSuspension(inicio, dias) : undefined,
          causal: a.causal,
          criterios74: a.criterios74,
          justificacionProporcionalidad: a.justificacionProporcionalidad,
          sinDescargoMotivo: a.sinDescargoMotivo,
          comunicadoUgel:
            a.subtipo === "separacion_definitiva" && a.comunicadoUgel ? true : undefined,
        };
        break;
      }
      case "acompanamiento":
        especificos = { modalidad: a.modalidad, institucion: a.institucion };
        break;
      case "pronunciamiento_comite":
        especificos = {
          clase: a.clase,
          gravedadDirimida: a.gravedadDirimida,
          integrantes: a.integrantes,
        };
        break;
      case "reconsideracion":
        especificos = {
          etapa: a.etapa,
          solicitante: a.solicitante,
          fallo: a.fallo,
          medidaResultante: a.medidaResultante,
        };
        break;
      case "derivacion":
        especificos = { infraccionPenal: a.infraccionPenal || undefined };
        break;
    }
    return {
      tipo: a.tipo,
      estado: a.estado,
      fecha: a.fecha,
      hora: a.hora,
      medio: a.medio,
      personaId: a.personaId,
      comunicadoFamilia,
      responsable: a.responsable,
      asistentes: a.asistentes,
      descripcion: a.descripcion,
      resultado: a.resultado,
      entidad: a.tipo === "derivacion" ? a.entidad : undefined,
      documento: a.documento,
      cerrar: a.cerrar,
      datos: limpio(especificos),
    };
  });

export type DatosActuacion = z.output<typeof datosActuacion>;

/**
 * RN-19 (anti-burocracia): devuelve únicamente los tipos de actuación que tienen sentido
 * para el rol del usuario y el estado del caso, evitando formularios con trámites ajenos.
 */
export function tiposActuacionPara(
  u: Usuario,
  caso: Caso & { creadoPor?: string; estado?: string },
  contexto: { enAtencion?: boolean; tieneSeparacion?: boolean } = {},
): TipoActuacion[] {
  if (!u.activo || caso.implicado || caso.estado === "anulada") return [];
  const esGestor = gestiona(u, caso);
  const esAutorLeve =
    !contexto.enAtencion &&
    Boolean(
      caso.creadoPor &&
        corrige(u, {
          ...caso,
          creadoPor: caso.creadoPor,
          estado: caso.estado ?? "registrada",
        }),
    );

  // Un docente o auxiliar que solo reportó una falta grave/muy grave únicamente deja constancia inmediata.
  if (!esGestor && !esAutorLeve) {
    return caso.creadoPor === u.id ? ["intervencion_inmediata", "medida_proteccion"] : [];
  }
  // Falta leve propia fuera de atención: solo las 5 opciones cotidianas.
  if (!esGestor && esAutorLeve) {
    return [
      "intervencion_inmediata",
      "comunicacion_familia",
      "descargo",
      "reunion_compromiso",
      "medida_correctiva",
    ];
  }

  const tipos: TipoActuacion[] = [
    "intervencion_inmediata",
    "medida_proteccion",
    "comunicacion_familia",
    "descargo",
    "reunion_compromiso",
    "medida_correctiva",
    "acompanamiento",
    "derivacion",
  ];
  if (dictaSancion(u, caso)) {
    tipos.splice(6, 0, "medida_sancionadora");
    if (caso.aCargo === "comite" || caso.dudaGravedad || !caso.hayToe)
      tipos.push("pronunciamiento_comite");
    if (contexto.enAtencion && contexto.tieneSeparacion) tipos.push("reconsideracion");
  }
  return tipos;
}

/** Comprueba que el usuario pueda agregar algo a ese caso. */
export async function puedeAgregar(u: Usuario, destino: Destino): Promise<boolean> {
  if ("atencionId" in destino) {
    const a = await verAtencion(u, destino.atencionId);
    return Boolean(a?.gestiona && a.estado === "abierta");
  }
  const i = await verIncidencia(u, destino.incidenciaId);
  if (!i || i.estado === "anulada") return false;
  return i.gestiona || (i.creadoPor === u.id && !i.caso.implicado);
}

/** Verifica si ya consta la versión o descargo del estudiante en el caso (DS 021-2026, num. 8.2). */
export async function tieneDescargoPrevio(
  destino: Destino,
  personaId: number,
  conexion: Conexion = db,
): Promise<boolean> {
  const [existente] = await conexion
    .select({ id: actuacion.id })
    .from(actuacion)
    .where(
      and(
        delCaso(actuacion, destino),
        eq(actuacion.tipo, "descargo"),
        eq(actuacion.estado, "realizada"),
        or(eq(actuacion.personaId, personaId), sql`${actuacion.personaId} is null`),
      ),
    )
    .limit(1);
  return Boolean(existente);
}

type ContextoCaso = {
  caso: Caso & { creadoPor?: string; estado?: string };
  estadoAtencion?: "abierta" | "cerrada";
  participantes: { personaId: number | null; papel: string }[];
  incidenciasObjeto?: { id: number; gravedad: "leve" | "grave" | "muy_grave" }[];
};

async function leerContexto(
  u: Usuario,
  destino: Destino,
  permitirCerradaParaReconsiderar: boolean,
): Promise<ContextoCaso> {
  if ("atencionId" in destino) {
    const a = await verAtencion(u, destino.atencionId);
    if (!a?.gestiona) throw new ErrorDeUsuario("No puedes agregar actuaciones a este caso");
    if (a.estado === "cerrada" && !permitirCerradaParaReconsiderar)
      throw new ErrorDeUsuario("La atención está cerrada");
    return {
      caso: a.caso,
      estadoAtencion: a.estado,
      participantes: a.participantes,
      incidenciasObjeto: a.incidencias.filter((i) => !i.esReferencia),
    };
  }
  const i = await verIncidencia(u, destino.incidenciaId);
  if (!i || i.estado === "anulada" || !(i.gestiona || (i.creadoPor === u.id && !i.caso.implicado)))
    throw new ErrorDeUsuario("No puedes agregar actuaciones a este caso");
  return {
    caso: { ...i.caso, creadoPor: i.creadoPor, estado: i.estado },
    participantes: i.participantes,
  };
}

export async function crearActuacion(
  u: Usuario,
  destino: Destino,
  { cerrar, ...datos }: DatosActuacion,
) {
  const esPresentacionReconsideracion =
    datos.tipo === "reconsideracion" &&
    (datos.datos as { etapa?: string } | null)?.etapa === "presentacion";
  const ctx = await leerContexto(u, destino, esPresentacionReconsideracion);

  // Permisos específicos por tipo de actuación (RN-04, RN-07, RN-11, IX.a y IX.b).
  if (
    datos.tipo === "medida_sancionadora" ||
    datos.tipo === "pronunciamiento_comite" ||
    datos.tipo === "reconsideracion"
  ) {
    if (!dictaSancion(u, ctx.caso))
      throw new ErrorDeUsuario(
        `Solo dirección (o el Comité en su reemplazo) puede registrar «${TIPOS_ACTUACION[datos.tipo]}»`,
      );
  }
  if (datos.tipo === "medida_correctiva") {
    const autorDeLeve =
      "incidenciaId" in destino &&
      Boolean(
        ctx.caso.creadoPor &&
          corrige(u, {
            ...ctx.caso,
            creadoPor: ctx.caso.creadoPor,
            estado: ctx.caso.estado ?? "registrada",
          }),
      );
    if (!gestiona(u, ctx.caso) && !autorDeLeve)
      throw new ErrorDeUsuario("No tienes competencia para dictar medidas correctivas en este caso");
  }

  // Validación del participante destinatario.
  if (datos.personaId !== undefined) {
    const papeles = ctx.participantes
      .filter((p) => p.personaId === datos.personaId)
      .map((p) => p.papel);
    if (papeles.length === 0)
      throw new ErrorDeUsuario("La persona elegida no figura como participante en este caso");
    if (
      (datos.tipo === "medida_correctiva" || datos.tipo === "medida_sancionadora") &&
      !papeles.some((p) => p === "presunto_responsable" || p === "por_confirmar" || p === "otro")
    )
      throw new ErrorDeUsuario(
        "No se puede aplicar una medida disciplinaria a quien solo figura como afectado o testigo",
      );
  }

  // RF-31 y RN-16: debido proceso ágil antes de una sanción.
  if (datos.tipo === "medida_sancionadora") {
    const detalleSancion = (datos.datos ?? {}) as { sinDescargoMotivo?: string };
    const hayDescargo = await tieneDescargoPrevio(destino, datos.personaId!);
    if (!hayDescargo && !detalleSancion.sinDescargoMotivo)
      throw new ErrorDeUsuario(
        "Aún no figura el descargo del estudiante: regístralo antes o anota en una línea por qué no se pudo recibir",
      );
  }

  // Num. 9.2: la reconsideración opera sobre una atención con separación definitiva previa.
  let datosGuardar = datos.datos;
  if (datos.tipo === "reconsideracion") {
    if (!("atencionId" in destino))
      throw new ErrorDeUsuario("La reconsideración se registra dentro de la atención del caso");
    const previas = await actuacionesDe(destino);
    const separacion = previas.find(
      (a) =>
        a.tipo === "medida_sancionadora" &&
        a.estado === "realizada" &&
        (a.datos as { subtipo?: string } | null)?.subtipo === "separacion_definitiva",
    );
    if (!separacion)
      throw new ErrorDeUsuario(
        "Solo cabe reconsideración cuando se emitió separación definitiva en el caso",
      );
    const actual = (datosGuardar ?? {}) as Record<string, unknown>;
    if (actual.etapa === "presentacion") {
      const diasTranscurridos = diasHabilesEntre(separacion.fecha, datos.fecha);
      datosGuardar = {
        ...actual,
        fueraDePlazo: diasTranscurridos > DIAS_PEDIR_RECONSIDERACION || undefined,
        venceResolucion: sumarDiasHabiles(datos.fecha, DIAS_RESOLVER_RECONSIDERACION),
      };
    }
  }

  await db.transaction(async (tx) => {
    // Si la atención estaba cerrada y entra una reconsideración, se reabre en el mismo paso (RF-19, 9.2).
    if (esPresentacionReconsideracion && "atencionId" in destino && ctx.estadoAtencion === "cerrada") {
      await tx
        .update(atencion)
        .set({
          estado: "abierta",
          aCargo: "comite",
          motivoCierre: null,
          resultado: null,
          cerradaEn: null,
        })
        .where(eq(atencion.id, destino.atencionId));
      await tx
        .update(incidencia)
        .set({ estado: "en_atencion" })
        .where(
          sql`${incidencia.id} in (select incidencia_id from ${atencionIncidencia}
            where atencion_id = ${destino.atencionId} and not es_referencia)`,
        );
      await registrar(
        {
          accion: "modificar",
          usuarioId: u.id,
          tabla: "atencion",
          registroId: destino.atencionId,
          detalle: {
            motivo: "Reabierta por solicitud de reconsideración",
            antes: { estado: "cerrada" },
            ahora: { estado: "abierta", aCargo: "comite" },
          },
        },
        tx,
      );
    }

    const [creada] = await tx
      .insert(actuacion)
      .values({ ...destino, ...datos, datos: datosGuardar, creadoPor: u.id })
      .returning({ id: actuacion.id });
    await registrar(
      {
        accion: "crear",
        usuarioId: u.id,
        tabla: "actuacion",
        registroId: creada.id,
        detalle: { ...destino, tipo: datos.tipo },
      },
      tx,
    );

    // Num. 7.2.a: al dirimir la gravedad, se despeja la duda y se fija la gravedad definitiva.
    const dirimencia =
      datos.tipo === "pronunciamiento_comite" && datos.estado === "realizada"
        ? (datosGuardar as {
            clase?: string;
            gravedadDirimida?: "leve" | "grave" | "muy_grave";
          } | null)
        : null;
    if (dirimencia?.clase === "dirimencia_gravedad" && dirimencia.gravedadDirimida) {
      await aplicarDirimencia(tx, u, destino, ctx, dirimencia.gravedadDirimida);
    }
  });

  // RN-09: al derivar a una entidad o resolver una reconsideración se puede cerrar la atención en el mismo paso.
  if (cerrar && "atencionId" in destino) {
    if (datos.tipo === "derivacion") {
      await cerrarAtencion(u, destino.atencionId, {
        motivo: `Derivada a ${datos.entidad}`,
        resultado: datos.descripcion,
        descartarPendientes: true,
      });
    } else if (
      datos.tipo === "reconsideracion" &&
      (datosGuardar as { etapa?: string } | null)?.etapa === "resolucion"
    ) {
      const fallo = (datosGuardar as { fallo?: string } | null)?.fallo;
      await cerrarAtencion(u, destino.atencionId, {
        motivo: `Reconsideración declarada ${fallo}`,
        resultado: datos.descripcion,
        descartarPendientes: true,
      });
    }
  }
}

const NIVEL = { leve: 1, grave: 2, muy_grave: 3 } as const;

async function aplicarDirimencia(
  tx: Conexion,
  u: Usuario,
  destino: Destino,
  ctx: ContextoCaso,
  gravedadDirimida: "leve" | "grave" | "muy_grave",
) {
  if ("incidenciaId" in destino) {
    await tx
      .update(incidencia)
      .set({ gravedad: gravedadDirimida, dudaGravedad: false })
      .where(eq(incidencia.id, destino.incidenciaId));
    await registrar(
      {
        accion: "modificar",
        usuarioId: u.id,
        tabla: "incidencia",
        registroId: destino.incidenciaId,
        detalle: {
          motivo: "Gravedad dirimida por el Comité de Gestión del Bienestar",
          antes: { gravedad: ctx.caso.gravedad, dudaGravedad: ctx.caso.dudaGravedad },
          ahora: { gravedad: gravedadDirimida, dudaGravedad: false },
        },
      },
      tx,
    );
    return;
  }

  const idsObjeto = (ctx.incidenciasObjeto ?? []).map((i) => i.id);
  if (idsObjeto.length) {
    await tx
      .update(incidencia)
      .set({ gravedad: gravedadDirimida, dudaGravedad: false })
      .where(and(inArray(incidencia.id, idsObjeto), eq(incidencia.dudaGravedad, true)));
  }
  const restantes = await tx
    .select({ gravedad: incidencia.gravedad })
    .from(incidencia)
    .where(inArray(incidencia.id, idsObjeto));
  let gravedadAtencion = gravedadDirimida;
  for (const r of restantes)
    if (NIVEL[r.gravedad] > NIVEL[gravedadAtencion]) gravedadAtencion = r.gravedad;
  const nuevoACargo =
    gravedadAtencion === "muy_grave" || !ctx.caso.hayToe ? ("comite" as const) : ("toe" as const);
  await tx
    .update(atencion)
    .set({ gravedad: gravedadAtencion, aCargo: nuevoACargo })
    .where(eq(atencion.id, destino.atencionId));
  await registrar(
    {
      accion: "modificar",
      usuarioId: u.id,
      tabla: "atencion",
      registroId: destino.atencionId,
      detalle: {
        motivo: "Gravedad dirimida por el Comité de Gestión del Bienestar",
        antes: { gravedad: ctx.caso.gravedad, aCargo: ctx.caso.aCargo },
        ahora: { gravedad: gravedadAtencion, aCargo: nuevoACargo },
      },
    },
    tx,
  );
}

export const cambioActuacion = z.object({
  estado: z.enum(["pendiente", "realizada", "no_realizada"]),
  fecha,
  resultado: texto("").optional(),
});

export async function actualizarActuacion(
  u: Usuario,
  actuacionId: number,
  datos: z.output<typeof cambioActuacion>,
) {
  const [a] = await db.select().from(actuacion).where(eq(actuacion.id, actuacionId));
  const destino: Destino | undefined =
    a && (a.atencionId ? { atencionId: a.atencionId } : { incidenciaId: a.incidenciaId! });
  if (!destino || !(await puedeAgregar(u, destino)))
    throw new ErrorDeUsuario("No puedes modificar esta actuación");
  // Quien solo es autor de la incidencia modifica únicamente lo que él escribió.
  if (a.creadoPor !== u.id && "incidenciaId" in destino) {
    const i = await verIncidencia(u, destino.incidenciaId);
    if (!i?.gestiona) throw new ErrorDeUsuario("No puedes modificar esta actuación");
  }
  if (datos.estado !== "pendiente" && datos.fecha > hoy())
    throw new ErrorDeUsuario("Si aún no ocurre, déjala como pendiente");

  await db.transaction(async (tx) => {
    await tx
      .update(actuacion)
      .set({ ...datos, resultado: datos.resultado ?? null })
      .where(eq(actuacion.id, actuacionId));
    await registrar(
      {
        accion: "modificar",
        usuarioId: u.id,
        tabla: "actuacion",
        registroId: actuacionId,
        detalle: { antes: { estado: a.estado, fecha: a.fecha, resultado: a.resultado } },
      },
      tx,
    );
  });
}

/**
 * Lo anotado en una incidencia, o en una atención y en todas sus incidencias.
 * Sirve para actuaciones y adjuntos.
 */
export const delCaso = (tabla: typeof actuacion | typeof adjunto, destino: Destino) =>
  "atencionId" in destino
    ? or(
        eq(tabla.atencionId, destino.atencionId),
        sql`${tabla.incidenciaId} in (select v.incidencia_id from atencion_incidencia v
          where v.atencion_id = ${destino.atencionId} and not v.es_referencia)`,
      )
    : eq(tabla.incidenciaId, destino.incidenciaId);

/** Actuaciones de un caso. El llamador ya comprobó que el usuario puede verlo. */
export const actuacionesDe = (destino: Destino, soloDe?: string) =>
  listar(
    and(delCaso(actuacion, destino), soloDe ? eq(actuacion.creadoPor, soloDe) : undefined),
  );

const listar = (donde: SQL | undefined) =>
  db
    .select({ actuacion, autor: usuario.nombre, personaNombre: persona.nombre })
    .from(actuacion)
    .innerJoin(usuario, eq(usuario.id, actuacion.creadoPor))
    .leftJoin(persona, eq(persona.id, actuacion.personaId))
    .where(donde)
    .orderBy(asc(actuacion.fecha), asc(actuacion.id))
    .then((filas) =>
      filas.map((f) => ({
        ...f.actuacion,
        autor: f.autor,
        personaNombre: f.personaNombre,
      })),
    );
export type Actuacion = Awaited<ReturnType<typeof listar>>[number];

/**
 * Actuaciones por hacer en los casos que el usuario gestiona, y las que él mismo escribió. Una leve
 * que no está en una atención es de su autor: TOE no ve los compromisos de cada docente.
 */
export async function pendientesDe(u: Usuario) {
  const [incidencias, atenciones] = await Promise.all([
    db
      .select({
        id: incidencia.id,
        gravedad: incidencia.gravedad,
        urgente: incidencia.urgente,
        dudaGravedad: incidencia.dudaGravedad,
        ...casoDeIncidencia(u),
      })
      .from(incidencia)
      .innerJoin(
        actuacion,
        and(eq(actuacion.incidenciaId, incidencia.id), eq(actuacion.estado, "pendiente")),
      )
      // Lo anulado ya no se puede actualizar: no debe quedar pendiente para siempre.
      .where(and(incidenciaVisible(u), ne(incidencia.estado, "anulada"))),
    db
      .select({
        id: atencion.id,
        gravedad: atencion.gravedad,
        aCargo: atencion.aCargo,
        ...casoDeAtencion(u),
      })
      .from(atencion)
      .innerJoin(
        actuacion,
        and(eq(actuacion.atencionId, atencion.id), eq(actuacion.estado, "pendiente")),
      )
      .where(atencionVisible(u)),
  ]);
  const aSuCargo = incidencias
    .filter((c) => llevaElCaso(u, c) && (c.aCargo || c.gravedad !== "leve" || c.urgente || c.dudaGravedad))
    .map((c) => c.id);
  const propias = incidencias.filter((i) => !i.implicado).map((i) => i.id);
  const atencionesPropias = atenciones.filter((a) => !a.implicado).map((a) => a.id);

  return listar(
    and(
      eq(actuacion.estado, "pendiente"),
      or(
        inArray(actuacion.incidenciaId, aSuCargo),
        inArray(
          actuacion.atencionId,
          atenciones.filter((c) => llevaElCaso(u, c)).map((c) => c.id),
        ),
        and(inArray(actuacion.incidenciaId, propias), eq(actuacion.creadoPor, u.id)),
        and(inArray(actuacion.atencionId, atencionesPropias), eq(actuacion.creadoPor, u.id)),
      ),
    ),
  );
}
