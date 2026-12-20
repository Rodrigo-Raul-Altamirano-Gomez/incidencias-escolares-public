import { asc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { registrar } from "@/bitacora";
import { db, type Conexion } from "@/db";
import { bimestre } from "@/db/esquema";
import { ErrorDeUsuario } from "@/errores";
import { puede, type Usuario } from "@/permisos";
import { BIMESTRES, hoy } from "@/textos";
import { fecha } from "@/validacion";

export type NumeroBimestre = 1 | 2 | 3 | 4;
export type TramoBimestre = {
  anio: number;
  numero: NumeroBimestre;
  inicio: string;
  fin: string;
};

/** Fechas estándar del año escolar peruano cuando el colegio aún no configuró las suyas. */
export function bimestresPorDefecto(anio: number): TramoBimestre[] {
  return [
    { anio, numero: 1, inicio: `${anio}-03-01`, fin: `${anio}-05-15` },
    { anio, numero: 2, inicio: `${anio}-05-18`, fin: `${anio}-07-24` },
    { anio, numero: 3, inicio: `${anio}-08-10`, fin: `${anio}-10-16` },
    { anio, numero: 4, inicio: `${anio}-10-19`, fin: `${anio}-12-22` },
  ];
}

/** El bimestre en cuyo rango cae exactamente `dia`, o `undefined` si está en vacaciones. */
export const bimestreDeFecha = (bimestres: TramoBimestre[], dia: string) =>
  bimestres.find((b) => b.inicio <= dia && dia <= b.fin);

/** El bimestre de `dia`, o el último ya iniciado del año (el I si aún no empieza marzo). */
export function bimestreVigente(bimestres: TramoBimestre[], dia = hoy()): TramoBimestre {
  const exacto = bimestreDeFecha(bimestres, dia);
  if (exacto) return exacto;
  const iniciados = bimestres.filter((b) => b.inicio <= dia);
  return iniciados.at(-1) ?? bimestres[0];
}

/** Los 4 bimestres del año: los guardados por el colegio o, si no hay, los valores por defecto. */
export async function listarBimestres(
  anio = Number(hoy().slice(0, 4)),
  conexion: Conexion = db,
): Promise<{ bimestres: TramoBimestre[]; configurados: boolean }> {
  const filas = await conexion
    .select({
      anio: bimestre.anio,
      numero: bimestre.numero,
      inicio: bimestre.inicio,
      fin: bimestre.fin,
    })
    .from(bimestre)
    .where(eq(bimestre.anio, anio))
    .orderBy(asc(bimestre.numero));

  if (filas.length === 4)
    return { bimestres: filas as TramoBimestre[], configurados: true };
  return { bimestres: bimestresPorDefecto(anio), configurados: false };
}

export const datosBimestres = z
  .object({
    anio: z.coerce.number({ error: "Año no válido" }).int().min(2020).max(2100),
    inicio1: fecha,
    fin1: fecha,
    inicio2: fecha,
    fin2: fecha,
    inicio3: fecha,
    fin3: fecha,
    inicio4: fecha,
    fin4: fecha,
  })
  .transform((d) => ({
    anio: d.anio,
    bimestres: (
      [
        [1, d.inicio1, d.fin1],
        [2, d.inicio2, d.fin2],
        [3, d.inicio3, d.fin3],
        [4, d.inicio4, d.fin4],
      ] as const
    ).map(([numero, inicio, fin]): TramoBimestre => ({ anio: d.anio, numero, inicio, fin })),
  }))
  .superRefine(({ anio, bimestres }, ctx) => {
    const prefijo = `${anio}-`;
    for (const b of bimestres) {
      if (!b.inicio.startsWith(prefijo) || !b.fin.startsWith(prefijo)) {
        ctx.addIssue({
          code: "custom",
          message: `Las fechas del ${BIMESTRES[b.numero]} deben pertenecer a ${anio}`,
        });
        return;
      }
      if (b.inicio > b.fin) {
        ctx.addIssue({
          code: "custom",
          message: `En el ${BIMESTRES[b.numero]}, el inicio no puede ser posterior al fin`,
        });
        return;
      }
    }
    for (let i = 1; i < bimestres.length; i++) {
      if (bimestres[i - 1].fin >= bimestres[i].inicio) {
        ctx.addIssue({
          code: "custom",
          message: "Los bimestres deben ir en orden y sin cruzarse",
        });
        return;
      }
    }
  });

export async function guardarBimestres(u: Usuario, datos: z.output<typeof datosBimestres>) {
  if (!puede(u, "administrar"))
    throw new ErrorDeUsuario("Solo un administrador puede configurar los bimestres");

  await db.transaction(async (tx) => {
    const antes = await tx
      .select({ numero: bimestre.numero, inicio: bimestre.inicio, fin: bimestre.fin })
      .from(bimestre)
      .where(eq(bimestre.anio, datos.anio))
      .orderBy(asc(bimestre.numero));

    await tx
      .insert(bimestre)
      .values(datos.bimestres)
      .onConflictDoUpdate({
        target: [bimestre.anio, bimestre.numero],
        set: { inicio: sql`excluded.inicio`, fin: sql`excluded.fin` },
      });

    await registrar(
      {
        accion: antes.length ? "modificar" : "crear",
        usuarioId: u.id,
        tabla: "bimestre",
        registroId: datos.anio,
        detalle: antes.length ? { antes } : undefined,
      },
      tx,
    );
  });
}
