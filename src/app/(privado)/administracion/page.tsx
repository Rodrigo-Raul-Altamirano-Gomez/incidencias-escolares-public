import type { Metadata } from "next";
import Link from "next/link";
import { marcarAccesosRevisados } from "@/app/(privado)/acciones";
import { Insignia } from "@/componentes/campos";
import { Formulario } from "@/componentes/formulario";
import { listarUsuarios, ultimaRevision } from "@/modulos/usuarios";
import { exigir } from "@/sesion";
import { fechaHora, FUNCIONES } from "@/textos";

const SECCIONES = [
  [
    "/administracion/importar",
    "Importar Excel",
    "Cargar matrícula anual de estudiantes y nómina de personal",
  ],
  [
    "/administracion/bimestres",
    "Calendario de bimestres",
    "Fechas de inicio y fin de los 4 bimestres para alertas, tardanzas y conducta",
  ],
  [
    "/administracion/tipos",
    "Tipos de incidencia (DS 021-2026)",
    "Catálogo por ámbito (Disciplina / Protección), gravedad sugerida y alertas",
  ],
  [
    "/personas",
    "Padrón de personas y accesos",
    "Corregir datos, asignar secciones, otorgar roles o integrar el Comité",
  ],
  [
    "/administracion/conservacion",
    "Conservación y anonimización",
    "Estudiantes que cumplieron el plazo de conservación de 5 años",
  ],
] as const;

export const metadata: Metadata = { title: "Administración" };

export default async function Administracion() {
  await exigir("administrar");
  const [usuarios, revision] = await Promise.all([listarUsuarios(), ultimaRevision()]);

  return (
    <>
      <div>
        <h1>Administración del sistema</h1>
        <p className="apagado">
          Configuración institucional, catálogos normativos y control de accesos (sin acceso a
          relatos de incidencias).
        </p>
      </div>

      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {SECCIONES.map(([ruta, titulo, texto]) => (
          <li key={ruta}>
            <Link
              href={ruta}
              className="tarjeta block h-full space-y-1 transition-colors hover:border-marca/40 hover:bg-slate-50/70"
            >
              <strong className="block text-sm font-semibold text-marca">{titulo}</strong>
              <span className="apagado block text-xs">{texto}</span>
            </Link>
          </li>
        ))}
      </ul>

      <section className="space-y-3">
        <h2>Personal con acceso activo ({usuarios.filter((x) => x.activo).length})</h2>
        <div
          className={`tarjeta flex flex-wrap items-center justify-between gap-3 ${
            revision.vencida ? "border-amber-400 bg-amber-50/40" : ""
          }`}
        >
          <p className="text-sm">
            {revision.fecha
              ? `Última revisión semestral: ${fechaHora(revision.fecha)}.`
              : "Todavía no se ha registrado una revisión semestral de accesos."}{" "}
            {revision.vencida && (
              <strong className="text-amber-950">
                Corresponde verificar que cada trabajador conserve solo el rol que ejerce hoy.
              </strong>
            )}
          </p>
          <Formulario
            accion={marcarAccesosRevisados}
            boton="Dejar constancia de revisión"
            secundario
            confirmar="¿Confirmas que revisaste la lista completa de accesos activos?"
          />
        </div>

        <ul className="lista">
          {usuarios.map((x) => (
            <li key={x.personaId}>
              <Link
                href={`/personas/${x.personaId}`}
                className="flex flex-wrap items-center justify-between gap-2 p-3.5 transition-colors hover:bg-slate-50"
              >
                <div className="space-y-0.5">
                  <strong className="text-sm font-medium text-slate-900">{x.nombre}</strong>
                  <span className="apagado block text-xs wrap-anywhere">
                    {x.correo}
                    {x.cargo && ` · ${x.cargo}`}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {x.activo ? (
                    <>
                      <Insignia tono="marca">{FUNCIONES[x.funcion]}</Insignia>
                      {x.esComite && <Insignia tono="duda">Comité</Insignia>}
                      {x.esAdmin && <Insignia tono="neutro">Admin</Insignia>}
                    </>
                  ) : (
                    <Insignia tono="neutro">Desactivado</Insignia>
                  )}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
