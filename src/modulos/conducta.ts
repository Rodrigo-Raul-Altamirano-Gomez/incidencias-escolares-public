import { and, eq, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  actuacion,
  anotacion,
  asistencia,
  atencion,
  incidencia,
  matricula,
  participante,
} from "@/db/esquema";
import { atencionVisible, incidenciaVisible } from "@/modulos/acceso";
import {
  bimestreVigente,
  listarBimestres,
  type NumeroBimestre,
} from "@/modulos/calendario";
import { ambitoDe } from "@/modulos/incidencias";
import type { Usuario } from "@/permisos";
import {
  BIMESTRES,
  hoy,
  type SubtipoCorrectiva,
  type SubtipoSancion,
  type TipoActuacion,
} from "@/textos";

// ---------- Sugerencia orientativa de medidas (RF-31, ERS Anexo A.4, RN-13, RN-15) ----------

export type HistorialBreve = {
  levesBimestre: number;
  levesAnio: number;
  levesComunicadasAnio: number;
  tardanzasBimestre: number;
  suspensionesAnio: number;
};

export type SugerenciaMedida = {
  titulo: string;
  detalle: string;
  tipoActuacion: TipoActuacion;
  subtipo?: SubtipoCorrectiva | SubtipoSancion;
  sustento: string;
  prioritaria?: boolean;
};

export const NOTA_SUGERENCIA_MEDIDAS =
  "Orientación según el DS N.° 021-2026-MINEDU (no vinculante): la autoridad competente valora el caso y sus criterios de proporcionalidad antes de decidir.";

/**
 * Función pura que sugiere las medidas contempladas en el DS 021-2026-MINEDU (num. 8.3.1 y 8.3.2)
 * según la gravedad, el ámbito y el historial objetivo del estudiante. Nunca aplica medidas sola.
 */
