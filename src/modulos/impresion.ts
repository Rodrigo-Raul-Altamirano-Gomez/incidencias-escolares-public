import type { Actuacion } from "@/modulos/actuaciones";
import type { participantesDe } from "@/modulos/incidencias";
import {
  aula,
  CRITERIOS_PROPORCIONALIDAD,
  fechaCorta,
  GRAVEDADES,
  MODALIDADES_ACOMPANAMIENTO,
  SUBTIPOS_CORRECTIVA,
  SUBTIPOS_SANCION,
  type CriterioProporcionalidad,
  type SubtipoCorrectiva,
  type SubtipoSancion,
} from "@/textos";

/**
 * Modos de resguardo al imprimir o entregar copia de un registro (RF-20, DS 021-2026 num. 8.2):
 * - "ninguno": informe institucional completo.
 * - "todos": oculta todos los nombres propios de participantes, asistentes y autores.
 * - { estudianteId }: copia para el apoderado de ese estudiante; conserva sus datos y los del
 *   personal institucional, pero anonimiza a cualquier otro estudiante o tercero externo.
 */
export type ModoImpresion = "ninguno" | "todos" | { estudianteId: number };

export type ParticipanteImpresion = Pick<
  Awaited<ReturnType<typeof participantesDe>>[number],
  | "id"
  | "personaId"
  | "papel"
  | "detalle"
  | "grado"
  | "seccion"
  | "nombre"
  | "tipo"
  | "cargo"
  | "anonimizadaEn"
> & { apoyos?: string[] };

export function estudiantesDelCaso(participantes: ParticipanteImpresion[]) {
  const vistos = new Set<number>();
  const lista: { personaId: number; nombre: string; aula: string }[] = [];
  for (const p of participantes) {
    if (!p.personaId || p.tipo !== "estudiante" || !p.nombre || p.anonimizadaEn) continue;
    if (vistos.has(p.personaId)) continue;
    vistos.add(p.personaId);
    lista.push({
      personaId: p.personaId,
      nombre: p.nombre,
      aula: aula(p.grado, p.seccion),
    });
  }
  return lista;
}

export function leerModoImpresion(
  valor: string | string[] | undefined,
  permitido: boolean,
  participantes: ParticipanteImpresion[],
): ModoImpresion {
  if (!permitido || typeof valor !== "string" || !valor) return "ninguno";
  if (valor === "1" || valor === "todos") return "todos";
  if (valor.startsWith("para-")) {
    const id = Number(valor.slice(5));
    if (
      Number.isInteger(id) &&
      id > 0 &&
      estudiantesDelCaso(participantes).some((e) => e.personaId === id)
    )
      return { estudianteId: id };
  }
  return "ninguno";
}

export function parametroModoImpresion(modo: ModoImpresion): string {
  if (modo === "ninguno") return "";
  if (modo === "todos") return "todos";
  return `para-${modo.estudianteId}`;
}

export const hayResguardo = (modo: ModoImpresion) => modo !== "ninguno";

export function tituloCopiaImpresion(
  modo: ModoImpresion,
  participantes: ParticipanteImpresion[],
): string | null {
  if (modo === "ninguno") return null;
  if (modo === "todos") return "Copia con resguardo general de identidad";
  const est = estudiantesDelCaso(participantes).find((e) => e.personaId === modo.estudianteId);
  if (!est) return "Copia con resguardo de datos de terceros";
  return `Copia para madre, padre o apoderado de ${est.nombre}${est.aula ? ` (${est.aula})` : ""} — Datos de otros estudiantes reservados (DS N.° 021-2026-MINEDU, num. 8.2)`;
}

export type ParticipanteVisible = {
  id: number;
  papel: ParticipanteImpresion["papel"];
  etiqueta: string;
  detalle: string | null;
  secundario: string | null;
  personaIdVisible: number | null;
  apoyos: string[];
  oculto: boolean;
};

