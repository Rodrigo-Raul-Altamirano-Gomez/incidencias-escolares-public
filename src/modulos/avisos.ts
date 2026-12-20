import { and, eq, or, sql } from "drizzle-orm";
import { registrar } from "@/bitacora";
import { enviar } from "@/correo";
import { db } from "@/db";
import { usuario } from "@/db/esquema";
import { codigoAtencion, codigoIncidencia, GRAVEDADES } from "@/textos";

type Candidato = { correo: string; funcion: string; esComite: boolean; implicado: boolean };

/**
 * RN-14 y DS 021-2026 (num. 8.2, plazo 24 h): graves, muy graves y urgentes avisan a TOE y al
 * director. Las derivaciones o dirimencias de gravedad avisan al Comité de Gestión del Bienestar.
 * Nunca se avisa a un implicado; si falta, se avisa a quien lo reemplaza (RN-11).
 */
export function destinatarios(
  candidatos: Candidato[],
  aviso: {
    gravedad: keyof typeof GRAVEDADES;
    urgente: boolean;
    alComite?: boolean;
    dudaGravedad?: boolean;
  },
): string[] {
  const libres = candidatos.filter((c) => !c.implicado);
  const toe = libres.filter((c) => c.funcion === "toe");
  const director = libres.filter((c) => c.funcion === "director");
  const comite = libres.filter((c) => c.esComite);

  const reemplazo = director.length ? director : comite;
  const elegidos =
    aviso.alComite || aviso.dudaGravedad
      ? [...director, ...comite]
      : [...(toe.length ? toe : reemplazo), ...reemplazo];
  return [...new Set(elegidos.map((c) => c.correo))];
}

const candidatosPara = (incidenciaIds: number[]) =>
  db
    .select({
      correo: usuario.correo,
      funcion: usuario.funcion,
      esComite: usuario.esComite,
      implicado: sql<boolean>`exists (
        select 1 from participante p
        where p.incidencia_id in ${incidenciaIds}
          and p.persona_id = ${usuario.personaId} and p.papel <> 'testigo')`,
    })
    .from(usuario)
    .where(
      and(
        usuario.activo,
        or(eq(usuario.funcion, "toe"), eq(usuario.funcion, "director"), usuario.esComite),
      ),
    );

const cuerpo = (ruta: string) =>
  `Hay un caso que requiere tu atención.\n\nIngresa para verlo: ${process.env.BETTER_AUTH_URL}${ruta}\n\n` +
  "Por protección de datos, este correo no incluye información del caso.";

export async function avisarIncidencia(i: {
  id: number;
  gravedad: keyof typeof GRAVEDADES;
  urgente: boolean;
  dudaGravedad?: boolean;
}): Promise<boolean> {
  const para = destinatarios(await candidatosPara([i.id]), i);
  const etiquetas = [
    codigoIncidencia(i.id),
    GRAVEDADES[i.gravedad],
    i.urgente && "Urgente",
    i.dudaGravedad && "Dirimir gravedad",
  ].filter(Boolean);
  const enviado = await enviar(para, etiquetas.join(" · "), cuerpo(`/incidencias/${i.id}`));
  await registrar({
    accion: "avisar",
    tabla: "incidencia",
    registroId: i.id,
    detalle: { enviado, destinatarios: para.length },
  });
  return enviado;
}

export async function avisarComite(atencionId: number, incidenciaIds: number[]) {
  const aviso = { gravedad: "muy_grave", urgente: false, alComite: true } as const;
  const para = destinatarios(await candidatosPara(incidenciaIds), aviso);
  const enviado = await enviar(
    para,
    `${codigoAtencion(atencionId)} · Caso para el Comité de Gestión del Bienestar`,
    cuerpo(`/atenciones/${atencionId}`),
  );
  await registrar({
    accion: "avisar",
    tabla: "atencion",
    registroId: atencionId,
    detalle: { enviado, destinatarios: para.length },
  });
  return enviado;
}
