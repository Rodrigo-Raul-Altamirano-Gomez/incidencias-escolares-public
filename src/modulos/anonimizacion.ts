import { and, asc, eq, inArray, sql, type SQL } from "drizzle-orm";
import { registrar } from "@/bitacora";
import { db, type Conexion } from "@/db";
import {
  actuacion,
  adjunto,
  anotacion,
  asistencia,
  atencion,
  bitacora,
  incidencia,
  matricula,
  participante,
  persona,
  usuario,
} from "@/db/esquema";
import { ErrorDeUsuario } from "@/errores";
import { atencionVisible, casoDeAtencion, casoDeIncidencia, incidenciaVisible } from "@/modulos/acceso";
import type { Destino } from "@/modulos/actuaciones";
import { verAtencion } from "@/modulos/atenciones";
import { alfabetico, verIncidencia } from "@/modulos/incidencias";
import { cerrarAcceso } from "@/modulos/usuarios";
import { llevaElCaso, puede, type Usuario } from "@/permisos";
import { etiquetaActuacion, hoy, type MOTIVOS_ANONIMIZAR } from "@/textos";

// Única parte de la aplicación que borra de verdad (RF-28). No guarda lo que decía antes.

/** Años que se conservan los datos después de que el estudiante se va (ERS, C-04). */
export const ANIOS_CONSERVACION = 5;
const ELIMINADO = "Eliminado por anonimización";

const anioActual = () => Number(hoy().slice(0, 4));

/** Estudiantes que ya cumplieron el plazo, contado desde su último año de matrícula. */
export function plazoCumplido() {
  const ultimo = sql<number>`coalesce(max(${matricula.anio}),
    extract(year from ${persona.creadoEn} at time zone 'America/Lima'))::int`;
  return db
    .select({ id: persona.id, nombre: persona.nombre, ultimo })
    .from(persona)
    .leftJoin(matricula, eq(matricula.personaId, persona.id))
    .where(and(eq(persona.tipo, "estudiante"), sql`${persona.anonimizadaEn} is null`))
    .groupBy(persona.id)
    .having(sql`${ultimo} + ${ANIOS_CONSERVACION}::int < ${anioActual()}::int`)
    .orderBy(asc(ultimo), alfabetico(persona.nombre), asc(persona.id));
}

/** En esas incidencias participa alguien registrado que sigue siendo identificable. */
const quedaAlguien = (incidencias: SQL) => sql`exists (
  select 1 from participante p join persona q on q.id = p.persona_id
  where p.incidencia_id in (${incidencias}) and q.anonimizada_en is null)`;

const objetosDe = (atencionId: SQL) => sql`select v.incidencia_id from atencion_incidencia v
  where v.atencion_id = ${atencionId} and not v.es_referencia`;

/**
 * Borra los datos de una persona. Los casos en los que no queda nadie identificable se vacían;
 * en los demás, quien los lleva revisa los textos a mano (porRevisar).
 */
