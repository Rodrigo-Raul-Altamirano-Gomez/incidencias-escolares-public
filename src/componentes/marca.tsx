/** Nombre del sistema y de la institución de ejemplo, con emblema SVG genérico. */
export function Marca() {
  return (
    <span className="flex items-center gap-2.5">
      <svg viewBox="0 0 32 32" aria-hidden="true" className="size-9 shrink-0">
        <rect width="32" height="32" rx="8" fill="currentColor" opacity="0.16" />
        <path
          d="M16 6.5 24 9.5v6.2c0 5-3.4 8.7-8 10.3-4.6-1.6-8-5.3-8-10.3V9.5l8-3Z"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinejoin="round"
        />
        <path
          d="M12.8 15.8 15 18l4.4-4.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <span className="leading-tight">
        <strong className="block text-sm font-semibold tracking-tight sm:text-base">
          Convivencia e incidencias
        </strong>
        <span className="block text-xs opacity-85">I. E. Ejemplo</span>
      </span>
    </span>
  );
}
