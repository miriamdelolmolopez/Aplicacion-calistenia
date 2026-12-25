// Gráficas sencillas de Informes (se dibujan en el servidor; no llevan código en el navegador).

export function AltasBajas({ serie }: { serie: { k: string; etiqueta: string; altas: number; bajas: number; activos: number }[] }) {
  const W = 760, H = 250, base = 150, pad = 28;
  const maxA = Math.max(1, ...serie.map((s) => s.altas)), maxB = Math.max(1, ...serie.map((s) => s.bajas));
  const maxAct = Math.max(1, ...serie.map((s) => s.activos)), minAct = Math.min(...serie.map((s) => s.activos));
  const paso = (W - pad * 2) / Math.max(1, serie.length);
  const ancho = Math.min(22, paso * 0.55);
  const x = (i: number) => pad + paso * i + paso / 2;
  const ya = (v: number) => 20 + (1 - (v - minAct) / Math.max(1, maxAct - minAct)) * 40;
  const cada = Math.ceil(serie.length / 12);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Altas y bajas del periodo" style={{ width: "100%", height: "auto" }}>
      <line x1={pad} x2={W - pad} y1={base} y2={base} stroke="#e1e4ea" />
      {maxAct > minAct && <polyline fill="none" stroke="#17181a" strokeWidth="2" points={serie.map((s, i) => `${x(i)},${ya(s.activos)}`).join(" ")} />}
      {serie.map((s, i) => (
        <g key={s.k}>
          <title>{`${s.etiqueta}: +${s.altas} altas, −${s.bajas} bajas, ${s.activos} activos`}</title>
          {s.altas > 0 && <><rect x={x(i) - ancho / 2} y={base - (s.altas / maxA) * 70} width={ancho} height={(s.altas / maxA) * 70} rx="4" fill="#1fa070" /><text x={x(i)} y={base - (s.altas / maxA) * 70 - 5} textAnchor="middle" fontSize="11" fontWeight="700" fill="#1fa070">+{s.altas}</text></>}
          {s.bajas > 0 && <><rect x={x(i) - ancho / 2} y={base + 2} width={ancho} height={(s.bajas / maxB) * 40} rx="4" fill="#e26666" /><text x={x(i)} y={base + (s.bajas / maxB) * 40 + 15} textAnchor="middle" fontSize="11" fontWeight="700" fill="#d14343">−{s.bajas}</text></>}
          {i % cada === 0 && <text x={x(i)} y={H - 6} textAnchor="middle" fontSize="10" fill="#8a8f98">{s.etiqueta}</text>}
        </g>
      ))}
    </svg>
  );
}

export function Barras({ filas }: { filas: { t: string; p: number; color?: string; extra?: string }[] }) {
  return (
    <div className="barras">
      {filas.map((f) => (
        <div key={f.t}>
          <p><span><i style={{ background: f.color ?? "#2563eb" }} />{f.t}</span><b>{f.p} %{f.extra ? ` · ${f.extra}` : ""}</b></p>
          <div className="pista"><div style={{ width: `${Math.min(100, f.p)}%`, background: f.color ?? "#2563eb" }} /></div>
        </div>
      ))}
      {!filas.length && <small className="gris">Sin datos en este periodo</small>}
    </div>
  );
}

export function Mapa({ horas, filas }: { horas: string[]; filas: { dia: string; vals: ({ v: number; n: number } | null)[] }[] }) {
  if (!filas.length) return <small className="gris">Sin clases dadas en este periodo</small>;
  // Días arriba, horas a la izquierda.
  return (
    <div className="mapa" style={{ gridTemplateColumns: `64px repeat(${filas.length}, minmax(0, 1fr))` }}>
      <span />{filas.map((f) => <b key={f.dia}>{f.dia.slice(0, 3)}<span className="dl">{f.dia.slice(3)}</span></b>)}
      {horas.map((h, i) => [<b key={h} className="d">{h}</b>, ...filas.map((f) => { const c = f.vals[i]; return (
        <span key={h + f.dia} className={c == null ? "vacia" : "c"} title={c ? `${c.n} ${c.n === 1 ? "clase" : "clases"}` : undefined} style={c == null ? undefined : { background: `rgba(37,99,235,${0.15 + (c.v / 100) * 0.85})`, color: c.v > 45 ? "#fff" : "#17181a" }}>{c == null ? "—" : <>{c.v} %<small>{c.n} {c.n === 1 ? "clase" : "clases"}</small></>}</span>
      ); })])}
    </div>
  );
}
