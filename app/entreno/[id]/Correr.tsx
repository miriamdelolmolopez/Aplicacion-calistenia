"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { descartarEntreno, finalizarEntreno, guardarSerie, valorarEntreno } from "../acciones";
import { medidaDe, objetivo, porEjercicio, type Medida, type Serie } from "@/lib/entreno-datos";
import { VALORACIONES } from "@/lib/valoraciones";
import VideoEjercicio from "../../VideoEjercicio";
import { Altavoz, useSonido } from "../sonido";
import type { Serie as SerieDetalle } from "@/lib/programa";

const mmss = (s: number) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const num = (v: string) => (v.trim() === "" || !Number.isFinite(Number(v.replace(",", "."))) ? null : Number(v.replace(",", ".")));
const campo: Record<Medida, "reps" | "segundos" | "distancia_m"> = { reps: "reps", segundos: "segundos", distancia: "distancia_m" };

export default function Correr({ id, nombre, empezado, series, videos, detalle, en }: { id: string; nombre: string; empezado: string; series: Serie[]; videos: Record<string, string>; detalle: Record<string, SerieDetalle[]>; en: boolean }) {
  const t = (es: string, ing: string) => (en ? ing : es);
  const router = useRouter();
  const [lista, setLista] = useState(series);
  const grupos = porEjercicio(lista);
  const primero = porEjercicio(series).findIndex((g) => g.some((s) => !s.completada));
  const [i, setI] = useState(Math.max(0, primero));
  const [ahora, setAhora] = useState(0);
  const [descanso, setDescanso] = useState(0);
  const [crono, setCrono] = useState<{ acumulado: number; desde: number } | null>(null);
  const [prep, setPrep] = useState(5);
  const sonido = useSonido();
  const sonado = useRef({ crono: "", descanso: "" });
  const [error, setError] = useState("");
  const [ocupado, setOcupado] = useState(false);
  useEffect(() => {
    const tic = () => setAhora(Date.now());
    tic();
    const h = setInterval(tic, 200);
    return () => clearInterval(h);
  }, []);

  const grupo = grupos[i] ?? [];
  const uno = grupo[0];
  const medida = medidaDe(uno?.tipo ?? "");
  // Lo que ha puesto Miriam en esa serie, si cuadra con el objetivo de esta semana; si no, el objetivo general.
  const suyo = (x: Serie): SerieDetalle => {
    const d = detalle[x.item_id ?? ""]?.[x.numero - 1];
    const [min, max] = medida === "reps" ? [x.obj_reps_min, x.obj_reps_max] : medida === "segundos" ? [x.obj_segundos_min, x.obj_segundos_max] : [x.obj_distancia_m, null];
    const n = d ? parseFloat((medida === "reps" ? d.reps : medida === "segundos" ? d.tiempo : d.distancia) ?? "") : NaN;
    return d && min !== null && n >= min && n <= (max ?? min) ? d : {};
  };
  const metaDe = (x: Serie) => (medida === "reps" ? suyo(x).reps : medida === "segundos" ? suyo(x).tiempo : suyo(x).distancia) || objetivo(x, medida);
  const kgDe = (x: Serie) => num(suyo(x).asistencia ?? suyo(x).peso ?? "") ?? x.obj_peso_kg;
  // Si el objetivo es un número, ya sale escrito (se puede cambiar); si es un margen («8-12»), se ve en gris.
  const escrito = (meta: string) => (/^\d+$/.test(meta) ? meta : "");
  const extra = grupo.some((x) => suyo(x).asistencia) ? "asistencia" : "peso";
  const pausa = uno?.descanso_seg ?? 0;
  const total = ahora ? (ahora - Date.parse(empezado)) / 1000 : 0;
  const falta = descanso && ahora ? Math.ceil((descanso - ahora) / 1000) : 0;

  // Un pitido por segundo en las cuentas atrás, un tic mientras cuenta y uno largo al acabar.
  useEffect(() => {
    if (!ahora) return;
    let c = "";
    if (crono?.desde) c = crono.desde > ahora ? `p${Math.ceil((crono.desde - ahora) / 1000)}` : `c${Math.floor((ahora - crono.desde) / 1000)}`;
    if (c !== sonado.current.crono) {
      if (c.startsWith("p")) sonido.pitar(880);
      else if (c === "c0" && sonado.current.crono.startsWith("p")) sonido.pitar(1320, 0.5);
      else if (c) sonido.pitar(600, 0.04, 0.12);
      sonado.current.crono = c;
    }
    const d = descanso && falta <= 3 && falta > -2 ? String(Math.max(0, falta)) : "";
    if (d !== sonado.current.descanso) {
      if (d === "0") sonido.pitar(1320, 0.5);
      else if (d) sonido.pitar(880);
      sonado.current.descanso = d;
    }
  });

  async function guardar(s: Serie, cambios: Partial<Serie>) {
    const n = { ...s, ...cambios, detalle: extra === "asistencia" ? "asistencia" : "" };
    setLista((l) => l.map((x) => (x.id === s.id ? n : x)));
    const r = await guardarSerie(s.id, { reps: n.reps, segundos: n.segundos, peso: n.peso_kg, distancia: n.distancia_m, detalle: n.detalle ?? "", rpe: null, completada: n.completada });
    setError(r.ok ? "" : t("No se ha guardado. Revisa la conexión.", "Not saved. Check your connection."));
  }

  async function terminar() {
    setOcupado(true);
    const r = await finalizarEntreno(id, total);
    if (r.ok) return router.refresh();
    setOcupado(false);
    setError(r.codigo === "sinSeries" ? t("Marca al menos una serie como hecha.", "Tick at least one set.") : t("No se ha podido finalizar.", "Could not finish."));
  }

  async function salir() {
    if (!window.confirm(t("¿Salir y borrar este entreno? Para seguirlo más tarde, pulsa Cancelar y cierra CalisCoach.", "Discard this workout? To continue later, press Cancel and close CalisCoach."))) return;
    await descartarEntreno(id);
    router.push("/rutina");
    router.refresh();
  }

  return (
    <>
      <div className="top">
        <button className="atras" type="button" onClick={salir}>‹ {t("Salir", "Exit")}</button>
        <b aria-label={t("Tiempo de entreno", "Workout time")}>{mmss(total)}</b>
        <span className="botones">
          <button type="button" aria-label={sonido.suena ? t("Quitar el sonido", "Mute") : t("Poner el sonido", "Unmute")} aria-pressed={!sonido.suena} onClick={sonido.cambiar}><Altavoz suena={sonido.suena} /></button>
          <button type="button" aria-label={t("Cronómetro", "Stopwatch")} style={{ fontSize: 22 }} onClick={() => { sonido.despertar(); setCrono(crono ? null : { acumulado: 0, desde: 0 }); }}>⏱</button>
        </span>
      </div>
      {crono && (
        <div className="crono">
          {crono.desde > ahora ? <><small>{t("Prepárate", "Get ready")}</small><b>{Math.ceil((crono.desde - ahora) / 1000)}</b></> : <b>{mmss(crono.acumulado + (crono.desde ? Math.max(0, ahora - crono.desde) / 1000 : 0))}</b>}
          <div className="previa">
            <small>{t("Cuenta atrás antes de empezar", "Countdown before starting")}</small>
            {[0, 3, 5, 10].map((n) => <button type="button" key={n} aria-pressed={prep === n} onClick={() => setPrep(n)}>{n ? `${n} s` : t("No", "Off")}</button>)}
          </div>
          <button type="button" className="b" onClick={() => {
            sonido.despertar();
            const ya = Date.now();
            setAhora(ya);
            setCrono(crono.desde ? { acumulado: crono.acumulado + Math.max(0, ya - crono.desde) / 1000, desde: 0 } : { ...crono, desde: ya + prep * 1000 });
          }}>{crono.desde ? t("Parar", "Stop") : t("Empezar", "Start")}</button>{" "}
          <button type="button" className="b x" onClick={() => setCrono({ acumulado: 0, desde: 0 })}>{t("A cero", "Reset")}</button>
        </div>
      )}
      <h1>{uno?.nombre_ejercicio}</h1>
      <small>{nombre} · {t("Ejercicio", "Exercise")} {i + 1} {t("de", "of")} {grupos.length} · {t("Descanso", "Rest")} {pausa} s</small>
      {falta > 0 && <p><span className="pill">{t("Descansa", "Rest")} {mmss(falta)}</span></p>}
      {uno?.nota_objetivo && <p><small>{uno.nota_objetivo}</small></p>}
      {videos[uno?.ejercicio_id ?? ""] && <div className="video-ej" key={uno.id}><VideoEjercicio url={videos[uno.ejercicio_id!]} titulo={uno.nombre_ejercicio} /></div>}
      <table>
        <thead><tr><th>{t("Serie", "Set")}</th><th>{medida === "reps" ? "Reps" : medida === "segundos" ? t("Segundos", "Seconds") : t("Metros", "Metres")}</th><th>{extra === "peso" ? "Kg" : t("Asist. kg", "Assist kg")}</th><th>{t("Hecho", "Done")}</th></tr></thead>
        <tbody>
          {grupo.map((s) => (
            <tr key={s.id} className={s.completada ? "hecha" : ""}>
              <td>{s.numero}</td>
              <td><input key={String(s[campo[medida]])} inputMode="numeric" aria-label={medida} defaultValue={s[campo[medida]] ?? escrito(metaDe(s))} placeholder={metaDe(s)} onBlur={(e) => guardar(s, { [campo[medida]]: num(e.target.value) })} /></td>
              <td><input key={`kg${s.peso_kg}`} inputMode="decimal" aria-label="kg" defaultValue={s.peso_kg ?? kgDe(s) ?? ""} placeholder={t("Libre", "Free")} onBlur={(e) => guardar(s, { peso_kg: num(e.target.value) })} /></td>
              <td><button type="button" className={"b " + (s.completada ? "ok" : "x")} aria-pressed={s.completada} aria-label={t("Serie hecha", "Set done")} onClick={() => {
                const hecha = !s.completada;
                const vacio = s[campo[medida]] === null ? num(metaDe(s).split("-")[0]) : s[campo[medida]];
                sonido.despertar();
                guardar(s, { completada: hecha, [campo[medida]]: vacio, peso_kg: s.peso_kg ?? kgDe(s) });
                const resto = num(suyo(s).resto ?? "") ?? pausa;
                setDescanso(hecha && resto ? Date.now() + resto * 1000 : 0);
              }}>✓</button></td>
            </tr>
          ))}
        </tbody>
      </table>
      {error && <p role="alert" className="pill mal">{error}</p>}
      {i < grupos.length - 1 ? (
        <button type="button" className="b ancho" onClick={() => { setDescanso(0); setI(i + 1); }}>{t("Siguiente ejercicio", "Next exercise")}</button>
      ) : (
        <button type="button" className="b ancho" disabled={ocupado} onClick={terminar}>{t("Finalizar", "Finish")}</button>
      )}
      {i > 0 && <button type="button" className="b x ancho" onClick={() => setI(i - 1)}>{t("Anterior", "Previous")}</button>}
    </>
  );
}

