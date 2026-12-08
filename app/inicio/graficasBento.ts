// Gráficas del Inicio (líneas y columnas) dibujadas en SVG. Los estilos están en bento.module.css (.grafico + atributos data-*).
export type SerieGrafica = { n: string; d: number[]; c: string; dash?: boolean };
type Formato = (v: number) => string;

const SIN_ANIMACION = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

// Una sola actualización por fotograma, aunque el ratón envíe más eventos.
function limitar<E>(fn: (e: E) => void) {
  let pendiente = false;
  let ultimo: E;
  return (e: E) => {
    ultimo = e;
    if (pendiente) return;
    pendiente = true;
    requestAnimationFrame(() => {
      pendiente = false;
      fn(ultimo);
    });
  };
}

let contador = 0;
const sinPuntos = (n: number) => String(Math.round(n * 100) / 100);

function ejeY(mn: number, mx: number, fmt: Formato) {
  const dec = mx - mn > 8 ? 0 : 1;
  const k = Math.pow(10, dec);
  return [0, 1, 2, 3].map((j) => {
    const v = mn + ((mx - mn) * j) / 3;
    return { v, texto: fmt(Math.round(v * k) / k) };
  });
}

function conectar(el: HTMLElement, id: string, mover: (x: number, r: DOMRect, ancho: number) => void, salir: () => void, W: number) {
  const svg = el.querySelector("svg") as SVGSVGElement;
  const zona = el.querySelector(`[data-zona="${id}"]`) as SVGRectElement;
  let dentro = false;
  let r: DOMRect | null = null; // se mide una sola vez al entrar, no en cada movimiento
  const mueve = limitar((e: { x: number }) => {
    if (!dentro) return;
    const rect = r ?? (r = svg.getBoundingClientRect());
    mover(e.x, rect, W);
  });
  zona.addEventListener("mouseenter", () => {
    dentro = true;
    r = null;
  });
  zona.addEventListener("mousemove", (e) => mueve({ x: (e as MouseEvent).clientX }));
  zona.addEventListener("mouseleave", () => {
    dentro = false;
    r = null;
    salir();
  });
  const toque = (e: Event) => {
    const t = (e as TouchEvent).touches[0];
    if (t) mueve({ x: t.clientX });
  };
  zona.addEventListener(
    "touchstart",
    (e) => {
      dentro = true;
      r = null;
      toque(e);
    },
    { passive: true },
  );
  zona.addEventListener("touchmove", toque, { passive: true });
  zona.addEventListener("touchend", () => {
    dentro = false;
    salir();
  });
}

