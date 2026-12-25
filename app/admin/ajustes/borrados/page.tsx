import { anotar } from "@/lib/historial";
import Link from "next/link";
import { admin } from "@/lib/yo";
import { uuid, volver } from "@/lib/volver";
import { diaLargo } from "@/lib/dia";
import { Atras, Fila, Lista } from "../../../ui";
import { Boton } from "../../../Cliente";

async function atendida(f: FormData) {
  "use server";
  const { db } = await admin();
  const { error } = await db.from("solicitudes_borrado").update({ atendida: true }).eq("id", uuid(f, "id"));
  await anotar("Marcó una solicitud de borrado como atendida", { si: !error });
  volver("/admin/ajustes/borrados", error ? "No se ha podido guardar" : "Marcada como atendida");
}

export default async function Borrados() {
  const { db } = await admin();
  const { data } = await db.from("solicitudes_borrado").select("id, user_id, creada_en, profiles(nombre, apellidos, email)").eq("atendida", false).order("creada_en");
  const filas = (data ?? []) as unknown as { id: string; user_id: string; creada_en: string; profiles: { nombre: string | null; apellidos: string | null; email: string } | null }[];
  return (
    <>
      <Atras href="/admin/perfil/seguridad" t="Seguridad" />
      <h1>Solicitudes de borrado</h1>
      <p><small>Tienes un mes para responder. Abre la ficha para gestionar la cuenta y después márcala como atendida. Las facturas hay que conservarlas.</small></p>
      <Lista vacio="No hay solicitudes pendientes">
        {filas.map((x) => (
          <Fila key={x.id} t={<Link href={`/admin/clientes/${x.user_id}`}>{[x.profiles?.nombre, x.profiles?.apellidos].filter(Boolean).join(" ") || "Sin nombre"} ›</Link>}
            s={`${x.profiles?.email ?? ""} · pedida el ${diaLargo(x.creada_en)}`}
            d={<form action={atendida}><input type="hidden" name="id" value={x.id} /><Boton clase="b s" confirma="¿Ya has gestionado esta solicitud?">Atendida</Boton></form>} />
        ))}
      </Lista>
    </>
  );
}
