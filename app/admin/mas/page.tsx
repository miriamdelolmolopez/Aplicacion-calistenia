import { redirect } from "next/navigation";
import { puede, yo, type Seccion } from "@/lib/yo";
import { leadsNuevos } from "@/lib/leadsNuevos";

const I: Record<string, string> = {
  gente: "M9 5a3 3 0 100 6 3 3 0 000-6zM2 20c1-4 4-5 7-5s6 1 7 5M16 5a3 3 0 010 6M18 15c2 .6 3.4 2 4 5",
  cal: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4",
  graf: "M4 20h16M7 16v-5M12 16V6M17 16v-8",
  yo: "M12 4a4 4 0 100 8 4 4 0 000-8zM4 21c1-4 5-6 8-6s7 2 8 6",
  rayo: "M13 3L5 14h6l-1 7 8-11h-6z",
  iman: "M6 4.5v9a6 6 0 0012 0v-9h-4v9a2 2 0 01-4 0v-9zM6 8.5h4M14 8.5h4",
  tarj: "M3 6h18v12H3zM3 10h18M6 15h4",
  pesa: "M6 7v10M18 7v10M3 10v4M21 10v4M6 12h12",
  saco: "M9 3h6l-2 4h-2zM11 7c-4 2-6.500 6-6.500 9.500S7 21 12 21s7.500-1 7.500-4.500S17 9 13 7zM14.200 12.300c-2-1.200-4.200.200-4.200 2.500s2.200 3.700 4.200 2.500M8.800 14h3.500M8.800 15.800h3.500",
  bolsa: "M5 8h14l-1 12H6zM9 8a3 3 0 016 0",
  aj: "M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4",
};

// Pantalla del móvil: las opciones que no caben en la barra de abajo, en tarjetas.
const OPCIONES: [string, string, string][] = [["/admin/leads", "Leads", "iman"], ["/admin/clientes", "Clientes", "gente"], ["/admin/reservas", "Reservas", "cal"], ["/admin/entreno", "Entrenamiento", "pesa"], ["/admin/tarifas", "Tarifas", "saco"], ["/admin/pagos", "Pagos", "tarj"], ["/admin/informes", "Informes", "graf"], ["/admin/equipo", "Equipo", "gente"], ["/admin/automatizaciones", "Automatizaciones", "rayo"], ["/admin/perfil", "Mi perfil", "yo"]];

export default async function Mas() {
  const q = await yo();
  if (!q.esAdmin && !q.equipo) redirect("/inicio");
  const opciones = OPCIONES.filter(([, texto]) => q.esAdmin || (texto !== "Mi perfil" && puede(q, texto as Seccion)));
  const nuevos = puede(q, "Leads") ? (await leadsNuevos()).length : 0;
  return (
    <>
      <h1>Más opciones</h1>
      <div className="mas">
        {!opciones.length && <p>Todavía no tienes ninguna sección asignada.</p>}
        {opciones.map(([href, texto, icono]) => (
          <a key={href} href={href} className="cuenta-rel"><svg viewBox="0 0 24 24" aria-hidden="true"><path d={I[icono]} /></svg>{texto}{texto === "Leads" && nuevos > 0 && <i className="cuenta">{nuevos}</i>}</a>
        ))}
      </div>
    </>
  );
}
