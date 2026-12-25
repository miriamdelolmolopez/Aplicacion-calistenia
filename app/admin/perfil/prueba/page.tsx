import { headers } from "next/headers";
import { admin } from "@/lib/yo";
import { estadoLinkPrueba } from "@/lib/pruebaLink";
import { Atras } from "../../../ui";
import { Boton } from "../../../Cliente";
import { accesos } from "../acciones";

export default async function Prueba() {
  await admin();
  const prueba = await estadoLinkPrueba();
  const h = await headers();
  const base = process.env.NEXT_PUBLIC_SITE_URL || `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;
  const boton = (que: string, texto: string, confirma?: string) => <form action={accesos}><input type="hidden" name="que" value={que} /><Boton clase="b s" confirma={confirma}>{texto}</Boton></form>;
  return (
    <>
      <Atras href="/admin/perfil" t="Mi perfil" />
      <h1>Clase de prueba gratis</h1>
      <p className="gris">Quien tenga este enlace puede reservar una clase de prueba.</p>
      {prueba.activo && prueba.codigo ? (
        <>
          <input className="in" readOnly aria-label="Enlace de prueba" defaultValue={`${base}/prueba?c=${prueba.codigo}`} style={{ marginBottom: 14 }} />
          <div className="linea">{boton("prueba_no", "Apagar enlace")}{boton("codigo", "Cambiar enlace", "El enlace anterior dejará de funcionar. ¿Seguir?")}</div>
        </>
      ) : boton("prueba_si", "Activar enlace de prueba")}
    </>
  );
}
