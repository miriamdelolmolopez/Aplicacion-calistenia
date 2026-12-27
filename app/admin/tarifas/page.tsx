import { admin } from "@/lib/yo";
import Link from "next/link";
import { euro } from "@/lib/dia";
import { Fila, Lista, Tarjeta } from "../../ui";
import { Boton } from "../../Cliente";
import { borrarTarifa } from "./borrar";
import Ordenable from "../../Ordenar";
import CabTarifas from "./Cab";

// Clases sueltas y bonos mensuales, cada uno con lo que da.
export default async function Servicios() {
  const { db } = await admin("Tarifas");
  const [{ data }, { data: cred }, { data: discs }] = await Promise.all([
    db.from("tipos_bono").select("id, nombre, validez_dias, precio_centimos, activo, servicio, servicio2, bloque").eq("activo", true).not("nombre", "like", "Regalo · %").not("nombre", "like", "Prueba gratuita · %").order("orden").order("precio_centimos"),
    db.from("tarifa_creditos").select("tarifa_id, disciplina_id, creditos"),
    db.from("disciplinas").select("id, nombre"),
  ]);
  const nombre = new Map((discs ?? []).map((d) => [d.id as string, d.nombre as string]));
  const resumen = (id: string) => (cred ?? []).filter((c) => c.tarifa_id === id).map((c) => `${c.creditos} ${c.disciplina_id ? nombre.get(c.disciplina_id) : "libres"}`).join(" + ");
  const { data: apagadas } = await db.from("tipos_bono").select("id, nombre").eq("activo", false).not("nombre", "like", "Regalo · %").not("nombre", "like", "Prueba gratuita · %").order("nombre");
  const fila = (s: NonNullable<typeof data>[number]) => (
    <Tarjeta key={s.id} href={`/admin/tarifas/${s.id}`} t={s.nombre} s={`${euro(s.precio_centimos)} · ${s.servicio === "online" ? "Sin reservas" : (resumen(s.id) || "Sin créditos puestos") + (s.servicio2 === "online" ? " + plan online" : "")}`}>
      <Link href={`/admin/tarifas/${s.id}`}>Editar</Link>
      <form action={borrarTarifa}><input type="hidden" name="id" value={s.id} /><Boton clase="" confirma={`¿Eliminar «${s.nombre}»?`}>Eliminar</Boton></form>
    </Tarjeta>
  );
  const grupo = (t: string, f: (s: NonNullable<typeof data>[number]) => boolean) => {
    const l = (data ?? []).filter(f);
    return l.length ? <Ordenable antes={<h2>{t}</h2>} clase="" nombres={["Orden normal", "Orden inverso"]}>{l.map(fila)}</Ordenable> : null;
  };
  return (
    <>
      <CabTarifas actual="tarifas" />
      <Link className="b" href="/admin/tarifas/nuevo" style={{ display: "inline-block", marginBottom: 12 }}>+ Tarifa nueva</Link>
      {grupo("Clases sueltas", (s) => s.servicio !== "online" && s.bloque === "suelta")}
      {grupo("Bonos mensuales", (s) => s.servicio !== "online" && s.bloque !== "suelta")}
      {grupo("Sin reservas", (s) => s.servicio === "online")}
      {!!apagadas?.length && <details className="capsula"><summary>Apagados · {apagadas.length}</summary><Lista>{apagadas.map((s) => <Fila key={s.id} href={`/admin/tarifas/${s.id}`} t={s.nombre} />)}</Lista></details>}
    </>
  );
}
