// La foto de la persona y, si no tiene, las iniciales de su nombre y su primer apellido.
export function iniciales(nombre: string) {
  const p = nombre.split("@")[0].split(/[\s._-]+/).filter(Boolean);
  return ((p[0]?.[0] ?? "·") + (p[1]?.[0] ?? "")).toUpperCase();
}

export default function Avatar({ nombre, url, grande }: { nombre: string; url?: string | null; grande?: boolean }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <span className={"cara" + (grande ? " grande" : "")} aria-hidden="true">{url ? <img src={url} alt="" /> : iniciales(nombre)}</span>;
}