export async function anonimizar(
  u: Usuario,
  personaId: number,
  motivo: (typeof MOTIVOS_ANONIMIZAR)[number],
) {
  if (!puede(u, "administrar")) throw new ErrorDeUsuario("Solo un administrador puede anonimizar");
  if (personaId === u.personaId) throw new ErrorDeUsuario("No puedes anonimizarte a ti");

  await db.transaction(async (tx) => {
    const [p] = await tx.select().from(persona).where(eq(persona.id, personaId)).for("update");
    if (!p || p.anonimizadaEn) throw new ErrorDeUsuario("Esa persona no existe o ya fue anonimizada");
    const [matriculada] = await tx
      .select({ id: matricula.id })
      .from(matricula)
      .where(
        and(eq(matricula.personaId, p.id), eq(matricula.anio, anioActual()), eq(matricula.activa, true)),
      );
    if (matriculada || (p.tipo === "trabajador" && p.activo))
      throw new ErrorDeUsuario(`${p.nombre} sigue en el colegio: primero retírala en «Corregir datos»`);

    const casos = (
      await tx
        .selectDistinct({ id: participante.incidenciaId })
        .from(participante)
        .where(eq(participante.personaId, p.id))
    ).map((f) => f.id);
    const suyas = casos.length
      ? await tx
          .select({ id: atencion.id, estado: atencion.estado })
          .from(atencion)
          .where(
            sql`"atencion"."id" in (select v.atencion_id from atencion_incidencia v
              where v.incidencia_id in ${casos} and not v.es_referencia)`,
          )
      : [];
    const [sinAtender] = await tx
      .select({ id: incidencia.id })
      .from(incidencia)
      .where(
        and(
          inArray(incidencia.id, casos),
          eq(incidencia.estado, "registrada"),
          sql`(${incidencia.gravedad} <> 'leve' or ${incidencia.dudaGravedad})`,
        ),
      );
    if (sinAtender || suyas.some((a) => a.estado === "abierta"))
      throw new ErrorDeUsuario(`${p.nombre} tiene asuntos en curso: consulta con dirección`);
    const atenciones = suyas.map((a) => a.id);

    await tx
      .update(persona)
      .set({
        nombre: `Persona anonimizada ${p.id}`,
        dni: null,
        telefono: null,
        cargo: null,
        apoderadoNombre: null,
        apoderadoTelefono: null,
        activo: false,
        anonimizadaEn: sql`now()`,
      })
      .where(eq(persona.id, p.id));
    await tx.delete(anotacion).where(eq(anotacion.personaId, p.id));
    await tx.update(participante).set({ detalle: null }).where(eq(participante.personaId, p.id));
    await tx.update(actuacion).set({ personaId: null }).where(eq(actuacion.personaId, p.id));
    await tx
      .update(asistencia)
      .set({ motivo: null })
      .where(
        inArray(
          asistencia.matriculaId,
          tx.select({ id: matricula.id }).from(matricula).where(eq(matricula.personaId, p.id)),
        ),
      );
    await anonimizarAcceso(tx, p.id);
    await limpiarBitacora(tx, p.id, casos, atenciones);
    await vaciarCasos(tx, casos, atenciones);
    await registrar(
      {
        accion: "anonimizar",
        usuarioId: u.id,
        tabla: "persona",
        registroId: p.id,
        detalle: { motivo },
      },
      tx,
    );
  });
}

async function anonimizarAcceso(tx: Conexion, personaId: number) {
  const acceso = await tx.query.usuario.findFirst({ where: eq(usuario.personaId, personaId) });
  if (!acceso) return;
  await cerrarAcceso(tx, acceso.id, true);
  await tx
    .update(usuario)
    .set({
      nombre: `Persona anonimizada ${personaId}`,
      correo: `persona-${personaId}@anonimizada.invalid`,
      imagen: null,
      activo: false,
      esAdmin: false,
      esComite: false,
    })
    .where(eq(usuario.id, acceso.id));
  await tx
    .update(bitacora)
    .set({ detalle: null })
    .where(
      sql`(${bitacora.tabla} = 'usuario' and ${bitacora.registroId} = ${acceso.id})
        or ${bitacora.detalle}->>'correo' = ${acceso.correo}`,
    );
}

/** La bitácora guarda valores anteriores: también ahí se borran los de la persona y sus casos. */
async function limpiarBitacora(
  tx: Conexion,
  personaId: number,
  casos: number[],
  atenciones: number[],
) {
  await tx
    .update(bitacora)
    .set({ detalle: null })
    .where(and(eq(bitacora.tabla, "persona"), eq(bitacora.registroId, String(personaId))));
  await tx
    .update(bitacora)
    .set({
      detalle: sql`jsonb_set(${bitacora.detalle}, '{antes}', coalesce((
        select jsonb_agg(x) from jsonb_array_elements(${bitacora.detalle}->'antes') x
        where (x->>'id')::int <> ${personaId}), '[]'::jsonb))`,
    })
    .where(
      and(
        eq(bitacora.accion, "importar"),
        sql`${bitacora.detalle}->'antes' @> ${JSON.stringify([{ id: personaId }])}::jsonb`,
      ),
    );

  const sinTextos = {
    detalle: sql`(${bitacora.detalle} - 'antes') || ${JSON.stringify({ motivo: ELIMINADO })}::jsonb`,
  };
  const cambio = eq(bitacora.accion, "modificar");
  // Incluye las incidencias donde figuró por error y luego se corrigió.
  await tx
    .update(bitacora)
    .set(sinTextos)
    .where(
      and(
        cambio,
        eq(bitacora.tabla, "incidencia"),
        sql`(${inArray(bitacora.registroId, casos.map(String))}
          or ${bitacora.detalle}->'antes'->'participantes' @> ${JSON.stringify([{ personaId }])}::jsonb)`,
      ),
    );
  await tx
    .update(bitacora)
    .set(sinTextos)
    .where(
      and(cambio, eq(bitacora.tabla, "atencion"), inArray(bitacora.registroId, atenciones.map(String))),
    );
  await tx
    .update(bitacora)
    .set({ detalle: sql`${bitacora.detalle} - 'antes'` })
    .where(
      and(
        cambio,
        eq(bitacora.tabla, "actuacion"),
        sql`${bitacora.registroId} in (select c.id::text from actuacion c
          where ${inArray(sql`c.incidencia_id`, casos)} or ${inArray(sql`c.atencion_id`, atenciones)})`,
      ),
    );
}

