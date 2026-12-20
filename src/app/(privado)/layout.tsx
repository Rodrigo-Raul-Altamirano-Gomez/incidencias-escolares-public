import Link from "next/link";
import { salir } from "@/app/acciones";
import { MantenerSesion } from "@/componentes/mantener-sesion";
import { Marca } from "@/componentes/marca";
import { Navegacion } from "@/componentes/navegacion";
import { puede } from "@/permisos";
import { usuarioActual } from "@/sesion";
import { fechaHora, FUNCIONES } from "@/textos";

export default async function Privado({ children }: { children: React.ReactNode }) {
  const u = await usuarioActual();
  const enlaces = (
    [
      ["/", "Bandeja", true],
      ["/incidencias/nueva", "Registrar", true],
      ["/asistencia", "Asistencia", puede(u, "ver_asistencia")],
      ["/atenciones", "Atenciones", puede(u, "ver_atenciones")],
      ["/personas", "Personas", puede(u, "buscar_personas")],
      ["/estadisticas", "Estadísticas", puede(u, "ver_estadisticas")],
      ["/administracion", "Administración", puede(u, "administrar")],
      ["/bitacora", "Bitácora", puede(u, "ver_bitacora")],
    ] as const
  ).flatMap(([ruta, texto, visible]) => (visible ? [[ruta, texto] as const] : []));

  const rolEtiqueta = [
    FUNCIONES[u.funcion],
    u.esComite ? "Comité" : null,
    u.esAdmin ? "Admin" : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <>
      <MantenerSesion />
      <header className="border-b border-marca-oscura/40 bg-marca text-white shadow-xs print:hidden">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-2.5">
          <Link href="/" className="rounded-lg py-0.5">
            <Marca />
          </Link>
          <div className="flex items-center gap-2 sm:gap-3">
            <div className="hidden text-right leading-tight sm:block">
              <p className="max-w-52 truncate text-xs font-medium text-white">{u.nombre}</p>
              <p className="text-[11px] text-white/75">{rolEtiqueta}</p>
            </div>
            <form action={salir}>
              <button className="min-h-10 rounded-lg border border-white/20 px-3 text-sm font-medium text-white/90 transition-colors hover:bg-white/10 hover:text-white">
                Salir
              </button>
            </form>
          </div>
        </div>
        <Navegacion enlaces={enlaces} />
      </header>
      <p className="mx-auto hidden max-w-6xl justify-between border-b border-slate-400 px-4 pb-2 text-sm print:flex">
        <strong>I. E. Ejemplo · Documento reservado</strong>
        <span>Impreso el {fechaHora(new Date())}</span>
      </p>
      <main className="mx-auto max-w-6xl space-y-6 px-4 pt-6 pb-24 md:pb-10 print:p-0">
        {children}
      </main>
    </>
  );
}
