"use client";

import { useState, useTransition } from "react";
import { Campo, Opciones } from "@/componentes/campos";
import { CAMPOS, type Clase, type Columnas } from "@/modulos/importacion/lectura";
import { aula, FUNCIONES } from "@/textos";
import {
  analizar,
  importarArchivo,
  revisarArchivo,
  type Analisis,
  type Configuracion,
} from "./acciones";

type Revision = Extract<Awaited<ReturnType<typeof revisarArchivo>>, { datos: unknown }>["datos"];
type Hecho = Extract<Awaited<ReturnType<typeof importarArchivo>>, { datos: unknown }>["datos"];

const ESTADOS = {
  problema: "Con problemas: no se importan",
  nueva: "Nuevas",
  cambia: "Con cambios",
  igual: "Sin cambios",
} as const;

/** Tres pasos: elegir el archivo, confirmar las columnas, y revisar antes de guardar. */
export function Importador({ anioActual }: { anioActual: number }) {
  const [clase, setClase] = useState<Clase>("matricula");
  const [archivo, setArchivo] = useState<File>();
  const [analisis, setAnalisis] = useState<Analisis>();
  const [config, setConfig] = useState<Configuracion>();
  const [revision, setRevision] = useState<Revision>();
  const [retirar, setRetirar] = useState<number[]>([]);
  const [hecho, setHecho] = useState<Hecho>();
  const [error, setError] = useState<string>();
  const [ocupado, iniciar] = useTransition();

  /** Llama al servidor con el archivo y muestra el error si lo hay. */
  function pedir<T>(
    accion: (datos: FormData) => Promise<{ error: string } | { datos: T }>,
    campos: Record<string, unknown>,
    alTerminar: (datos: T) => void,
  ) {
    setError(undefined);
    iniciar(async () => {
      const datos = new FormData();
      if (archivo) datos.set("archivo", archivo);
      for (const [c, v] of Object.entries(campos))
        datos.set(c, typeof v === "string" ? v : JSON.stringify(v));
      try {
        const r = await accion(datos);
        if ("error" in r) setError(r.error);
        else alTerminar(r.datos);
      } catch {
        setError("No se pudo completar. Revisa tu conexión e inténtalo otra vez.");
      }
    });
  }

  const elegirBloque = (a: Analisis, hoja: string, bloque: number) => {
    setRevision(undefined);
    setConfig({
      clase,
      hoja,
      bloque,
      anio: config?.anio ?? anioActual,
      columnas: a.find((h) => h.hoja === hoja)!.bloques[bloque].propuesta,
    });
  };
  /** Si cambian las columnas, la revisión anterior ya no vale. */
  const ajustar = (c: Configuracion) => {
    setConfig(c);
    setRevision(undefined);
  };
  const pedirRevision = (c: Configuracion) => {
    setConfig(c);
    pedir(revisarArchivo, { configuracion: c }, (r) => {
      setRevision(r);
      setRetirar([]);
      setConfig({ ...c, funciones: r.funciones });
    });
  };

  if (hecho)
    return (
      <div className="tarjeta space-y-3" role="status">
        <h2>Importación terminada</h2>
        <p>
          {hecho.nuevas} nuevas, {hecho.cambiadas} actualizadas, {hecho.retiradas} retiradas y{" "}
          {hecho.conProblema} sin importar por tener problemas.
        </p>
        <button className="boton-2" onClick={() => window.location.reload()}>
          Importar otro archivo
        </button>
      </div>
    );

  const bloque =
    analisis && config && analisis.find((h) => h.hoja === config.hoja)?.bloques[config.bloque];
  const aImportar = revision?.filas.filter((f) => f.estado === "nueva" || f.estado === "cambia");

  return (
    <div className="space-y-4" aria-busy={ocupado}>
      <section className="tarjeta space-y-3">
        <h2>1. Archivo</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <Campo texto="¿Qué vas a importar?">
            <select
              className="campo"
              value={clase}
              onChange={(e) => {
                setClase(e.target.value as Clase);
                setAnalisis(undefined);
                setConfig(undefined);
                setRevision(undefined);
              }}
            >
              <option value="matricula">Matrícula de estudiantes</option>
              <option value="personal">Nómina de personal</option>
            </select>
          </Campo>
          <Campo texto="Archivo de Excel">
            <input
              type="file"
              accept=".xlsx"
              className="campo"
              onChange={(e) => {
                setArchivo(e.target.files?.[0]);
                setAnalisis(undefined);
                setConfig(undefined);
                setRevision(undefined);
              }}
            />
          </Campo>
        </div>
        {!analisis && (
          <button
            className="boton"
            disabled={!archivo || ocupado}
            onClick={() =>
              pedir(analizar, { clase }, (a) => {
                setAnalisis(a);
                elegirBloque(a, a[0].hoja, 0);
              })
            }
          >
            {ocupado ? "Leyendo…" : "Continuar"}
          </button>
        )}
      </section>

      {analisis && config && bloque && (
        <section className="tarjeta space-y-3">
          <h2>2. Columnas</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <Campo texto="Parte del archivo">
              <select
                className="campo"
                value={`${config.bloque}|${config.hoja}`}
                onChange={(e) => {
                  const [b, ...h] = e.target.value.split("|");
                  elegirBloque(analisis, h.join("|"), Number(b));
                }}
              >
                {analisis.flatMap((h) =>
                  h.bloques.map((b, n) => (
                    <option key={`${h.hoja}${n}`} value={`${n}|${h.hoja}`}>
                      {h.hoja}: {b.titulo}
                    </option>
                  )),
                )}
              </select>
            </Campo>
            {clase === "matricula" && (
              <Campo texto="Año escolar">
                <input
                  type="number"
                  className="campo"
                  value={config.anio}
                  onChange={(e) => ajustar({ ...config, anio: Number(e.target.value) })}
                />
              </Campo>
            )}
          </div>
          <p className="apagado">Comprueba que cada dato salga de la columna correcta.</p>
          <div className="grid gap-3 sm:grid-cols-2">
            {Object.entries(CAMPOS[clase]).map(([campo, texto]) => (
              <Campo key={campo} texto={texto}>
                <select
                  className="campo"
                  value={config.columnas[campo] ?? ""}
                  onChange={(e) =>
                    ajustar({
                      ...config,
                      columnas: {
                        ...config.columnas,
                        [campo]: e.target.value === "" ? undefined : Number(e.target.value),
                      } as Columnas,
                    })
                  }
                >
                  <option value="">No está en el archivo</option>
                  {bloque.columnas.map((c) => (
                    <option key={c.indice} value={c.indice}>
                      {c.titulo || `Columna ${c.indice + 1}`}
                      {c.muestra && ` — ej.: ${c.muestra.slice(0, 30)}`}
                    </option>
                  ))}
                </select>
              </Campo>
            ))}
          </div>
          {clase === "matricula" && (
            <Campo
              texto="Sección para las filas que no la traen"
              ayuda="Útil cuando el archivo es de una sola sección."
            >
              <select
                className="campo sm:w-60"
                value={aula(config.aulaPorDefecto?.grado ?? null, config.aulaPorDefecto?.seccion ?? null)}
                onChange={(e) => {
                  const [grado, seccion] = e.target.value.split(".° ");
                  ajustar({
                    ...config,
                    aulaPorDefecto: seccion ? { grado: Number(grado), seccion } : undefined,
                  });
                }}
              >
                <option value="">Ninguna</option>
                {[1, 2, 3, 4, 5].flatMap((g) =>
                  [..."ABCDEFGHIJ"].map((s) => <option key={g + s}>{aula(g, s)}</option>),
                )}
              </select>
            </Campo>
          )}
          <button className="boton" disabled={ocupado} onClick={() => pedirRevision(config)}>
            {ocupado ? "Comparando…" : revision ? "Revisar otra vez" : "Revisar"}
          </button>
        </section>
      )}

      {revision && config && aImportar && (
        <section className="tarjeta space-y-4">
          <h2>3. Revisión</h2>
          <p>Todavía no se ha guardado nada.</p>

          {clase === "personal" && (
            <details open>
              <summary className="font-medium">Función de cada cargo</summary>
              <p className="apagado">Si cambias alguna, pulsa «Revisar otra vez».</p>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                {revision.cargos.map(([clave, cargo]) => (
                  <label key={clave} className="flex items-center justify-between gap-3">
                    {cargo}
                    <select
                      className="campo w-48 shrink-0"
                      value={config.funciones?.[clave] ?? ""}
                      onChange={(e) =>
                        setConfig({
                          ...config,
                          funciones: {
                            ...config.funciones,
                            [clave]: (e.target.value || undefined) as keyof typeof FUNCIONES,
                          },
                        })
                      }
                    >
                      <Opciones de={FUNCIONES} vacia="Sin acceso" />
                    </select>
                  </label>
                ))}
              </div>
            </details>
          )}

          {(Object.keys(ESTADOS) as (keyof typeof ESTADOS)[]).map((estado) => {
            const filas = revision.filas.filter((f) => f.estado === estado);
            return (
              filas.length > 0 && (
                <details key={estado} open={estado === "problema" && filas.length <= 20}>
                  <summary className="font-medium">
                    {ESTADOS[estado]} ({filas.length})
                  </summary>
                  <ul className="mt-1 max-h-80 overflow-y-auto text-sm">
                    {filas.map((f) => (
                      <li key={f.fila} className="border-b border-slate-100 py-1">
                        Fila {f.fila}: {f.nombre}{" "}
                        <span className="text-slate-600">
                          {f.problema ?? ([f.cambios.join(", "), f.aviso, !f.cambios.length && (aula(f.grado ?? null, f.seccion ?? null) || f.cargo)].filter(Boolean).join(" · "))}
                        </span>
                      </li>
                    ))}
                  </ul>
                </details>
              )
            );
          })}

          {revision.ausentes.length > 0 && (
            <details>
              <summary className="font-medium">
                Ya no aparecen en el archivo ({revision.ausentes.length})
              </summary>
              <p className="apagado">
                Marca solo a quienes dejaron el colegio. A los demás no se les cambia nada.
              </p>
              <ul className="mt-1 max-h-80 overflow-y-auto">
                {revision.ausentes.map((a) => (
                  <li key={a.id}>
                    <label className="flex min-h-11 items-center gap-3">
                      <input
                        type="checkbox"
                        className="size-5"
                        checked={retirar.includes(a.id)}
                        onChange={(e) =>
                          setRetirar(
                            e.target.checked ? [...retirar, a.id] : retirar.filter((x) => x !== a.id),
                          )
                        }
                      />
                      {a.nombre} <span className="apagado">{a.detalle}</span>
                    </label>
                  </li>
                ))}
              </ul>
            </details>
          )}

          <button
            className="boton"
            disabled={ocupado || (aImportar.length === 0 && retirar.length === 0)}
            onClick={() => {
              if (
                retirar.length === 0 ||
                window.confirm(`¿Retirar a ${retirar.length} persona(s) que ya no aparecen?`)
              )
                pedir(importarArchivo, { configuracion: config, retirar }, setHecho);
            }}
          >
            {ocupado
              ? "Guardando…"
              : aImportar.length || retirar.length
                ? `Importar ${aImportar.length}${retirar.length ? ` y retirar ${retirar.length}` : ""}`
                : "No hay nada que importar"}
          </button>
        </section>
      )}

      {error && (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-red-900">
          {error}
        </p>
      )}
    </div>
  );
}
