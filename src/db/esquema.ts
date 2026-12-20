import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  customType,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  time,
  timestamp,
  uniqueIndex,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";

export const tipoPersona = pgEnum("tipo_persona", ["estudiante", "trabajador", "externo"]);
export const funcion = pgEnum("funcion", ["docente", "auxiliar", "directivo", "toe", "director"]);

export const gravedad = pgEnum("gravedad", ["leve", "grave", "muy_grave"]);
export const estadoIncidencia = pgEnum("estado_incidencia", [
  "registrada",
  "en_atencion",
  "cerrada",
  "anulada",
]);
export const papel = pgEnum("papel", [
  "afectado",
  "presunto_responsable",
  "testigo",
  "otro",
  "por_confirmar",
]);
export const instancia = pgEnum("instancia", ["toe", "comite"]);
export const estadoAtencion = pgEnum("estado_atencion", ["abierta", "cerrada"]);
export const claseAnotacion = pgEnum("clase_anotacion", [
  "antecedente",
  "seguimiento",
  "reconocimiento",
  "apoyo_acreditado",
]);
export const estadoActuacion = pgEnum("estado_actuacion", [
  "pendiente",
  "realizada",
  "no_realizada",
]);
/** Qué cuenta la alerta de reiteración de un tipo (entrega 2). */
export const cuentaAlerta = pgEnum("cuenta_alerta", ["incidencias", "tardanzas", "faltas"]);
/** Falta del estudiante (disciplina) o situación que lo protege (el afectado no infringe nada). */
export const ambitoTipo = pgEnum("ambito_tipo", ["disciplina", "proteccion"]);
/** Periodo en que se cuentan las repeticiones de un tipo: N días, el bimestre o el año escolar. */
export const ventanaAlerta = pgEnum("ventana_alerta", ["dias", "bimestre", "anio"]);

export const estadoAsistencia = pgEnum("estado_asistencia", ["presente", "ausente", "tardanza"]);

const momento = () => timestamp({ withTimezone: true });
const idNumerico = () => integer().primaryKey().generatedAlwaysAsIdentity();
const creadoEn = () => momento().notNull().defaultNow();
const creadoPor = () => text().references((): AnyPgColumn => usuario.id);
const binario = customType<{ data: Buffer; driverData: Uint8Array }>({
  dataType: () => "bytea",
  fromDriver: (bytes) => Buffer.from(bytes),
});

export const persona = pgTable("persona", {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  tipo: tipoPersona().notNull(),
  /** Apellidos y nombres juntos, tal como vienen en los Excel del colegio. */
  nombre: text().notNull(),
  dni: text().unique(),
  telefono: text(),
  cargo: text(),
  apoderadoNombre: text(),
  apoderadoTelefono: text(),
  activo: boolean().notNull().default(true),
  /** Cuándo se borraron sus datos. Vacío: sigue siendo identificable. */
  anonimizadaEn: momento(),
  creadoEn: momento().notNull().defaultNow(),
  creadoPor: text().references((): AnyPgColumn => usuario.id),
});

/** Better Auth la usa como tabla de usuarios: exige nombre, correo, correoVerificado e imagen. */
export const usuario = pgTable("usuario", {
  id: text()
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  personaId: integer()
    .notNull()
    .unique()
    .references(() => persona.id),
  nombre: text().notNull(),
  correo: text().notNull().unique(),
  correoVerificado: boolean().notNull().default(false),
  imagen: text(),
  funcion: funcion().notNull(),
  esAdmin: boolean().notNull().default(false),
  esComite: boolean().notNull().default(false),
  activo: boolean().notNull().default(true),
  creadoEn: momento().notNull().defaultNow(),
  actualizadoEn: momento().notNull().defaultNow(),
});

