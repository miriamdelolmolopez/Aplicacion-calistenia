"use client";

import { useEffect, useRef, useState } from "react";
import { cadaTexto, PERIODOS } from "@/lib/periodos";

// «Así lo verá el cliente»: se va actualizando con lo que se escribe en el formulario.
export default function VistaPrevia() {
  const caja = useRef<HTMLElement>(null);
  const [v, setV] = useState<{ nombre: string; precio: string; pie: string; notas: string[]; incluye: string[] }>({ nombre: "", precio: "", pie: "", notas: [], incluye: [] });
  useEffect(() => {
    const form = caja.current?.closest("form");
    if (!form) return;
    const leer = () => {
      const f = new FormData(form);
      const t = (n: string) => String(f.get(n) ?? "").trim();
      const gratis = f.has("gratis");
      const euros = Number(t("precio").replace(",", ".")) || 0;
      const cobro = t("cobro");
      const fijo = PERIODOS.find((p) => p.v === cobro);
      const cada = fijo?.cada ?? (Number(t("cada")) || 1);
      const periodo = fijo?.periodo ?? t("periodo");
      const sus = !gratis && cobro !== "unico";
      const pagos = cobro === "unico" && !gratis ? Math.max(1, Number(t("num_pagos")) || 1) : 1;
      // Con un solo pago no se ofrece la prueba gratis.
      form.dataset.unico = cobro === "unico" && pagos === 1 ? "si" : "no";
      const notas: string[] = [];
      if (pagos > 1) notas.push(`En ${pagos} pagos de ${(euros / pagos).toFixed(2).replace(".", ",")} €, uno al mes`);
      const dura = t("dura") === "otra" ? t("dura_meses") : t("dura");
      if (sus) notas.push(dura ? `Se renueva durante ${dura} meses` : "Se renueva hasta que se cancele");
      if (!gratis && (sus || pagos > 1) && f.has("prueba")) notas.push(`Prueba gratis de ${t("prueba_dias")} días`);
      if (!gratis && f.has("cargo") && t("cargo_importe")) notas.push(`${t("cargo_concepto") || "Matrícula"}: ${t("cargo_importe")} €`);
      const incluye = !f.has("con_reservas") ? [] : [...form.querySelectorAll<HTMLInputElement>('input[name^="t_"]:checked')].map((x) => x.parentElement?.textContent?.trim() ?? "");
      const reservas = f.has("con_reservas");
      if (reservas && t("bloque") === "suelta") incluye.push(`Clases sueltas: ${t("c_suelta") || 1}`);
      if (reservas && !sus && t("validez_dias")) incluye.push(`${t("validez_dias")} días para gastar las clases`);
      if (f.has("con_online")) incluye.push(!sus && t("validez_online") ? `Plan online, ${t("validez_online")} días` : "Plan online");
      setV({ nombre: t("nombre"), precio: gratis ? "Gratis" : `${euros.toFixed(2).replace(".", ",")} €`, pie: gratis ? "" : sus ? cadaTexto(cada, periodo) : pagos > 1 ? "en total" : "pago único", notas, incluye });
    };
    leer();
    form.addEventListener("input", leer);
    form.addEventListener("change", leer);
    return () => { form.removeEventListener("input", leer); form.removeEventListener("change", leer); };
  }, []);
  return (
    <aside className="vista" ref={caja}>
      <small className="gris">Así lo verá el cliente</small>
      <div className="vista-tarj">
        <b>{v.nombre || "Nombre de la tarifa"}</b>
        <p><strong>{v.precio}</strong> <small>{v.pie}</small></p>
        {v.notas.map((n) => <p key={n}><small className="gris">{n}</small></p>)}
        {v.incluye.length > 0 && <ul>{v.incluye.map((n) => <li key={n}>{n}</li>)}</ul>}
        <span className="b ancho">Continuar con el pago</span>
      </div>
    </aside>
  );
}
