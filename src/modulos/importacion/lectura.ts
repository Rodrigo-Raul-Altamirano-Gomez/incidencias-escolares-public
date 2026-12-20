import { normalizar } from "@/textos";

// Interpreta las hojas de Excel del colegio. Funciones puras: no tocan la base de datos.

export type Celda = string | number | boolean | Date | null;
export type Clase = "matricula" | "personal";

export const CAMPOS = {
  matricula: {
    nombre: "Apellidos y nombres",
    dni: "DNI",
    gradoSeccion: "Grado y sección",
    telefono: "Celular del estudiante",
    apoderadoNombre: "Nombre del apoderado",
    apoderadoTelefono: "Celular del apoderado",
  },
  personal: {
    nombre: "Apellidos y nombres",
    dni: "DNI",
    cargo: "Cargo",
    correo: "Correo",
    telefono: "Celular",
  },
} as const;
export type Campo = keyof (typeof CAMPOS)["matricula"] | keyof (typeof CAMPOS)["personal"];
export type Columnas = Partial<Record<Campo, number>>;

/** Parte de una hoja con sus propios encabezados: turno mañana, turno tarde, primaria... */
export type Bloque = {
  titulo: string;
  /** Posición de la primera fila de datos y la siguiente a la última. */
  desde: number;
  hasta: number;
  columnas: { indice: number; titulo: string; muestra: string }[];
  propuesta: Columnas;
};

const esTitulo = (c: Celda) => /apellidos y nombres/.test(normalizar(c));
const vacia = (c: Celda | undefined) => c === null || c === undefined || String(c).trim() === "";
const textoDe = (c: Celda | undefined) =>
  vacia(c) ? undefined : String(c).replace(/\s+/g, " ").trim();
const pareceDato = (c: Celda) => /^\d{7,9}$/.test(String(c ?? "").trim());

export function detectarBloques(filas: Celda[][], clase: Clase): Bloque[] {
  // Un encabezado puede ocupar dos filas: se toma la primera con "Apellidos y Nombres"
  // y las siguientes mientras no aparezca un dato (un DNI o un celular).
  const inicios = filas.flatMap((f, i) => (f.some(esTitulo) ? [i] : []));
  const encabezados = inicios.filter((i, n) => n === 0 || i - inicios[n - 1] > 2);

  return encabezados.map((inicio, n) => {
    let desde = inicio + 1;
    while (desde < filas.length && desde - inicio < 3 && !filas[desde].some(pareceDato)) {
      if (filas[desde].filter((c) => !vacia(c)).length === 1) break;
      desde++;
    }
    const siguiente = encabezados[n + 1] ?? filas.length;
    const ancho = Math.max(...filas.slice(inicio, desde + 1).map((f) => f.length));
    const datos = filas.slice(desde, siguiente);
    const columnas = Array.from({ length: ancho }, (_, indice) => ({
      indice,
      titulo: filas
        .slice(inicio, desde)
        .map((f) => textoDe(f[indice]))
        .filter(Boolean)
        .join(" "),
      muestra: textoDe(datos.map((f) => f[indice]).find((c) => !vacia(c))) ?? "",
    })).filter((c) => c.titulo || c.muestra);

    return {
      titulo: tituloAntesDe(filas, inicio) ?? `Filas ${desde + 1} a ${siguiente}`,
      desde,
      hasta: siguiente,
      columnas,
      propuesta: proponer(columnas, clase),
    };
  });
}

/** El texto suelto más cercano por encima del encabezado: "… TURNO MAÑANA". */
function tituloAntesDe(filas: Celda[][], inicio: number) {
  for (let i = inicio - 1; i >= Math.max(0, inicio - 5); i--) {
    const textos = filas[i].filter((c) => !vacia(c));
    if (textos.length === 1 && typeof textos[0] === "string") return textoDe(textos[0]);
  }
}