// Gráfica de líneas con curva suave (suav = 6 muy curva, más alto = más esquinas), ejes, relleno y cuadro que sigue al ratón.
export function dibujarLineas(el: HTMLElement, meses: string[], series: SerieGrafica[], fmt: Formato, opciones: { alto?: number; animar?: boolean; suav?: number } = {}) {
  const { alto = 230, suav = 13 } = opciones;
  const animar = !!opciones.animar && !SIN_ANIMACION();
  const id = `gl${++contador}`;
  const N = series[0].d.length;
  const W = Math.max(el.clientWidth, 260);
  const H = alto;
  const pl = 54, pr = 14, pt = 14, pb = 28;
  const todos = series.flatMap((s) => s.d);
  let mn = Math.min(...todos);
  let mx = Math.max(...todos);
  const pad = (mx - mn || mx || 1) * 0.2;
  mn = Math.max(0, mn - pad);
  mx += pad;
  const x = (i: number) => pl + (i * (W - pl - pr)) / (N - 1);
  const y = (v: number) => pt + (1 - (v - mn) / (mx - mn)) * (H - pt - pb);
  const curva = (d: number[]) => {
    const p = d.map((v, i) => [x(i), y(v)]);
    let s = `M${sinPuntos(p[0][0])},${sinPuntos(p[0][1])}`;
    for (let i = 0; i < p.length - 1; i++) {
      const a = p[i - 1] || p[i], b = p[i], c = p[i + 1], e = p[i + 2] || c;
      s += ` C${sinPuntos(b[0] + (c[0] - a[0]) / suav)},${sinPuntos(b[1] + (c[1] - a[1]) / suav)} ${sinPuntos(c[0] - (e[0] - b[0]) / suav)},${sinPuntos(c[1] - (e[1] - b[1]) / suav)} ${sinPuntos(c[0])},${sinPuntos(c[1])}`;
    }
    return s;
  };
  const salto = W / N < 30 ? 2 : 1;
  let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Gráfica de líneas">`;
  s += `<defs><linearGradient id="${id}a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${series[0].c}" stop-opacity=".25"/><stop offset="1" stop-color="${series[0].c}" stop-opacity="0"/></linearGradient></defs>`;
  for (const t of ejeY(mn, mx, fmt)) s += `<line data-rej x1="${pl}" x2="${W - pr}" y1="${y(t.v)}" y2="${y(t.v)}"/><text x="${pl - 8}" y="${y(t.v) + 4}" text-anchor="end">${t.texto}</text>`;
  meses.forEach((m, i) => {
    if (i % salto === 0) s += `<text x="${x(i)}" y="${H - 8}" text-anchor="middle">${m.slice(0, 3)}</text>`;
  });
  s += `<clipPath id="${id}c"><rect data-clip x="0" y="-10" width="${animar ? 0 : W}" height="${H + 20}"/></clipPath><g clip-path="url(#${id}c)">`;
  s += `<path d="${curva(series[0].d)} L${x(N - 1)},${y(mn)} L${x(0)},${y(mn)} Z" fill="url(#${id}a)"/>`;
  for (const se of series) s += `<path d="${curva(se.d)}" fill="none" stroke="${se.c}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" ${se.dash ? 'stroke-dasharray="5 5"' : ""}/>`;
  s += `</g><line data-guia x1="0" x2="0" y1="${pt}" y2="${H - pb}" style="opacity:0"/>`;
  series.forEach((se, j) => {
    s += `<circle data-punto="${j}" r="4.5" fill="var(--blanco)" stroke="${se.c}" stroke-width="2.4" style="opacity:0"/>`;
  });
  s += `<rect data-zona="${id}" x="${pl}" y="0" width="${W - pl - pr}" height="${H}" fill="transparent"/></svg><div data-tip></div>`;
  el.innerHTML = s;

  if (animar) {
    const cr = el.querySelector("[data-clip]") as SVGRectElement;
    const t0 = performance.now();
    const paso = (t: number) => {
      const u = Math.min(1, (t - t0) / 1100);
      cr.setAttribute("width", String(W * (1 - Math.pow(1 - u, 3))));
      if (u < 1 && cr.isConnected) requestAnimationFrame(paso);
    };
    requestAnimationFrame(paso);
  }

  const guia = el.querySelector("[data-guia]") as SVGLineElement;
  const tip = el.querySelector("[data-tip]") as HTMLElement;
  const puntos = [...el.querySelectorAll("[data-punto]")] as SVGCircleElement[];
  conectar(
    el,
    id,
    (cx, r, ancho) => {
      const esc = ancho / r.width;
      const px = (cx - r.left) * esc;
      const i = Math.max(0, Math.min(N - 1, Math.round((px - pl) / ((W - pl - pr) / (N - 1)))));
      guia.setAttribute("x1", String(x(i)));
      guia.setAttribute("x2", String(x(i)));
      guia.style.opacity = "1";
      series.forEach((se, j) => {
        puntos[j].setAttribute("cx", String(x(i)));
        puntos[j].setAttribute("cy", String(y(se.d[i])));
        puntos[j].style.opacity = "1";
      });
      tip.innerHTML = `<b>${meses[i]}</b>` + series.map((se) => `<div><i style="background:${se.c}"></i>${series.length > 1 ? se.n + ": " : ""}${fmt(se.d[i])}</div>`).join("");
      // El cuadro va al lado del punto (no encima) para no taparlo.
      const px2 = x(i) / esc;
      const izq = px2 > r.width / 2;
      tip.style.left = `${px2 + (izq ? -16 : 16)}px`;
      tip.style.transform = izq ? "translate(-100%,0)" : "translate(0,0)";
      tip.style.opacity = "1";
    },
    () => {
      guia.style.opacity = "0";
      tip.style.opacity = "0";
      puntos.forEach((p) => (p.style.opacity = "0"));
    },
    W,
  );
}