/** Vacía los textos y archivos de los casos donde ya no queda nadie identificable. */
async function vaciarCasos(tx: Conexion, casos: number[], atenciones: number[]) {
  const solas = (
    await tx
      .select({ id: incidencia.id })
      .from(incidencia)
      .where(and(inArray(incidencia.id, casos), sql`not ${quedaAlguien(sql`"incidencia"."id"`)}`))
  ).map((f) => f.id);
  const vacias = (
    await tx
      .select({ id: atencion.id })
      .from(atencion)
      .where(
        and(
          inArray(atencion.id, atenciones),
          sql`not ${quedaAlguien(objetosDe(sql`"atencion"."id"`))}`,
        ),
      )
  ).map((f) => f.id);

  await tx
    .update(incidencia)
    .set({ relato: ELIMINADO, fechaAproximada: null })
    .where(inArray(incidencia.id, solas));
  await tx
    .update(participante)
    .set({ detalle: "Persona no registrada" })
    .where(and(inArray(participante.incidenciaId, solas), sql`${participante.personaId} is null`));
  await tx
    .update(atencion)
    .set({ motivoCierre: ELIMINADO, resultado: ELIMINADO })
    .where(inArray(atencion.id, vacias));
  await tx
    .update(actuacion)
    .set({
      descripcion: ELIMINADO,
      resultado: null,
      responsable: null,
      asistentes: null,
      documento: null,
      personaId: null,
      datos: null,
    })
    .where(
      sql`${inArray(actuacion.incidenciaId, solas)} or ${inArray(actuacion.atencionId, vacias)}`,
    );
  await borrarAdjuntos(
    tx,
    sql`${inArray(adjunto.incidenciaId, solas)} or ${inArray(adjunto.atencionId, vacias)}`,
  );
}

/** Borra los archivos, y también su nombre de la bitácora. */
async function borrarAdjuntos(tx: Conexion, donde: SQL) {
  const borrados = await tx.delete(adjunto).where(donde).returning({ id: adjunto.id });
  await tx
    .update(bitacora)
    .set({ detalle: sql`${bitacora.detalle} - 'nombre'` })
    .where(
      and(
        eq(bitacora.tabla, "adjunto"),
        inArray(
          bitacora.registroId,
          borrados.map((a) => String(a.id)),
        ),
      ),
    );
}

// ---------- Revisión a mano de los casos compartidos ----------

/** Se anonimizó a un participante, queda otro identificable y nadie revisó los textos después. */
const faltaRevisar = (tabla: "incidencia" | "atencion", id: SQL, incidencias: SQL) => sql<boolean>`(
  exists (
    select 1 from participante p join persona q on q.id = p.persona_id
    where p.incidencia_id in (${incidencias}) and q.anonimizada_en is not null
      and not exists (select 1 from bitacora r where r.tabla = ${tabla}
        and r.registro_id = ${id}::text and r.accion = 'revisar' and r.fecha >= q.anonimizada_en))
  and ${quedaAlguien(incidencias)})`;

