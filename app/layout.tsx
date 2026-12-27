import Instalar from "./Instalar";
import CierraDesplegables from "./CierraDesplegables";
import Vistos from "./Vistos";
import { seccionDe } from "@/lib/secciones";
import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { cookies } from "next/headers";
import MenuPerfil from "./MenuPerfil";
import InvitaPush from "./InvitaPush";
import { leadsNuevos } from "@/lib/leadsNuevos";
import { puede, quien, type Seccion } from "@/lib/yo";
import { createAdminClient } from "@/lib/supabase/admin";
import { Aviso, Campana, Menu } from "./Cliente";
import "./globals.css";

export const metadata: Metadata = {
  title: "CalisCoach",
  description: "Calistenia y pino · Fuengirola",
  appleWebApp: { capable: true, title: "CalisCoach" },
  verification: { google: "ng6qurHBSBlnVr4Q7hCvbojrO7y7xfUnphpyztCoiII" },
};
export const viewport: Viewport = { themeColor: "#ffffff" };

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const q = await quien();
  const deEquipo = !!q && q.gestion;
  // Durante el alta no hay menú ni campana: solo la pantalla que toca.
  const enAlta = !!q && !deEquipo && (!q.completo || q.faltan.length > 0);
  const menu: [string, string, string, ("pc" | "movil")?][] = !q || enAlta ? [] : deEquipo
    ? ([["/admin/inicio", "Inicio", "casa"], ["/admin/leads", "Leads", "iman", "pc"], ["/admin/clientes", "Clientes", "gente"], ["/admin/reservas", "Reservas", "cal"], ["/admin/entreno", "Entrenamiento", "pesa", "pc"], ["/admin/tarifas", "Tarifas", "saco", "pc"], ["/admin/pagos", "Pagos", "tarj", "pc"], ["/admin/informes", "Informes", "graf", "pc"], ["/admin/equipo", "Equipo", "gente", "pc"], ["/admin/automatizaciones", "Automatizaciones", "rayo", "pc"], ["/admin/mas", "Más", "mas", "movil"]] as [string, string, string, ("pc" | "movil")?][]).filter(([, texto]) => texto === "Más" || texto === "Inicio" || puede(q, texto as Seccion))
    : [
        ["/inicio", q.t("Inicio", "Home"), "casa"],
        ...(q.reservas ? [["/clases", q.t("Reservas", "Bookings"), "cal"] as [string, string, string]] : []),
        ...(q.online ? [["/rutina", q.t("Entreno", "Training"), "pesa"] as [string, string, string]] : []),
        ["/perfil", q.t("Perfil", "Profile"), "yo"],
      ];
  const nuevos = deEquipo && q && puede(q, "Leads") ? (await leadsNuevos()).length : 0;
  const { data: avisos } = q ? await createAdminClient().from("notificaciones").select("tipo, enlace").eq("user_id", q.id).eq("leida", false).limit(500) : { data: [] };
  const sinLeer = avisos?.length ?? 0;
  // Cada aviso sin ver pone un 1 rojo en la sección donde está.
  const numeros: Record<string, number> = {};
  for (const a of avisos ?? []) {
    const s = seccionDe(a.tipo, a.enlace);
    if (s) numeros[s] = (numeros[s] ?? 0) + 1;
  }
  const pendientes = Object.keys(numeros);
  if (nuevos) numeros["/admin/leads"] = Math.max(nuevos, numeros["/admin/leads"] ?? 0);
  // En el móvil varias secciones están dentro de «Más»: su número sale ahí.
  if (deEquipo) numeros["/admin/mas"] = ["/admin/leads", "/admin/entreno", "/admin/tarifas", "/admin/pagos", "/admin/informes", "/admin/equipo", "/admin/automatizaciones"].reduce((n, s) => n + (numeros[s] ?? 0), 0);
  // Las peticiones de borrado se quedan marcadas en la foto de perfil hasta que se atienden.
  const borrados = deEquipo && q?.esAdmin ? (await createAdminClient().from("solicitudes_borrado").select("id", { count: "exact", head: true }).eq("atendida", false)).count ?? 0 : 0;
  const oscuro = (await cookies()).get("tema")?.value === "oscuro";
  const fotoPerfil = deEquipo && q?.foto ? (await createAdminClient().storage.from("avatares").createSignedUrl(q.foto, 3600)).data?.signedUrl ?? null : null;
  const letra = q ? ((await cookies()).get("letra")?.value ?? "n") : undefined;
  return (
    <html data-letra={letra} lang={q?.en ? "en" : "es"} data-tema={oscuro ? "oscuro" : "claro"}>
      <body className={deEquipo ? "adm" : undefined}>
        <main>
          {q && deEquipo && <MenuPerfil foto={fotoPerfil} inicial={(q.nombre[0] ?? "·").toUpperCase()} editar={q.esAdmin ? "/admin/perfil" : "/perfil"} oscuro={oscuro} borrados={borrados} />}
          {q && !enAlta && <Campana n={sinLeer} etiqueta={q.t("Avisos", "Notices")} />}
          {/* Primero los textos legales; las invitaciones salen después. */}
          {q && !enAlta && (deEquipo || !q.faltaFirmar) && <InvitaPush en={q.en} persona={q.id} />}
          {children}
        </main>
        {menu.length > 0 && <Menu items={menu} numeros={numeros} destinos={{ "/admin/reservas": "/admin/reservas?v=historial" }} />}
        <Suspense><Aviso /></Suspense>
        {q && (deEquipo || (q.completo && !q.faltaFirmar && !q.faltan.length)) && <Instalar en={q.en} persona={q.id} />}
        <CierraDesplegables />
        {pendientes.length > 0 && <Vistos pendientes={pendientes} />}
      </body>
    </html>
  );
}