export function sugerirMedidas(entrada: {
  gravedad: "leve" | "grave" | "muy_grave";
  ambito: "disciplina" | "proteccion";
  infraccionPenal?: boolean;
  historial?: Partial<HistorialBreve>;
}): { nota: string; sugerencias: SugerenciaMedida[] } {
  if (entrada.ambito === "proteccion") {
    const sugerencias: SugerenciaMedida[] = [
      {
        titulo: "Adoptar medidas de protección inmediatas",
        detalle:
          "Resguardar la integridad física y psicológica de la persona afectada, denunciante y testigos.",
        tipoActuacion: "medida_proteccion",
        sustento: "DS 021-2026, num. 5.8 y 8.2",
        prioritaria: true,
      },
      {
        titulo: "Acompañamiento psicológico o socioemocional",
        detalle:
          "Coordinar con la familia la atención interna o la articulación con un establecimiento de salud.",
        tipoActuacion: "acompanamiento",
        sustento: "DS 021-2026, num. 8.3.1",
      },
    ];
    if (entrada.gravedad !== "leve" || entrada.infraccionPenal) {
      sugerencias.push({
        titulo: "Derivación a entidad competente",
        detalle:
          "Comunicar a Fiscalía, Comisaría, CEM, DEMUNA o centro de salud según el protocolo aplicable.",
        tipoActuacion: "derivacion",
        sustento: "DS 021-2026, num. 7.5 y 8.2",
        prioritaria: true,
      });
    }
    return {
      nota: "Caso de protección y bienestar: el estudiante afectado no comete falta ni recibe medidas disciplinarias.",
      sugerencias,
    };
  }

  const h: HistorialBreve = {
    levesBimestre: 0,
    levesAnio: 0,
    levesComunicadasAnio: 0,
    tardanzasBimestre: 0,
    suspensionesAnio: 0,
    ...entrada.historial,
  };
  const sugerencias: SugerenciaMedida[] = [];

  if (h.suspensionesAnio >= 3) {
    sugerencias.push({
      titulo: "Evaluar separación definitiva (expulsión)",
      detalle:
        "Acumula 3 suspensiones temporales en el año escolar. Requiere decisión del director, comunicación a la familia y aviso a la UGEL si hay inacción familiar.",
      tipoActuacion: "medida_sancionadora",
      subtipo: "separacion_definitiva",
      sustento: "DS 021-2026, num. 8.3.2.c y 9.2",
      prioritaria: true,
    });
  } else if (h.suspensionesAnio === 2) {
    sugerencias.push({
      titulo: "Evaluar matrícula condicional",
      detalle:
        "Acumula 2 suspensiones temporales durante el año escolar. Acompañar con compromiso familiar y seguimiento socioemocional.",
      tipoActuacion: "medida_sancionadora",
      subtipo: "matricula_condicional",
      sustento: "DS 021-2026, num. 8.3.2.b",
      prioritaria: true,
    });
  }

  if (entrada.gravedad === "muy_grave") {
    sugerencias.push(
      {
        titulo: "Medidas de protección inmediatas",
        detalle: "Obligatorias cuando los hechos comprometen la integridad de víctimas o testigos.",
        tipoActuacion: "medida_proteccion",
        sustento: "DS 021-2026, num. 5.8",
        prioritaria: true,
      },
      {
        titulo: "Suspensión temporal (1 a 3 días hábiles) o separación definitiva",
        detalle:
          "El director determina la sanción proporcional tras recibir el descargo y convocar a la familia.",
        tipoActuacion: "medida_sancionadora",
        subtipo: "suspension_temporal",
        sustento: "DS 021-2026, num. 7.4, 8.3.2.a/c y 9.1.b",
        prioritaria: true,
      },
    );
    if (entrada.infraccionPenal) {
      sugerencias.push({
        titulo: "Comunicación inmediata a Comisaría o Fiscalía",
        detalle: "Obligatoria cuando la conducta constituya presunta infracción a la ley penal.",
        tipoActuacion: "derivacion",
        sustento: "DS 021-2026, num. 7.5",
        prioritaria: true,
      });
    }
    sugerencias.push({
      titulo: "Acompañamiento psicológico y reunión con la familia",
      detalle: "Establecer acuerdos claros y gestionar soporte psicológico interno o en salud pública.",
      tipoActuacion: "acompanamiento",
      sustento: "DS 021-2026, num. 8.3.1 y 9.1.b",
    });
    return { nota: NOTA_SUGERENCIA_MEDIDAS, sugerencias };
  }

  if (entrada.gravedad === "grave" || h.tardanzasBimestre > 3) {
    sugerencias.push(
      {
        titulo: "Reunión formal con la familia y acta de compromisos",
        detalle:
          "Convocar al padre, madre o apoderado para informar los hechos, recibir descargos y acordar compromisos verificables.",
        tipoActuacion: "reunion_compromiso",
        sustento: "DS 021-2026, num. 8.2 y 9.1.b",
        prioritaria: true,
      },
      {
        titulo: "Evaluar suspensión temporal (hasta 3 días hábiles)",
        detalle:
          "Facultad exclusiva del director tras valorar los criterios de proporcionalidad y el descargo.",
        tipoActuacion: "medida_sancionadora",
        subtipo: "suspension_temporal",
        sustento: "DS 021-2026, num. 7.4 y 8.3.2.a",
      },
      {
        titulo: "Medida correctiva formativa o reparadora",
        detalle:
          "Reparación del daño, restricción supervisada de recreación o separación temporal del aula con permanencia.",
        tipoActuacion: "medida_correctiva",
        subtipo: "reparacion_dano",
        sustento: "DS 021-2026, num. 8.3.1 y IX.b",
      },
      {
        titulo: "Acompañamiento socioemocional o psicológico",
        detalle: "Reforzar tutoría y orientación en coordinación con la familia.",
        tipoActuacion: "acompanamiento",
        sustento: "DS 021-2026, num. 8.3.1",
      },
    );
    return { nota: NOTA_SUGERENCIA_MEDIDAS, sugerencias };
  }

  // Falta leve
  if (h.levesBimestre >= 3) {
    sugerencias.push({
      titulo: "3 faltas leves en el bimestre: evaluar suspensión temporal (1 a 3 días hábiles)",
      detalle:
        "Ante tres faltas leves durante el mismo bimestre, dirección puede evaluar suspensión temporal e informar a la familia.",
      tipoActuacion: "medida_sancionadora",
      subtipo: "suspension_temporal",
      sustento: "DS 021-2026, num. 8.3.2.a",
      prioritaria: true,
    });
  }
  if (h.levesAnio >= 3 && h.levesComunicadasAnio >= 2) {
    sugerencias.push({
      titulo: "Reincidencia anual en faltas leves: evaluar atención como falta grave",
      detalle:
        "Acumula 3 o más faltas leves en el año escolar con comunicación previa a la familia.",
      tipoActuacion: "reunion_compromiso",
      sustento: "DS 021-2026, num. 7.3.1.b",
      prioritaria: true,
    });
  }
  sugerencias.push(
    {
      titulo: "Medida correctiva formativa",
      detalle:
        "Amonestación verbal, reparación del daño, restricción supervisada de recreación o separación temporal del aula con permanencia.",
      tipoActuacion: "medida_correctiva",
      subtipo: "amonestacion_verbal",
      sustento: "DS 021-2026, num. 8.3.1 y IX.a",
      prioritaria: sugerencias.length === 0,
    },
    {
      titulo: "Comunicación formal a la familia",
      detalle:
        "Informar la medida correctiva aplicada (indispensable para dejar constancia ante futuras reincidencias).",
      tipoActuacion: "comunicacion_familia",
      sustento: "DS 021-2026, num. 5.13 y 9.1.a",
    },
  );
  return { nota: NOTA_SUGERENCIA_MEDIDAS, sugerencias };
}

