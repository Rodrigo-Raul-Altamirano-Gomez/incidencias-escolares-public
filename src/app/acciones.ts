"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/auth";

export async function ingresar() {
  const { url } = await auth.api.signInSocial({
    body: { provider: "google", callbackURL: "/", errorCallbackURL: "/ingresar" },
    headers: await headers(),
  });
  redirect(url ?? "/ingresar?error=google");
}

export async function salir() {
  await auth.api.signOut({ headers: await headers() });
  redirect("/ingresar");
}
