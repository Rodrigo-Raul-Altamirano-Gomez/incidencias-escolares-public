import { and, asc, count, desc, eq, inArray, isNotNull, isNull, ne, sql } from "drizzle-orm";
import { z } from "zod";
import { registrar } from "@/bitacora";
import { db } from "@/db";
import { anotacion, bitacora, incidencia, matricula, persona, usuario } from "@/db/esquema";
import { ErrorDeUsuario } from "@/errores";
import { incidenciaDelComite, incidenciaVisible } from "@/modulos/acceso";
import { alfabetico, contiene } from "@/modulos/incidencias";
import { cerrarAcceso } from "@/modulos/usuarios";
import { puede, type Usuario } from "@/permisos";
import { aula, hoy, normalizar, TIPOS_PERSONA } from "@/textos";
import { casilla, fechaPasada, opcional, texto } from "@/validacion";

const anioActual = () => Number(hoy().slice(0, 4));

const matriculaDe = (anio: number) =>
  and(eq(matricula.personaId, persona.id), eq(matricula.anio, anio), matricula.activa);

const porNombre = (busqueda: string) =>
  and(
    ...normalizar(busqueda)
      .split(" ")
      .filter(Boolean)
      .map((p) => contiene(sql`${persona.nombre}`, p)),
  );

export type FiltroBusqueda = {
  /** Solo estudiantes con matrícula activa este año. */
  soloMatriculados?: boolean;
  tipo?: "estudiante" | "trabajador";
  grado?: number;
  seccion?: string;
};

/**
 * Para elegir participantes: lo mínimo para reconocer a alguien, nunca su DNI ni su historial.
 * Si se indican grado y sección, devuelve la lista completa del salón (hasta 60) sin exigir 3 letras.
 */
export async function buscarPersonas(busqueda: string, filtro: boolean | FiltroBusqueda = false) {
  const o: FiltroBusqueda = typeof filtro === "boolean" ? { soloMatriculados: filtro } : filtro;
  const seccion = o.seccion?.trim().toUpperCase() || undefined;
  const porAula = Boolean(o.grado && seccion);
  const textoLimpio = normalizar(busqueda);
  if (!porAula && textoLimpio.length < 3) return [];

  const exigeMatricula = Boolean(o.soloMatriculados || o.grado || seccion);
  const filas = await db
    .select({
      id: persona.id,
      nombre: persona.nombre,
      tipo: persona.tipo,
      cargo: persona.cargo,
      grado: matricula.grado,
      seccion: matricula.seccion,
    })
    .from(persona)
    .leftJoin(matricula, matriculaDe(anioActual()))
    .where(
      and(
        persona.activo,
        textoLimpio.length ? porNombre(busqueda) : undefined,
        o.tipo ? eq(persona.tipo, o.tipo) : undefined,
        o.grado ? eq(matricula.grado, o.grado) : undefined,
        seccion ? eq(matricula.seccion, seccion) : undefined,
        exigeMatricula ? isNotNull(matricula.id) : undefined,
      ),
    )
    .orderBy(alfabetico(persona.nombre), asc(persona.nombre))
    .limit(porAula ? 60 : 20);
  return filas.map((p) => ({
    id: p.id,
    nombre: p.nombre,
    detalle: aula(p.grado, p.seccion) || p.cargo || TIPOS_PERSONA[p.tipo],
  }));
}

/** Grados y secciones con matrícula activa este año, para el filtro rápido por salón. */
export const seccionesActivas = (anio = anioActual()) =>
  db
    .selectDistinct({ grado: matricula.grado, seccion: matricula.seccion })
    .from(matricula)
    .innerJoin(persona, and(eq(persona.id, matricula.personaId), persona.activo))
    .where(and(eq(matricula.anio, anio), matricula.activa))
    .orderBy(asc(matricula.grado), asc(matricula.seccion));

/**
 * Apoyos o autorizaciones acreditadas vigentes (DS 021-2026, num. 6.9) de esas personas.
 * Solo debe consultarse cuando el usuario gestiona o atiende el caso.
 */
export async function apoyosVigentesDe(personaIds: number[]): Promise<Map<number, string[]>> {
  const unicos = [...new Set(personaIds)];
  if (unicos.length === 0) return new Map();
  const filas = await db
    .select({ personaId: anotacion.personaId, texto: anotacion.texto })
    .from(anotacion)
    .where(
      and(
        inArray(anotacion.personaId, unicos),
        eq(anotacion.clase, "apoyo_acreditado"),
        eq(anotacion.anulada, false),
      ),
    )
    .orderBy(desc(anotacion.fecha), desc(anotacion.id));
  const mapa = new Map<number, string[]>();
  for (const f of filas) mapa.set(f.personaId, [...(mapa.get(f.personaId) ?? []), f.texto]);
  return mapa;
}

