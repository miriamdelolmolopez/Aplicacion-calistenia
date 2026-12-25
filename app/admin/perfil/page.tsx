import { admin, yo } from "@/lib/yo";
import { createAdminClient } from "@/lib/supabase/admin";
import { Fila, Lista } from "../../ui";
import Foto from "../../perfil/Foto";

// Tu perfil: foto, datos, notificaciones, textos legales, seguridad y clase de prueba.
export default async function PerfilAdmin() {
  const { db } = await admin();
  const q = await yo();
  const foto = q.foto ? (await createAdminClient().storage.from("avatares").createSignedUrl(q.foto, 3600)).data?.signedUrl : null;
  const { count: borrados } = await db.from("solicitudes_borrado").select("id", { count: "exact", head: true }).eq("atendida", false);
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <div className="avatar">{foto ? <img src={foto} alt="" /> : (q.nombre[0] ?? "·").toUpperCase()}</div>
      <Foto en={false} url={foto} />
      <h1 className="centro">{q.nombre || "Mi perfil"}</h1>
      <Lista>
        <Fila t="Mis datos" href="/datos" />
        <Fila t="Datos del negocio" s="Lo que sale en las facturas" href="/admin/perfil/negocio" />
        <Fila t="Mis notificaciones" href="/perfil/avisos" />
        <Fila t="Textos legales" href="/admin/ajustes/textos" />
        <Fila t="Seguridad" s="Registro, copia de datos y borrados" href="/admin/perfil/seguridad" d={borrados ? <span className="pill mal">{borrados}</span> : undefined} />
        <Fila t="Clase de prueba gratis" href="/admin/perfil/prueba" />
      </Lista>
    </>
  );
}
