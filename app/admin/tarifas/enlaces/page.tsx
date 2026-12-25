import Link from "next/link";
import { admin } from "@/lib/yo";
import CabTarifas from "../Cab";
import { usos } from "./datos";

export default async function Enlaces() {
  const { db } = await admin("Tarifas");
  const [{ data }, todos] = await Promise.all([
    db.from("enlaces_prueba").select("id, nombre, descripcion, activo, tipos_bono(nombre)").order("creado_en"),
    usos(db),
  ]);
  return (
    <>
      <CabTarifas actual="enlaces" />
      <Link className="b" href="/admin/tarifas/enlaces/nuevo" style={{ display: "inline-block", marginBottom: 12 }}>+ Enlace nuevo</Link>
      {!data?.length && <p className="gris">Todavía no hay ningún enlace de prueba.</p>}
      {(data ?? []).map((e) => {
        const suyos = todos.filter((u) => u.enlace_id === e.id);
        const tarifa = (e.tipos_bono as unknown as { nombre: string } | null)?.nombre;
        return (
          <Link className="pers" key={e.id} href={`/admin/tarifas/enlaces/${e.id}`}>
            <span style={{ flex: 1, minWidth: 0 }}>
              <b style={{ display: "block" }}>{e.nombre}</b>
              <small className="gris" style={{ display: "block" }}>{tarifa}{e.descripcion ? ` · ${e.descripcion}` : ""}</small>
              <small>{suyos.length} {suyos.length === 1 ? "uso" : "usos"} · {suyos.filter((u) => u.pago).length} {suyos.filter((u) => u.pago).length === 1 ? "conversión" : "conversiones"}</small>
            </span>
            <span className={"pill " + (e.activo ? "ok" : "n")}>{e.activo ? "Activo" : "Apagado"}</span>
          </Link>
        );
      })}
    </>
  );
}
