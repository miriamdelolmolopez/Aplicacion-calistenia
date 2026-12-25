import { headers } from "next/headers";
import { admin } from "@/lib/yo";
import { estadoLinkPrueba } from "@/lib/pruebaLink";
import { Atras } from "../../../ui";
import { Boton } from "../../../Cliente";
import { accesos, guardarPrueba } from "../acciones";
import { configPrueba, SERVICIOS_PRUEBA } from "@/lib/prueba";

export default async function Prueba() {
  await admin();
  const prueba = await estadoLinkPrueba();
  const c = await configPrueba();
  const h = await headers();
  const base = process.env.NEXT_PUBLIC_SITE_URL || `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;
  const boton = (que: string, texto: string, confirma?: string) => <form action={accesos}><input type="hidden" name="que" value={que} /><Boton clase="b s" confirma={confirma}>{texto}</Boton></form>;
  return (
    <>
      <Atras href="/admin/perfil" t="Mi perfil" />
      <h1>Prueba gratis</h1>
      <h2>Qué incluye</h2>
      <form action={guardarPrueba} className="tarj">
        <div className="dos">
          <label className="c">Créditos (clases)<input type="number" name="creditos" min={1} max={100} defaultValue={c.creditos ?? ""} placeholder="Sin límite" /></label>
          <label className="c">Tiempo (días)<input type="number" name="dias" min={1} max={365} defaultValue={c.dias ?? ""} placeholder="30" /></label>
        </div>
        <p><small>Pon créditos, días o las dos cosas.</small></p>
        {SERVICIOS_PRUEBA.map(([k, t]) => <label key={k} className="check"><input type="checkbox" name="servicio" value={k} defaultChecked={c.servicios.includes(k)} />{t}</label>)}
        <Boton clase="b ancho">Guardar</Boton>
      </form>
      <h2>Enlace</h2>
      <p className="gris">Quien tenga este enlace puede crear su cuenta y disfrutar de la prueba. Es una por persona.</p>
      {prueba.activo && prueba.codigo ? (
        <>
          <input className="in" readOnly aria-label="Enlace de prueba" defaultValue={`${base}/prueba?c=${prueba.codigo}`} style={{ marginBottom: 14 }} />
          <div className="linea">{boton("prueba_no", "Apagar enlace")}{boton("codigo", "Cambiar enlace", "El enlace anterior dejará de funcionar. ¿Seguir?")}</div>
        </>
      ) : boton("prueba_si", "Activar enlace de prueba")}
    </>
  );
}
