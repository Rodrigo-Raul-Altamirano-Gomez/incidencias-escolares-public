import Link from "next/link";
import {
  cerrar,
  pasarACargo,
  reabrir,
  reenviarAlComite,
  retirarIncidencia,
  sumarIncidencia,
} from "@/app/(privado)/acciones";
import { registrar } from "@/bitacora";
import {
  NuevaActuacion,
  NuevoAdjunto,
  type GrupoSugerencias,
} from "@/componentes/actuaciones";
import { Campo, Casilla, Gravedad, Insignia } from "@/componentes/campos";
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
import { verAtencion } from "@/modulos/atenciones";
import { sugerirMedidas, sugerirMedidasParaEstudiante } from "@/modulos/conducta";
import {
  estudiantesDelCaso,
  firmasDeCaso,
  leerModoImpresion,
  prepararParticipantesImpresion,
  tituloCopiaImpresion,
} from "@/modulos/impresion";
import { idDeRuta, negar, usuarioActual } from "@/sesion";
import { codigoAtencion, codigoIncidencia, fechaCorta, fechaHora, hoy, INSTANCIAS } from "@/textos";

export async function generateMetadata({ params }: PageProps<"/atenciones/[id]">) {
  const { id } = await params;
  return { title: /^\d+$/.test(id) ? codigoAtencion(Number(id)) : "Atención" };
}

