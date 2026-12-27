"use client";

import { useEffect, useRef, useState } from "react";
import Foto from "../perfil/Foto";
import { useIdioma } from "../useIdioma";
import { Conocio, Lugar } from "./Elegir";
import type { Datos } from "./Campos";
import type { Pantalla } from "@/lib/faltan";

// El alta, pantalla a pantalla, como al estrenar un móvil. Lo escrito se va guardando en el propio móvil
// (si se cierra, al volver sigue ahí) y se envía todo junto al terminar.
export default function Alta({ id, datos, foto, inicial, accion, solo }: { id: string; datos: Datos; foto: string | null; inicial: string; accion: (f: FormData) => Promise<void>; solo?: Pantalla[] }) {
  const [idioma, cambiar] = useIdioma();
  const en = idioma === "en";
  const t = (es: string, ing: string) => (en ? ing : es);
  const [paso, setPaso] = useState(0);
  const [enviando, setEnviando] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  // Con «solo», a quien ya estaba dentro: únicamente las pantallas de lo que le falta.
  const clave = solo ? `faltan:${id}` : `alta:${id}`;
  const [aviso, setAviso] = useState(false);

  // Se recupera lo que ya había escrito.
  useEffect(() => {
    try {
      const g = JSON.parse(localStorage.getItem(clave) ?? "null") as { paso: number; v: [string, string][] } | null;
      if (!g || !form.current) return;
      for (const el of Array.from(form.current.elements) as HTMLInputElement[]) {
        if (!el.name) continue;
        const valores = g.v.filter(([n]) => n === el.name).map(([, x]) => x);
        if (el.type === "checkbox") el.checked = valores.includes(el.value);
        else if (el.type !== "hidden" && valores.length) el.value = valores[0];
      }
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPaso(Math.min(g.paso, form.current.querySelectorAll("section").length - 1));
    } catch {}
  }, [clave]);

  const guardar = (n: number) => {
    try {
      localStorage.setItem(clave, JSON.stringify({ paso: n, v: [...new FormData(form.current!).entries()] }));
    } catch {}
  };

  const campo = (n: keyof Datos, etiqueta: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className="c">{etiqueta}<input name={n} defaultValue={(datos[n] as string | null) ?? ""} required {...props} /></label>
  );

  const todas: { id?: Pantalla; titulo: string; texto: string; contenido: React.ReactNode }[] = [
    {
      titulo: "Idioma · Language", texto: t("Elige en qué idioma quieres usar CalisCoach.", "Choose the language you want for CalisCoach."),
      contenido: (
        <div className="grandes">
          {([["es", "Español"], ["en", "English"]] as const).map(([v, n]) => <button type="button" key={v} className={"b ancho" + (idioma === v ? "" : " x")} aria-pressed={idioma === v} onClick={() => cambiar(v)}>{n}</button>)}
        </div>
      ),
    },
    {
      id: "nombre", titulo: t("Vamos a conocerte", "Let’s get to know you"), texto: solo ? "" : t("La foto es opcional.", "The photo is optional."),
      contenido: (
        <>
          {!solo && (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <div className="avatar">{foto ? <img src={foto} alt="" /> : inicial}</div>
              <Foto en={en} />
            </>
          )}
          {campo("nombre", t("Nombre", "First name"), { maxLength: 60, autoComplete: "given-name" })}
          {campo("apellidos", t("Apellidos", "Last name"), { maxLength: 80, autoComplete: "family-name" })}
        </>
      ),
    },
    { id: "nacimiento", titulo: t("¿Cuándo naciste?", "When were you born?"), texto: "", contenido: campo("fecha_nacimiento", t("Fecha de nacimiento", "Date of birth"), { type: "date" }) },
    {
      id: "sexo", titulo: t("Sexo", "Sex"), texto: "",
      contenido: (
        <label className="c">{t("Sexo", "Sex")}
          <select name="sexo" defaultValue={datos.sexo ?? ""} required>
            <option value="">{t("Elige", "Choose")}</option>
            <option value="mujer">{t("Mujer", "Female")}</option>
            <option value="hombre">{t("Hombre", "Male")}</option>
            <option value="otro">{t("Otro", "Other")}</option>
          </select>
        </label>
      ),
    },
    { id: "movil", titulo: t("Tu móvil", "Your mobile"), texto: t("Para poder avisarte si cambia algo.", "So I can reach you if something changes."), contenido: campo("telefono", t("Teléfono móvil", "Mobile number"), { type: "tel", maxLength: 20, autoComplete: "tel" }) },
    {
      id: "emergencia", titulo: t("Contacto de emergencia", "Emergency contact"), texto: t("A quién llamo si te pasa algo entrenando.", "Who to call if something happens while training."),
      contenido: (
        <>
          {campo("contacto_emergencia_nombre", t("Nombre", "Name"), { maxLength: 80 })}
          {campo("contacto_emergencia_telefono", t("Móvil", "Mobile"), { type: "tel", maxLength: 20 })}
        </>
      ),
    },
    { id: "lugar", titulo: t("¿Dónde vives?", "Where do you live?"), texto: "", contenido: <Lugar en={en} pais={datos.pais} provincia={datos.provincia} ciudad={datos.ciudad} zona={datos.zona_horaria} auto /> },
    { id: "conocio", titulo: t("Una última cosa", "One last thing"), texto: "", contenido: <Conocio en={en} v={datos.como_conocio} /> },
  ];
  const pantallas = solo ? todas.filter((p) => p.id && solo.includes(p.id)) : todas;
  const ultimo = pantallas.length - 1;

  // Solo se avanza si lo obligatorio de esta pantalla está relleno.
  const seguir = () => {
    const caja = form.current!.querySelectorAll("section")[paso];
    for (const el of Array.from(caja.querySelectorAll<HTMLInputElement>("input, select"))) {
      if (el.name !== "foto" && !el.reportValidity()) return;
    }
    // «¿Cómo me has conocido?»: al menos una respuesta.
    if (pantallas[paso].id === "conocio") {
      const f = new FormData(form.current!);
      const hay = f.has("conocio") || (f.has("conocio_mas") && !!String(f.get("conocio_otro") ?? "").trim());
      setAviso(!hay);
      if (!hay) return;
    }
    if (paso === ultimo) {
      setEnviando(true);
      form.current!.requestSubmit();
      return;
    }
    guardar(paso + 1);
    setPaso(paso + 1);
  };

  return (
    <form ref={form} action={accion} className="alta" noValidate onInput={() => guardar(paso)}
      onKeyDown={(e) => { if (e.key === "Enter" && (e.target as HTMLElement).tagName === "INPUT") { e.preventDefault(); seguir(); } }}>
      <div className="barra" aria-label={`${paso + 1}/${pantallas.length}`}><i style={{ width: `${((paso + 1) / pantallas.length) * 100}%` }} /></div>
      {pantallas.map((p, i) => (
        <section key={i} hidden={i !== paso}>
          <h1>{p.titulo}</h1>
          {solo && i === 0 && <p className="gris">{t("Me faltan unos datos tuyos. Solo será un momento.", "I am missing a few details. It only takes a moment.")}</p>}
          {p.texto && <p className="gris">{p.texto}</p>}
          {p.contenido}
        </section>
      ))}
      {aviso && pantallas[paso].id === "conocio" && <p role="alert">{t("Marca al menos una opción.", "Pick at least one option.")}</p>}
      <button type="button" className="b ancho" onClick={seguir} disabled={enviando}>{paso === ultimo ? t("Terminar", "Finish") : t("Siguiente", "Next")}</button>
      {paso > 0 && <button type="button" className="b x ancho" onClick={() => { guardar(paso - 1); setPaso(paso - 1); }}>{t("Atrás", "Back")}</button>}
    </form>
  );
}
