"use client";

import { useRef, useState } from "react";
import { guardarActuacion, guardarAdjuntos } from "@/app/(privado)/acciones";
import { Campo, Insignia, Opciones } from "@/componentes/campos";
import { Formulario } from "@/componentes/formulario";
import type { Destino } from "@/modulos/actuaciones";
import type { SugerenciaMedida } from "@/modulos/conducta";
import { finDeSuspension } from "@/plazos";
import {
  CRITERIOS_PROPORCIONALIDAD,
  ENTIDADES,
  ESTADOS_ACTUACION,
  fechaCorta,
  GRAVEDADES,
  MEDIOS,
  MODALIDADES_ACOMPANAMIENTO,
  SUBTIPOS_CORRECTIVA,
  SUBTIPOS_SANCION,
  TIPOS_ACTUACION,
  type CriterioProporcionalidad,
  type TipoActuacion,
} from "@/textos";

export type EstudianteActuacion = {
  personaId: number;
  nombre: string;
  aula: string;
  tieneDescargo: boolean;
};

export type GrupoSugerencias = {
  personaId?: number;
  estudianteNombre?: string;
  nota: string;
  sugerencias: SugerenciaMedida[];
};

const TODOS_LOS_TIPOS = Object.keys(TIPOS_ACTUACION) as TipoActuacion[];

