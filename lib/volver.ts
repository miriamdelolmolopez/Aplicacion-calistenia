import "server-only";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";

// Tras guardar algo, se vuelve a la pantalla con un aviso corto.
export function volver(ruta: string, mensaje: string): never {
  revalidatePath("/", "layout");
  redirect(ruta + (ruta.includes("?") ? "&" : "?") + "m=" + encodeURIComponent(mensaje));
}

export const texto = (f: FormData, k: string, max = 200) => String(f.get(k) ?? "").trim().slice(0, max);
export const uuid = (f: FormData, k: string) => {
  const v = texto(f, k);
  if (!/^[0-9a-f-]{36}$/i.test(v)) throw new Error("Dato no válido");
  return v;
};
// Número entero dentro de un margen; vacío = null.
export const entero = (f: FormData, k: string, min = 0, max = 9999) => {
  const v = texto(f, k);
  if (v === "") return null;
  const n = Math.round(Number(v.replace(",", ".")));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : null;
};
