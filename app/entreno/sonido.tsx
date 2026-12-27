"use client";

import { useRef, useState, useSyncExternalStore } from "react";

// Pitidos del temporizador. El altavoz se recuerda en este móvil.
export function useSonido() {
  const guardado = useSyncExternalStore(() => () => {}, () => localStorage.getItem("sonido") !== "no", () => true);
  const [elegido, setElegido] = useState<boolean | null>(null);
  const suena = elegido ?? guardado;
  const audio = useRef<AudioContext | null>(null);
  // Hay que despertarlo desde un toque de la persona; si no, el móvil no deja sonar.
  const despertar = () => {
    try {
      audio.current ??= new AudioContext();
      void audio.current.resume();
    } catch {}
  };
  const pitar = (tono = 880, segundos = 0.12, volumen = 0.25) => {
    const c = audio.current;
    if (!suena || !c) return;
    const o = c.createOscillator();
    const g = c.createGain();
    o.frequency.value = tono;
    g.gain.value = volumen;
    o.connect(g).connect(c.destination);
    o.start();
    o.stop(c.currentTime + segundos);
  };
  const cambiar = () => {
    despertar();
    localStorage.setItem("sonido", suena ? "no" : "si");
    setElegido(!suena);
  };
  return { suena, cambiar, despertar, pitar };
}

export const Altavoz = ({ suena }: { suena: boolean }) => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4 9v6h4l5 4V5L8 9H4z" />
    <path d="M16.5 9a4 4 0 0 1 0 6M19 6.5a8 8 0 0 1 0 11" />
    {!suena && <path d="M3 3l18 18" strokeWidth="2.4" />}
  </svg>
);
