"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { registrar } from "@/bitacora";
import { ErrorDeUsuario } from "@/errores";
import { archivos, ejecutar, leer } from "@/formularios";
import {
  actualizarActuacion,
  cambioActuacion,
  crearActuacion,
  datosActuacion,
  type Destino,
} from "@/modulos/actuaciones";
import { adjuntar } from "@/modulos/adjuntos";
import { anonimizar, guardarRevision } from "@/modulos/anonimizacion";
import {
  pasarLista,
  registrarTardanza,
  tardanzasEnBimestre,
  type Seccion,
} from "@/modulos/asistencia";
import {
  abrirAtencion,
  agregarIncidencia,
  cambiarACargo,
  cerrarAtencion,
  quitarIncidencia,
  reabrirAtencion,
  reenviarAvisoAlComite,
  verAtencion,
} from "@/modulos/atenciones";
import { datosBimestres, guardarBimestres } from "@/modulos/calendario";
import {
  corregirIncidencia,
  crearIncidencia,
  datosIncidencia,
  reenviarAviso,
  terminarIncidencia,
  verIncidencia,
} from "@/modulos/incidencias";
import {
  anotar,
  anularAnotacion,
  buscarPersonas,
  datosAnotacion,
  datosPersona,
  guardarPersona,
  type FiltroBusqueda,
} from "@/modulos/personas";
import { datosTipo, datosUsuario, guardarTipo, guardarUsuario } from "@/modulos/usuarios";
import { puede, type Usuario } from "@/permisos";
import { exigir, usuarioActual } from "@/sesion";
import { MOTIVOS_ANONIMIZAR, MOTIVOS_TARDANZA } from "@/textos";
import { casilla, fecha, opcional, texto } from "@/validacion";

// Puerta de entrada de los formularios. La lógica y los permisos están en src/modulos.

const conMotivo = z.object({ motivo: texto("Falta el motivo", 500) });
const gravedad = z.enum(["leve", "grave", "muy_grave"], { error: "Falta la gravedad" });

// ---------- Incidencias ----------

const filtroBusqueda = z.union([
  z.boolean(),
  z.object({
    soloMatriculados: z.boolean().optional(),
    tipo: z.enum(["estudiante", "trabajador"]).optional(),
    grado: z.number().int().min(1).max(5).optional(),
    seccion: z.string().trim().max(2).optional(),
  }),
]);

export async function buscarPersona(busqueda: string, filtro: boolean | FiltroBusqueda = false) {
  await usuarioActual();
  return buscarPersonas(z.string().max(100).parse(busqueda), filtroBusqueda.parse(filtro));
}

export async function registrarIncidencia(datos: FormData) {
  return ejecutar(async (u) => {
    const id = await crearIncidencia(u, leer(datosIncidencia, datos));
    // La incidencia ya está guardada: si un archivo falla, se puede adjuntar después.
    let aviso = "";
    try {
      await adjuntar(u, { incidenciaId: id }, archivos(datos));
    } catch (e) {
      if (!(e instanceof ErrorDeUsuario)) throw e;
      aviso = `&error=${encodeURIComponent(e.message)}`;
    }
    redirect(`/incidencias/${id}?nueva=1${aviso}`);
  });
}

export async function guardarCorreccion(incidenciaId: number, datos: FormData) {
  return ejecutar(async (u) => {
    const { motivo } = leer(conMotivo, datos);
    await corregirIncidencia(u, incidenciaId, leer(datosIncidencia, datos), motivo);
    redirect(`/incidencias/${incidenciaId}`);
  });
}

export async function terminar(
  incidenciaId: number,
  estado: "cerrada" | "anulada",
  datos: FormData,
) {
  return ejecutar((u) =>
    terminarIncidencia(u, incidenciaId, estado, leer(conMotivo, datos).motivo),
  );
}

export async function reenviar(incidenciaId: number) {
  return ejecutar(async (u) => {
    await reenviarAviso(u, incidenciaId);
    return "Aviso enviado";
  });
}

// ---------- Actuaciones y adjuntos ----------

export async function guardarActuacion(destino: Destino, datos: FormData) {
  return ejecutar((u) => crearActuacion(u, destino, leer(datosActuacion, datos)));
}

