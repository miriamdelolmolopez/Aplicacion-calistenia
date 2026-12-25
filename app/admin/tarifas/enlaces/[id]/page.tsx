import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { admin } from "@/lib/yo";
import { Atras, Campo } from "../../../../ui";
import { Boton } from "../../../../Cliente";
import { borrarEnlace, guardarEnlace } from "../acciones";
import { usos } from "../datos";
import Copiar from "./Copiar";

const fecha = (i: string) => new Date(i).toLocaleDateString("es-ES", { timeZone: "Europe/Madrid", day: "numeric", month: "short", year: "numeric" });
const hora = (i: string) => new Date(i).toLocaleTimeString("es-ES", { timeZone: "Europe/Madrid", hour: "2-digit", minute: "2-digit" });

export default async function Enlace({ params }: { params: Promise<{ id: string }> }) {
  const { db } = await admin("Tarifas");
  const { id } = await params;
  const nuevo = id === "nuevo";
  const [{ data: e }, { data: tarifas }] = await Promise.all([
    nuevo ? Promise.resolve({ data: null }) : db.from("enlaces_prueba").select("*").eq("id", id).maybeSingle(),
    db.from("tipos_bono").select("id, nombre, validez_dias").eq("activo", true).eq("precio_centimos", 0).eq("requiere_pago", true).order("nombre"),
  ]);
  if (!nuevo && !e) notFound();
  const historial = nuevo ? [] : await usos(db, id);
  const h = await headers();
  const base = process.env.NEXT_PUBLIC_SITE_URL || `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;
  return (
    <>
      <Atras href="/admin/tarifas/enlaces" t="Enlaces de prueba" />
      <h1>{e?.nombre ?? "Enlace nuevo"}</h1>
      {e && (
        <>
          <Copiar enlace={`${base}/prueba?c=${e.codigo}`} />
          <div className="dos">
            <div className="tarj centro"><b style={{ fontSize: 24 }}>{historial.length}</b><br /><small className="gris">Usos</small></div>
            <div className="tarj centro"><b style={{ fontSize: 24 }}>{historial.filter((u) => u.pago).length}</b><br /><small className="gris">Conversiones</small></div>
          </div>
        </>
      )}
      {!tarifas?.length ? (
        <p>Primero crea una tarifa gratuita (con «Gratis» activado). <Link href="/admin/tarifas/nuevo">Crear tarifa ›</Link></p>
      ) : (
        <form action={guardarEnlace} className="tarj">
          {e && <input type="hidden" name="id" value={e.id} />}
          <Campo n="nombre" t="Nombre" v={e?.nombre} req maxLength={80} />
          <label className="c">Descripción (opcional)<textarea name="descripcion" rows={2} maxLength={300} defaultValue={e?.descripcion ?? ""} /></label>
          <label className="c">Qué regala<select name="tarifa" defaultValue={e?.tarifa_id}>{tarifas.map((t) => <option key={t.id} value={t.id}>{t.nombre} · {t.validez_dias} días</option>)}</select></label>
          <label className="onoff" style={{ margin: "6px 0 12px" }}><input type="checkbox" name="activo" defaultChecked={e?.activo ?? true} /><i /> Enlace activo</label>
          <Boton clase="b ancho">Guardar</Boton>
        </form>
      )}
      {e && (
        <>
          <h2>Historial</h2>
          {!historial.length && <p className="gris">Todavía no lo ha usado nadie.</p>}
          {historial.map((u) => {
            const dentro = (
              <>
                <span style={{ flex: 1, minWidth: 0 }}><b style={{ display: "block" }}>{u.nombre || u.email}</b><small className="gris">{fecha(u.creado_en)} · {hora(u.creado_en)}</small></span>
                <span className={"pill " + (u.pago ? "ok" : "n")}>{u.pago ? "Ha pagado" : "Sin pagar"}</span>
              </>
            );
            return u.user_id ? <Link className="pers" key={u.id} href={`/admin/clientes/${u.user_id}`}>{dentro}</Link> : <div className="pers" key={u.id}>{dentro}</div>;
          })}
          {!historial.length && <form action={borrarEnlace}><input type="hidden" name="id" value={e.id} /><Boton clase="atras" confirma="¿Eliminar este enlace?">Eliminar enlace</Boton></form>}
        </>
      )}
    </>
  );
}
