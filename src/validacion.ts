import { z } from "zod";
import { hoy } from "@/textos";

// Piezas comunes de los formularios. Los textos son los que ve la persona.

export const texto = (falta: string, maximo = 5000) =>
  z.string({ error: falta }).trim().min(1, falta).max(maximo, `Máximo ${maximo} caracteres`);
export const opcional = z.string().trim().max(500, "Texto demasiado largo").optional();
export const id = z.coerce.number({ error: "Falta elegir una opción" }).int().positive();
export const casilla = z.literal("on").optional().transform(Boolean);
export const fecha = z.iso.date("Fecha no válida");
export const fechaPasada = fecha.refine((f) => f <= hoy(), "La fecha no puede ser futura");
export const hora = z
  .string()
  .regex(/^\d{2}:\d{2}/, "Hora no válida")
  .optional();