const ID_INCIDENCIA = sql`"incidencia"."id"`;
const ID_ATENCION = sql`"atencion"."id"`;
const incidenciaPorRevisar = faltaRevisar("incidencia", ID_INCIDENCIA, ID_INCIDENCIA);
const atencionPorRevisar = faltaRevisar("atencion", ID_ATENCION, objetosDe(ID_ATENCION));

/** Casos que el usuario lleva y cuyos textos debe revisar. */
export async function porRevisar(u: Usuario): Promise<Destino[]> {
  const [incidencias, atenciones] = await Promise.all([
    db
      .select({
        id: incidencia.id,
        gravedad: incidencia.gravedad,
        dudaGravedad: incidencia.dudaGravedad,
        ...casoDeIncidencia(u),
      })
      .from(incidencia)
      .where(and(incidenciaPorRevisar, incidenciaVisible(u)))
      .orderBy(asc(incidencia.id)),
    db
      .select({
        id: atencion.id,
        gravedad: atencion.gravedad,
        aCargo: atencion.aCargo,
        ...casoDeAtencion(u),
      })
      .from(atencion)
      .where(and(atencionPorRevisar, atencionVisible(u)))
      .orderBy(asc(atencion.id)),
  ]);
  return [
    ...incidencias.filter((i) => llevaElCaso(u, i)).map((i) => ({ incidenciaId: i.id })),
    ...atenciones.filter((a) => llevaElCaso(u, a)).map((a) => ({ atencionId: a.id })),
  ];
}

const CAMPOS_DATOS_ACTUACION = [
  ["accionInmediata", "acción inmediata"],
  ["medidasResguardo", "medidas de resguardo"],
  ["familiar", "familiar contactado"],
  ["parentesco", "parentesco"],
  ["acompanadoPor", "acompañado por"],
  ["acuerdos", "acuerdos y compromisos"],
  ["accionReparadora", "acción reparadora"],
  ["duracionODetalle", "detalle de la medida"],
  ["causal", "causal"],
  ["justificacionProporcionalidad", "sustento de proporcionalidad"],
  ["sinDescargoMotivo", "motivo sin descargo"],
  ["institucion", "institución"],
  ["integrantes", "integrantes del comité"],
  ["solicitante", "solicitante"],
  ["medidaResultante", "medida resultante"],
] as const;

const TABLAS = { incidencia, participante, actuacion, atencion };
type Texto = {
  tabla: keyof typeof TABLAS;
  id: number;
  campo: string;
  titulo: string;
  valor: string;
  obligatorio: boolean;
};
export const claveDe = (t: Texto) => `${t.tabla}-${t.id}-${t.campo}`;

