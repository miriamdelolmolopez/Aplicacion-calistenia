"use client";

import { useEffect, useRef } from "react";
import Sugerir from "./Sugerir";
import { paisDeZona, PROVINCIAS, TODAS, zonaPara } from "./zonas";

// «¿Cómo me has conocido?»: el valor que se guarda va en español; al lado, cómo se lee en inglés.
const CONOCIO: [string, string][] = [["Instagram", "Instagram"], ["TikTok", "TikTok"], ["YouTube", "YouTube"], ["Recomendación", "A friend"], ["Un cartel", "A poster"], ["Te conocí en persona", "Met you in person"]];
const PAISES = "ES AD AR AT AU BE BG BO BR CA CH CL CN CO CR CU CY CZ DE DK DO EC EE EG FI FR GB GR GT HN HR HU IE IL IN IS IT JP KR LT LU LV MA MT MX NI NL NO NZ PA PE PL PT PY RO RS RU SE SI SK SV TR UA US UY VE ZA".split(" ");

export function Conocio({ en, v }: { en: boolean; v?: string | null }) {
  const guardado = (v ?? "").split(", ").filter(Boolean);
  const otro = guardado.filter((x) => !CONOCIO.some(([c]) => c === x) && x !== "Otro").join(", ");
  return (
    <fieldset className="opciones">
      <legend>{en ? "How did you find me? (pick as many as you like)" : "¿Cómo me has conocido? (puedes marcar varias)"}</legend>
      <input type="hidden" name="conocio_visto" value="1" />
      {CONOCIO.map(([c, ing]) => <label key={c}><input type="checkbox" name="conocio" value={c} defaultChecked={guardado.includes(c)} /><span>{en ? ing : c}</span></label>)}
      <label><input type="checkbox" name="conocio_mas" value="si" defaultChecked={!!otro} /><span>{en ? "Other" : "Otro"}</span></label>
      <input className="in" name="conocio_otro" defaultValue={otro} maxLength={100} placeholder={en ? "Tell me" : "Escríbelo"} aria-label={en ? "Other" : "Otro"} />
    </fieldset>
  );
}

// País, provincia, población y zona horaria. La zona sale sola (del móvil o del lugar) y se puede cambiar.
export function Lugar({ en, pais, provincia, ciudad, zona, auto }: { en: boolean; pais?: string | null; provincia?: string | null; ciudad?: string | null; zona?: string | null; auto?: boolean }) {
  const elPais = useRef<HTMLSelectElement>(null);
  const laProvincia = useRef<HTMLInputElement>(null);
  const laCiudad = useRef<HTMLInputElement>(null);
  const laZona = useRef<HTMLSelectElement>(null);
  // Los municipios (la lista del INE) se cargan solo cuando hacen falta.
  const municipios = useRef<Record<string, string> | null>(null);
  const cargar = () => { if (!municipios.current) void import("./municipios").then((m) => { municipios.current = m.MUNICIPIOS; }); };
  const poblaciones = () => {
    if (elPais.current?.value !== "ES" || !municipios.current) return [];
    const sinTildes = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
    const puesta = sinTildes(laProvincia.current?.value ?? "");
    const suya = Object.keys(municipios.current).find((p) => sinTildes(p) === puesta);
    // Sin provincia reconocida, se busca en toda España (a partir de lo que se escriba).
    if (suya) return municipios.current[suya].split("|");
    return (laCiudad.current?.value.trim().length ?? 0) >= 2 ? Object.values(municipios.current).join("|").split("|") : [];
  };
  useEffect(cargar, []);
  const delMovil = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
  const calcular = () => {
    const p = elPais.current?.value;
    if (p) laZona.current!.value = zonaPara(p, [laCiudad.current!.value, laProvincia.current!.value], delMovil());
  };

  // En el alta, de entrada, lo que diga el móvil.
  useEffect(() => {
    if (!auto) return;
    if (!pais) elPais.current!.value = paisDeZona(delMovil()) ?? "ES";
    if (!zona) laZona.current!.value = zonaPara(elPais.current!.value, [], delMovil());
  }, [auto, pais, zona]);

  const nombres = new Intl.DisplayNames([en ? "en" : "es"], { type: "region" });
  const paises = PAISES.map((c) => [c, nombres.of(c) ?? c] as const).sort((a, b) => a[1].localeCompare(b[1]));
  const zonas = [...new Set([...Intl.supportedValuesOf("timeZone"), ...TODAS, ...(zona ? [zona] : [])])].sort();
  const sinDecir = <option value="">{en ? "Not stated" : "Sin decir"}</option>;
  return (
    <>
      <label className="c">{en ? "Country" : "País"}
        <select ref={elPais} name="pais" defaultValue={pais ?? (auto ? "ES" : "")} onChange={calcular} suppressHydrationWarning>{!auto && sinDecir}{paises.map(([c, n]) => <option key={c} value={c} suppressHydrationWarning>{n}</option>)}</select>
      </label>
      <label className="c">{en ? "Province or region" : "Provincia"}
        {/* Las sugerencias de provincia son las de España. */}
        <Sugerir entrada={laProvincia} opciones={() => (elPais.current?.value === "ES" ? PROVINCIAS : [])} onElegir={calcular} name="provincia" defaultValue={provincia ?? ""} maxLength={80} required={auto} />
      </label>
      <label className="c">{en ? "Town or city" : "Población"}
        <Sugerir entrada={laCiudad} opciones={poblaciones} onElegir={calcular} name="ciudad" defaultValue={ciudad ?? ""} maxLength={80} required={auto} />
      </label>
      <label className="c">{en ? "Time zone" : "Zona horaria"}
        <select ref={laZona} name="zona_horaria" defaultValue={zona ?? (auto ? "Europe/Madrid" : "")} suppressHydrationWarning>
          {!auto && sinDecir}
          {zonas.map((z) => <option key={z} value={z} suppressHydrationWarning>{z.replaceAll("_", " ")}</option>)}
        </select>
      </label>
    </>
  );
}