export default async function Atencion({ params, searchParams }: PageProps<"/atenciones/[id]">) {
  const u = await usuarioActual();
  const id = idDeRuta((await params).id);
  const a = await verAtencion(u, id);
  if (!a) return negar(u, { tabla: "atencion", registroId: id });
  await registrar({ accion: "ver", usuarioId: u.id, tabla: "atencion", registroId: id });

  const destino = { atencionId: id };
  const [actuaciones, adjuntos] = await Promise.all([actuacionesDe(destino), adjuntosDe(destino)]);
  const editable = a.gestiona && a.estado === "abierta";
  const pendientes = actuaciones.filter((x) => x.estado === "pendiente").length;

  // Una persona puede estar en varias incidencias del caso con el mismo papel.
  const personas = a.participantes.filter(
    (p, i, todos) =>
      !p.personaId ||
      todos.findIndex((q) => q.personaId === p.personaId && q.papel === p.papel) === i,
  );

  const modo = leerModoImpresion((await searchParams).ocultar, a.gestiona, personas);
  const estudiantes = estudiantesDelCaso(personas);
  const { lista: participantesVista, aliasPorPersona } = prepararParticipantesImpresion(
    personas,
    modo,
  );
  const firmas = firmasDeCaso({
    autor: a.autor,
    participantes: personas,
    modo,
    instancia: a.aCargo,
  });

  const tieneSeparacion = actuaciones.some(
    (x) =>
      x.tipo === "medida_sancionadora" &&
      x.estado === "realizada" &&
      (x.datos as { subtipo?: string } | null)?.subtipo === "separacion_definitiva",
  );
  // Cuando está cerrada pero tiene una separación definitiva, Dirección (o Comité en suplencia RN-11) puede registrar la reconsideración (9.2).
  const permiteReconsiderar =
    a.gestiona && a.estado === "cerrada" && tieneSeparacion && a.dictaSancion;

  const tiposPermitidos = editable
    ? tiposActuacionPara(u, a.caso, { enAtencion: true, tieneSeparacion })
    : permiteReconsiderar
      ? (["reconsideracion"] as const)
      : [];

  const estudiantesConDescargo = estudiantes.map((e) => ({
    ...e,
    tieneDescargo: actuaciones.some(
      (x) =>
        x.tipo === "descargo" &&
        x.estado === "realizada" &&
        (x.personaId === e.personaId || (x.personaId === null && estudiantes.length === 1)),
    ),
  }));

  const incidenciasPropias = a.incidencias.filter((i) => !i.esReferencia);
  const esProteccion =
    incidenciasPropias.length > 0 && incidenciasPropias.every((i) => i.ambito === "proteccion");

  let sugerencias: GrupoSugerencias[] = [];
  if (editable) {
    if (esProteccion) {
      sugerencias = [{ ...sugerirMedidas({ gravedad: a.gravedad, ambito: "proteccion" }) }];
    } else {
      const responsables = personas.filter(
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
                  gravedad: a.gravedad,
                  ambito: "disciplina",
                })),
              })),
            )
          : [{ ...sugerirMedidas({ gravedad: a.gravedad, ambito: "disciplina" }) }];
    }
  }

  return (
    <>
      <EncabezadoImpresion
        codigo={codigoAtencion(id)}
        tituloCopia={tituloCopiaImpresion(modo, personas)}
      />

      <header className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded bg-marca-suave px-2 py-0.5 font-mono text-xs font-semibold text-marca print:hidden">
              {codigoAtencion(id)}
            </span>
            <Gravedad
              valor={a.gravedad}
              dudaGravedad={a.dudaGravedad}
              ambito={esProteccion ? "proteccion" : "disciplina"}
            />
            <Insignia tono={a.estado === "abierta" ? "marca" : "exito"}>
              {a.estado === "abierta" ? "Abierta" : "Cerrada"}
            </Insignia>
          </div>
          <PlazosCaso
            creadoEn={a.creadoEn}
            dudaGravedad={a.dudaGravedad && a.estado === "abierta"}
            actuaciones={actuaciones}
          />
        </div>

        <h1>Expediente de atención {codigoAtencion(id)}</h1>

        <p className="apagado text-xs">
          A cargo de <strong>{INSTANCIAS[a.aCargo]}</strong> · Se abrió el {fechaHora(a.creadoEn)}
          {modo !== "todos" && ` · ${a.autor}`}
        </p>

        {a.gestiona && (
          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <BarraImpresion
              tabla="atencion"
              id={id}
              ruta={`/atenciones/${id}`}
              modo={modo}
              estudiantes={estudiantes}
            />
          </div>
        )}
      </header>

      {a.avisoFallido && (
        <div className="tarjeta space-y-2 border-amber-400 bg-amber-50/40 print:hidden">
          <p className="text-sm">
            El Comité no recibió el aviso por correo. Comunícalo directamente o intenta reenviarlo.
          </p>
          <Formulario accion={reenviarAlComite.bind(null, id)} boton="Reenviar aviso" secundario />
        </div>
      )}
      {editable && a.aCargo === "toe" && a.gravedad === "muy_grave" && (
        <p className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950 print:hidden">
          Este caso tiene gravedad muy grave: corresponde derivarlo al Comité de Gestión del
          Bienestar.
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-12 print:block print:space-y-5">
        {/* Columna principal: cierre (si aplica), incidencias agrupadas, línea de actuaciones e historial */}
        <div className="space-y-6 lg:col-span-8 print:space-y-5">
          {a.estado === "cerrada" && (
            <section className="tarjeta space-y-1.5 border-emerald-300 bg-emerald-50/35">
              <h2>Resolución de cierre</h2>
              <p className="font-semibold text-slate-900">{a.motivoCierre}</p>
              <p className="whitespace-pre-line text-sm text-slate-800">{a.resultado}</p>
              <p className="apagado text-xs">{a.cerradaEn && `Cerrada el ${fechaHora(a.cerradaEn)}`}</p>
            </section>
          )}

          <section className="space-y-2.5">
            <h2>Incidencias vinculadas ({a.incidencias.length})</h2>
            <ul className="lista">
              {a.incidencias.map((i) => (
                <li key={i.id} className="space-y-1.5 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm">
                      <Link href={`/incidencias/${i.id}`} className="enlace font-mono text-xs">
                        {codigoIncidencia(i.id)}
                      </Link>{" "}
                      <strong className="font-semibold text-slate-900">
                        {i.tipos.join(" · ")}
                      </strong>{" "}
                      <span className="apagado text-xs">· {fechaCorta(i.fecha)}</span>
                      {i.esReferencia && (
                        <span className="ml-1.5">
                          <Insignia tono="neutro">Solo referencia</Insignia>
                        </span>
                      )}
                    </span>
                    <Gravedad valor={i.gravedad} ambito={i.ambito} />
                  </div>
                  <p className="whitespace-pre-line wrap-anywhere text-sm text-slate-700">
                    {i.relato}
                  </p>
                  {editable && a.incidencias.length > 1 && (
                    <Formulario
                      accion={retirarIncidencia.bind(null, id, i.id)}
                      boton="Quitar del expediente"
                      secundario
                      confirmar={`¿Quitar ${codigoIncidencia(i.id)} de esta atención?`}
                      className="pt-1 print:hidden"
                    />
                  )}
                </li>
              ))}
            </ul>
            {editable && (
              <details className="tarjeta print:hidden">
                <summary className="text-sm font-semibold text-marca">
                  + Vincular otra incidencia a este expediente
                </summary>
                <Formulario
                  accion={sumarIncidencia.bind(null, id)}
                  boton="Vincular incidencia"
                  limpiar
                  className="mt-3 space-y-3"
                >
                  <Campo texto="Código de la incidencia">
                    <input name="numero" required placeholder="INC-12" className="campo text-sm" />
                  </Campo>
                  <Casilla
                    nombre="referencia"
                    texto="Vincular solo como antecedente de referencia (no forma parte del hecho principal)"
                  />
                </Formulario>
              </details>
            )}
          </section>

          <section className="space-y-3">
            <h2>Línea de actuaciones ({actuaciones.length})</h2>
            <ListaActuaciones
              actuaciones={actuaciones}
              modo={modo}
              aliasPorPersona={aliasPorPersona}
              editable={() => editable}
            />
            {(editable || permiteReconsiderar) && (
              <NuevaActuacion
                destino={destino}
                hoy={hoy()}
                tiposPermitidos={[...tiposPermitidos]}
                estudiantes={estudiantesConDescargo}
                sugerencias={sugerencias}
                dudaGravedad={a.dudaGravedad}
              />
            )}
          </section>

          <Historia u={u} tabla="atencion" id={id} />
        </div>

        {/* Columna lateral: personas, adjuntos y decisiones de gestión */}
        <aside className="space-y-6 lg:col-span-4 print:space-y-5">
          <section className="space-y-2">
            <h2>Personas involucradas</h2>
            <ListaParticipantes participantes={participantesVista} conPerfil />
          </section>

          <section className={`space-y-2 ${adjuntos.length === 0 ? "print:hidden" : ""}`}>
            <h2>Archivos y evidencias</h2>
            <ListaAdjuntos adjuntos={adjuntos} />
            {editable && <NuevoAdjunto destino={destino} />}
          </section>

          {editable && (
            <section className="space-y-2 print:hidden">
              <CambiarACargo id={id} aCargo={a.aCargo} hayToe={a.hayToe} />
              <details className="tarjeta">
                <summary className="text-sm font-semibold text-marca">Cerrar la atención</summary>
                <Formulario
                  accion={cerrar.bind(null, id)}
                  boton="Cerrar atención"
                  className="mt-3 space-y-3"
                >
                  <Campo texto="Motivo del cierre">
                    <input name="motivo" required className="campo text-sm" />
                  </Campo>
                  <Campo texto="Resultado y acuerdos finales">
                    <textarea name="resultado" required rows={3} className="campo text-sm" />
                  </Campo>
                  {pendientes > 0 && (
                    <Casilla
                      nombre="descartarPendientes"
                      texto={`Marcar como no realizadas las actuaciones pendientes (${pendientes})`}
                    />
                  )}
                </Formulario>
              </details>
            </section>
          )}

          {a.gestiona && a.estado === "cerrada" && (
            <details className="tarjeta print:hidden">
              <summary className="text-sm font-semibold text-slate-700">
                Reabrir expediente cerrado por error
              </summary>
              <p className="apagado mt-2 text-xs">
                Si ocurrió un hecho nuevo, registra una nueva incidencia en lugar de reabrir este
                expediente.
              </p>
              <Formulario
                accion={reabrir.bind(null, id)}
                boton="Reabrir expediente"
                secundario
                className="mt-3 space-y-3"
              >
                <Campo texto="Motivo de la reapertura">
                  <input name="motivo" required className="campo text-sm" />
                </Campo>
              </Formulario>
            </details>
          )}
        </aside>
      </div>

      {a.gestiona && <BloqueFirmas firmas={firmas} />}
    </>
  );
}

function CambiarACargo(p: { id: number; aCargo: "toe" | "comite"; hayToe: boolean }) {
  if (p.aCargo === "comite" && !p.hayToe) return null;
  const titulo =
    p.aCargo === "toe"
      ? "Derivar al Comité de Gestión del Bienestar"
      : "Devolver expediente a TOE";
  return (
    <details className="tarjeta">
      <summary className="text-sm font-semibold text-marca">{titulo}</summary>
      <Formulario
        accion={pasarACargo.bind(null, p.id)}
        boton={p.aCargo === "toe" ? "Derivar al Comité" : "Devolver a TOE"}
        className="mt-3 space-y-3"
      >
        {p.aCargo === "toe" ? (
          <>
            <input type="hidden" name="gravedad" value="muy_grave" />
            <p className="text-xs text-slate-700">
              Pasará a gravedad muy grave a cargo del Comité. Podrás consultarlo, pero ya no
              modificarlo.
            </p>
          </>
        ) : (
          <Campo texto="Nueva gravedad determinada">
            <select name="gravedad" className="campo text-sm">
              <option value="grave">Grave</option>
              <option value="leve">Leve</option>
            </select>
          </Campo>
        )}
        <Campo texto="Sustento o motivo">
          <textarea name="motivo" required rows={2} className="campo text-sm" />
        </Campo>
      </Formulario>
    </details>
  );
}