export function Valorar({ id, en, duracion }: { id: string; en: boolean; duracion: number }) {
  const t = (es: string, ing: string) => (en ? ing : es);
  const router = useRouter();
  const [cara, setCara] = useState("");
  const [esfuerzo, setEsfuerzo] = useState(0);
  const [error, setError] = useState("");
  return (
    <>
      <h1>{t("¡Entreno terminado!", "Workout done!")}</h1>
      <small>{t("Duración", "Duration")}: {mmss(duracion)}</small>
      <h2>{t("¿Cómo ha ido?", "How did it go?")}</h2>
      <div className="caras">{VALORACIONES.map((v) => <button type="button" key={v.valor} aria-pressed={cara === v.valor} onClick={() => setCara(v.valor)}><span>{v.cara}</span>{en ? v.en : v.es}</button>)}</div>
      <h2>{t("Esfuerzo (1 a 10)", "Effort (1 to 10)")}</h2>
      <div className="esf">{Array.from({ length: 10 }, (_, n) => <button type="button" key={n} aria-pressed={esfuerzo === n + 1} onClick={() => setEsfuerzo(n + 1)}>{n + 1}</button>)}</div>
      {error && <p className="pill mal" role="alert">{error}</p>}
      <button type="button" className="b ancho" disabled={!cara || !esfuerzo} onClick={async () => {
        const r = await valorarEntreno(id, cara, esfuerzo);
        if (!r.ok) return setError(t("No se ha guardado.", "Not saved."));
        router.push("/rutina?v=historial");
        router.refresh();
      }}>{t("Guardar", "Save")}</button>
    </>
  );
}