export async function cambiarActuacion(actuacionId: number, datos: FormData) {
  return ejecutar((u) => actualizarActuacion(u, actuacionId, leer(cambioActuacion, datos)));
}

export async function guardarAdjuntos(destino: Destino, datos: FormData) {
  return ejecutar(async (u) => {
    const elegidos = archivos(datos);
    if (elegidos.length === 0) throw new ErrorDeUsuario("Elige un archivo");
    await adjuntar(u, destino, elegidos);
  });
}

// ---------- Atenciones ----------

export async function crearAtencion(datos: FormData) {
  return ejecutar(async (u) => {
    const ids = z.array(z.coerce.number().int()).parse(datos.getAll("incidencias"));
    const { gravedad: g } = leer(z.object({ gravedad }), datos);
    const id = await abrirAtencion(u, ids, g);
    redirect(`/atenciones/${id}`);
  });
}

export async function sumarIncidencia(atencionId: number, datos: FormData) {
  return ejecutar((u) => {
    const { numero, referencia } = leer(
      z.object({
        numero: z
          .string({ error: "Falta el número de la incidencia" })
          .transform((t) => Number(t.replace(/\D/g, "")))
          .pipe(z.number().int().positive("Escribe el número, por ejemplo INC-12")),
        referencia: casilla,
      }),
      datos,
    );
    return agregarIncidencia(u, atencionId, numero, referencia);
  });
}

export async function retirarIncidencia(atencionId: number, incidenciaId: number) {
  return ejecutar((u) => quitarIncidencia(u, atencionId, incidenciaId));
}

export async function reenviarAlComite(atencionId: number) {
  return ejecutar(async (u) => {
    await reenviarAvisoAlComite(u, atencionId);
    return "Aviso enviado";
  });
}

export async function pasarACargo(atencionId: number, datos: FormData) {
  return ejecutar((u) => {
    const d = leer(conMotivo.extend({ gravedad }), datos);
    return cambiarACargo(u, atencionId, d.gravedad, d.motivo);
  });
}

export async function cerrar(atencionId: number, datos: FormData) {
  return ejecutar((u) =>
    cerrarAtencion(
      u,
      atencionId,
      leer(
        conMotivo.extend({ resultado: texto("Falta el resultado"), descartarPendientes: casilla }),
        datos,
      ),
    ),
  );
}

export async function reabrir(atencionId: number, datos: FormData) {
  return ejecutar((u) => reabrirAtencion(u, atencionId, leer(conMotivo, datos).motivo));
}

// ---------- Personas ----------

export async function guardarDatosPersona(personaId: number | undefined, datos: FormData) {
  await exigir("administrar");
  return ejecutar(async (u) => {
    const id = await guardarPersona(u, personaId, leer(datosPersona, datos));
    redirect(`/personas/${id}`);
  });
}

export async function guardarAnotacion(personaId: number, datos: FormData) {
  return ejecutar((u) => anotar(u, personaId, leer(datosAnotacion, datos)));
}

export async function quitarAnotacion(anotacionId: number) {
  return ejecutar((u) => anularAnotacion(u, anotacionId));
}

// ---------- Asistencia ----------

const marcas = z
  .string()
  .transform((t) => JSON.parse(t) as unknown)
  .pipe(
    z
      .array(
        z.object({
          matriculaId: z.number().int().positive(),
          estado: z.enum(["presente", "ausente", "tardanza"]),
          justificada: z.boolean(),
          motivo: z.string().max(200).optional(),
          antes: z.enum(["presente", "ausente", "tardanza"]).optional(),
        }),
      )
      .max(200),
  );

export async function guardarLista(seccion: Seccion, dia: string, datos: FormData) {
  return ejecutar(async (u) => {
    await pasarLista(u, seccion, fecha.parse(dia), leer(z.object({ marcas }), datos).marcas);
    redirect(`/asistencia?fecha=${dia}`);
  });
}

export async function consultarTardanzasPuerta(personaId: number) {
  await exigir("pasar_asistencia");
  return tardanzasEnBimestre(z.number().int().positive().parse(personaId));
}

