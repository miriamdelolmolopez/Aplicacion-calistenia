"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import IconoBento from "../../inicio/IconoBento";
import type { CumpleBase } from "@/lib/informes";
import b from "../../inicio/bento.module.css";
import i from "./bentoInformes.module.css";

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const DIAS = ["L", "M", "X", "J", "V", "S", "D"];

const dos = (n: number) => String(n).padStart(2, "0");
const bisiesto = (a: number) => (a % 4 === 0 && a % 100 !== 0) || a % 400 === 0;

// Calendario grande de cumpleaños: un mes cada vez, con flechas, y al pulsar un día se ve quién cumple años.
export default function CumpleanosCalendario({ personas, hoy, selector }: { personas: CumpleBase[]; hoy: string; selector?: React.ReactNode }) {
  const [anio, setAnio] = useState(Number(hoy.slice(0, 4)));
  const [mes, setMes] = useState(Number(hoy.slice(5, 7))); // 1..12
  const [elegido, setElegido] = useState<number | null>(null);

  const diasMes = new Date(Date.UTC(anio, mes, 0)).getUTCDate();
  const huecos = (new Date(Date.UTC(anio, mes - 1, 1)).getUTCDay() + 6) % 7; // el lunes va primero

  // Quién cumple en cada día de este mes (el 29 de febrero pasa al 28 en los años que no son bisiestos).
  const porDia = useMemo(() => {
    const m = new Map<number, { id: string; nombre: string; edad: number }[]>();
    for (const p of personas) {
      if (p.mes !== mes) continue;
      const dia = p.mes === 2 && p.dia === 29 && !bisiesto(anio) ? 28 : p.dia;
      m.set(dia, [...(m.get(dia) ?? []), { id: p.id, nombre: p.nombre, edad: anio - p.anio }]);
    }
    return m;
  }, [personas, mes, anio]);
  const totalMes = [...porDia.values()].reduce((n, l) => n + l.length, 0);

  function mover(pasos: number) {
    const total = anio * 12 + (mes - 1) + pasos;
    setAnio(Math.floor(total / 12));
    setMes((total % 12) + 1);
    setElegido(null);
  }
  function irAHoy() {
    setAnio(Number(hoy.slice(0, 4)));
    setMes(Number(hoy.slice(5, 7)));
    setElegido(null);
  }
  const delDia = elegido ? (porDia.get(elegido) ?? []) : [];

  return (
    <section className={`${b.t} ${b.s4}`}>
      <div className={b.cabG}>
        <span className={b.eti}>
          <span className={b.ic}>
            <IconoBento n="regalo" />
          </span>
          <span style={{ textTransform: "capitalize" }}>
            Cumpleaños de {MESES[mes - 1]} {anio}
          </span>
          <span className={i.nPill}>{totalMes}</span>
        </span>
        {selector}
      </div>
      <div className={i.navCal}>
        <button type="button" onClick={() => mover(-1)} aria-label="Mes anterior">
          <IconoBento n="izq" s={16} />
        </button>
        <button type="button" onClick={irAHoy}>
          Hoy
        </button>
        <button type="button" onClick={() => mover(1)} aria-label="Mes siguiente">
          <IconoBento n="der" s={16} />
        </button>
      </div>
      <div className={i.cabSem} aria-hidden="true">
        {DIAS.map((d) => (
          <span key={d}>{d}</span>
        ))}
      </div>
      <div className={i.rejCal}>
        {Array.from({ length: huecos }, (_, k) => (
          <span key={`h${k}`} className={`${i.dCal} ${i.vacioC}`} />
        ))}
        {Array.from({ length: diasMes }, (_, k) => {
          const dia = k + 1;
          const lista = porDia.get(dia) ?? [];
          const esHoy = `${anio}-${dos(mes)}-${dos(dia)}` === hoy;
          return (
            <button
              key={dia}
              type="button"
              className={`${i.dCal} ${esHoy ? i.hoyC : ""} ${elegido === dia ? i.selC : ""}`}
              aria-pressed={elegido === dia}
              aria-label={`${dia} de ${MESES[mes - 1]}${lista.length ? `: ${lista.length} ${lista.length === 1 ? "cumpleaños" : "cumpleaños"}` : ""}`}
              onClick={() => setElegido(elegido === dia ? null : dia)}
            >
              <b>{dia}</b>
              {lista.slice(0, 2).map((p) => (
                <em key={p.id}>{p.nombre.split(" ")[0]}</em>
              ))}
              {lista.length > 2 && <small>+{lista.length - 2} más</small>}
              {lista.length > 0 && <span className={i.puntoC}>{lista.length}</span>}
            </button>
          );
        })}
      </div>
      <div className={i.detCal} aria-live="polite">
        {elegido === null ? (
          <p>Pulsa un día para ver quién cumple años.</p>
        ) : delDia.length === 0 ? (
          <p>
            <b>
              {elegido} de {MESES[mes - 1]}:
            </b>{" "}
            nadie cumple años.
          </p>
        ) : (
          <>
            <p>
              <b>
                {elegido} de {MESES[mes - 1]}
              </b>
            </p>
            <ul>
              {delDia.map((p) => (
                <li key={p.id}>
                  <Link href={`/admin/usuarios/${p.id}`}>{p.nombre}</Link>
                  <span>cumple {p.edad}</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </section>
  );
}
