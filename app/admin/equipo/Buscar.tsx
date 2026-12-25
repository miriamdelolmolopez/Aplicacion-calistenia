"use client";

// Filtra las tarjetas de la pantalla según lo que se escribe.
export default function Buscar({ que }: { que: string }) {
  return (
    <input type="search" className="in" placeholder={`Buscar ${que}…`} aria-label={`Buscar ${que}`} style={{ marginBottom: 12, borderRadius: 99 }}
      onChange={(e) => {
        const q = e.target.value.trim().toLowerCase();
        document.querySelectorAll<HTMLElement>("[data-busca]").forEach((t) => { t.style.display = !q || t.textContent!.toLowerCase().includes(q) ? "" : "none"; });
      }} />
  );
}