// Gráfica de columnas: una pareja de columnas por mes.
export function dibujarColumnas(el: HTMLElement, meses: string[], series: SerieGrafica[], fmt: Formato, opciones: { alto?: number } = {}) {
  const { alto = 230 } = opciones;
  const sinAnimar = SIN_ANIMACION();
  const id = `gc${++contador}`;
  const N = series[0].d.length;
  const W = Math.max(el.clientWidth, 260);
  const H = alto;
  const pl = 54, pr = 14, pt = 14, pb = 28;
  const mx = Math.max(...series.flatMap((x) => x.d), 1) * 1.12;
  const y = (v: number) => pt + (1 - v / mx) * (H - pt - pb);
  const bw = (W - pl - pr) / N;
  const salto = W / N < 30 ? 2 : 1;
  let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Gráfica de columnas">`;
  for (const t of ejeY(0, mx, fmt)) s += `<line data-rej x1="${pl}" x2="${W - pr}" y1="${y(t.v)}" y2="${y(t.v)}"/><text x="${pl - 8}" y="${y(t.v) + 4}" text-anchor="end">${t.texto}</text>`;
  s += `<rect data-banda x="0" y="${pt}" width="${bw}" height="${H - pt - pb}" rx="8" style="opacity:0"/>`;
  const gw = bw * 0.72;
  const w1 = gw / series.length - 2;
  for (let i = 0; i < N; i++) {
    series.forEach((se, j) => {
      const x0 = pl + i * bw + (bw - gw) / 2 + j * (w1 + 3);
      const top = y(se.d[i]);
      s += `<rect data-col x="${x0}" y="${top}" width="${Math.max(1, w1)}" height="${Math.max(0, H - pb - top)}" rx="4" fill="${se.c}" style="${se.dash ? "opacity:.4;" : ""}${sinAnimar ? "animation:none;" : `animation-delay:${i * 25}ms`}"/>`;
    });
    if (i % salto === 0) s += `<text x="${pl + i * bw + bw / 2}" y="${H - 8}" text-anchor="middle">${meses[i].slice(0, 3)}</text>`;
  }
  s += `<rect data-zona="${id}" x="${pl}" y="0" width="${W - pl - pr}" height="${H}" fill="transparent"/></svg><div data-tip></div>`;
  el.innerHTML = s;

  const banda = el.querySelector("[data-banda]") as SVGRectElement;
  const tip = el.querySelector("[data-tip]") as HTMLElement;
  conectar(
    el,
    id,
    (cx, r, ancho) => {
      const esc = ancho / r.width;
      const px = (cx - r.left) * esc;
      const i = Math.max(0, Math.min(N - 1, Math.floor((px - pl) / bw)));
      banda.setAttribute("x", String(pl + i * bw));
      banda.style.opacity = ".7";
      tip.innerHTML = `<b>${meses[i]}</b>` + series.map((se) => `<div><i style="background:${se.c}"></i>${series.length > 1 ? se.n + ": " : ""}${fmt(se.d[i])}</div>`).join("");
      const px2 = (pl + i * bw + bw / 2) / esc;
      const izq = px2 > r.width / 2;
      tip.style.left = `${px2 + (izq ? -16 : 16)}px`;
      tip.style.transform = izq ? "translate(-100%,0)" : "translate(0,0)";
      tip.style.opacity = "1";
    },
    () => {
      banda.style.opacity = "0";
      tip.style.opacity = "0";
    },
    W,
  );
}