export async function listarPersonas(f: {
  texto?: string;
  tipo?: "estudiante" | "trabajador" | "externo";
  grado?: number;
  seccion?: string;
  pagina?: number;
}) {
  const porPagina = 50;
  const donde = and(
    isNull(persona.anonimizadaEn),
    f.texto ? porNombre(f.texto) : undefined,
    f.tipo ? eq(persona.tipo, f.tipo) : undefined,
    f.grado ? eq(matricula.grado, f.grado) : undefined,
    f.seccion ? eq(matricula.seccion, f.seccion) : undefined,
  );
  const [filas, [{ total }]] = await Promise.all([
    db
      .select({
        id: persona.id,
        nombre: persona.nombre,
        tipo: persona.tipo,
        cargo: persona.cargo,
        activo: persona.activo,
        grado: matricula.grado,
        seccion: matricula.seccion,
      })
      .from(persona)
      .leftJoin(matricula, matriculaDe(anioActual()))
      .where(donde)
      .orderBy(alfabetico(persona.nombre), asc(persona.id))
      .limit(porPagina)
      .offset(((f.pagina ?? 1) - 1) * porPagina),
    db
      .select({ total: count() })
      .from(persona)
      .leftJoin(matricula, matriculaDe(anioActual()))
      .where(donde),
  ]);
  return { filas, total, porPagina };
}

/** Datos de la persona. Los de contacto, solo para quien gestiona casos o administra. */
export async function verPersona(personaId: number) {
  const p = await db.query.persona.findFirst({ where: eq(persona.id, personaId) });
  if (!p) return;
  const [matriculas, acceso] = await Promise.all([
    db
      .select()
      .from(matricula)
      .where(eq(matricula.personaId, personaId))
      .orderBy(desc(matricula.anio), desc(matricula.activa), desc(matricula.id)),
    db.query.usuario.findFirst({ where: eq(usuario.personaId, personaId) }),
  ]);
  return { ...p, matriculas, acceso };
}

/**
 * Quién puede ver el historial: TOE y el director, el de todos; el comité, el de quienes
 * participan en sus casos. Nadie ve el suyo desde aquí, por conflicto de interés.
 */
export async function veHistorial(u: Usuario, personaId: number): Promise<boolean> {
  if (!u.activo || u.personaId === personaId) return false;
  if (u.funcion === "toe" || u.funcion === "director") return true;
  if (!u.esComite) return false;
  const [{ n }] = await db
    .select({ n: count() })
    .from(incidencia)
    .where(
      and(
        incidenciaVisible(u),
        incidenciaDelComite,
        sql`exists (select 1 from participante p
          where p.incidencia_id = "incidencia"."id" and p.persona_id = ${personaId})`,
      ),
    );
  return n > 0;
}

export const datosPersona = z
  .object({
    tipo: z.enum(["estudiante", "trabajador", "externo"], { error: "Falta el tipo" }),
    nombre: texto("Falta el nombre", 150).transform((n) => n.replace(/\s+/g, " ")),
    dni: z
      .string()
      .trim()
      .regex(/^\d{8}$/, "El DNI tiene 8 dígitos")
      .optional(),
    telefono: opcional,
    cargo: opcional,
    apoderadoNombre: opcional,
    apoderadoTelefono: opcional,
    grado: z.coerce.number().int().min(1).max(5).optional(),
    seccion: z.string().trim().toUpperCase().regex(/^[A-Z]$/, "La sección es una letra").optional(),
    activo: casilla,
  })
  .refine((p) => (p.grado === undefined) === (p.seccion === undefined), {
    error: "Indica grado y sección, o deja ambos vacíos",
  });

