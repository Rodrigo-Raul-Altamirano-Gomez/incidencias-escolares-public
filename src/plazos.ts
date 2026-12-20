import { hoy } from "@/textos";

// Plazos normativos del DS 021-2026-MINEDU (RN-17), siempre en zona America/Lima.

/** Máximo de horas para comunicar una falta grave o muy grave a dirección (num. 8.2). */
export const HORAS_COMUNICACION_DIRECCION = 24;
/** Días hábiles para que el Comité de Gestión del Bienestar dirima una duda de gravedad (num. 7.2.a). */
export const DIAS_DIRIMENCIA_COMITE = 3;
/** Días hábiles para que la familia solicite reconsideración de separación definitiva (num. 9.2). */
export const DIAS_PEDIR_RECONSIDERACION = 3;
/** Días hábiles para que el director y el Comité resuelvan la reconsideración (num. 9.2). */
export const DIAS_RESOLVER_RECONSIDERACION = 5;
/** Máximo de días hábiles de suspensión temporal de asistencia (num. 8.3.2.a). */
export const MAX_DIAS_SUSPENSION = 3;

const DIA_MS = 86_400_000;
const HORA_MS = 3_600_000;

// Mediodía UTC evita cualquier desfase al convertir "YYYY-MM-DD" a Date.
const aMediodiaUtc = (fecha: string) => new Date(`${fecha}T12:00:00Z`);
const aFechaIso = (d: Date) => d.toISOString().slice(0, 10);

/** Lunes a viernes son días hábiles escolares. */
export function esDiaHabil(fecha: string): boolean {
  const dia = aMediodiaUtc(fecha).getUTCDay();
  return dia >= 1 && dia <= 5;
}

const siguienteDia = (fecha: string, delta: 1 | -1) =>
  aFechaIso(new Date(aMediodiaUtc(fecha).getTime() + delta * DIA_MS));

/**
 * Suma días hábiles posteriores a `desde` (para plazos legales: el cómputo inicia al día hábil
 * siguiente). Si `dias` es 0 y `desde` cae en fin de semana, avanza al lunes siguiente.
 */
export function sumarDiasHabiles(desde: string, dias: number): string {
  let actual = desde;
  if (dias === 0) {
    while (!esDiaHabil(actual)) actual = siguienteDia(actual, 1);
    return actual;
  }
  let pendientes = Math.max(0, Math.trunc(dias));
  while (pendientes > 0) {
    actual = siguienteDia(actual, 1);
    if (esDiaHabil(actual)) pendientes--;
  }
  return actual;
}

/**
 * Fecha final (inclusive) de una suspensión temporal de 1 a 3 días hábiles (num. 8.3.2.a).
 * El día de inicio cuenta como el primer día hábil; si cae sábado o domingo, inicia el lunes.
 */
export function finDeSuspension(inicio: string, diasHabiles: 1 | 2 | 3): string {
  const primerDia = sumarDiasHabiles(inicio, 0);
  return sumarDiasHabiles(primerDia, diasHabiles - 1);
}

/** Días hábiles entre dos fechas (`0` si son iguales, negativo si `hasta < desde`). */
export function diasHabilesEntre(desde: string, hasta: string): number {
  if (desde === hasta) return 0;
  const signo = hasta > desde ? 1 : -1;
  let actual = desde;
  let cuenta = 0;
  while (actual !== hasta) {
    actual = siguienteDia(actual, signo);
    if (esDiaHabil(actual)) cuenta += signo;
  }
  return cuenta;
}

/** Estado de un plazo en días hábiles respecto de la fecha actual en Lima. */
export function estadoPlazo(desde: string | Date, diasHabiles: number, hoyLima = hoy()) {
  const inicio = typeof desde === "string" ? desde : hoy(desde);
  const vence = sumarDiasHabiles(inicio, diasHabiles);
  return {
    vence,
    restantes: diasHabilesEntre(hoyLima, vence),
    vencido: hoyLima > vence,
  };
}

/** Estado del plazo de 24 horas para atender/comunicar faltas graves o muy graves (num. 8.2). */
export function plazo24Horas(desde: Date, ahora = new Date()) {
  const transcurridoMs = Math.max(0, ahora.getTime() - desde.getTime());
  const limiteMs = HORAS_COMUNICACION_DIRECCION * HORA_MS;
  return {
    horasTranscurridas: Math.floor(transcurridoMs / HORA_MS),
    horasRestantes: Math.max(0, Math.ceil((limiteMs - transcurridoMs) / HORA_MS)),
    vencido: transcurridoMs > limiteMs,
  };
}
