"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import TextoEnVentana from "../TextoEnVentana";

// Los textos legales, cada uno en su línea y con aspecto de enlace, para que se distingan bien.
export default function TextosAlta({ en }: { en: boolean }) {
  const [docs, setDocs] = useState<{ clave: string; nombre: string; firmar: boolean }[]>([]);
  useEffect(() => {
    createClient().from("documentos_legales").select("clave, nombre, firmar").eq("activo", true).order("orden")
      .then(({ data }) => setDocs(data ?? []));
  }, []);
  if (!docs.length) return null;
  const grupo = (firmar: boolean, titulo: string) => {
    const lista = docs.filter((d) => d.firmar === firmar);
    return !!lista.length && (
      <>
        <p><small className="gris">{titulo}</small></p>
        {lista.map((d) => <TextoEnVentana key={d.clave} clave={d.clave} nombre={d.nombre} en={en} clase="doc-legal" />)}
      </>
    );
  };
  return (
    <div>
      {grupo(true, en ? "You will read and accept these after creating your account:" : "Al crear tu cuenta tendrás que leer y aceptar:")}
      {grupo(false, en ? "For your information:" : "Para tu información:")}
    </div>
  );
}
