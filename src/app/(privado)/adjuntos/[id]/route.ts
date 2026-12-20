import { descargar } from "@/modulos/adjuntos";
import { idDeRuta, negar, usuarioActual } from "@/sesion";

export async function GET(_: Request, { params }: RouteContext<"/adjuntos/[id]">) {
  const u = await usuarioActual();
  const id = idDeRuta((await params).id);
  const a = await descargar(u, id);
  if (!a) return negar(u, { tabla: "adjunto", registroId: id });

  // Las imágenes se ven en el navegador; lo demás se descarga.
  const modo = a.formato.startsWith("image/") ? "inline" : "attachment";
  return new Response(new Uint8Array(a.contenido), {
    headers: {
      "Content-Type": a.formato,
      "Content-Disposition": `${modo}; filename*=UTF-8''${encodeURIComponent(a.nombre)}`,
      "Cache-Control": "private, no-store",
    },
  });
}
