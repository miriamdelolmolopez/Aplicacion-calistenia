import Instalar from "./Instalar";
import CierraDesplegables from "./CierraDesplegables";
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
  const enAlta = !!q && !deEquipo && !q.completo;
  const menu: [string, string, string, ("pc" | "movil")?][] = !q || enAlta ? [] : deEquipo
    ? ([["/admin/inicio", "Inicio", "casa"], ["/admin/leads", "Leads", "iman", "pc"], ["/admin/clientes", "Clientes", "gente"], ["/admin/reservas", "Reservas", "cal"], ["/admin/entreno", "Entrenamiento", "pesa", "pc"], ["/admin/tarifas", "Tarifas", "saco", "pc"], ["/admin/pagos", "Pagos", "tarj", "pc"], ["/admin/informes", "Informes", "graf", "pc"], ["/admin/equipo", "Equipo", "gente", "pc"], ["/admin/automatizaciones", "Automatizaciones", "rayo", "pc"], ["/admin/mas", "Más", "mas", "movil"]] as [string, string, string, ("pc" | "movil")?][]).filter(([, texto]) => texto === "Más" || texto === "Inicio" || puede(q, texto as Seccion))
    : [
        ["/inicio", q.t("Inicio", "Home"), "casa"],
        ...(q.reservas ? [["/clases", q.t("Reservas", "Bookings"), "cal"] as [string, string, string]] : []),
        ...(q.online ? [["/rutina", q.t("Entreno", "Training"), "pesa"] as [string, string, string]] : []),
        ["/perfil", q.t("Perfil", "Profile"), "yo"],
      ];
  const nuevos = deEquipo && q && puede(q, "Leads") ? (await leadsNuevos()).length : 0;
  // En el móvil «Leads» está dentro de «Más»: el número sale ahí.
  const numeros: Record<string, number> = { "/admin/leads": nuevos, "/admin/mas": nuevos };
  const sinLeer = q ? (await createAdminClient().from("notificaciones").select("id", { count: "exact", head: true }).eq("user_id", q.id).eq("leida", false)).count ?? 0 : 0;
  const oscuro = (await cookies()).get("tema")?.value === "oscuro";
  const fotoPerfil = deEquipo && q?.foto ? (await createAdminClient().storage.from("avatares").createSignedUrl(q.foto, 3600)).data?.signedUrl ?? null : null;
  const letra = q ? ((await cookies()).get("letra")?.value ?? "n") : undefined;
  return (
    <html data-letra={letra} lang={q?.en ? "en" : "es"} data-tema={oscuro ? "oscuro" : "claro"}>
      <body className={deEquipo ? "adm" : undefined}>
        <main>
          {q && deEquipo && <MenuPerfil foto={fotoPerfil} inicial={(q.nombre[0] ?? "·").toUpperCase()} editar={q.esAdmin ? "/admin/perfil" : "/perfil"} oscuro={oscuro} />}
          {q && !enAlta && <Campana n={sinLeer} etiqueta={q.t("Avisos", "Notices")} />}
          {q && !enAlta && <InvitaPush en={q.en} />}
          {children}
        </main>
        {menu.length > 0 && <Menu items={menu} numeros={numeros} />}
        <Suspense><Aviso /></Suspense>
        {q && (deEquipo || (q.completo && !q.faltaFirmar)) && <Instalar en={q.en} />}
        <CierraDesplegables />
      </body>
    </html>
  );
}
