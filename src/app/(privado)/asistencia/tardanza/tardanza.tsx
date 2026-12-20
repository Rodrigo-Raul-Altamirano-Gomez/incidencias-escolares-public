"use client";

import { useState } from "react";
import { anotarTardanza, consultarTardanzasPuerta } from "@/app/(privado)/acciones";
import { Campo, Insignia } from "@/componentes/campos";
import { Formulario } from "@/componentes/formulario";
import { BuscarPersona, type AulaActiva } from "@/componentes/participantes";
import { MOTIVOS_TARDANZA } from "@/textos";

const ahora = () =>
  new Date().toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "America/Lima",
  });

type ResumenPuerta = Awaited<ReturnType<typeof consultarTardanzasPuerta>>;

/** Pensado para la puerta: muestra el conteo del bimestre y al guardar queda listo para el siguiente. */
export function Tardanza({ aulas = [] }: { aulas?: AulaActiva[] }) {
  const [elegida, setElegida] = useState<{
    id: number;
    nombre: string;
    detalle: string;
    hora: string;
  }>();
  const [resumen, setResumen] = useState<ResumenPuerta>();
  const [motivo, setMotivo] = useState<string>("Transporte");
  const [hecho, setHecho] = useState("");

  const elegirEstudiante = async (p: { id: number; nombre: string; detalle: string }) => {
    setHecho("");
    setResumen(undefined);
    setElegida({ ...p, hora: ahora() });
    const r = await consultarTardanzasPuerta(p.id).catch(() => undefined);
    setResumen(r);
  };

  const proyectadas = resumen
    ? resumen.injustificadas + (resumen.yaRegistradaHoy ? 0 : 1)
    : undefined;

  return (
    <div className="tarjeta space-y-4">
      {hecho && (
        <p
          role="status"
          className={`rounded-lg border p-3 text-sm ${
            /falta grave|comunicar formalmente/i.test(hecho)
              ? "border-amber-300 bg-amber-50 text-amber-950"
              : "border-emerald-200 bg-emerald-50 text-emerald-950"
          }`}
        >
          {hecho}
        </p>
      )}

      {elegida ? (
        <Formulario
          boton="Anotar tardanza"
          accion={async (datos) => {
            const r = await anotarTardanza(elegida.id, datos);
            if (r.ok) {
              setHecho(r.ok);
              setElegida(undefined);
              setResumen(undefined);
              setMotivo("Transporte");
            }
            return r;
          }}
        >
          <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <strong className="font-semibold text-slate-900">{elegida.nombre}</strong>{" "}
                <span className="apagado">· {elegida.detalle}</span>
              </div>
              <button
                type="button"
                className="enlace text-sm"
                onClick={() => {
                  setElegida(undefined);
                  setResumen(undefined);
                }}
              >
                Cambiar
              </button>
            </div>

            {resumen && proyectadas !== undefined && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <Insignia
                  tono={
                    proyectadas >= 4 ? "urgente" : proyectadas === 3 ? "grave" : "marca"
                  }
                >
                  {resumen.nombreBimestre}: {resumen.injustificadas} previas
                  {!resumen.yaRegistradaHoy && ` → ${proyectadas} con hoy`}
                </Insignia>
                {proyectadas === 3 && (
                  <span className="text-xs font-medium text-amber-900">
                    Corresponde avisar formalmente a la familia (7.3.1.d).
                  </span>
                )}
                {proyectadas >= 4 && (
                  <span className="text-xs font-medium text-red-900">
                    Supera 3 tardanzas en el bimestre: TOE evalúa falta grave (7.3.1.d).
                  </span>
                )}
              </div>
            )}
          </div>

          <Campo texto="Hora de llegada">
            <input
              type="time"
              name="horaLlegada"
              required
              defaultValue={elegida.hora}
              className="campo sm:max-w-44"
            />
          </Campo>

          <div className="space-y-1.5">
            <span className="block text-sm font-medium text-slate-800">Motivo indicado</span>
            <input type="hidden" name="motivo" value={motivo} />
            <div className="flex flex-wrap gap-2">
              {MOTIVOS_TARDANZA.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMotivo(m)}
                  className={`min-h-10 rounded-lg border px-3 text-sm font-medium transition-colors ${
                    motivo === m
                      ? "border-marca bg-marca text-white"
                      : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          {motivo === "Otros" && (
            <Campo texto="¿Cuál fue el motivo?">
              <input name="otro" required maxLength={200} className="campo" />
            </Campo>
          )}
        </Formulario>
      ) : (
        <div className="space-y-2">
          <p className="apagado text-xs">
            Busca por apellido o elige grado y sección para seleccionar de la lista del salón:
          </p>
          <BuscarPersona soloMatriculados aulas={aulas} alElegir={elegirEstudiante} />
        </div>
      )}
    </div>
  );
}
