"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { quien } from "@/lib/yo";

export async function cambiarVista() {
  const q = await quien();
  if (!q?.equipo) redirect("/perfil");
  const almacen = await cookies();
  if (q.gestion) {
    almacen.delete("vista");
    redirect("/inicio");
  }
  almacen.set("vista", "gestion", { maxAge: 60 * 60 * 24 * 365, httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/" });
  redirect("/admin/inicio");
}