export function prepararParticipantesImpresion(
  participantes: ParticipanteImpresion[],
  modo: ModoImpresion,
): { lista: ParticipanteVisible[]; aliasPorPersona: Map<number, string> } {
  const aliasPorPersona = new Map<number, string>();
  let contador = 0;

  const asignarAlias = (personaId: number | null, prefijo: string) => {
    if (personaId !== null) {
      const previo = aliasPorPersona.get(personaId);
      if (previo) return previo;
    }
    contador += 1;
    const alias = `${prefijo} ${contador}`;
    if (personaId !== null) aliasPorPersona.set(personaId, alias);
    return alias;
  };

  const lista: ParticipanteVisible[] = participantes.map((p) => {
    if (modo === "ninguno") {
      return {
        id: p.id,
        papel: p.papel,
        etiqueta: p.nombre ?? p.detalle ?? "Sin identificar",
        detalle: p.nombre && p.detalle ? p.detalle : null,
        secundario: aula(p.grado, p.seccion) || p.cargo || null,
        personaIdVisible: p.personaId,
        apoyos: p.apoyos ?? [],
        oculto: false,
      };
    }

    if (modo === "todos") {
      return {
        id: p.id,
        papel: p.papel,
        etiqueta: asignarAlias(p.personaId, "Persona"),
        detalle: null,
        secundario: null,
        personaIdVisible: null,
        apoyos: [],
        oculto: true,
      };
    }

    // Copia para el apoderado de un estudiante específico (DS 021-2026, num. 8.2).
    if (p.personaId === modo.estudianteId) {
      return {
        id: p.id,
        papel: p.papel,
        etiqueta: p.nombre ?? "Estudiante",
        detalle: p.nombre && p.detalle ? p.detalle : null,
        secundario: aula(p.grado, p.seccion) || null,
        personaIdVisible: p.personaId,
        apoyos: p.apoyos ?? [],
        oculto: false,
      };
    }

    if (p.tipo === "trabajador" && !p.anonimizadaEn) {
      return {
        id: p.id,
        papel: p.papel,
        etiqueta: p.nombre ?? p.detalle ?? "Personal",
        detalle: p.nombre && p.detalle ? p.detalle : null,
        secundario: p.cargo || null,
        personaIdVisible: p.personaId,
        apoyos: [],
        oculto: false,
      };
    }

    const esMenor = p.tipo === "estudiante" || p.grado !== null;
    return {
      id: p.id,
      papel: p.papel,
      etiqueta: asignarAlias(p.personaId, esMenor ? "Estudiante reservado" : "Persona reservada"),
      detalle: null,
      secundario: null,
      personaIdVisible: null,
      apoyos: [],
      oculto: true,
    };
  });

  return { lista, aliasPorPersona };
}

type CampoActuacion = [titulo: string, valor: string];

