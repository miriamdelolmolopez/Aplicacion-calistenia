import { requireAdmin } from "@/lib/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import styles from "../admin.module.css";
import { ListaMiembros } from "./Equipo";
import { asegurarAdministrador } from "./rolAdministrador";
import type { Miembro, Rol } from "./permisos";

export const metadata = { title: "Miembros del equipo · Administración" };

export default async function MiembrosEquipo() {
  const { user } = await requireAdmin("equipo");
  await asegurarAdministrador(user.id);
  const admin = createAdminClient();
  const [{ data: miembros }, { data: roles }, { data: clientes }, { data: centros }] = await Promise.all([
    admin.from("equipo_miembros").select("*").eq("creado_por", user.id).order("nombre"),
    admin.from("equipo_roles").select("*").eq("creado_por", user.id).order("nombre"),
    admin.from("profiles").select("id, nombre, apellidos, email, rol, foto_path").neq("rol", "admin").order("nombre").limit(1000),
    admin.from("centros").select("*").eq("creado_por", user.id).order("nombre"),
  ]);
  const [{ data: enlaces }, { data: dondeEntrenan }] = await Promise.all([admin.from("centro_miembros").select("centro_id, miembro_id"), admin.from("cliente_centros").select("user_id, todos, centros")]);
  // Fotos (privadas): enlaces temporales solo para esta pantalla.
  const rutas = (clientes ?? []).map((c) => c.foto_path as string | null).filter((r): r is string => !!r);
  const { data: firmadas } = rutas.length ? await admin.storage.from("avatares").createSignedUrls(rutas, 3600) : { data: [] };
  const correos = (miembros ?? []).map((m) => String(m.email ?? "").toLowerCase()).filter(Boolean);
  const { data: coaches } = correos.length ? await admin.from("profiles").select("email").eq("es_coach", true).in("email", correos) : { data: [] };
  const sonCoach = new Set((coaches ?? []).map((c) => String(c.email ?? "").toLowerCase()));
  const centrosDe = new Map((dondeEntrenan ?? []).map((x) => [x.user_id as string, x]));
  return (
    <main className={styles.pagina}>
      <h1>Miembros del equipo</h1>
      <ListaMiembros
        miembros={(miembros ?? []).map((m) => ({ ...(m as Omit<Miembro, "centros">), da_clases: sonCoach.has(String(m.email ?? "").toLowerCase()), centros: (enlaces ?? []).filter((x) => x.miembro_id === m.id).map((x) => x.centro_id as string) }))}
        roles={(roles ?? []) as Rol[]}
        centros={centros ?? []}
        clientes={(clientes ?? []).map((c) => ({ email: (c.email as string) ?? "", tipo: c.rol === "invitado" ? "Invitado/a" : "Alumno/a", foto: firmadas?.find((f) => f.path === c.foto_path)?.signedUrl ?? null, todos: !!centrosDe.get(c.id as string)?.todos, centros: (centrosDe.get(c.id as string)?.centros as string[] | undefined) ?? [], id: c.id as string, nombre: [c.nombre, c.apellidos].filter(Boolean).join(" ") || (c.email as string) || "(sin nombre)" }))}
      />
    </main>
  );
}
