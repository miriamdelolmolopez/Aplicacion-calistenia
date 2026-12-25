import { NIVELES, SECCIONES, type Permisos } from "./permisos";

// Tabla de permisos: una fila por sección, una columna por nivel.
export default function Matriz({ valores }: { valores: Permisos }) {
  return (
    <table className="matriz">
      <thead><tr><th>Sección</th>{NIVELES.map((n) => <th key={n.valor}>{n.texto}</th>)}</tr></thead>
      <tbody>
        {SECCIONES.map((s) => (
          <tr key={s}><td>{s}</td>{NIVELES.map((n) => <td key={n.valor}><input type="radio" name={"p_" + s} value={n.valor} defaultChecked={valores[s] === n.valor} aria-label={`${s}: ${n.texto}`} /></td>)}</tr>
        ))}
      </tbody>
    </table>
  );
}
