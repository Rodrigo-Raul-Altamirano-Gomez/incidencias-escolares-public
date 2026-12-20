import type { usuario } from "@/db/esquema";

export type Usuario = typeof usuario.$inferSelect;

/** Permisos que dependen solo de la función de la persona (ERS, sección 4). */
const PERMISOS = {
  administrar: (u) => u.esAdmin,
  ver_bitacora: (u) => u.esAdmin || u.funcion === "director",
  buscar_personas: (u) => u.esAdmin || u.funcion === "toe" || u.funcion === "director",
  /** El comité abre perfiles, pero solo de quienes participan en sus casos. */
  ver_personas: (u) =>
    u.esAdmin || u.esComite || u.funcion === "toe" || u.funcion === "director",
  ver_atenciones: (u) => u.esComite || u.funcion === "toe" || u.funcion === "director",
  escribir_anotaciones: (u) => u.funcion === "toe" || u.funcion === "director",
  pasar_asistencia: (u) => u.funcion === "auxiliar",
  ver_asistencia: (u) => ["auxiliar", "toe", "director"].includes(u.funcion),
  ver_estadisticas: (u) =>
    u.funcion === "directivo" || u.funcion === "director" || u.funcion === "toe" || u.esComite,
} satisfies Record<string, (u: Usuario) => boolean>;

export type Permiso = keyof typeof PERMISOS;

/** Único lugar que decide quién puede hacer qué. Un usuario inactivo no puede nada. */
export function puede(u: Usuario, permiso: Permiso): boolean {
  return u.activo && PERMISOS[permiso](u);
}

/** Lo que hace falta saber de una incidencia o atención para decidir quién la gestiona. */
export type Caso = {
  gravedad: "leve" | "grave" | "muy_grave";
  /** Quién lleva la atención. Vacío si la incidencia no está en ninguna. */
  aCargo: "toe" | "comite" | null;
  /** Hay duda sobre la gravedad: dirime el Comité de Gestión del Bienestar (DS 021-2026, 7.2.a). */
  dudaGravedad?: boolean;
  /** El usuario participa en el caso, salvo como testigo (RN-10). */
  implicado: boolean;
  /** Queda alguien de TOE, o el director, sin conflicto de interés (RN-11). */
  hayToe: boolean;
  hayDirector: boolean;
};

/**
 * Instancia que lleva operativamente la cola de trabajo del caso (pendientes y revisiones):
 * TOE en leves y graves cuando hay TOE libre; el Comité (director o suplentes RN-11) en muy graves,
 * dudas de gravedad o cuando todo TOE está implicado.
 */
export function llevaElCaso(u: Usuario, caso: Caso): boolean {
  if (!u.activo || caso.implicado) return false;
  const instancia =
    caso.dudaGravedad || !caso.hayToe
      ? "comite"
      : (caso.aCargo ?? (caso.gravedad === "muy_grave" ? "comite" : "toe"));
  if (instancia === "toe") return u.funcion === "toe";
  return u.funcion === "director" || (u.esComite && !caso.hayDirector);
}

/**
 * RN-07, RN-10 y RN-11: además de quien lleva el caso, el director también interviene y gestiona
 * los casos graves (DS 021-2026, 6.1 y IX.b), salvo conflicto de interés.
 */
export function gestiona(u: Usuario, caso: Caso): boolean {
  if (!u.activo || caso.implicado) return false;
  if (llevaElCaso(u, caso)) return true;
  return u.funcion === "director" && caso.gravedad === "grave";
}

/** RN-07 y RN-11: solo el director dicta medidas sancionadoras (8.3.2), o el comité si él está implicado. */
export function dictaSancion(u: Usuario, caso: Caso): boolean {
  if (!u.activo || caso.implicado) return false;
  return u.funcion === "director" || (u.esComite && !caso.hayDirector);
}

/** TOE abre cualquier atención; las muy graves o con duda de gravedad pasan al comité al abrirse. */
export function abreAtencion(u: Usuario, caso: Caso): boolean {
  return (u.activo && !caso.implicado && u.funcion === "toe") || gestiona(u, caso);
}

/** RN-04: el autor gestiona sus leves mientras no estén en una atención ni en dirimencia. */
export function corrige(
  u: Usuario,
  caso: Caso & { creadoPor: string; estado: string },
): boolean {
  if (caso.estado === "anulada") return false;
  const propiaLeve =
    caso.creadoPor === u.id &&
    caso.gravedad === "leve" &&
    caso.estado === "registrada" &&
    !caso.dudaGravedad;
  return (u.activo && !caso.implicado && propiaLeve) || gestiona(u, caso);
}

/** RF-20 y RN-04: imprime quien gestiona el caso, y también el autor de su propia falta leve. */
export function imprimeCaso(
  u: Usuario,
  caso: Caso & { creadoPor?: string; estado?: string },
): boolean {
  if (!u.activo || caso.implicado || caso.estado === "anulada") return false;
  const propiaLeve = Boolean(
    caso.creadoPor && caso.creadoPor === u.id && caso.gravedad === "leve",
  );
  return propiaLeve || gestiona(u, caso);
}
