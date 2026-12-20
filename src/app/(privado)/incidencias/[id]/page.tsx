import type { Metadata } from "next";
import Link from "next/link";
import { reenviar, terminar } from "@/app/(privado)/acciones";
import { registrar } from "@/bitacora";
import {
  NuevaActuacion,
  NuevoAdjunto,
  type GrupoSugerencias,
} from "@/componentes/actuaciones";
import { Campo, Gravedad, InsigniaEstado } from "@/componentes/campos";
import {
  BloqueFirmas,
  EncabezadoImpresion,
  Historia,
  ListaActuaciones,
  ListaAdjuntos,
  ListaParticipantes,
  PlazosCaso,
} from "@/componentes/caso";
import { Formulario } from "@/componentes/formulario";
import { BarraImpresion } from "@/componentes/imprimir";
import { actuacionesDe, tiposActuacionPara } from "@/modulos/actuaciones";
import { adjuntosDe } from "@/modulos/adjuntos";
import { sugerirMedidas, sugerirMedidasParaEstudiante } from "@/modulos/conducta";
import {
  estudiantesDelCaso,
  firmasDeCaso,
  leerModoImpresion,
  prepararParticipantesImpresion,
  tituloCopiaImpresion,
} from "@/modulos/impresion";
import { verIncidencia } from "@/modulos/incidencias";
import { abreAtencion, puede } from "@/permisos";
import { idDeRuta, negar, usuarioActual } from "@/sesion";
import { codigoAtencion, codigoIncidencia, fechaCorta, fechaHora, hoy } from "@/textos";

export async function generateMetadata({
  params,
}: PageProps<"/incidencias/[id]">): Promise<Metadata> {
  const { id } = await params;
  return { title: /^\d+$/.test(id) ? codigoIncidencia(Number(id)) : "Incidencia" };
}

