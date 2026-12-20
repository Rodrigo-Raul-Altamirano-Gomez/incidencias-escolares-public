import { createTransport } from "nodemailer";

/**
 * Envía un aviso. Devuelve false si no se pudo; nunca interrumpe la acción.
 * Con CORREO_RELE lo envía la cuenta de Google del colegio por HTTPS (README, «Avisos por correo»),
 * porque el plan gratuito de Render bloquea el correo directo. Si no, usa el Gmail del sistema.
 */
export async function enviar(para: string[], asunto: string, cuerpo: string): Promise<boolean> {
  const { CORREO_RELE: rele, CORREO_USUARIO: user, CORREO_CLAVE: clave } = process.env;
  if (para.length === 0 || !clave || (!rele && !user)) return false;
  try {
    if (rele) {
      const respuesta = await fetch(rele, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clave, para, asunto, cuerpo }),
        signal: AbortSignal.timeout(15_000),
      });
      const texto = (await respuesta.text()).trim();
      if (respuesta.ok && texto === "ok") return true;
      console.error("El relé de correo respondió:", respuesta.status, texto.slice(0, 100));
      return false;
    }
    const servidor = createTransport({
      service: "gmail",
      auth: { user, pass: clave },
      connectionTimeout: 10_000,
      socketTimeout: 10_000,
    });
    await servidor.sendMail({
      from: `Incidencias escolares <${user}>`,
      bcc: para,
      subject: asunto,
      text: cuerpo,
    });
    return true;
  } catch (e) {
    console.error("No se pudo enviar el correo:", (e as Error).message);
    return false;
  }
}
