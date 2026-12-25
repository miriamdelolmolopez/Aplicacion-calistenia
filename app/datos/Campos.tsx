import { Campo } from "../ui";

export type Datos = { nombre?: string | null; apellidos?: string | null; telefono?: string | null; fecha_nacimiento?: string | null; sexo?: string | null; contacto_emergencia_nombre?: string | null; contacto_emergencia_telefono?: string | null; como_conocio?: string | null };
const CONOCIO: [string, string][] = [["Instagram", "Instagram"], ["TikTok", "TikTok"], ["Google", "Google"], ["Recomendación", "A friend"], ["Me viste en el parque", "Saw you at the park"], ["Otro", "Other"]];
export const COLUMNAS = "nombre, apellidos, telefono, fecha_nacimiento, sexo, contacto_emergencia_nombre, contacto_emergencia_telefono, como_conocio";

// Los únicos datos personales que se piden.
export default function Campos({ d, en, req }: { d: Datos; en?: boolean; req?: boolean }) {
  const t = (es: string, ing: string) => (en ? ing : es);
  return (
    <>
      <div className="dos">
        <Campo n="nombre" t={t("Nombre", "First name")} v={d.nombre} req={req} maxLength={60} />
        <Campo n="apellidos" t={t("Apellidos", "Last name")} v={d.apellidos} req={req} maxLength={80} />
        <Campo n="telefono" t={t("Teléfono", "Phone")} v={d.telefono} type="tel" req={req} maxLength={20} />
        <Campo n="fecha_nacimiento" t={t("Fecha de nacimiento", "Date of birth")} v={d.fecha_nacimiento} type="date" req={req} />
      </div>
      <label className="c">{t("Sexo", "Sex")}
        <select name="sexo" defaultValue={d.sexo ?? ""} required={req}>
          <option value="">{t("Sin decir", "Not stated")}</option>
          <option value="mujer">{t("Mujer", "Female")}</option>
          <option value="hombre">{t("Hombre", "Male")}</option>
          <option value="otro">{t("Otro", "Other")}</option>
        </select>
      </label>
      <label className="c">{t("¿Cómo me has conocido?", "How did you find me?")}
        <select name="como_conocio" defaultValue={d.como_conocio ?? ""}>
          <option value="">{t("Sin decir", "Not stated")}</option>
          {d.como_conocio && !CONOCIO.some(([x]) => x === d.como_conocio) && <option value={d.como_conocio}>{d.como_conocio}</option>}
          {CONOCIO.map(([x, en2]) => <option key={x} value={x}>{t(x, en2)}</option>)}
        </select>
      </label>
      <h2>{t("Contacto de emergencia", "Emergency contact")}</h2>
      <div className="dos">
        <Campo n="contacto_emergencia_nombre" t={t("Nombre", "Name")} v={d.contacto_emergencia_nombre} req={req} maxLength={80} />
        <Campo n="contacto_emergencia_telefono" t={t("Teléfono", "Phone")} v={d.contacto_emergencia_telefono} type="tel" req={req} maxLength={20} />
      </div>
    </>
  );
}

export function leerDatos(f: FormData) {
  const v = (k: string, max: number) => String(f.get(k) ?? "").trim().slice(0, max) || null;
  const fecha = v("fecha_nacimiento", 10);
  const sexo = v("sexo", 10);
  return {
    ...(f.has("como_conocio") ? { como_conocio: v("como_conocio", 60) } : {}),
    nombre: v("nombre", 60), apellidos: v("apellidos", 80), telefono: v("telefono", 20),
    fecha_nacimiento: fecha && /^\d{4}-\d{2}-\d{2}$/.test(fecha) ? fecha : null,
    sexo: sexo && ["mujer", "hombre", "otro"].includes(sexo) ? sexo : null,
    contacto_emergencia_nombre: v("contacto_emergencia_nombre", 80), contacto_emergencia_telefono: v("contacto_emergencia_telefono", 20),
  };
}
