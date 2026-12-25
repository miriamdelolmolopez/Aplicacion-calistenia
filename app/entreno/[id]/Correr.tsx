"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { descartarEntreno, finalizarEntreno, guardarSerie, valorarEntreno } from "../acciones";
import { medidaDe, objetivo, porEjercicio, type Medida, type Opciones, type Serie } from "@/lib/entreno-datos";
import { VALORACIONES } from "@/lib/valoraciones";
import VideoEjercicio from "../../VideoEjercicio";

const mmss = (s: number) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const num = (v: string) => (v.trim() === "" || !Number.isFinite(Number(v.replace(",", "."))) ? null : Number(v.replace(",", ".")));
const campo: Record<Medida, "reps" | "segundos" | "distancia_m"> = { reps: "reps", segundos: "segundos", distancia: "distancia_m" };

export default function Correr({ id, nombre, empezado, series, videos, opciones, en }: { id: string; nombre: string; empezado: string; series: Serie[]; videos: Record<string, string>; opciones: Opciones; en: boolean }) {
  const t = (es: string, ing: string) => (en ? ing : es);
  const router = useRouter();
  const [lista, setLista] = useState(series);
  const grupos = porEjercicio(lista);
  const primero = porEjercicio(series).findIndex((g) => g.some((s) => !s.completada));
  const [i, setI] = useState(Math.max(0, primero));
  const [ahora, setAhora] = useState(0);
  const [descanso, setDescanso] = useState(0);
  const [crono, setCrono] = useState<{ acumulado: number; desde: number } | null>(null);
  const [error, setError] = useState("");
  const [ocupado, setOcupado] = useState(false);
  useEffect(() => {
    const tic = () => setAhora(Date.now());
    tic();
    const h = setInterval(tic, 500);
    return () => clearInterval(h);
  }, []);

  const grupo = grupos[i] ?? [];
  const uno = grupo[0];
  const op = opciones[uno?.ejercicio_id ?? ""] ?? {};
  const medida = op.m ?? medidaDe(uno?.tipo ?? "");
  const extra = op.x ?? "peso";
  const pausa = op.d ?? uno?.descanso_seg ?? 0;
  const total = ahora ? (ahora - Date.parse(empezado)) / 1000 : 0;
  const falta = descanso && ahora ? Math.ceil((descanso - ahora) / 1000) : 0;

  async function guardar(s: Serie, cambios: Partial<Serie>) {
    const n = { ...s, ...cambios, detalle: extra === "asistencia" ? "asistencia" : "" };
    setLista((l) => l.map((x) => (x.id === s.id ? n : x)));
    const r = await guardarSerie(s.id, { reps: n.reps, segundos: n.segundos, peso: extra === "nada" ? null : n.peso_kg, distancia: n.distancia_m, detalle: n.detalle ?? "", rpe: null, completada: n.completada });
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
        <button type="button" aria-label={t("Cronómetro", "Stopwatch")} style={{ fontSize: 22 }} onClick={() => setCrono(crono ? null : { acumulado: 0, desde: 0 })}>⏱</button>
      </div>
      {crono && (
        <div className="crono">
          <b>{mmss(crono.acumulado + (crono.desde ? (ahora - crono.desde) / 1000 : 0))}</b>
          <button type="button" className="b" onClick={() => setCrono(crono.desde ? { acumulado: crono.acumulado + (Date.now() - crono.desde) / 1000, desde: 0 } : { ...crono, desde: Date.now() })}>{crono.desde ? t("Parar", "Stop") : t("Empezar", "Start")}</button>{" "}
          <button type="button" className="b x" onClick={() => setCrono({ acumulado: 0, desde: 0 })}>{t("A cero", "Reset")}</button>
        </div>
      )}
      <h1>{uno?.nombre_ejercicio}</h1>
      <small>{nombre} · {t("Ejercicio", "Exercise")} {i + 1} {t("de", "of")} {grupos.length} · {t("Descanso", "Rest")} {pausa} s</small>
      {falta > 0 && <p><span className="pill">{t("Descansa", "Rest")} {mmss(falta)}</span></p>}
      {uno?.nota_objetivo && <p><small>{uno.nota_objetivo}</small></p>}
      <table>
        <thead><tr><th>{t("Serie", "Set")}</th><th>{medida === "reps" ? "Reps" : medida === "segundos" ? t("Segundos", "Seconds") : t("Metros", "Metres")}</th>{extra !== "nada" && <th>{extra === "peso" ? "Kg" : t("Asist. kg", "Assist kg")}</th>}<th>{t("Hecho", "Done")}</th></tr></thead>
        <tbody>
          {grupo.map((s) => (
            <tr key={s.id} className={s.completada ? "hecha" : ""}>
              <td>{s.numero}</td>
              <td><input key={String(s[campo[medida]])} inputMode="numeric" aria-label={medida} defaultValue={s[campo[medida]] ?? ""} placeholder={objetivo(s, medida)} onBlur={(e) => guardar(s, { [campo[medida]]: num(e.target.value) })} /></td>
              {extra !== "nada" && <td><input inputMode="decimal" aria-label="kg" defaultValue={s.peso_kg ?? ""} placeholder={s.obj_peso_kg?.toString() ?? t("Libre", "Free")} onBlur={(e) => guardar(s, { peso_kg: num(e.target.value) })} /></td>}
              <td><button type="button" className={"b " + (s.completada ? "ok" : "x")} aria-pressed={s.completada} aria-label={t("Serie hecha", "Set done")} onClick={() => {
                const hecha = !s.completada;
                const vacio = s[campo[medida]] === null ? num(objetivo(s, medida).split("-")[0]) : s[campo[medida]];
                guardar(s, { completada: hecha, [campo[medida]]: vacio });
                setDescanso(hecha && pausa ? Date.now() + pausa * 1000 : 0);
              }}>✓</button></td>
            </tr>
          ))}
        </tbody>
      </table>
      {videos[uno?.ejercicio_id ?? ""] && <details key={uno.id}><summary>▶ {t("Ver vídeo", "Watch video")}</summary><VideoEjercicio url={videos[uno.ejercicio_id!]} titulo={uno.nombre_ejercicio} /></details>}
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