export async function anotarTardanza(personaId: number, datos: FormData) {
  return ejecutar((u) => {
    const { horaLlegada, motivo, otro } = leer(
      z.object({
        horaLlegada: z.string({ error: "Falta la hora" }).regex(/^\d{2}:\d{2}$/, "Hora no válida"),
        motivo: z.enum(MOTIVOS_TARDANZA, { error: "Falta el motivo" }),
        otro: opcional,
      }),
      datos,
    );
    if (motivo === "Otros" && !otro) throw new ErrorDeUsuario("Escribe cuál fue el motivo");
    return registrarTardanza(u, personaId, { horaLlegada, motivo: otro ?? motivo });
  });
}

// ---------- Administración ----------

export async function guardarAcceso(personaId: number, datos: FormData) {
  await exigir("administrar");
  return ejecutar((u) => guardarUsuario(u, personaId, leer(datosUsuario, datos)));
}

export async function guardarTipoIncidencia(tipoId: number | undefined, datos: FormData) {
  await exigir("administrar");
  return ejecutar((u) => guardarTipo(u, tipoId, leer(datosTipo, datos)));
}

export async function guardarCalendarioBimestres(datos: FormData) {
  await exigir("administrar");
  return ejecutar(async (u) => {
    await guardarBimestres(u, leer(datosBimestres, datos));
    return "Calendario de bimestres guardado";
  });
}

export async function marcarAccesosRevisados() {
  await exigir("administrar");
  return ejecutar(async (u) => {
    await registrar({ accion: "revisar_accesos", usuarioId: u.id });
    return "Revisión registrada";
  });
}

// ---------- Anonimización ----------

/** Una por una: si una no se puede, las demás siguen. */
export async function anonimizarPersonas(datos: FormData) {
  await exigir("administrar");
  return ejecutar(async (u) => {
    const ids = z.array(z.coerce.number().int().positive()).parse(datos.getAll("personas"));
    const { motivo } = leer(z.object({ motivo: z.enum(MOTIVOS_ANONIMIZAR) }), datos);
    if (ids.length === 0) throw new ErrorDeUsuario("Marca al menos a una persona");
    const problemas: string[] = [];
    for (const id of ids)
      try {
        await anonimizar(u, id, motivo);
      } catch (e) {
        if (!(e instanceof ErrorDeUsuario)) throw e;
        problemas.push(e.message);
      }
    const hechas = ids.length - problemas.length;
    if (hechas === 0) throw new ErrorDeUsuario(problemas.join(". "));
    const resultado = [`Anonimizadas: ${hechas}`, ...problemas].join(". ");
    // La lista se vacía al terminar: el resultado se muestra en la página.
    if (datos.get("lista"))
      redirect(`/administracion/conservacion?${new URLSearchParams({ resultado })}`);
    return resultado;
  });
}

export async function terminarRevision(destino: Destino, datos: FormData) {
  return ejecutar(async (u) => {
    const borrar = z.array(z.coerce.number().int()).parse(datos.getAll("borrar"));
    const textos = [...datos.entries()].filter(
      (c): c is [string, string] => typeof c[1] === "string",
    );
    await guardarRevision(u, destino, Object.fromEntries(textos), borrar);
    redirect("/?vista=pendientes");
  });
}

/** El navegador imprime solo; esto deja constancia antes de hacerlo. */
export async function anotarImpresion(
  tabla: "incidencia" | "atencion" | "persona" | "asistencia" | "estadisticas",
  id?: number,
  modo?: string,
) {
  const u: Usuario = await usuarioActual();
  const autorizado =
    tabla === "incidencia"
      ? id !== undefined && Boolean((await verIncidencia(u, id))?.imprime)
      : tabla === "atencion"
        ? id !== undefined && Boolean((await verAtencion(u, id))?.gestiona)
        : tabla === "persona"
          ? puede(u, "escribir_anotaciones")
          : tabla === "asistencia"
            ? puede(u, "ver_asistencia")
            : puede(u, "ver_estadisticas");
  if (!autorizado) return;
  const modoLimpio = modo ? z.string().max(40).parse(modo) : "";
  await registrar({
    accion: "imprimir",
    usuarioId: u.id,
    tabla,
    registroId: id,
    detalle: modoLimpio ? { modo: modoLimpio } : undefined,
  });
}
