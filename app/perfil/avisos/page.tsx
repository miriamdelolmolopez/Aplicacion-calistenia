import { yo } from "@/lib/yo";
import { createAdminClient } from "@/lib/supabase/admin";
import { volver } from "@/lib/volver";
import { Atras } from "../../ui";
import { Boton } from "../../Cliente";
import { ActivarPush } from "./Push";
import { ADMIN, ALUMNO } from "./lista";

async function guardar(f: FormData) {
  "use server";
  const q = await yo();
  const db = createAdminClient();
  const avisos = q.esAdmin ? ADMIN : ALUMNO;
  const columnas: Record<string, boolean> = {};
  const { data } = await db.from("profiles").select("avisos_app").eq("id", q.id).single();
  const app: Record<string, boolean> = { ...((data?.avisos_app as Record<string, boolean>) ?? {}) };
  for (const a of avisos) {
    if (a.correo) columnas[a.correo] = f.has("c:" + a.correo);
    if (a.app) app[a.app] = f.has("a:" + a.app);
  }
  await db.from("profiles").update({ ...columnas, avisos_app: app }).eq("id", q.id);
  volver("/perfil/avisos", q.t("Guardado", "Saved"));
}

export default async function Avisos() {
  const q = await yo();
  const { t } = q;
  const avisos = q.esAdmin ? ADMIN : ALUMNO;
  const { data } = await createAdminClient().from("profiles").select("*").eq("id", q.id).single();
  const app = (data?.avisos_app ?? {}) as Record<string, boolean>;
  return (
    <>
      <Atras href={q.esAdmin ? "/admin/perfil" : "/perfil"} />
      <h1>{t("Notificaciones", "Notifications")}</h1>
      <form action={guardar}>
        <table>
          <thead><tr><th className="izq">{t("Aviso", "Notice")}</th><th>App</th><th>{t("Correo", "Email")}</th></tr></thead>
          <tbody>
            {avisos.map((a) => (
              <tr key={a.es}>
                <td className="izq">{q.en ? a.en : a.es}</td>
                <td>{a.fijo ? <input type="checkbox" checked disabled aria-label={`${a.es} en CalisCoach`} /> : a.app && <input type="checkbox" name={"a:" + a.app} defaultChecked={app[a.app] !== false} aria-label={`${a.es} en CalisCoach`} />}</td>
                <td>{a.fijo ? <input type="checkbox" checked disabled aria-label={`${a.es} por correo`} /> : a.correo && <input type="checkbox" name={"c:" + a.correo} defaultChecked={data?.[a.correo] !== false} aria-label={`${a.es} por correo`} />}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p><small>{t("La plaza liberada y la clase cancelada te avisan siempre.", "Freed spots and cancelled classes are always notified.")}</small></p>
        <Boton clase="b ancho">{t("Guardar", "Save")}</Boton>
      </form>
      <ActivarPush en={q.en} />
    </>
  );
}