export default async function Incidencia({
  params,
  searchParams,
}: PageProps<"/incidencias/[id]">) {
  const u = await usuarioActual();
  const id = idDeRuta((await params).id);
  const i = await verIncidencia(u, id);
  if (!i) return negar(u, { tabla: "incidencia", registroId: id });
  await registrar({ accion: "ver", usuarioId: u.id, tabla: "incidencia", registroId: id });

  const { nueva, error, ocultar: o } = await searchParams;
  const destino = { incidenciaId: id };
  const soloDe = i.veTodo ? undefined : u.id;
  const [actuaciones, adjuntos] = await Promise.all([
    actuacionesDe(destino, soloDe),
    adjuntosDe(destino, soloDe),
  ]);

  const modo = leerModoImpresion(o, i.imprime, i.participantes);
  const estudiantes = estudiantesDelCaso(i.participantes);
  const { lista: participantesVista, aliasPorPersona } = prepararParticipantesImpresion(
    i.participantes,
    modo,
  );
  const firmas = firmasDeCaso({
    autor: i.autor,
    participantes: i.participantes,
    modo,
    instancia: i.caso.aCargo,
  });

  const agrega =
    i.estado !== "anulada" && (i.gestiona || (i.creadoPor === u.id && !i.caso.implicado));
  const abre = !i.atencionId && i.estado !== "anulada" && abreAtencion(u, i.caso);
  const tieneSeparacion = actuaciones.some(
    (a) =>
      a.tipo === "medida_sancionadora" &&
      a.estado === "realizada" &&
      (a.datos as { subtipo?: string } | null)?.subtipo === "separacion_definitiva",
  );
  const tiposPermitidos = agrega
    ? tiposActuacionPara(
        u,
        { ...i.caso, creadoPor: i.creadoPor, estado: i.estado },
        { enAtencion: Boolean(i.atencionId), tieneSeparacion },
      )
    : [];

  const estudiantesConDescargo = estudiantes.map((e) => ({
    ...e,
    tieneDescargo: actuaciones.some(
      (a) =>
        a.tipo === "descargo" &&
        a.estado === "realizada" &&
        (a.personaId === e.personaId || (a.personaId === null && estudiantes.length === 1)),
    ),
  }));

  let sugerencias: GrupoSugerencias[] = [];
  if (agrega && i.estado === "registrada") {
    if (i.ambito === "proteccion") {
      sugerencias = [{ ...sugerirMedidas({ gravedad: i.gravedad, ambito: "proteccion" }) }];
    } else if (i.veTodo) {
      const responsables = i.participantes.filter(
        (p) => p.personaId && p.tipo === "estudiante" && p.papel === "presunto_responsable",
      );
      sugerencias =
        responsables.length > 0
          ? await Promise.all(
              responsables.map(async (r) => ({
                personaId: r.personaId!,
                estudianteNombre: responsables.length > 1 ? (r.nombre ?? undefined) : undefined,
                ...(await sugerirMedidasParaEstudiante(u, {
                  personaId: r.personaId!,
                  gravedad: i.gravedad,
                  ambito: "disciplina",
                  fechaRef: i.fecha ?? undefined,
                })),
              })),
            )
          : [{ ...sugerirMedidas({ gravedad: i.gravedad, ambito: "disciplina" }) }];
    } else {
      sugerencias = [{ ...sugerirMedidas({ gravedad: i.gravedad, ambito: "disciplina" }) }];
    }
  }

  return (
    <>
      <EncabezadoImpresion
        codigo={codigoIncidencia(id)}
        tituloCopia={tituloCopiaImpresion(modo, i.participantes)}
      />

      {nueva === "1" && (
        <p
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-950 print:hidden"
        >
          Incidencia registrada como <strong>{codigoIncidencia(id)}</strong>.
        </p>
      )}
      {typeof error === "string" && (
        <p
          role="alert"
          className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950 print:hidden"
        >
          El archivo no se adjuntó. {error}. Puedes subirlo desde la sección Archivos.
        </p>
      )}

      <header className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded bg-slate-200/80 px-2 py-0.5 font-mono text-xs font-semibold text-slate-800 print:hidden">
              {codigoIncidencia(id)}
            </span>
            <Gravedad
              valor={i.gravedad}
              urgente={i.urgente}
              dudaGravedad={i.dudaGravedad}
              ambito={i.ambito}
            />
            <InsigniaEstado estado={i.estado} />
            {i.atencionId && i.veTodo && (
              <Link href={`/atenciones/${i.atencionId}`} className="enlace text-sm">
                En {codigoAtencion(i.atencionId)}
              </Link>
            )}
          </div>
          <PlazosCaso
            creadoEn={i.creadoEn}
            sinAtender24h={i.estado === "registrada" && (i.gravedad !== "leve" || i.urgente)}
            dudaGravedad={i.dudaGravedad && i.estado !== "anulada"}
            actuaciones={actuaciones}
          />
        </div>

        <h1>{i.tipos.join(" · ")}</h1>

        <div className="flex flex-wrap items-center gap-2 print:hidden">
          {abre && (
            <Link href={`/atenciones/nueva?incidencia=${id}`} className="boton">
              Abrir atención
            </Link>
          )}
          {i.corrige && (
            <Link href={`/incidencias/${id}/editar`} className="boton-2">
              Corregir datos
            </Link>
          )}
          {i.imprime && (
            <BarraImpresion
              tabla="incidencia"
              id={id}
              ruta={`/incidencias/${id}`}
              modo={modo}
              estudiantes={estudiantes}
            />
          )}
        </div>
      </header>

      {i.correoEnviado === false && i.veTodo && (
        <div className="tarjeta space-y-2 border-amber-400 bg-amber-50/40 print:hidden">
          <p className="text-sm">
            El aviso automático por correo no pudo enviarse. Comunica el caso directamente o
            intenta reenviarlo.
          </p>
          <Formulario accion={reenviar.bind(null, id)} boton="Reenviar aviso" secundario />
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12 print:block print:space-y-5">
        {/* Columna principal: hechos, actuaciones e historial */}
        <div className="space-y-6 lg:col-span-8 print:space-y-5">
          <section className="tarjeta space-y-3">
            <h2>Hechos registrados</h2>
            <p className="whitespace-pre-line wrap-anywhere text-slate-800">{i.relato}</p>
            <p className="apagado border-t border-slate-100 pt-2 text-xs">
              {[
                i.fecha && `Ocurrió el ${fechaCorta(i.fecha)} ${i.hora?.slice(0, 5) ?? ""}`.trim(),
                i.fechaAproximada,
                i.lugar && `Lugar: ${i.lugar}`,
              ]
                .filter(Boolean)
                .join(" · ") || "Fecha y lugar sin precisar"}
              <br />
              {modo === "todos" ? "Registrada" : `Registró ${i.autor}`} el{" "}
              {fechaHora(i.creadoEn)}
            </p>
          </section>

          <section className="space-y-3">
            <h2>Línea de actuaciones ({actuaciones.length})</h2>
            <ListaActuaciones
              actuaciones={actuaciones}
              modo={modo}
              aliasPorPersona={aliasPorPersona}
              editable={(a) => agrega && (i.gestiona || a.creadoPor === u.id)}
            />
            {agrega && (
              <NuevaActuacion
                destino={destino}
                hoy={hoy()}
                tiposPermitidos={tiposPermitidos}
                estudiantes={estudiantesConDescargo}
                sugerencias={sugerencias}
                dudaGravedad={i.dudaGravedad}
              />
            )}
          </section>

          {i.veTodo && <Historia u={u} tabla="incidencia" id={id} />}
        </div>

        {/* Columna lateral: personas, adjuntos y cierre/anulación */}
        <aside className="space-y-6 lg:col-span-4 print:space-y-5">
          <section className="space-y-2">
            <h2>Personas involucradas</h2>
            <ListaParticipantes
              participantes={participantesVista}
              conPerfil={i.veTodo && puede(u, "ver_personas")}
            />
          </section>

          <section className={`space-y-2 ${adjuntos.length === 0 ? "print:hidden" : ""}`}>
            <h2>Archivos y evidencias</h2>
            <ListaAdjuntos adjuntos={adjuntos} />
            {agrega && <NuevoAdjunto destino={destino} />}
          </section>

          {i.corrige && !i.atencionId && (
            <section className="space-y-2 print:hidden">
              {i.estado === "registrada" && i.gravedad === "leve" && !i.dudaGravedad && (
                <details className="tarjeta">
                  <summary className="text-sm font-semibold text-marca">
                    Cerrar incidencia leve
                  </summary>
                  <Formulario
                    accion={terminar.bind(null, id, "cerrada")}
                    boton="Cerrar incidencia"
                    className="mt-3 space-y-3"
                  >
                    <Campo texto="¿Cómo quedó resuelta?">
                      <textarea name="motivo" required rows={2} className="campo text-sm" />
                    </Campo>
                  </Formulario>
                </details>
              )}
              <details className="tarjeta">
                <summary className="text-sm font-semibold text-slate-700">
                  Anular registro por error
                </summary>
                <Formulario
                  accion={terminar.bind(null, id, "anulada")}
                  boton="Anular incidencia"
                  secundario
                  confirmar="¿Anular esta incidencia? Dejará de contar y no se podrá recuperar."
                  className="mt-3 space-y-3"
                >
                  <Campo texto="Motivo de la anulación">
                    <textarea name="motivo" required rows={2} className="campo text-sm" />
                  </Campo>
                </Formulario>
              </details>
            </section>
          )}
        </aside>
      </div>

      {i.imprime && <BloqueFirmas firmas={firmas} />}
    </>
  );
}