export function NuevaActuacion({
  destino,
  hoy,
  tiposPermitidos = TODOS_LOS_TIPOS,
  estudiantes = [],
  sugerencias = [],
  dudaGravedad = false,
}: {
  destino: Destino;
  hoy: string;
  tiposPermitidos?: TipoActuacion[];
  estudiantes?: EstudianteActuacion[];
  sugerencias?: GrupoSugerencias[];
  dudaGravedad?: boolean;
}) {
  const detalleRef = useRef<HTMLDetailsElement>(null);
  const [tipo, setTipo] = useState<TipoActuacion | "">(
    dudaGravedad && tiposPermitidos.includes("pronunciamiento_comite")
      ? "pronunciamiento_comite"
      : (tiposPermitidos[0] ?? ""),
  );
  const [personaId, setPersonaId] = useState<string>(
    estudiantes.length === 1 ? String(estudiantes[0].personaId) : "",
  );
  const [subtipoCorrectiva, setSubtipoCorrectiva] = useState<string>("amonestacion_verbal");
  const [subtipoSancion, setSubtipoSancion] = useState<string>("suspension_temporal");
  const [diasHabiles, setDiasHabiles] = useState<1 | 2 | 3>(1);
  const [fechaInicio, setFechaInicio] = useState<string>(hoy);
  const [criterios, setCriterios] = useState<CriterioProporcionalidad[]>([]);
  const [claseComite, setClaseComite] = useState<"dirimencia_gravedad" | "acuerdo_colegiado">(
    dudaGravedad ? "dirimencia_gravedad" : "acuerdo_colegiado",
  );
  const [etapaReconsideracion, setEtapaReconsideracion] = useState<"presentacion" | "resolucion">(
    "presentacion",
  );

  if (tiposPermitidos.length === 0) return null;

  const mapaTipos = Object.fromEntries(
    tiposPermitidos.map((t) => [t, TIPOS_ACTUACION[t]]),
  ) as Record<string, string>;

  const estudianteElegido = estudiantes.find((e) => String(e.personaId) === personaId);
  const finSuspensionCalculado =
    fechaInicio && diasHabiles ? finDeSuspension(fechaInicio, diasHabiles) : null;

  const alternarCriterio = (c: CriterioProporcionalidad) =>
    setCriterios((prev) => (prev.includes(c) ? prev.filter((x) => x !== c) : [...prev, c]));

  const aplicarSugerencia = (s: SugerenciaMedida, idEstudiante?: number) => {
    if (idEstudiante) setPersonaId(String(idEstudiante));
    if (tiposPermitidos.includes(s.tipoActuacion)) {
      setTipo(s.tipoActuacion);
      if (s.tipoActuacion === "medida_correctiva" && s.subtipo) setSubtipoCorrectiva(s.subtipo);
      if (s.tipoActuacion === "medida_sancionadora" && s.subtipo) setSubtipoSancion(s.subtipo);
      if (detalleRef.current) {
        detalleRef.current.open = true;
        detalleRef.current.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }
    }
  };

  return (
    <div className="space-y-3 print:hidden">
      {sugerencias.length > 0 && (
        <section className="rounded-xl border border-marca/20 bg-marca-suave/40 p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-semibold tracking-wide text-marca uppercase">
              Medidas sugeridas · DS N.° 021-2026-MINEDU
            </h3>
            <Insignia tono="marca">Orientativo (no vinculante)</Insignia>
          </div>
          {sugerencias.map((grupo, idx) => (
            <div key={grupo.personaId ?? idx} className="space-y-2">
              {grupo.estudianteNombre && (
                <p className="text-xs font-semibold text-slate-800">
                  Para {grupo.estudianteNombre}:
                </p>
              )}
              <ul className="grid gap-2 sm:grid-cols-2">
                {grupo.sugerencias.map((s) => {
                  const disponible = tiposPermitidos.includes(s.tipoActuacion);
                  return (
                    <li
                      key={`${s.tipoActuacion}-${s.subtipo ?? s.titulo}`}
                      className="flex flex-col justify-between gap-2 rounded-lg border border-slate-200 bg-white p-2.5 text-xs shadow-2xs"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-1">
                          <strong className="font-semibold text-slate-900">{s.titulo}</strong>
                          {s.prioritaria && <Insignia tono="grave">Prioritaria</Insignia>}
                        </div>
                        <p className="text-slate-600">{s.detalle}</p>
                        <p className="text-[11px] font-medium text-slate-500">{s.sustento}</p>
                      </div>
                      {disponible ? (
                        <button
                          type="button"
                          onClick={() => aplicarSugerencia(s, grupo.personaId)}
                          className="enlace self-start text-xs"
                        >
                          Usar en actuación →
                        </button>
                      ) : (
                        <span className="text-[11px] text-slate-500 italic">
                          Competencia de Dirección / Comité
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
              {idx === sugerencias.length - 1 && (
                <p className="text-[11px] text-slate-600">{grupo.nota}</p>
              )}
            </div>
          ))}
        </section>
      )}

      <details ref={detalleRef} open={dudaGravedad} className="tarjeta">
        <summary className="text-sm font-semibold text-marca">+ Registrar actuación</summary>
        <Formulario
          accion={async (datos) => {
            const r = await guardarActuacion(destino, datos);
            if (r.ok) setCriterios([]);
            return r;
          }}
          boton="Guardar actuación"
          limpiar
          className="mt-4 space-y-4"
        >
          <div className="grid gap-3 sm:grid-cols-12">
            <div className="sm:col-span-6">
              <Campo texto="Tipo de actuación">
                <select
                  name="tipo"
                  required
                  className="campo text-sm"
                  value={tipo}
                  onChange={(e) => setTipo(e.target.value as TipoActuacion)}
                >
                  <Opciones de={mapaTipos} />
                </select>
              </Campo>
            </div>
            <div className="sm:col-span-3">
              <Campo texto="Estado">
                <select name="estado" required className="campo text-sm" defaultValue="realizada">
                  <Opciones de={ESTADOS_ACTUACION} />
                </select>
              </Campo>
            </div>
            <div className="sm:col-span-3">
              <Campo texto={tipo === "reunion_compromiso" ? "Fecha" : "Fecha"}>
                <input
                  type="date"
                  name="fecha"
                  required
                  defaultValue={hoy}
                  className="campo text-sm"
                />
              </Campo>
            </div>
          </div>

          {estudiantes.length > 0 && tipo !== "pronunciamiento_comite" && (
            <Campo
              texto={
                tipo === "medida_sancionadora"
                  ? "Estudiante al que se aplica la sanción"
                  : "Estudiante vinculado (opcional)"
              }
            >
              <select
                name="personaId"
                required={tipo === "medida_sancionadora"}
                value={personaId}
                onChange={(e) => setPersonaId(e.target.value)}
                className="campo text-sm"
              >
                <option value="">
                  {tipo === "medida_sancionadora" ? "Elige al estudiante…" : "General del caso"}
                </option>
                {estudiantes.map((e) => (
                  <option key={e.personaId} value={e.personaId}>
                    {e.nombre}
                    {e.aula ? ` (${e.aula})` : ""}
                  </option>
                ))}
              </select>
            </Campo>
          )}

          {/* Campos específicos según el tipo elegido */}
          {tipo === "intervencion_inmediata" && (
            <Campo texto="Acción inmediata adoptada (8.1)">
              <input
                name="accionInmediata"
                placeholder="Ej.: Separación preventiva del foco de conflicto y diálogo formativo"
                className="campo text-sm"
              />
            </Campo>
          )}

          {tipo === "medida_proteccion" && (
            <Campo texto="Medidas de resguardo adoptadas (5.8)">
              <input
                name="medidasResguardo"
                placeholder="Ej.: Acompañamiento permanente en cambios de hora y coordinación con tutoría"
                className="campo text-sm"
              />
            </Campo>
          )}

          {tipo === "comunicacion_familia" && (
            <div className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3 sm:grid-cols-2">
              <Campo texto="Familiar o apoderado contactado">
                <input name="familiar" placeholder="Nombre del padre, madre o tutor" className="campo text-sm" />
              </Campo>
              <Campo texto="Parentesco">
                <input name="parentesco" placeholder="Madre, padre, apoderado…" className="campo text-sm" />
              </Campo>
              <Campo texto="Fecha de citación (si se citó)">
                <input type="date" name="fechaCitacion" className="campo text-sm" />
              </Campo>
              <Campo texto="Hora de citación">
                <input type="time" name="horaCitacion" className="campo text-sm" />
              </Campo>
            </div>
          )}

          {tipo === "descargo" && (
            <div className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3 sm:grid-cols-2">
              <Campo texto="Quién brinda su versión (8.2)">
                <select name="declarante" defaultValue="estudiante" className="campo text-sm">
                  <option value="estudiante">Estudiante</option>
                  <option value="apoderado">Madre, padre o apoderado</option>
                  <option value="ambos">Estudiante acompañado por su apoderado</option>
                </select>
              </Campo>
              <Campo texto="Acompañado por (opcional)">
                <input name="acompanadoPor" placeholder="Nombre del apoderado o tutor" className="campo text-sm" />
              </Campo>
              <label className="flex min-h-10 items-center gap-2.5 text-sm sm:col-span-2">
                <input type="checkbox" name="firmoActa" className="size-4.5 accent-marca" />
                <span>Se dejó constancia firmada en físico</span>
              </label>
            </div>
          )}

          {tipo === "reunion_compromiso" && (
            <div className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <Campo texto="Acuerdos o compromisos asumidos (9.1.b)">
                  <textarea name="acuerdos" rows={2} className="campo text-sm" />
                </Campo>
              </div>
              <Campo texto="Acción reparadora (si aplica)">
                <input name="accionReparadora" className="campo text-sm" />
              </Campo>
              <Campo texto="Fecha de seguimiento / verificación">
                <input type="date" name="fechaSeguimiento" className="campo text-sm" />
              </Campo>
            </div>
          )}

          {tipo === "medida_correctiva" && (
            <div className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <Campo texto="Medida correctiva (8.3.1)">
                  <select
                    name="subtipo"
                    required
                    value={subtipoCorrectiva}
                    onChange={(e) => setSubtipoCorrectiva(e.target.value)}
                    className="campo text-sm"
                  >
                    <Opciones de={SUBTIPOS_CORRECTIVA} />
                  </select>
                </Campo>
              </div>
              <Campo texto="Duración o alcance (opcional)">
                <input
                  name="duracionODetalle"
                  placeholder="Ej.: Durante el recreo del día / reposición del material"
                  className="campo text-sm"
                />
              </Campo>
              <label className="flex min-h-10 items-center gap-2.5 text-sm sm:pt-5">
                <input type="checkbox" name="comunicadoFamilia" className="size-4.5 accent-marca" />
                <span>Ya se comunicó a la familia (9.1.a)</span>
              </label>
            </div>
          )}

          {tipo === "medida_sancionadora" && (
            <div className="space-y-3 rounded-xl border border-amber-300 bg-amber-50/45 p-3.5">
              <Campo texto="Medida sancionadora (8.3.2 · exclusiva de Dirección)">
                <select
                  name="subtipo"
                  required
                  value={subtipoSancion}
                  onChange={(e) => setSubtipoSancion(e.target.value)}
                  className="campo text-sm"
                >
                  <Opciones de={SUBTIPOS_SANCION} />
                </select>
              </Campo>

              {subtipoSancion === "suspension_temporal" && (
                <div className="grid gap-3 sm:grid-cols-3 sm:items-end">
                  <Campo texto="Días hábiles (1 a 3)">
                    <select
                      name="diasHabiles"
                      value={diasHabiles}
                      onChange={(e) => setDiasHabiles(Number(e.target.value) as 1 | 2 | 3)}
                      className="campo text-sm"
                    >
                      <option value={1}>1 día hábil</option>
                      <option value={2}>2 días hábiles</option>
                      <option value={3}>3 días hábiles</option>
                    </select>
                  </Campo>
                  <Campo texto="Inicio de la suspensión">
                    <input
                      type="date"
                      name="fechaInicio"
                      value={fechaInicio}
                      onChange={(e) => setFechaInicio(e.target.value)}
                      className="campo text-sm"
                    />
                  </Campo>
                  <p className="rounded-lg bg-white px-3 py-2.5 text-xs text-slate-700 border border-slate-200">
                    Culmina:{" "}
                    <strong>
                      {finSuspensionCalculado ? fechaCorta(finSuspensionCalculado) : "—"}
                    </strong>
                  </p>
                </div>
              )}

              <Campo texto="Causal normativa (opcional)">
                <input
                  name="causal"
                  placeholder="Ej.: Falta grave num. 7.3.1.e / Acumulación de 2 suspensiones (8.3.2.b)"
                  className="campo text-sm"
                />
              </Campo>

              <div className="space-y-1.5">
                <span className="block text-xs font-medium text-slate-800">
                  Criterios de proporcionalidad valorados (num. 7.4 · marca los considerados):
                </span>
                {criterios.length > 0 && (
                  <input type="hidden" name="criterios74" value={JSON.stringify(criterios)} />
                )}
                <div className="flex flex-wrap gap-1.5">
                  {(
                    Object.entries(CRITERIOS_PROPORCIONALIDAD) as [
                      CriterioProporcionalidad,
                      string,
                    ][]
                  ).map(([clave, etiqueta]) => {
                    const activo = criterios.includes(clave);
                    return (
                      <button
                        key={clave}
                        type="button"
                        onClick={() => alternarCriterio(clave)}
                        className={`min-h-8 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                          activo
                            ? "border-marca bg-marca text-white"
                            : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        {etiqueta}
                      </button>
                    );
                  })}
                </div>
              </div>

              <Campo texto="Sustento breve de proporcionalidad (opcional)">
                <input
                  name="justificacionProporcionalidad"
                  placeholder="Resumen breve de por qué la medida es idónea y proporcional"
                  className="campo text-sm"
                />
              </Campo>

              {estudianteElegido && !estudianteElegido.tieneDescargo && (
                <div className="rounded-lg border border-amber-400 bg-white p-3 space-y-1.5">
                  <p className="text-xs font-medium text-amber-950">
                    Aún no figura registrada una actuación de «Versión o descargo» para{" "}
                    <strong>{estudianteElegido.nombre}</strong>.
                  </p>
                  <Campo texto="Si ya se brindó verbalmente o no asistió a la citación, indícalo en una línea:">
                    <input
                      name="sinDescargoMotivo"
                      required
                      placeholder="Ej.: Citado con su apoderado el día de ayer, brindó versión en reunión / no asistió"
                      className="campo text-sm"
                    />
                  </Campo>
                </div>
              )}

              <div className="flex flex-wrap gap-4">
                <label className="flex min-h-9 items-center gap-2 text-sm">
                  <input type="checkbox" name="comunicadoFamilia" className="size-4.5 accent-marca" />
                  <span>Comunicada formalmente a la familia</span>
                </label>
                {subtipoSancion === "separacion_definitiva" && (
                  <label className="flex min-h-9 items-center gap-2 text-sm">
                    <input type="checkbox" name="comunicadoUgel" className="size-4.5 accent-marca" />
                    <span>Comunicada a la UGEL (9.2)</span>
                  </label>
                )}
              </div>
            </div>
          )}

          {tipo === "acompanamiento" && (
            <div className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3 sm:grid-cols-2">
              <Campo texto="Modalidad de acompañamiento (8.3.1)">
                <select name="modalidad" defaultValue="interno_ie" className="campo text-sm">
                  <Opciones de={MODALIDADES_ACOMPANAMIENTO} />
                </select>
              </Campo>
              <Campo texto="Establecimiento o profesional (opcional)">
                <input
                  name="institucion"
                  placeholder="Ej.: Psicología TOE / Centro de Salud Mental Comunitario"
                  className="campo text-sm"
                />
              </Campo>
            </div>
          )}

          {tipo === "pronunciamiento_comite" && (
            <div className="grid gap-3 rounded-xl border border-indigo-200 bg-indigo-50/40 p-3 sm:grid-cols-2">
              <Campo texto="Clase de pronunciamiento">
                <select
                  name="clase"
                  value={claseComite}
                  onChange={(e) =>
                    setClaseComite(e.target.value as "dirimencia_gravedad" | "acuerdo_colegiado")
                  }
                  className="campo text-sm"
                >
                  <option value="dirimencia_gravedad">Dirimencia de gravedad (7.2.a)</option>
                  <option value="acuerdo_colegiado">Acuerdo colegiado del Comité</option>
                </select>
              </Campo>
              {claseComite === "dirimencia_gravedad" && (
                <Campo texto="Gravedad determinada por el Comité">
                  <select name="gravedadDirimida" required defaultValue="grave" className="campo text-sm">
                    <Opciones de={GRAVEDADES} />
                  </select>
                </Campo>
              )}
              <div className="sm:col-span-2">
                <Campo texto="Integrantes participantes">
                  <input
                    name="integrantes"
                    placeholder="Ej.: Director, Coordinador TOE y representante docente"
                    className="campo text-sm"
                  />
                </Campo>
              </div>
            </div>
          )}

          {tipo === "reconsideracion" && (
            <div className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3 sm:grid-cols-2">
              <Campo texto="Etapa (9.2 · plazo 3 d presentación / 5 d resolución)">
                <select
                  name="etapa"
                  value={etapaReconsideracion}
                  onChange={(e) =>
                    setEtapaReconsideracion(e.target.value as "presentacion" | "resolucion")
                  }
                  className="campo text-sm"
                >
                  <option value="presentacion">Presentación de solicitud por la familia</option>
                  <option value="resolucion">Resolución (Director y Comité)</option>
                </select>
              </Campo>
              {etapaReconsideracion === "presentacion" ? (
                <Campo texto="Solicitante (madre, padre o apoderado)">
                  <input name="solicitante" required className="campo text-sm" />
                </Campo>
              ) : (
                <>
                  <Campo texto="Fallo">
                    <select name="fallo" required defaultValue="infundada" className="campo text-sm">
                      <option value="fundada">Fundada (modifica o deja sin efecto)</option>
                      <option value="infundada">Infundada (ratifica separación definitiva)</option>
                    </select>
                  </Campo>
                  <div className="sm:col-span-2">
                    <Campo texto="Medida resultante (si se declaró fundada)">
                      <select name="medidaResultante" className="campo text-sm">
                        <option value="">Sin cambio / especificar en descripción</option>
                        <Opciones de={SUBTIPOS_SANCION} />
                        <Opciones de={SUBTIPOS_CORRECTIVA} />
                      </select>
                    </Campo>
                  </div>
                  {"atencionId" in destino && (
                    <label className="flex min-h-9 items-center gap-2.5 text-sm sm:col-span-2">
                      <input type="checkbox" name="cerrar" className="size-4.5 accent-marca" />
                      <span>Cerrar la atención con esta resolución</span>
                    </label>
                  )}
                </>
              )}
            </div>
          )}

          {tipo === "derivacion" && (
            <div className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3 sm:grid-cols-2">
              <Campo texto="Entidad receptora">
                <select name="entidad" required className="campo text-sm">
                  <Opciones de={ENTIDADES} vacia="Elige…" />
                </select>
              </Campo>
              <Campo texto="N.° de oficio o constancia">
                <input name="documento" className="campo text-sm" />
              </Campo>
              <label className="flex min-h-9 items-center gap-2.5 text-sm sm:col-span-2">
                <input type="checkbox" name="infraccionPenal" className="size-4.5 accent-marca" />
                <span>Comunica presunta infracción a la ley penal (Fiscalía / Comisaría, num. 7.5)</span>
              </label>
              {"atencionId" in destino && (
                <label className="flex min-h-9 items-center gap-2.5 text-sm sm:col-span-2">
                  <input type="checkbox" name="cerrar" className="size-4.5 accent-marca" />
                  <span>Cerrar la atención institucional con esta derivación</span>
                </label>
              )}
            </div>
          )}

          <Campo texto="Descripción / resumen del acto">
            <textarea name="descripcion" required rows={3} className="campo text-sm" />
          </Campo>

          <details className="text-sm">
            <summary className="enlace text-xs">
              Más detalles (hora, medio, responsable, asistentes o resultado)
            </summary>
            <div className="mt-3 space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <Campo texto="Hora">
                  <input type="time" name="hora" className="campo text-sm" />
                </Campo>
                <Campo texto="Medio">
                  <select name="medio" className="campo text-sm">
                    <Opciones de={MEDIOS} vacia="Sin precisar" />
                  </select>
                </Campo>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Campo texto="Responsable">
                  <input name="responsable" className="campo text-sm" />
                </Campo>
                <Campo texto="Asistentes">
                  <input name="asistentes" className="campo text-sm" />
                </Campo>
              </div>
              <Campo texto="Resultado / seguimiento">
                <textarea name="resultado" rows={2} className="campo text-sm" />
              </Campo>
            </div>
          </details>
        </Formulario>
      </details>
    </div>
  );
}

export function NuevoAdjunto({ destino }: { destino: Destino }) {
  return (
    <Formulario
      accion={guardarAdjuntos.bind(null, destino)}
      boton="Subir archivo"
      secundario
      limpiar
      className="space-y-2 print:hidden"
    >
      <EntradaArchivos />
    </Formulario>
  );
}

export const EntradaArchivos = () => (
  <Campo texto="Archivos o evidencias" ayuda="Imágenes, PDF o Word de hasta 5 MB cada uno.">
    <input
      type="file"
      name="archivos"
      multiple
      accept="image/jpeg,image/png,image/webp,.pdf,.doc,.docx"
      className="campo text-sm"
    />
  </Campo>
);