// ---------- Resumen bimestral y anual de conducta (RF-32, DS 021-2026 num. 5.7) ----------

export type FilaConducta = {
  etiqueta: string;
  numero?: NumeroBimestre;
  inicio: string;
  fin: string;
  tardanzasInjustificadas: number;
  faltasInjustificadas: number;
  leves: number;
  levesComunicadas: number;
  graves: number;
  muyGraves: number;
  medidasCorrectivas: number;
  suspensiones: number;
  diasSuspendido: number;
  matriculaCondicional: boolean;
  separacionDefinitiva: boolean;
  reconocimientos: number;
};

/**
 * Resumen disciplinario objetivo por bimestre y anual para el perfil del estudiante (insumo para la
 * nota de conducta vigesimal del num. 5.7). Los hechos de Protección o donde figura como afectado o
 * testigo nunca cuentan como faltas (RN-15).
 */
export async function resumenConductaDe(
  u: Usuario,
  personaId: number,
  anio = Number(hoy().slice(0, 4)),
) {
  const inicioAnio = `${anio}-01-01`;
  const finAnio = `${anio}-12-31`;
  const fechaInc = sql<string>`coalesce(${incidencia.fecha}, (${incidencia.creadoEn} at time zone 'America/Lima')::date)::text`;

  const [{ bimestres }, faltasDisciplina, asistencias, medidas, meritos] = await Promise.all([
    listarBimestres(anio),
    db
      .select({
        id: incidencia.id,
        gravedad: incidencia.gravedad,
        fecha: fechaInc,
        comunicada: sql<boolean>`exists (
          select 1 from actuacion c
          where c.incidencia_id = "incidencia"."id"
            and c.comunicado_familia and c.estado = 'realizada')`,
      })
      .from(incidencia)
      .innerJoin(
        participante,
        and(
          eq(participante.incidenciaId, incidencia.id),
          eq(participante.personaId, personaId),
          eq(participante.papel, "presunto_responsable"),
        ),
      )
      .where(
        and(
          ne(incidencia.estado, "anulada"),
          eq(ambitoDe, "disciplina"),
          sql`coalesce(${incidencia.fecha}, (${incidencia.creadoEn} at time zone 'America/Lima')::date)
            between ${inicioAnio} and ${finAnio}`,
          incidenciaVisible(u),
        ),
      ),
    db
      .select({
        fecha: asistencia.fecha,
        estado: asistencia.estado,
      })
      .from(asistencia)
      .innerJoin(matricula, eq(matricula.id, asistencia.matriculaId))
      .where(
        and(
          eq(matricula.personaId, personaId),
          eq(matricula.anio, anio),
          eq(asistencia.justificada, false),
          ne(asistencia.estado, "presente"),
        ),
      ),
    db
      .select({
        tipo: actuacion.tipo,
        fecha: actuacion.fecha,
        datos: actuacion.datos,
      })
      .from(actuacion)
      .where(
        and(
          eq(actuacion.estado, "realizada"),
          sql`${actuacion.tipo} in ('medida_correctiva', 'medida_sancionadora')`,
          sql`${actuacion.fecha} between ${inicioAnio} and ${finAnio}`,
          sql`(${actuacion.personaId} = ${personaId} or (${actuacion.personaId} is null and exists (
            select 1 from participante p
            where p.incidencia_id = "actuacion"."incidencia_id"
              and p.persona_id = ${personaId} and p.papel = 'presunto_responsable')))`,
          sql`(
            ("actuacion"."incidencia_id" is not null and exists (
              select 1 from ${incidencia}
              where "incidencia"."id" = "actuacion"."incidencia_id"
                and "incidencia"."estado" <> 'anulada' and ${incidenciaVisible(u)}))
            or ("actuacion"."atencion_id" is not null and exists (
              select 1 from ${atencion}
              where "atencion"."id" = "actuacion"."atencion_id" and ${atencionVisible(u)})))`,
        ),
      ),
    db
      .select({ fecha: anotacion.fecha })
      .from(anotacion)
      .where(
        and(
          eq(anotacion.personaId, personaId),
          eq(anotacion.clase, "reconocimiento"),
          eq(anotacion.anulada, false),
          sql`${anotacion.fecha} between ${inicioAnio} and ${finAnio}`,
        ),
      ),
  ]);

  const armarTramo = (
    etiqueta: string,
    inicio: string,
    fin: string,
    numero?: NumeroBimestre,
  ): FilaConducta => {
    const enRango = <T extends { fecha: string }>(lista: T[]) =>
      lista.filter((x) => inicio <= x.fecha && x.fecha <= fin);
    const inc = enRango(faltasDisciplina);
    const asi = enRango(asistencias);
    const med = enRango(medidas);
    const sanciones = med.filter((m) => m.tipo === "medida_sancionadora");
    const subtipoDe = (m: (typeof sanciones)[number]) =>
      (m.datos as { subtipo?: string } | null)?.subtipo;
    const suspensiones = sanciones.filter((s) => subtipoDe(s) === "suspension_temporal");
    return {
      etiqueta,
      numero,
      inicio,
      fin,
      tardanzasInjustificadas: asi.filter((a) => a.estado === "tardanza").length,
      faltasInjustificadas: asi.filter((a) => a.estado === "ausente").length,
      leves: inc.filter((i) => i.gravedad === "leve").length,
      levesComunicadas: inc.filter((i) => i.gravedad === "leve" && i.comunicada).length,
      graves: inc.filter((i) => i.gravedad === "grave").length,
      muyGraves: inc.filter((i) => i.gravedad === "muy_grave").length,
      medidasCorrectivas: med.filter((m) => m.tipo === "medida_correctiva").length,
      suspensiones: suspensiones.length,
      diasSuspendido: suspensiones.reduce(
        (acc, s) => acc + (Number((s.datos as { diasHabiles?: number } | null)?.diasHabiles) || 0),
        0,
      ),
      matriculaCondicional: sanciones.some((s) => subtipoDe(s) === "matricula_condicional"),
      separacionDefinitiva: sanciones.some((s) => subtipoDe(s) === "separacion_definitiva"),
      reconocimientos: enRango(meritos).length,
    };
  };

  return {
    anio,
    bimestres: bimestres.map((b) => armarTramo(BIMESTRES[b.numero], b.inicio, b.fin, b.numero)),
    anual: armarTramo("Total anual", inicioAnio, finAnio),
  };
}

