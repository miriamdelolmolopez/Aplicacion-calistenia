"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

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
        {lista.map((d) => <Link key={d.clave} href={`/legal/${d.clave}`} target="_blank" className="doc-legal"><span>{d.nombre}</span><span aria-hidden="true">›</span></Link>)}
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
