"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { quitarFoto, subirFoto } from "./acciones";

// La foto se reduce en el móvil antes de subirla.
export default function Foto({ en, url }: { en: boolean; url?: string | null }) {
  const router = useRouter();
  const [estado, setEstado] = useState("");
  async function elegir(archivo: File) {
    setEstado(en ? "Uploading…" : "Subiendo…");
    try {
      const img = await createImageBitmap(archivo);
      const lado = Math.min(img.width, img.height);
      const lienzo = document.createElement("canvas");
      lienzo.width = lienzo.height = 400;
      lienzo.getContext("2d")!.drawImage(img, (img.width - lado) / 2, (img.height - lado) / 2, lado, lado, 0, 0, 400, 400);
      const blob = await new Promise<Blob>((ok) => lienzo.toBlob((b) => ok(b!), "image/jpeg", 0.85));
      const f = new FormData();
      f.set("foto", new File([blob], "foto.jpg", { type: "image/jpeg" }));
      const r = await subirFoto(f);
      setEstado(r.ok ? "" : en ? "Could not upload" : "No se ha podido subir");
      router.refresh();
    } catch {
      setEstado(en ? "Could not read that image" : "No se ha podido leer esa imagen");
    }
  }
  return (
    <p className="centro">
      <label className="atras">{en ? "Change photo" : "Cambiar foto"}<input type="file" accept="image/*" hidden onChange={(e) => e.target.files?.[0] && elegir(e.target.files[0])} /></label> {url && <> <a className="atras" href={url} target="_blank" rel="noreferrer">{en ? "View" : "Ver"}</a> <button type="button" className="atras" onClick={async () => { await quitarFoto(); router.refresh(); }}>{en ? "Remove" : "Quitar"}</button></>} <small>{estado}</small>
    </p>
  );
}