function proponer(columnas: Bloque["columnas"], clase: Clase): Columnas {
  const buscar = (patron: RegExp, despuesDe = -1) =>
    columnas.find((c) => c.indice > despuesDe && patron.test(normalizar(c.titulo)))?.indice;
  const nombre = buscar(/apellidos y nombres/);
  const dni = buscar(/\bdni\b/);

  if (clase === "personal")
    return {
      nombre,
      dni,
      cargo: buscar(/^cargo/),
      correo: buscar(/correo|email/),
      telefono: buscar(/celular|telefono/),
    };
  // El segundo "Apellidos y Nombres" es el del apoderado, y su celular viene después.
  const apoderado = nombre === undefined ? undefined : buscar(/apellidos y nombres/, nombre);
  const celular = buscar(/celular|telefono/);
  return {
    nombre,
    dni,
    gradoSeccion: buscar(/grado.*seccion/),
    telefono: celular !== undefined && celular < (apoderado ?? Infinity) ? celular : undefined,
    apoderadoNombre: apoderado,
    apoderadoTelefono:
      apoderado === undefined ? undefined : buscar(/celular|telefono/, apoderado),
  };
}

export type FilaLeida = {
  /** Número de fila en Excel, para que la persona la ubique. */
  fila: number;
  nombre: string;
  dni?: string;
  telefono?: string;
  cargo?: string;
  correo?: string;
  grado?: number;
  seccion?: string;
  apoderadoNombre?: string;
  apoderadoTelefono?: string;
  problema?: string;
};

export function leerFilas(
  filas: Celda[][],
  bloque: Pick<Bloque, "desde" | "hasta">,
  columnas: Columnas,
): FilaLeida[] {
  const leidas: FilaLeida[] = [];
  const vistos = new Map<string, number>();
  const { nombre: columnaNombre, ...otras } = columnas;
  if (columnaNombre === undefined) return [];

  for (let i = bloque.desde; i < Math.min(bloque.hasta, filas.length); i++) {
    const valor = (campo: Campo) => {
      const c = columnas[campo];
      return c === undefined ? undefined : textoDe(filas[i][c]);
    };
    const nombre = valor("nombre");
    // Un nombre sin ningún otro dato es un título intermedio: "1ra. ETAPA MATRICULA…".
    if (!nombre || !Object.values(otras).some((c) => c !== undefined && !vacia(filas[i][c])))
      continue;

    const f: FilaLeida = {
      fila: i + 1,
      nombre,
      telefono: valor("telefono"),
      cargo: valor("cargo"),
      correo: valor("correo")?.toLowerCase().replace(/\s/g, ""),
      apoderadoNombre: valor("apoderadoNombre"),
      apoderadoTelefono: valor("apoderadoTelefono"),
      ...leerAula(valor("gradoSeccion")),
    };

    const dni = valor("dni")?.replace(/[\s.-]/g, "");
    if (dni) {
      // Excel quita los ceros de la izquierda cuando guarda el DNI como número.
      if (/^\d{5,8}$/.test(dni)) f.dni = dni.padStart(8, "0");
      else f.problema = `DNI no válido: ${dni}`;
    }
    if (f.correo && !/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/.test(f.correo))
      f.problema = `Correo no válido: ${f.correo}`;
    for (const [que, dato] of [["DNI", f.dni], ["Correo", f.correo]]) {
      if (!dato) continue;
      const otra = vistos.get(dato);
      if (otra) f.problema = `${que} repetido: también está en la fila ${otra}`;
      else vistos.set(dato, f.fila);
    }
    leidas.push(f);
  }
  return leidas;
}

/** Entiende 1° "A", 1A, 1ro A, "3 - b"... */
export function leerAula(texto?: string): { grado?: number; seccion?: string } {
  const m = normalizar(texto).match(/^([1-5])\s*(?:°|º|o|ro|do|to|er)?\W*([a-z])\W*$/);
  return m ? { grado: Number(m[1]), seccion: m[2].toUpperCase() } : {};
}

/** Función que suele corresponder a un cargo (ERS, C-02). Vacío: sin acceso. */
export function funcionDeCargo(cargo: string) {
  const c = normalizar(cargo);
  if (/^sub ?dir/.test(c)) return "directivo";
  if (/^director/.test(c)) return "director";
  if (/\btoe\b/.test(c)) return "toe";
  if (/^auxiliar de educacion/.test(c)) return "auxiliar";
  if (/^(docente|profesor|aip\b|coordinado|jefe de laboratorio)/.test(c)) return "docente";
  return undefined;
}
