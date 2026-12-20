import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  // Cada página pone su título delante: «INC-12 · Incidencias».
  title: { default: "Incidencias escolares", template: "%s · Incidencias" },
  description: "Sistema de incidencias escolares",
  icons: { icon: "/logo-bop.png", apple: "/logo-bop.png" },
};

export default function Raiz({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-PE" className="antialiased">
      <body className="min-h-dvh">{children}</body>
    </html>
  );
}
