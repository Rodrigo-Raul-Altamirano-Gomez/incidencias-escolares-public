import { and, asc, count, desc, eq, ne } from "drizzle-orm";
import { z } from "zod";
import { registrar } from "@/bitacora";
import { db, type Conexion } from "@/db";
import { bitacora, cuenta, persona, sesion, tipoIncidencia, usuario } from "@/db/esquema";
import { ErrorDeUsuario } from "@/errores";
import { alfabetico } from "@/modulos/incidencias";
import type { Usuario } from "@/permisos";
import { casilla, opcional, texto } from "@/validacion";

export const datosUsuario = z.object({
  correo: z.string({ error: "Falta el correo" }).trim().toLowerCase().pipe(z.email("Correo no válido")),
  funcion: z.enum(["docente", "auxiliar", "directivo", "toe", "director"], {
    error: "Falta la función",
  }),
  esComite: casilla,
  esAdmin: casilla,
  activo: casilla,
});

export async function correoOcupado(correo: string, personaId: number, conexion: Conexion = db) {
  const [otro] = await conexion
    .select({ nombre: usuario.nombre })
    .from(usuario)
    .where(and(eq(usuario.correo, correo), ne(usuario.personaId, personaId)));
  return otro?.nombre;
}

/** Da acceso a un trabajador o cambia el que tiene. Al desactivarlo se cierran sus sesiones. */
export async function guardarUsuario(
  u: Usuario,
  personaId: number,
  datos: z.output<typeof datosUsuario>,
) {
  const p = await db.query.persona.findFirst({ where: eq(persona.id, personaId) });
  if (p?.tipo !== "trabajador" || p.anonimizadaEn)
    throw new ErrorDeUsuario("Solo los trabajadores tienen acceso");
  const ocupado = await correoOcupado(datos.correo, personaId);
  if (ocupado) throw new ErrorDeUsuario(`Ese correo ya lo usa ${ocupado}`);

  await db.transaction(async (tx) => {
    const antes = await tx.query.usuario.findFirst({ where: eq(usuario.personaId, personaId) });
    const campos = { ...datos, nombre: p.nombre, actualizadoEn: new Date() };
    const [guardado] = antes
      ? await tx.update(usuario).set(campos).where(eq(usuario.id, antes.id)).returning()
      : await tx
          .insert(usuario)
          .values({ ...campos, personaId })
          .returning();

    const [{ admins }] = await tx
      .select({ admins: count() })
      .from(usuario)
      .where(and(usuario.esAdmin, usuario.activo));
    if (admins === 0) throw new ErrorDeUsuario("Debe quedar al menos un administrador activo");

    // Si cambia el correo, la cuenta de Google vinculada deja de valer.
    if (antes && (!datos.activo || antes.correo !== datos.correo))
      await cerrarAcceso(tx, antes.id, antes.correo !== datos.correo);

    await registrar(
      {
        accion: antes ? "modificar" : "crear",
        usuarioId: u.id,
        tabla: "usuario",
        registroId: guardado.id,
        detalle: antes && {
          antes: {
            correo: antes.correo,
            funcion: antes.funcion,
            esComite: antes.esComite,
            esAdmin: antes.esAdmin,
            activo: antes.activo,
          },
        },
      },
      tx,
    );
  });
}

export async function cerrarAcceso(tx: Conexion, usuarioId: string, desvincular = false) {
  await tx.delete(sesion).where(eq(sesion.userId, usuarioId));
  if (desvincular) await tx.delete(cuenta).where(eq(cuenta.userId, usuarioId));
}

export const listarUsuarios = () =>
  db
    .select({
      personaId: usuario.personaId,
      nombre: usuario.nombre,
      correo: usuario.correo,
      funcion: usuario.funcion,
      esComite: usuario.esComite,
      esAdmin: usuario.esAdmin,
      activo: usuario.activo,
      cargo: persona.cargo,
    })
    .from(usuario)
    .innerJoin(persona, eq(persona.id, usuario.personaId))
    .orderBy(desc(usuario.activo), alfabetico(usuario.nombre), asc(usuario.nombre));

/** Cuándo se revisaron los accesos por última vez. La ley pide hacerlo cada 6 meses. */
export async function ultimaRevision(): Promise<{ fecha?: Date; vencida: boolean }> {
  const [r] = await db
    .select({ fecha: bitacora.fecha })
    .from(bitacora)
    .where(eq(bitacora.accion, "revisar_accesos"))
    .orderBy(desc(bitacora.id))
    .limit(1);
  const limite = new Date();
  limite.setMonth(limite.getMonth() - 6);
  return { fecha: r?.fecha, vencida: !r || r.fecha < limite };
}

export const datosTipo = z
  .object({
    nombre: texto("Falta el nombre", 100),
    gravedad: z.enum(["leve", "grave", "muy_grave"], { error: "Falta la gravedad" }),
    urgente: casilla,
    activo: casilla,
    ambito: z.enum(["disciplina", "proteccion"], { error: "Falta el ámbito" }).default("disciplina"),
    codigoNorma: opcional,
    ventana: z.enum(["dias", "bimestre", "anio"], { error: "Falta el periodo" }).default("dias"),
    veces: z.coerce.number().int().min(2, "La alerta necesita al menos 2 veces").optional(),
    dias: z.coerce.number().int().min(1, "Falta en cuántos días").max(365).optional(),
  })
  // Los días solo cuentan cuando el periodo es en días; en bimestre o año escolar se ignoran.
  .refine((t) => t.ventana !== "dias" || (t.veces === undefined) === (t.dias === undefined), {
    error: "Para la alerta indica las veces y los días, o deja ambos vacíos",
  });

export async function guardarTipo(
  u: Usuario,
  tipoId: number | undefined,
  datos: z.output<typeof datosTipo>,
) {
  const repetido = await db.query.tipoIncidencia.findFirst({
    where: eq(tipoIncidencia.nombre, datos.nombre),
  });
  if (repetido && repetido.id !== tipoId) throw new ErrorDeUsuario("Ya existe un tipo con ese nombre");
  const campos = {
    ...datos,
    codigoNorma: datos.codigoNorma ?? null,
    veces: datos.veces ?? null,
    dias: datos.ventana === "dias" ? (datos.dias ?? null) : null,
  };

  await db.transaction(async (tx) => {
    const antes = tipoId
      ? await tx.query.tipoIncidencia.findFirst({ where: eq(tipoIncidencia.id, tipoId) })
      : undefined;
    const [t] = tipoId
      ? await tx.update(tipoIncidencia).set(campos).where(eq(tipoIncidencia.id, tipoId)).returning()
      : await tx.insert(tipoIncidencia).values(campos).returning();
    await registrar(
      {
        accion: tipoId ? "modificar" : "crear",
        usuarioId: u.id,
        tabla: "tipo_incidencia",
        registroId: t.id,
        detalle: antes && { antes },
      },
      tx,
    );
  });
}

export const listarTipos = (soloActivos = false) =>
  db
    .select()
    .from(tipoIncidencia)
    .where(soloActivos ? eq(tipoIncidencia.activo, true) : undefined)
    .orderBy(asc(tipoIncidencia.gravedad), asc(tipoIncidencia.nombre));
