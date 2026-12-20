"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

/** Al cambiar de página avisa al servidor que la sesión sigue en uso, para que no venza. */
export function MantenerSesion() {
  const ruta = usePathname();
  useEffect(() => {
    fetch("/api/auth/get-session").catch(() => {});
  }, [ruta]);
  return null;
}