export function prepararActuacionImpresion(
  a: Pick<
    Actuacion,
    | "tipo"
    | "personaId"
    | "personaNombre"
    | "comunicadoFamilia"
    | "medio"
    | "responsable"
    | "asistentes"
    | "entidad"
    | "documento"
    | "resultado"
    | "autor"
    | "datos"
  >,
  modo: ModoImpresion,
  aliasPorPersona: ReadonlyMap<number, string>,
): {
  persona: string | null;
  autor: string | null;
  campos: CampoActuacion[];
} {
  const ocultaTodos = modo === "todos";
  const esCopiaApoderado = typeof modo === "object";
  const esDeOtroEstudiante =
    esCopiaApoderado && a.personaId !== null && a.personaId !== modo.estudianteId;

  let persona: string | null = null;
  if (a.personaId !== null) {
    if (modo === "ninguno") persona = a.personaNombre;
    else if (ocultaTodos) persona = aliasPorPersona.get(a.personaId) ?? "Persona reservada";
    else if (a.personaId === modo.estudianteId) persona = a.personaNombre;
    else persona = aliasPorPersona.get(a.personaId) ?? "Estudiante reservado";
  }

  const d = (a.datos ?? {}) as Record<string, unknown>;
  const textoDe = (clave: string) =>
    typeof d[clave] === "string" && d[clave].trim() ? (d[clave] as string).trim() : null;

  const campos: CampoActuacion[] = [];
  const agregar = (titulo: string, valor: string | null | undefined) => {
    if (valor) campos.push([titulo, valor]);
  };

  if (typeof d.subtipo === "string") {
    const etiquetaCorrectiva = SUBTIPOS_CORRECTIVA[d.subtipo as SubtipoCorrectiva];
    const etiquetaSancion = SUBTIPOS_SANCION[d.subtipo as SubtipoSancion];
    agregar("Medida", etiquetaCorrectiva ?? etiquetaSancion ?? d.subtipo);
  }
  if (typeof d.diasHabiles === "number") {
    const rango =
      typeof d.fechaInicio === "string" && typeof d.fechaFin === "string"
        ? ` (${fechaCorta(d.fechaInicio)} al ${fechaCorta(d.fechaFin)})`
        : "";
    agregar(
      "Duración",
      `${d.diasHabiles} ${d.diasHabiles === 1 ? "día hábil" : "días hábiles"}${rango}`,
    );
  } else {
    agregar("Duración / alcance", textoDe("duracionODetalle") ?? textoDe("duracion"));
  }
  agregar("Acción inmediata", textoDe("accionInmediata"));
  agregar("Medidas de resguardo", textoDe("medidasResguardo"));
  agregar("Causal normativa", textoDe("causal") ?? textoDe("causalNormativa"));
  if (Array.isArray(d.criterios74) && d.criterios74.length > 0) {
    const lista = d.criterios74
      .map((c) => CRITERIOS_PROPORCIONALIDAD[c as CriterioProporcionalidad] ?? String(c))
      .join(", ");
    agregar("Criterios valorados (7.4)", lista);
  }
  agregar("Proporcionalidad", textoDe("justificacionProporcionalidad"));
  agregar("Observación sobre descargo", textoDe("sinDescargoMotivo"));
  if (!ocultaTodos && !esDeOtroEstudiante) {
    const fam = textoDe("familiar");
    const par = textoDe("parentesco");
    agregar("Familiar", fam && par ? `${fam} (${par})` : fam);
  }
  if (typeof d.fechaCitacion === "string" && d.fechaCitacion) {
    const hora = typeof d.horaCitacion === "string" ? ` ${d.horaCitacion.slice(0, 5)}` : "";
    agregar("Citación", `${fechaCorta(d.fechaCitacion)}${hora}`);
  }
  if (typeof d.declarante === "string") {
    const quien =
      d.declarante === "ambos"
        ? "Estudiante y apoderado"
        : d.declarante === "apoderado"
          ? "Apoderado"
          : "Estudiante";
    agregar("Declarante", quien);
  }
  if (!ocultaTodos && !esDeOtroEstudiante) agregar("Acompañado por", textoDe("acompanadoPor"));
  if (d.firmoActa === true || d.firmadoFisico === true)
    agregar("Constancia firmada en físico", "Sí");
  if (typeof d.modalidad === "string") {
    agregar(
      "Modalidad",
      MODALIDADES_ACOMPANAMIENTO[d.modalidad as keyof typeof MODALIDADES_ACOMPANAMIENTO] ??
        d.modalidad,
    );
  }
  agregar("Institución / servicio", textoDe("institucion"));
  if (typeof d.clase === "string") {
    agregar(
      "Clase",
      d.clase === "dirimencia_gravedad"
        ? "Dirimencia de gravedad (7.2.a)"
        : "Acuerdo colegiado del Comité",
    );
  }
  const gravDeterminada = d.gravedadDirimida ?? d.gravedadDeterminada;
  if (typeof gravDeterminada === "string") {
    agregar(
      "Gravedad determinada",
      GRAVEDADES[gravDeterminada as keyof typeof GRAVEDADES] ?? gravDeterminada,
    );
  }
  if (!ocultaTodos) agregar("Integrantes del Comité", textoDe("integrantes"));
  if (typeof d.etapa === "string") {
    agregar(
      "Etapa",
      d.etapa === "presentacion" || d.etapa === "solicitud"
        ? "Presentación de reconsideración"
        : "Resolución de reconsideración",
    );
  }
  if (!ocultaTodos && !esDeOtroEstudiante) agregar("Solicitante", textoDe("solicitante"));
  if (typeof d.fallo === "string") {
    agregar("Fallo", d.fallo === "fundada" ? "Fundada" : "Infundada");
  }
  if (typeof d.medidaResultante === "string") {
    agregar(
      "Medida resultante",
      SUBTIPOS_SANCION[d.medidaResultante as SubtipoSancion] ??
        SUBTIPOS_CORRECTIVA[d.medidaResultante as SubtipoCorrectiva] ??
        d.medidaResultante,
    );
  }
  const plazoRes = d.venceResolucion ?? d.fechaLimiteResolucion;
  if (typeof plazoRes === "string") {
    agregar("Plazo de resolución", fechaCorta(plazoRes));
  }
  if (d.fueraDePlazo === true) {
    agregar("Observación de plazo", "Presentada fuera del plazo de 3 días hábiles");
  }
  if (!esDeOtroEstudiante) {
    agregar("Acuerdos", textoDe("acuerdos"));
    agregar("Acción reparadora", textoDe("accionReparadora"));
  }
  const fechaVerif = d.fechaSeguimiento ?? d.fechaVerificacion;
  if (typeof fechaVerif === "string" && fechaVerif) {
    agregar("Seguimiento / verificación", fechaCorta(fechaVerif));
  }
  if (d.comunicadoUgel === true) agregar("Comunicado a UGEL", "Sí");
  if (d.infraccionPenal === true || d.presuntaInfraccionPenal === true)
    agregar("Presunta infracción penal (7.5)", "Sí");

  agregar("Medio", a.medio);
  agregar("Responsable", ocultaTodos ? null : a.responsable);
  // En copia para apoderado solo se muestran asistentes cuando la actuación es de su propio hijo/a.
  const mostrarAsistentes =
    modo === "ninguno" || (esCopiaApoderado && a.personaId === modo.estudianteId);
  agregar("Asistentes", mostrarAsistentes ? a.asistentes : null);
  agregar("Entidad", a.entidad);
  agregar("Documento", a.documento);
  if (a.comunicadoFamilia) agregar("Comunicación a la familia", "Registrada");
  agregar("Resultado", a.resultado);

  return {
    persona,
    autor: ocultaTodos ? null : a.autor,
    campos,
  };
}

