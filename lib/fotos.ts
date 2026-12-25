import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

// Dirección temporal de la foto de cada persona que la tenga.
export async function fotosDe(ids: (string | null | undefined)[]): Promise<Map<string, string>> {
  const unicos = [...new Set(ids.filter((x): x is string => !!x))];
  if (!unicos.length) return new Map();
  const db = createAdminClient();
  const { data } = await db.from("profiles").select("id, foto_path").in("id", unicos).not("foto_path", "is", null);
  const con = (data ?? []) as { id: string; foto_path: string }[];
  if (!con.length) return new Map();
  const { data: firmadas } = await db.storage.from("avatares").createSignedUrls(con.map((x) => x.foto_path), 3600);
  return new Map(con.flatMap((x, i) => (firmadas?.[i]?.signedUrl ? [[x.id, firmadas[i].signedUrl] as [string, string]] : [])));
}