/** Todo lo escrito a mano en un caso pendiente de revisar, o undefined si no le toca al usuario. */
export async function paraRevisar(u: Usuario, destino: Destino) {
  const pendientes = await porRevisar(u);
  if (!pendientes.some((d) => JSON.stringify(d) === JSON.stringify(destino))) return;

  const textos: Texto[] = [];
  const agregar = (
    tabla: Texto["tabla"],
    id: number,
    campos: [campo: string, titulo: string, valor: string | null, obligatorio?: boolean][],
  ) => {
    for (const [campo, titulo, valor, obligatorio = false] of campos)
      if (valor) textos.push({ tabla, id, campo, titulo, valor, obligatorio });
  };

  let participantes;
  if ("incidenciaId" in destino) {
    const i = await verIncidencia(u, destino.incidenciaId);
    if (!i) return;
    participantes = i.participantes;
    agregar("incidencia", i.id, [
      ["relato", "Relato", i.relato, true],
      ["fechaAproximada", "Fecha aproximada", i.fechaAproximada],
    ]);
    for (const p of participantes)
      agregar("participante", p.id, [
        ["detalle", p.nombre ? `Detalle de ${p.nombre}` : "Persona no registrada", p.detalle, !p.personaId],
      ]);
  } else {
    const a = await verAtencion(u, destino.atencionId);
    if (!a) return;
    participantes = a.participantes;
    agregar("atencion", a.id, [
      ["motivoCierre", "Motivo del cierre", a.motivoCierre],
      ["resultado", "Resultado", a.resultado],
    ]);
  }

  // Solo lo propio: en una atención, lo de sus incidencias se revisa en cada una de ellas.
  const propio = (tabla: typeof actuacion | typeof adjunto) =>
    "incidenciaId" in destino
      ? eq(tabla.incidenciaId, destino.incidenciaId)
      : eq(tabla.atencionId, destino.atencionId);
  const [actuaciones, adjuntos] = await Promise.all([
    db
      .select()
      .from(actuacion)
      .where(propio(actuacion))
      .orderBy(asc(actuacion.fecha), asc(actuacion.id)),
    db
      .select({ id: adjunto.id, nombre: adjunto.nombre })
      .from(adjunto)
      .where(propio(adjunto))
      .orderBy(asc(adjunto.id)),
  ]);
  for (const a of actuaciones) {
    const nombreTipo = etiquetaActuacion(a.tipo);
    const extras = (a.datos ?? {}) as Record<string, unknown>;
    agregar("actuacion", a.id, [
      ["descripcion", `${nombreTipo}: descripción`, a.descripcion, true],
      ["resultado", `${nombreTipo}: resultado`, a.resultado],
      ["responsable", `${nombreTipo}: responsable`, a.responsable],
      ["asistentes", `${nombreTipo}: asistentes`, a.asistentes],
      ["documento", `${nombreTipo}: documento`, a.documento],
      ...CAMPOS_DATOS_ACTUACION.map(
        ([clave, etiqueta]): [string, string, string | null] => [
          `datos.${clave}`,
          `${nombreTipo}: ${etiqueta}`,
          typeof extras[clave] === "string" ? (extras[clave] as string) : null,
        ],
      ),
    ]);
  }

  return {
    textos,
    adjuntos,
    identificables: [
      ...new Set(participantes.flatMap((p) => (p.nombre && !p.anonimizadaEn ? [p.nombre] : []))),
    ],
  };
}

/** Guarda los textos revisados sin conservar lo que decían, y borra los archivos elegidos. */
export async function guardarRevision(
  u: Usuario,
  destino: Destino,
  nuevos: Record<string, string>,
  borrar: number[],
) {
  const caso = await paraRevisar(u, destino);
  if (!caso) throw new ErrorDeUsuario("Este caso no está pendiente de revisar");
  const cambios = caso.textos.flatMap((t) => {
    const valor = (nuevos[claveDe(t)] ?? "").trim();
    if (!valor && t.obligatorio)
      throw new ErrorDeUsuario(
        `«${t.titulo}» no puede quedar vacío: escribe algo que no identifique a nadie`,
      );
    return valor === t.valor ? [] : [{ ...t, valor }];
  });
  const archivos = caso.adjuntos.filter((a) => borrar.includes(a.id)).map((a) => a.id);

  await db.transaction(async (tx) => {
    const porDatos = new Map<number, [string, string][]>();
    for (const { tabla, id, campo, valor } of cambios) {
      if (tabla === "actuacion" && campo.startsWith("datos.")) {
        const subcampo = campo.slice("datos.".length);
        porDatos.set(id, [...(porDatos.get(id) ?? []), [subcampo, valor]]);
        continue;
      }
      await tx
        .update(TABLAS[tabla])
        .set({ [campo]: valor || null })
        .where(eq(TABLAS[tabla].id, id));
    }
    for (const [id, ajustes] of porDatos) {
      const [actual] = await tx
        .select({ datos: actuacion.datos })
        .from(actuacion)
        .where(eq(actuacion.id, id));
      const copia = { ...((actual?.datos ?? {}) as Record<string, unknown>) };
      for (const [subcampo, valor] of ajustes) {
        if (valor) copia[subcampo] = valor;
        else delete copia[subcampo];
      }
      await tx
        .update(actuacion)
        .set({ datos: Object.keys(copia).length ? copia : null })
        .where(eq(actuacion.id, id));
    }
    await borrarAdjuntos(tx, inArray(adjunto.id, archivos));
    await registrar(
      {
        accion: "revisar",
        usuarioId: u.id,
        tabla: "incidenciaId" in destino ? "incidencia" : "atencion",
        registroId: "incidenciaId" in destino ? destino.incidenciaId : destino.atencionId,
        detalle: { textos: cambios.length, archivos: archivos.length },
      },
      tx,
    );
  });
}