export type BloqueFirma = { titulo: string; subtitulo: string };

/**
 * Cuatro recuadros formales de firma para hoja A4 conforme al DS N.° 021-2026-MINEDU, num. 8.2.
 */
export function firmasDeCaso(opciones: {
  autor: string;
  participantes: ParticipanteImpresion[];
  modo: ModoImpresion;
  instancia?: "toe" | "comite" | null;
}): BloqueFirma[] {
  const { autor, participantes, modo, instancia } = opciones;
  const estudiantes = estudiantesDelCaso(participantes);
  const estudianteFoco =
    typeof modo === "object"
      ? estudiantes.find((e) => e.personaId === modo.estudianteId)
      : modo === "ninguno" && estudiantes.length === 1
        ? estudiantes[0]
        : undefined;

  return [
    {
      titulo: "Personal que registra",
      subtitulo: modo === "todos" ? "Firma y cargo" : autor,
    },
    {
      titulo: "Estudiante (constancia de versión / comunicación)",
      subtitulo: estudianteFoco
        ? `${estudianteFoco.nombre}${estudianteFoco.aula ? ` · ${estudianteFoco.aula}` : ""}`
        : "Nombre, grado/sección y firma (si aplica)",
    },
    {
      titulo: "Madre, padre, tutor o apoderado",
      subtitulo: estudianteFoco
        ? `Apoderado(a) de ${estudianteFoco.nombre} · Nombre, DNI y firma`
        : "Nombre completo, DNI y firma",
    },
    {
      titulo:
        instancia === "comite"
          ? "Dirección / Comité de Gestión del Bienestar"
          : "Dirección / Coordinación de Tutoría (TOE)",
      subtitulo: "Firma y sello",
    },
  ];
}
