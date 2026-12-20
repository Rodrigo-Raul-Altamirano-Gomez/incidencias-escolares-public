import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { eq } from "drizzle-orm";
import { registrar } from "@/bitacora";
import { db } from "@/db";
import * as esquema from "@/db/esquema";

const MINUTO = 60;

export const auth = betterAuth({
  database: drizzleAdapter(db, { provider: "pg", schema: esquema }),
  socialProviders: {
    google: {
      clientId: process.env.GOOGLE_CLIENT_ID ?? "",
      clientSecret: process.env.GOOGLE_CLIENT_SECRET ?? "",
      prompt: "select_account",
    },
  },
  user: {
    modelName: "usuario",
    fields: {
      name: "nombre",
      email: "correo",
      emailVerified: "correoVerificado",
      image: "imagen",
      createdAt: "creadoEn",
      updatedAt: "actualizadoEn",
    },
    // Columnas obligatorias propias. "input: false" impide que alguien las envíe.
    additionalFields: {
      personaId: { type: "number", input: false },
      funcion: { type: "string", input: false },
    },
  },
  session: {
    modelName: "sesion",
    // Vence a los 60 minutos sin uso; se renueva como mucho cada 5.
    expiresIn: 60 * MINUTO,
    updateAge: 5 * MINUTO,
  },
  verification: { modelName: "verificacion" },
  account: {
    modelName: "cuenta",
    updateAccountOnSignIn: false,
    // Los usuarios los crea el colegio, nunca ellos mismos: basta con que Google
    // confirme que el correo es suyo.
    accountLinking: { requireLocalEmailVerified: false },
  },
  databaseHooks: {
    user: {
      create: {
        // Nadie se registra solo. Llegar aquí significa que el correo no está en el sistema.
        before: async ({ email }) => {
          await registrar({ accion: "ingreso_rechazado", detalle: { correo: email } });
          return false;
        },
      },
    },
    account: {
      create: {
        // Solo interesa saber quién es: no se guardan las llaves de su cuenta de Google.
        before: async (cuenta) => ({
          data: { ...cuenta, accessToken: null, refreshToken: null, idToken: null },
        }),
      },
    },
    session: {
      create: {
        before: async ({ userId }) => {
          const u = await db.query.usuario.findFirst({
            where: eq(esquema.usuario.id, userId),
          });
          if (u?.activo) return;
          await registrar({ accion: "ingreso_rechazado", usuarioId: userId });
          return false;
        },
        after: async ({ userId }) => registrar({ accion: "ingreso", usuarioId: userId }),
      },
      delete: {
        after: async ({ userId }) => registrar({ accion: "salida", usuarioId: userId }),
      },
    },
  },
  disabledPaths: ["/update-user", "/link-social", "/unlink-account"],
  plugins: [nextCookies()],
});
