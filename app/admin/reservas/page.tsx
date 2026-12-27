import { admin } from "@/lib/yo";
import { hoy } from "@/lib/dia";
import { Pestanas } from "../../ui";
import { TABS_RESERVAS } from "./tabs";
import Reservas from "./Reservas";
import Horarios from "./Horarios";
import Fijos from "./Fijos";
import type { Tipo } from "./tipo";

export default async function Pagina({ searchParams }: PageProps<"/admin/reservas">) {
  const { db } = await admin("Reservas");
  const sp = await searchParams;
  const uno = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const v = uno("v") === "horarios" || uno("v") === "horario" ? "horarios" : uno("v") === "plantillas" ? "plantillas" : uno("v") === "fijos" ? "fijos" : "reservas";
  const esDia = (x: string) => (/^\d{4}-\d{2}-\d{2}$/.test(x) ? x : hoy());
  const { data: tiposData } = await db.from("tipos_clase").select("*").order("orden").order("nombre");
  const tipos = (tiposData ?? []) as Tipo[];
  const cabecera = (
    <>
      <h1>Reservas</h1>
      <Pestanas actual={v} items={TABS_RESERVAS} />
    </>
  );
  if (v === "horarios" || v === "plantillas") {
    const pub = uno("pp") ? { p: uno("pp"), d: uno("pd"), h: uno("ph"), n: uno("pn") } : null;
    return <>{cabecera}<Horarios modo={v} tipos={tipos} semana={esDia(uno("s"))} vista={uno("h")} plantilla={uno("p")} editar={uno("e")} editarHora={uno("eh")} nueva={uno("n")} nuevaH={uno("nh")} pub={pub} /></>;
  }
  if (v === "fijos") return <>{cabecera}<Fijos tipos={tipos} plantilla={uno("p")} /></>;
  const cid = uno("c");
  return <>{cid ? null : cabecera}<Reservas tipos={tipos} dia={esDia(uno("d"))} vista={uno("vista")} cid={cid} /></>;
}