/** Calcula las sugerencias de medidas para un estudiante concreto cruzando su resumen del año. */
export async function sugerirMedidasParaEstudiante(
  u: Usuario,
  datos: {
    personaId: number;
    gravedad: "leve" | "grave" | "muy_grave";
    ambito: "disciplina" | "proteccion";
    infraccionPenal?: boolean;
    fechaRef?: string;
  },
) {
  const dia = datos.fechaRef ?? hoy();
  const anio = Number(dia.slice(0, 4));
  const [resumen, { bimestres }] = await Promise.all([
    resumenConductaDe(u, datos.personaId, anio),
    listarBimestres(anio),
  ]);
  const actual = bimestreVigente(bimestres, dia);
  const delBimestre = resumen.bimestres.find((b) => b.numero === actual.numero);

  return sugerirMedidas({
    gravedad: datos.gravedad,
    ambito: datos.ambito,
    infraccionPenal: datos.infraccionPenal,
    historial: {
      levesBimestre: delBimestre?.leves ?? 0,
      levesAnio: resumen.anual.leves,
      levesComunicadasAnio: resumen.anual.levesComunicadas,
      tardanzasBimestre: delBimestre?.tardanzasInjustificadas ?? 0,
      suspensionesAnio: resumen.anual.suspensiones,
    },
  });
}
