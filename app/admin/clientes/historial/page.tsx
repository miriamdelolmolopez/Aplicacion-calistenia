import { admin } from "@/lib/yo";
import { Atras } from "../../../ui";
import ListaCambios, { type Cambio } from "../../ListaCambios";

// Lo que hacen los clientes por su cuenta (reservas, cancelaciones, aceptar textos…).
export default async function HistorialClientes() {
  const q = await admin("Clientes");
  const { data: clientes } = await q.db.from("profiles").select("id").not("rol", "in", "(admin,coach)");
  let ids = (clientes ?? []).map((c) => c.id as string);
  if (q.equipo?.soloSusClientes) ids = ids.filter((id) => q.equipo!.clientes.has(id));
  const { data } = await q.db.from("registro_cambios").select("*").in("autor_id", ids).order("creado_en", { ascending: false }).limit(200);
  return (
    <>
      <Atras href="/admin/clientes" t="Clientes" />
      <h1>Historial de clientes</h1>
      <ListaCambios cambios={(data ?? []) as Cambio[]} />
    </>
  );
}
