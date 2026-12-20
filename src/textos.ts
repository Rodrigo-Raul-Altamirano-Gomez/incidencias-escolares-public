/** Textos que ve la gente para cada valor guardado, y las listas fijas de la aplicación. */

export const FUNCIONES = {
  docente: "Docente",
  auxiliar: "Auxiliar de educación",
  directivo: "Directivo",
  toe: "TOE",
  director: "Director",
} as const;

export const GRAVEDADES = { leve: "Leve", grave: "Grave", muy_grave: "Muy grave" } as const;

export const ESTADOS = {
  registrada: "Registrada",
  en_atencion: "En atención",
  cerrada: "Cerrada",
  anulada: "Anulada",
} as const;

export const PAPELES = {
  afectado: "Afectado",
  presunto_responsable: "Presunto responsable",
  testigo: "Testigo",
  otro: "Otro",
  por_confirmar: "Por confirmar",
} as const;

export const INSTANCIAS = { toe: "TOE", comite: "Comité de Gestión del Bienestar" } as const;

export const BIMESTRES = {
  1: "I Bimestre",
  2: "II Bimestre",
  3: "III Bimestre",
  4: "IV Bimestre",
} as const;

export const CLASES_ANOTACION = {
  antecedente: "Antecedente",
  seguimiento: "Seguimiento",
  reconocimiento: "Reconocimiento",
  apoyo_acreditado: "Apoyo o autorización acreditada",
} as const;

export const AMBITOS = { disciplina: "Disciplina", proteccion: "Protección y bienestar" } as const;

export const VENTANAS = { dias: "Cantidad de días", bimestre: "Bimestre", anio: "Año escolar" } as const;

/** «30 días», «el bimestre» o «el año escolar»: el periodo en que se cuentan las repeticiones de un tipo. */
export const periodoAlerta = (t: { ventana: keyof typeof VENTANAS; dias: number | null }) =>
  t.ventana === "dias" ? `${t.dias} días` : t.ventana === "bimestre" ? "el bimestre" : "el año escolar";

export const ESTADOS_ACTUACION = {
  pendiente: "Pendiente",
  realizada: "Realizada",
  no_realizada: "No realizada",
} as const;

export const TIPOS_PERSONA = {
  estudiante: "Estudiante",
  trabajador: "Trabajador",
  externo: "Persona externa",
} as const;

export const TIPOS_ACTUACION = {
  intervencion_inmediata: "Intervención inmediata y contención",
  medida_proteccion: "Medida de protección",
  comunicacion_familia: "Comunicación o citación a la familia",
  descargo: "Versión o descargo",
  reunion_compromiso: "Reunión y acta de compromiso",
  medida_correctiva: "Medida correctiva",
  medida_sancionadora: "Medida sancionadora",
  acompanamiento: "Acompañamiento psicológico o tutoría",
  pronunciamiento_comite: "Pronunciamiento o dirimencia del Comité",
  reconsideracion: "Reconsideración de separación definitiva",
  derivacion: "Derivación a entidad externa",
} as const;
export type TipoActuacion = keyof typeof TIPOS_ACTUACION;

export const etiquetaActuacion = (tipo: string) =>
  TIPOS_ACTUACION[tipo as TipoActuacion] ?? tipo;

export const SUBTIPOS_CORRECTIVA = {
  amonestacion_verbal: "Amonestación verbal",
  reparacion_dano: "Reparación o restitución del daño",
  restriccion_recreacion: "Restricción supervisada de recreación o extracurriculares",
  separacion_aula: "Separación temporal del aula con permanencia supervisada",
} as const;
export type SubtipoCorrectiva = keyof typeof SUBTIPOS_CORRECTIVA;

export const SUBTIPOS_SANCION = {
  suspension_temporal: "Suspensión temporal de asistencia (1 a 3 días hábiles)",
  matricula_condicional: "Matrícula condicional",
  separacion_definitiva: "Separación definitiva (expulsión)",
} as const;
export type SubtipoSancion = keyof typeof SUBTIPOS_SANCION;

export const CRITERIOS_PROPORCIONALIDAD = {
  edad_condicion: "Edad, desarrollo o condición acreditada",
  historial: "Historial de conducta y reincidencia",
  contexto: "Contexto y circunstancias del hecho",
  grado_dano: "Grado de afectación o daño causado",
  arrepentimiento: "Arrepentimiento y disposición reparadora",
} as const;
export type CriterioProporcionalidad = keyof typeof CRITERIOS_PROPORCIONALIDAD;

export const MODALIDADES_ACOMPANAMIENTO = {
  interno_ie: "Servicio interno de la institución (TOE / psicología)",
  salud_publica: "Articulación con establecimiento de salud público",
  particular_familia: "Servicio privado asumido voluntariamente por la familia",
} as const;

export const MEDIOS = ["En persona", "Teléfono", "Virtual"] as const;

export const ASISTENCIA = { presente: "Presente", ausente: "Ausente", tardanza: "Tardanza" } as const;

export const MOTIVOS_TARDANZA = [
  "Salud",
  "Transporte",
  "Familiar",
  "Se quedó dormido",
  "Clima",
  "Otros",
] as const;

export const LUGARES = [
  "Aula",
  "Patio",
  "Baños",
  "Pasillos",
  "Entrada",
  "Alrededores del colegio",
  "Virtual",
  "Hogar",
  "Otro",
] as const;

export const ENTIDADES = [
  "Comisaría / Policía",
  "Fiscalía",
  "Centro de salud",
  "Centro Emergencia Mujer",
  "DEMUNA",
  "UGEL",
  "SOA / Programa Nacional de Centros Juveniles",
  "Otra",
] as const;

export const MOTIVOS_ANONIMIZAR = [
  "Cumplió el plazo de conservación",
  "Lo pidió la persona o su apoderado",
] as const;

export const codigoIncidencia = (id: number) => `INC-${id}`;
export const codigoAtencion = (id: number) => `ATE-${id}`;
export const aula = (grado: number | null, seccion: string | null) =>
  grado && seccion ? `${grado}.° ${seccion}` : "";

/** "2027-03-09" → "09/03/2027" */
export const fechaCorta = (fecha: string | null) =>
  fecha ? fecha.split("-").reverse().join("/") : "";

const momento = new Intl.DateTimeFormat("es-PE", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "America/Lima",
});
export const fechaHora = (fecha: Date) => momento.format(fecha);

const dia = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Lima" });
/** La fecha de hoy en Lima, como "2027-03-09". */
export const hoy = (fecha = new Date()) => dia.format(fecha);

/** Para comparar nombres y títulos sin importar tildes, mayúsculas ni espacios. */
export const normalizar = (texto: unknown) =>
  String(texto ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