export async function guardarPersona(
  u: Usuario,
  personaId: number | undefined,
  { grado, seccion, ...datos }: z.output<typeof datosPersona>,
): Promise<number> {
  if (datos.dni) {
    const repetido = await db.query.persona.findFirst({
      where: and(eq(persona.dni, datos.dni), personaId ? ne(persona.id, personaId) : undefined),
    });
    if (repetido) throw new ErrorDeUsuario(`Ese DNI ya es de ${repetido.nombre}`);
  }
  const vacios = { dni: null, telefono: null, cargo: null, apoderadoNombre: null, apoderadoTelefono: null };

  return db.transaction(async (tx) => {
    const antes = personaId
      ? await tx.query.persona.findFirst({ where: eq(persona.id, personaId) })
      : undefined;
    if (personaId && (!antes || antes.anonimizadaEn)) throw new ErrorDeUsuario("La persona no existe");
    const campos = { ...vacios, ...datos };
    const [p] = antes
      ? await tx.update(persona).set(campos).where(eq(persona.id, antes.id)).returning()
      : await tx
          .insert(persona)
          .values({ ...campos, creadoPor: u.id })
          .returning();

    // Cambio de sección: la anterior queda en el historial.
    const anio = anioActual();
    const actual = await tx.query.matricula.findFirst({
      where: and(eq(matricula.personaId, p.id), eq(matricula.anio, anio), matricula.activa),
    });
    const sigue = p.tipo === "estudiante" && p.activo && grado && seccion;
    if (actual && (!sigue || actual.grado !== grado || actual.seccion !== seccion))
      await tx.update(matricula).set({ activa: false }).where(eq(matricula.id, actual.id));
    if (sigue && (!actual || actual.grado !== grado || actual.seccion !== seccion))
      await tx.insert(matricula).values({ personaId: p.id, anio, grado, seccion });

    const acceso = await tx.query.usuario.findFirst({ where: eq(usuario.personaId, p.id) });
    if (acceso) {
      if (p.id === u.personaId && !p.activo)
        throw new ErrorDeUsuario("No puedes desactivarte a ti");
      await tx
        .update(usuario)
        .set({ nombre: p.nombre, ...(!p.activo && { activo: false }) })
        .where(eq(usuario.id, acceso.id));
      if (!p.activo) await cerrarAcceso(tx, acceso.id);
    }

    await registrar(
      {
        accion: antes ? "modificar" : "crear",
        usuarioId: u.id,
        tabla: "persona",
        registroId: p.id,
        detalle: antes && { antes: { ...antes, aula: aula(actual?.grado ?? null, actual?.seccion ?? null) } },
      },
      tx,
    );
    return p.id;
  });
}

export const datosAnotacion = z.object({
  clase: z.enum(["antecedente", "seguimiento", "reconocimiento", "apoyo_acreditado"], {
    error: "Falta la clase",
  }),
  texto: texto("Falta el texto"),
  fecha: fechaPasada,
  fuente: opcional,
});

export async function anotar(
  u: Usuario,
  personaId: number,
  datos: z.output<typeof datosAnotacion>,
) {
  if (!puede(u, "escribir_anotaciones") || !(await veHistorial(u, personaId)))
    throw new ErrorDeUsuario("No puedes escribir anotaciones en este perfil");
  const p = await db.query.persona.findFirst({ where: eq(persona.id, personaId) });
  if (!p || p.anonimizadaEn) throw new ErrorDeUsuario("Esta persona fue anonimizada");
  await db.transaction(async (tx) => {
    const [a] = await tx
      .insert(anotacion)
      .values({ ...datos, personaId, creadoPor: u.id })
      .returning();
    await registrar(
      { accion: "crear", usuarioId: u.id, tabla: "anotacion", registroId: a.id },
      tx,
    );
  });
}

export async function anularAnotacion(u: Usuario, anotacionId: number) {
  const a = await db.query.anotacion.findFirst({ where: eq(anotacion.id, anotacionId) });
  if (!a || !puede(u, "escribir_anotaciones") || !(await veHistorial(u, a.personaId)))
    throw new ErrorDeUsuario("No puedes anular esta anotación");
  await db.transaction(async (tx) => {
    await tx.update(anotacion).set({ anulada: true }).where(eq(anotacion.id, anotacionId));
    await registrar(
      {
        accion: "modificar",
        usuarioId: u.id,
        tabla: "anotacion",
        registroId: anotacionId,
        detalle: { antes: { anulada: false } },
      },
      tx,
    );
  });
}

export const anotacionesDe = (personaId: number) =>
  db
    .select({ anotacion, autor: usuario.nombre })
    .from(anotacion)
    .innerJoin(usuario, eq(usuario.id, anotacion.creadoPor))
    .where(and(eq(anotacion.personaId, personaId), eq(anotacion.anulada, false)))
    .orderBy(desc(anotacion.fecha), desc(anotacion.id))
    .then((filas) => filas.map((f) => ({ ...f.anotacion, autor: f.autor })));

/** Lo que un trabajador registró o modificó. Solo para quien puede ver la bitácora. */
export const actividadDe = (usuarioId: string) =>
  db
    .select()
    .from(bitacora)
    .where(
      and(
        eq(bitacora.usuarioId, usuarioId),
        inArray(bitacora.accion, ["crear", "modificar", "importar"]),
      ),
    )
    .orderBy(desc(bitacora.id))
    .limit(50);