export const bitacora = pgTable(
  "bitacora",
  {
    id: bigint({ mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    fecha: momento().notNull().defaultNow(),
    usuarioId: text().references(() => usuario.id),
    accion: text().notNull(),
    tabla: text(),
    registroId: text(),
    /** Valores anteriores de un cambio u otros datos de la acción. */
    detalle: jsonb(),
  },
  (t) => [index().on(t.fecha), index().on(t.tabla, t.registroId)],
);

export const matricula = pgTable(
  "matricula",
  {
    id: idNumerico(),
    personaId: integer()
      .notNull()
      .references(() => persona.id),
    anio: integer().notNull(),
    grado: integer().notNull(),
    seccion: text().notNull(),
    activa: boolean().notNull().default(true),
    creadoEn: creadoEn(),
  },
  (t) => [
    uniqueIndex("matricula_activa").on(t.personaId, t.anio).where(sql`${t.activa}`),
    index().on(t.anio, t.grado, t.seccion),
    check("grado_valido", sql`${t.grado} between 1 and 5`),
  ],
);

export const anotacion = pgTable(
  "anotacion",
  {
    id: idNumerico(),
    personaId: integer()
      .notNull()
      .references(() => persona.id),
    clase: claseAnotacion().notNull(),
    texto: text().notNull(),
    fecha: date().notNull(),
    fuente: text(),
    anulada: boolean().notNull().default(false),
    creadoEn: creadoEn(),
    creadoPor: creadoPor().notNull(),
  },
  (t) => [index().on(t.personaId)],
);

export const tipoIncidencia = pgTable("tipo_incidencia", {
  id: idNumerico(),
  nombre: text().notNull().unique(),
  gravedad: gravedad().notNull(),
  urgente: boolean().notNull().default(false),
  ambito: ambitoTipo().notNull().default("disciplina"),
  /** Numeral del DS 021-2026-MINEDU que lo tipifica, por ejemplo "7.3.1.c". */
  codigoNorma: text(),
  cuenta: cuentaAlerta().notNull().default("incidencias"),
  /** Alerta: tantas veces en el periodo de `ventana`. Vacío: no genera alerta. */
  veces: integer(),
  /** Solo con ventana en días. */
  dias: integer(),
  ventana: ventanaAlerta().notNull().default("dias"),
  activo: boolean().notNull().default(true),
});

/** Los cuatro bimestres de cada año escolar. Sin filas, el año usa las fechas habituales. */
export const bimestre = pgTable(
  "bimestre",
  {
    id: idNumerico(),
    anio: integer().notNull(),
    numero: integer().notNull(),
    inicio: date().notNull(),
    fin: date().notNull(),
  },
  (t) => [
    uniqueIndex("bimestre_por_anio").on(t.anio, t.numero),
    check("bimestre_valido", sql`${t.numero} between 1 and 4 and ${t.inicio} <= ${t.fin}`),
  ],
);

export const incidencia = pgTable(
  "incidencia",
  {
    id: idNumerico(),
    gravedad: gravedad().notNull(),
    urgente: boolean().notNull().default(false),
    /** Quien registra no está seguro de la gravedad: el comité la dirime (DS 021-2026, 7.2.a). */
    dudaGravedad: boolean().notNull().default(false),
    relato: text().notNull(),
    fecha: date(),
    hora: time(),
    /** Cuando no se sabe la fecha exacta: "a inicios de mayo". */
    fechaAproximada: text(),
    lugar: text(),
    estado: estadoIncidencia().notNull().default("registrada"),
    /** Aviso por correo. Vacío: no correspondía avisar. */
    correoEnviado: boolean(),
    creadoEn: creadoEn(),
    creadoPor: creadoPor().notNull(),
  },
  (t) => [index().on(t.estado), index().on(t.creadoPor)],
);

/** Una incidencia puede reunir varios tipos: un mismo hecho suele incurrir en más de una falta. */
export const incidenciaTipo = pgTable(
  "incidencia_tipo",
  {
    incidenciaId: integer()
      .notNull()
      .references(() => incidencia.id),
    tipoId: integer()
      .notNull()
      .references(() => tipoIncidencia.id),
  },
  (t) => [primaryKey({ columns: [t.incidenciaId, t.tipoId] }), index().on(t.tipoId)],
);

export const participante = pgTable(
  "participante",
  {
    id: idNumerico(),
    incidenciaId: integer()
      .notNull()
      .references(() => incidencia.id),
    personaId: integer().references(() => persona.id),
    papel: papel().notNull(),
    /** Quién es, si no está registrado, o cualquier precisión: "madre", "vecino sin identificar". */
    detalle: text(),
    /** Grado y sección en el momento de los hechos. */
    grado: integer(),
    seccion: text(),
  },
  (t) => [
    index().on(t.incidenciaId),
    index().on(t.personaId),
    check("participante_identificado", sql`num_nonnulls(${t.personaId}, ${t.detalle}) > 0`),
  ],
);

export const atencion = pgTable("atencion", {
  id: idNumerico(),
  aCargo: instancia().notNull(),
  gravedad: gravedad().notNull(),
  estado: estadoAtencion().notNull().default("abierta"),
  motivoCierre: text(),
  resultado: text(),
  cerradaEn: momento(),
  creadoEn: creadoEn(),
  creadoPor: creadoPor().notNull(),
});

export const atencionIncidencia = pgTable(
  "atencion_incidencia",
  {
    atencionId: integer()
      .notNull()
      .references(() => atencion.id),
    incidenciaId: integer()
      .notNull()
      .references(() => incidencia.id),
    esReferencia: boolean().notNull().default(false),
  },
  (t) => [
    primaryKey({ columns: [t.atencionId, t.incidenciaId] }),
    uniqueIndex("incidencia_en_una_atencion")
      .on(t.incidenciaId)
      .where(sql`not ${t.esReferencia}`),
  ],
);

/** Todo lo que se hace en un caso: conversaciones, reuniones, compromisos y derivaciones. */
export const actuacion = pgTable(
  "actuacion",
  {
    id: idNumerico(),
    incidenciaId: integer().references(() => incidencia.id),
    atencionId: integer().references(() => atencion.id),
    tipo: text().notNull(),
    /** Estudiante a quien se dirige o que declara (descargo, medidas, comunicación a la familia). */
    personaId: integer().references(() => persona.id),
    /** Se informó a la familia: respalda la reincidencia (DS 021-2026, 5.13 y 7.3.1.b). */
    comunicadoFamilia: boolean().notNull().default(false),
    /** Campos propios de cada tipo de actuación (subtipo de medida, criterios, plazos...). */
    datos: jsonb(),
    estado: estadoActuacion().notNull(),
    fecha: date().notNull(),
    hora: time(),
    medio: text(),
    responsable: text(),
    asistentes: text(),
    descripcion: text().notNull(),
    resultado: text(),
    /** Solo en derivaciones. */
    entidad: text(),
    documento: text(),
    creadoEn: creadoEn(),
    creadoPor: creadoPor().notNull(),
  },
  (t) => [
    index().on(t.incidenciaId),
    index().on(t.atencionId),
    index().on(t.personaId),
    check("actuacion_de_un_caso", sql`num_nonnulls(${t.incidenciaId}, ${t.atencionId}) = 1`),
  ],
);

export const adjunto = pgTable(
  "adjunto",
  {
    id: idNumerico(),
    incidenciaId: integer().references(() => incidencia.id),
    atencionId: integer().references(() => atencion.id),
    nombre: text().notNull(),
    formato: text().notNull(),
    tamano: integer().notNull(),
    contenido: binario().notNull(),
    creadoEn: creadoEn(),
    creadoPor: creadoPor().notNull(),
  },
  (t) => [
    index().on(t.incidenciaId),
    index().on(t.atencionId),
    check("adjunto_de_un_caso", sql`num_nonnulls(${t.incidenciaId}, ${t.atencionId}) = 1`),
  ],
);

/** Un registro por estudiante y día. Sin registros, ese día no se pasó lista. */
export const asistencia = pgTable(
  "asistencia",
  {
    id: idNumerico(),
    matriculaId: integer()
      .notNull()
      .references(() => matricula.id),
    fecha: date().notNull(),
    estado: estadoAsistencia().notNull(),
    justificada: boolean().notNull().default(false),
    horaLlegada: time(),
    motivo: text(),
    creadoEn: creadoEn(),
    creadoPor: creadoPor().notNull(),
  },
  (t) => [
    uniqueIndex("asistencia_por_dia").on(t.matriculaId, t.fecha),
    index().on(t.fecha),
    check("solo_se_justifica_una_falta", sql`not ${t.justificada} or ${t.estado} <> 'presente'`),
  ],
);

// Tablas propias de Better Auth. Los campos van en inglés porque así los busca la librería.

export const sesion = pgTable("sesion", {
  id: text().primaryKey(),
  userId: text()
    .notNull()
    .references(() => usuario.id, { onDelete: "cascade" }),
  token: text().notNull().unique(),
  expiresAt: momento().notNull(),
  ipAddress: text(),
  userAgent: text(),
  createdAt: momento().notNull().defaultNow(),
  updatedAt: momento().notNull().defaultNow(),
});

export const cuenta = pgTable("cuenta", {
  id: text().primaryKey(),
  userId: text()
    .notNull()
    .references(() => usuario.id, { onDelete: "cascade" }),
  providerId: text().notNull(),
  accountId: text().notNull(),
  accessToken: text(),
  refreshToken: text(),
  idToken: text(),
  accessTokenExpiresAt: momento(),
  refreshTokenExpiresAt: momento(),
  scope: text(),
  password: text(),
  createdAt: momento().notNull().defaultNow(),
  updatedAt: momento().notNull().defaultNow(),
});

export const verificacion = pgTable("verificacion", {
  id: text().primaryKey(),
  identifier: text().notNull(),
  value: text().notNull(),
  expiresAt: momento().notNull(),
  createdAt: momento().notNull().defaultNow(),
  updatedAt: momento().notNull().defaultNow(),
});
