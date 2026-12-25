// Zona horaria a partir del país y, si la ponen, de la ciudad. La primera de cada país es la de por defecto.
const ZONAS: Record<string, string> = {
  ES: "Europe/Madrid Atlantic/Canary Africa/Ceuta", AD: "Europe/Andorra", AR: "America/Buenos_Aires America/Cordoba", AT: "Europe/Vienna",
  AU: "Australia/Sydney Australia/Melbourne Australia/Brisbane Australia/Perth Australia/Adelaide Australia/Darwin Australia/Hobart", BE: "Europe/Brussels", BG: "Europe/Sofia",
  BO: "America/La_Paz", BR: "America/Sao_Paulo America/Manaus America/Fortaleza America/Recife America/Bahia", CA: "America/Toronto America/Vancouver America/Edmonton America/Winnipeg America/Halifax",
  CH: "Europe/Zurich", CL: "America/Santiago Pacific/Easter", CN: "Asia/Shanghai", CO: "America/Bogota", CR: "America/Costa_Rica", CU: "America/Havana", CY: "Asia/Nicosia",
  CZ: "Europe/Prague", DE: "Europe/Berlin", DK: "Europe/Copenhagen", DO: "America/Santo_Domingo", EC: "America/Guayaquil Pacific/Galapagos", EE: "Europe/Tallinn", EG: "Africa/Cairo",
  FI: "Europe/Helsinki", FR: "Europe/Paris", GB: "Europe/London", GR: "Europe/Athens", GT: "America/Guatemala", HN: "America/Tegucigalpa", HR: "Europe/Zagreb", HU: "Europe/Budapest",
  IE: "Europe/Dublin", IL: "Asia/Jerusalem", IN: "Asia/Calcutta", IS: "Atlantic/Reykjavik", IT: "Europe/Rome", JP: "Asia/Tokyo", KR: "Asia/Seoul", LT: "Europe/Vilnius",
  LU: "Europe/Luxembourg", LV: "Europe/Riga", MA: "Africa/Casablanca", MT: "Europe/Malta", MX: "America/Mexico_City America/Cancun America/Tijuana America/Monterrey America/Chihuahua America/Hermosillo",
  NI: "America/Managua", NL: "Europe/Amsterdam", NO: "Europe/Oslo", NZ: "Pacific/Auckland", PA: "America/Panama", PE: "America/Lima", PL: "Europe/Warsaw", PT: "Europe/Lisbon Atlantic/Azores Atlantic/Madeira",
  PY: "America/Asuncion", RO: "Europe/Bucharest", RS: "Europe/Belgrade", RU: "Europe/Moscow Asia/Yekaterinburg Asia/Novosibirsk Asia/Vladivostok", SE: "Europe/Stockholm", SI: "Europe/Ljubljana",
  SK: "Europe/Bratislava", SV: "America/El_Salvador", TR: "Europe/Istanbul", UA: "Europe/Kiev", US: "America/New_York America/Chicago America/Denver America/Phoenix America/Los_Angeles America/Anchorage Pacific/Honolulu",
  UY: "America/Montevideo", VE: "America/Caracas", ZA: "Africa/Johannesburg",
};

// Ciudades cuyo nombre no es el de la zona (sin acentos ni espacios).
const CIUDADES: Record<string, string> = {
  laspalmas: "Atlantic/Canary", laspalmasdegrancanaria: "Atlantic/Canary", grancanaria: "Atlantic/Canary", tenerife: "Atlantic/Canary", santacruzdetenerife: "Atlantic/Canary",
  lanzarote: "Atlantic/Canary", fuerteventura: "Atlantic/Canary", lapalma: "Atlantic/Canary", canarias: "Atlantic/Canary", melilla: "Africa/Ceuta",
  pontadelgada: "Atlantic/Azores", funchal: "Atlantic/Madeira",
  miami: "America/New_York", boston: "America/New_York", washington: "America/New_York", atlanta: "America/New_York", orlando: "America/New_York", nuevayork: "America/New_York",
  houston: "America/Chicago", dallas: "America/Chicago", austin: "America/Chicago", sanfrancisco: "America/Los_Angeles", seattle: "America/Los_Angeles", sandiego: "America/Los_Angeles", lasvegas: "America/Los_Angeles",
  ciudaddemexico: "America/Mexico_City", cdmx: "America/Mexico_City", guadalajara: "America/Mexico_City", montreal: "America/Toronto", ottawa: "America/Toronto", calgary: "America/Edmonton",
  riodejaneiro: "America/Sao_Paulo", brasilia: "America/Sao_Paulo", canberra: "Australia/Sydney", moscu: "Europe/Moscow",
};

const limpio = (s: string) => s.normalize("NFD").toLowerCase().replace(/[^a-z]/g, "");
export const zonasDe = (pais: string) => ZONAS[pais]?.split(" ") ?? [];
export const paisDeZona = (zona: string) => Object.keys(ZONAS).find((p) => zonasDe(p).includes(zona));
export const TODAS = Object.values(ZONAS).flatMap((z) => z.split(" "));

export const PROVINCIAS = ("A Coruña|Álava|Albacete|Alicante|Almería|Asturias|Ávila|Badajoz|Barcelona|Burgos|Cáceres|Cádiz|Cantabria|Castellón|Ceuta|Ciudad Real|Córdoba|Cuenca|Girona|Granada|Guadalajara|Gipuzkoa|Huelva|Huesca|Illes Balears|Jaén|La Rioja|Las Palmas|León|Lleida|Lugo|Madrid|Málaga|Melilla|Murcia|Navarra|Ourense|Palencia|Pontevedra|Salamanca|Santa Cruz de Tenerife|Segovia|Sevilla|Soria|Tarragona|Teruel|Toledo|Valencia|Valladolid|Bizkaia|Zamora|Zaragoza").split("|");

// La población manda y luego la provincia; si no se reconocen, la del móvil cuando es de ese país; si no, la principal del país.
export function zonaPara(pais: string, lugares: string[], delMovil: string): string {
  const suyas = zonasDe(pais);
  for (const l of lugares.map(limpio).filter(Boolean)) {
    const porNombre = suyas.includes(CIUDADES[l]) ? CIUDADES[l] : suyas.find((z) => limpio(z.split("/").pop()!) === l);
    if (porNombre) return porNombre;
    // Una provincia de la península o Baleares: hora de Madrid, aunque el móvil diga otra.
    if (pais === "ES" && PROVINCIAS.some((p) => limpio(p) === l)) return "Europe/Madrid";
  }
  return suyas.includes(delMovil) ? delMovil : (suyas[0] ?? delMovil);
}
