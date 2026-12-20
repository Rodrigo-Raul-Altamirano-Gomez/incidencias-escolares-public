"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

export type EnlaceNav = readonly [ruta: string, texto: string];

/** Una incidencia abierta desde la bandeja se cuenta como parte de la bandeja. */
const deLaBandeja = (ruta: string) =>
  ruta === "/" || ruta.startsWith("/revisar") || /^\/incidencias\/\d/.test(ruta);

const esActual = (ruta: string, destino: string) =>
  destino === "/" ? deLaBandeja(ruta) : ruta === destino || ruta.startsWith(`${destino}/`);

function IconoNav({ ruta }: { ruta: string }) {
  switch (ruta) {
    case "/":
      return (
        <svg viewBox="0 0 24 24" aria-hidden="true" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.9">
          <path d="M4 6.5h16v11a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5v-11Z" />
          <path d="M4 13h4.5l1.5 2h4l1.5-2H20" />
        </svg>
      );
    case "/incidencias/nueva":
      return (
        <svg viewBox="0 0 24 24" aria-hidden="true" className="size-5" fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="12" cy="12" r="8.5" />
          <path d="M12 8.5v7M8.5 12h7" strokeLinecap="round" />
        </svg>
      );
    case "/asistencia":
      return (
        <svg viewBox="0 0 24 24" aria-hidden="true" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.9">
          <rect x="4.5" y="5" width="15" height="14.5" rx="2" />
          <path d="M8.5 3.5v3M15.5 3.5v3M4.5 9.5h15M9 14l2 2 4-4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "/atenciones":
      return (
        <svg viewBox="0 0 24 24" aria-hidden="true" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.9">
          <path d="M4 7a2 2 0 0 1 2-2h4l2 2h6a2 2 0 0 1 2 2v8.5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7Z" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 24 24" aria-hidden="true" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.9">
          <circle cx="6" cy="12" r="1.5" fill="currentColor" />
          <circle cx="12" cy="12" r="1.5" fill="currentColor" />
          <circle cx="18" cy="12" r="1.5" fill="currentColor" />
        </svg>
      );
  }
}

/**
 * Navegación adaptable:
 * - En escritorio (>= md): barra horizontal en la cabecera institucional + botón destacado «+ Registrar».
 * - En celular (< md): barra inferior fija con los accesos diarios del rol y menú desplegable «Más».
 */
export function Navegacion({ enlaces }: { enlaces: EnlaceNav[] }) {
  const ruta = usePathname();
  const menuMasRef = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    if (menuMasRef.current) menuMasRef.current.open = false;
  }, [ruta]);

  const escritorio = enlaces.filter(([r]) => r !== "/incidencias/nueva");

  // En móvil ponemos hasta 4 accesos directos; si sobran más de 1, agrupamos el resto en «Más».
  const principalesMovil = enlaces.slice(0, enlaces.length <= 4 ? 4 : 3);
  const secundariosMovil = enlaces.length <= 4 ? [] : enlaces.slice(3);
  const masActivo = secundariosMovil.some(([r]) => esActual(ruta, r));

  return (
    <>
      <nav
        aria-label="Principal"
        className="mx-auto hidden max-w-6xl items-center justify-between gap-4 px-4 pb-1 md:flex"
      >
        <ul className="flex flex-wrap items-center gap-1">
          {escritorio.map(([destino, texto]) => (
            <li key={destino}>
              <Link
                href={destino}
                aria-current={esActual(ruta, destino) ? "page" : undefined}
                className="flex min-h-10 items-center border-b-3 border-transparent px-3 text-sm text-white/80 transition-colors hover:text-white aria-[current=page]:border-amber-400 aria-[current=page]:font-semibold aria-[current=page]:text-white"
              >
                {texto}
              </Link>
            </li>
          ))}
        </ul>
        <Link
          href="/incidencias/nueva"
          aria-current={esActual(ruta, "/incidencias/nueva") ? "page" : undefined}
          className="mb-1.5 inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-white px-3.5 py-1.5 text-sm font-semibold text-marca shadow-2xs transition-colors hover:bg-amber-50"
        >
          <span aria-hidden="true" className="text-base leading-none">+</span>
          Registrar incidencia
        </Link>
      </nav>

      <nav
        aria-label="Principal móvil"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur-xs md:hidden print:hidden"
      >
        <ul className="mx-auto grid max-w-lg grid-flow-col auto-cols-fr px-1 pb-[env(safe-area-inset-bottom)]">
          {principalesMovil.map(([destino, texto]) => {
            const activo = esActual(ruta, destino);
            return (
              <li key={destino}>
                <Link
                  href={destino}
                  aria-current={activo ? "page" : undefined}
                  className={`flex min-h-14 flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-xs transition-colors ${
                    activo ? "font-semibold text-marca" : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <IconoNav ruta={destino} />
                  <span className="truncate">{texto}</span>
                </Link>
              </li>
            );
          })}
          {secundariosMovil.length > 0 && (
            <li className="relative">
              <details ref={menuMasRef} className="group">
                <summary
                  className={`flex min-h-14 list-none flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-xs [&::-webkit-details-marker]:hidden ${
                    masActivo ? "font-semibold text-marca" : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <IconoNav ruta="mas" />
                  <span>Más</span>
                </summary>
                <div className="absolute right-2 bottom-16 min-w-48 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg">
                  {secundariosMovil.map(([destino, texto]) => (
                    <Link
                      key={destino}
                      href={destino}
                      aria-current={esActual(ruta, destino) ? "page" : undefined}
                      className="flex min-h-11 items-center rounded-lg px-3 text-sm text-slate-700 hover:bg-slate-100 aria-[current=page]:bg-marca-suave aria-[current=page]:font-semibold aria-[current=page]:text-marca"
                    >
                      {texto}
                    </Link>
                  ))}
                </div>
              </details>
            </li>
          )}
        </ul>
      </nav>
    </>
  );
}
