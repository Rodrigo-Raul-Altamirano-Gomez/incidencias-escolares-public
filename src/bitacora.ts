import { db, type Conexion } from "@/db";
import { bitacora } from "@/db/esquema";

export type Accion =
  | "ingreso"
  | "ingreso_rechazado"
  | "salida"
  | "acceso_denegado"
  | "ver"
  | "crear"
  | "modificar"
  | "importar"
  | "imprimir"
  | "avisar"
  | "anonimizar"
  | "revisar"
  | "revisar_accesos";

type Evento = {
  accion: Accion;
  usuarioId?: string;
  tabla?: string;
  registroId?: string | number;
  detalle?: Record<string, unknown>;
};

/** Único lugar que escribe en la bitácora. En un cambio, pasar la misma transacción que lo guarda. */
export async function registrar(
  { registroId, ...evento }: Evento,
  conexion: Conexion = db,
) {
  await conexion
    .insert(bitacora)
    .values({ ...evento, registroId: registroId?.toString() });
}
