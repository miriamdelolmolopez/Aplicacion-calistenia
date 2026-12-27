import "server-only";
import type { Correo } from "./email";

export type Idioma = "es" | "en";

const ZONA = "Europe/Madrid";

export function escapar(texto: string): string {
  return texto
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function enlaceApp(ruta: string): string {
  const base = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");
  return base + ruta;
}

export function fechaHora(iso: string, idioma: Idioma): string {
  const f = new Intl.DateTimeFormat(idioma === "en" ? "en-GB" : "es-ES", {
    timeZone: ZONA,
    weekday: "long",
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
  return f;
}

export function soloFecha(iso: string, idioma: Idioma): string {
  return new Intl.DateTimeFormat(idioma === "en" ? "en-GB" : "es-ES", {
    timeZone: ZONA,
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(iso));
}

// Marco común con la marca: fondo gris claro, tarjeta blanca, botón azul cian.
function marco(opts: {
  idioma: Idioma;
  titulo: string;
  parrafos: string[];
  boton?: { texto: string; ruta: string };
}): { html: string; texto: string } {
  const pie =
    opts.idioma === "en"
      ? "You can reply to this email if you have any questions."
      : "Puedes responder a este correo si tienes cualquier duda.";
  const parrafosHtml = opts.parrafos
    .map((p) => `<p style="margin:0 0 14px;font-size:16px;line-height:1.5;">${p}</p>`)
    .join("");
  const botonHtml = opts.boton
    ? `<p style="margin:22px 0 6px;"><a href="${enlaceApp(opts.boton.ruta)}" style="display:inline-block;padding:12px 22px;background:#2563eb;color:#ffffff;text-decoration:none;border-radius:10px;font-size:16px;">${opts.boton.texto}</a></p>`
    : "";
  const html = `<!doctype html><html><body style="margin:0;padding:0;background:#f3f4f5;font-family:Arial,Helvetica,sans-serif;color:#1a1a1a;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f4f5;padding:24px 12px;"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:16px;padding:28px;">
<tr><td>
<p style="margin:0 0 6px;font-size:13px;letter-spacing:1px;text-transform:uppercase;color:#2563eb;">CalisCoach</p>
<h1 style="margin:0 0 18px;font-family:Arial,Helvetica,sans-serif;font-size:26px;font-weight:700;">${opts.titulo}</h1>
${parrafosHtml}${botonHtml}
<p style="margin:22px 0 0;font-size:13px;color:#6c757d;">${pie}</p>
</td></tr></table></td></tr></table></body></html>`;
  const texto = [opts.titulo, "", ...opts.parrafos.map((p) => p.replace(/<[^>]+>/g, "")), opts.boton ? `${opts.boton.texto}: ${enlaceApp(opts.boton.ruta)}` : ""]
    .join("\n")
    .trim();
  return { html, texto };
}

const abrir = (idioma: Idioma) => (idioma === "en" ? "Open CalisCoach" : "Abrir CalisCoach");

export type ClaseInfo = { nombre: string; empieza_en: string };

export function correoReserva(p: { para: string; idioma: Idioma; nombrePersona: string; clase: ClaseInfo }): Correo {
  const { idioma, clase } = p;
  const cuando = escapar(fechaHora(clase.empieza_en, idioma));
  const nombre = escapar(p.nombrePersona);
  const titulo = idioma === "en" ? "Your spot is booked" : "Tu plaza está reservada";
  const m = marco({
    idioma,
    titulo,
    parrafos:
      idioma === "en"
        ? [`Hi ${nombre}, you are booked into <strong>${escapar(clase.nombre)}</strong>.`, `<strong>${cuando}</strong>`, "If you cannot make it, cancel in CalisCoach in time so someone else can take your spot."]
        : [`Hola ${nombre}, ya tienes plaza en <strong>${escapar(clase.nombre)}</strong>.`, `<strong>${cuando}</strong>`, "Si no puedes venir, cancela desde CalisCoach a tiempo para que otra persona pueda coger tu plaza."],
    boton: { texto: abrir(idioma), ruta: "/clases" },
  });
  return { para: p.para, asunto: `${titulo} · ${clase.nombre}`, ...m };
}

// Confirmación de que la persona ha cancelado su reserva (opcional).
export function correoCancelacionAlumno(p: { para: string; idioma: Idioma; nombrePersona: string; clase: ClaseInfo; devuelta: boolean; recuperaHasta?: string | null }): Correo {
  const en = p.idioma === "en";
  const cuando = fechaHora(p.clase.empieza_en, p.idioma);
  const titulo = en ? "Booking cancelled" : "Reserva cancelada";
  const m = marco({
    idioma: p.idioma,
    titulo,
    parrafos: [
      en ? `You have cancelled your booking for <strong>${escapar(p.clase.nombre)}</strong> · <strong>${cuando}</strong>.` : `Has cancelado tu reserva de <strong>${escapar(p.clase.nombre)}</strong> · <strong>${cuando}</strong>.`,
      p.recuperaHasta
        ? en
          ? `You can rebook this class in another slot until ${fechaHora(p.recuperaHasta, "en")}.`
          : `Puedes recuperar esta clase en otro hueco hasta el ${fechaHora(p.recuperaHasta, "es")}.`
        : p.devuelta
        ? en
          ? "The class has been returned to your pass."
          : "Te hemos devuelto la clase a tu tarifa."
        : en
          ? "As it was cancelled outside the cancellation period, the class is not returned."
          : "Como la cancelaste fuera del plazo de cancelación, la clase no se devuelve.",
    ],
    boton: { texto: abrir(p.idioma), ruta: "/clases" },
  });
  return { para: p.para, asunto: `${titulo} · ${p.clase.nombre}`, ...m };
}

export function correoPlazaLiberada(p: { para: string; idioma: Idioma; nombrePersona: string; clase: ClaseInfo; horasPrioridad: number }): Correo {
  const { idioma, clase } = p;
  const cuando = escapar(fechaHora(clase.empieza_en, idioma));
  const nombre = escapar(p.nombrePersona);
  const titulo = idioma === "en" ? "A spot has opened up!" : "¡Se ha liberado una plaza!";
  const m = marco({
    idioma,
    titulo,
    parrafos:
      idioma === "en"
        ? [`Hi ${nombre}, a spot has opened in <strong>${escapar(clase.nombre)}</strong>, which you are waiting for.`, `<strong>${cuando}</strong>`, `People on the waiting list have priority for the first ${p.horasPrioridad} hours. Book it in CalisCoach before someone else does.`]
        : [`Hola ${nombre}, se ha liberado una plaza en <strong>${escapar(clase.nombre)}</strong>, que tenías en lista de espera.`, `<strong>${cuando}</strong>`, `Las personas en lista de espera tienen prioridad durante las primeras ${p.horasPrioridad} horas. Resérvala en CalisCoach antes de que lo haga otra persona.`],
    boton: { texto: abrir(idioma), ruta: "/clases" },
  });
  return { para: p.para, asunto: `${titulo} · ${clase.nombre}`, ...m };
}

export function correoClaseCancelada(p: {
  para: string;
  idioma: Idioma;
  nombrePersona: string;
  clase: ClaseInfo;
  motivo: string | null;
  devuelta: boolean;
  dias: number;
  enEspera: boolean;
  recuperaHasta?: string | null;
}): Correo {
  const { idioma, clase } = p;
  const cuando = escapar(fechaHora(clase.empieza_en, idioma));
  const nombre = escapar(p.nombrePersona);
  const motivo = p.motivo ? escapar(p.motivo) : null;
  const titulo = idioma === "en" ? "Class cancelled" : "Clase cancelada";
  const parrafos: string[] =
    idioma === "en"
      ? [`Hi ${nombre}, we are sorry: <strong>${escapar(clase.nombre)}</strong> on <strong>${cuando}</strong> has been cancelled.`]
      : [`Hola ${nombre}, lo sentimos: la clase <strong>${escapar(clase.nombre)}</strong> del <strong>${cuando}</strong> se ha cancelado.`];
  if (motivo) parrafos.push(idioma === "en" ? `Reason: ${motivo}` : `Motivo: ${motivo}`);
  if (!p.enEspera && p.recuperaHasta) {
    parrafos.push(idioma === "en" ? `You can rebook it in another slot until ${fechaHora(p.recuperaHasta, "en")}.` : `Puedes recuperarla en otro hueco hasta el ${fechaHora(p.recuperaHasta, "es")}.`);
  } else if (!p.enEspera && p.devuelta) {
    parrafos.push(idioma === "en" ? "The class has been returned to your pass." : "Te hemos devuelto la clase a tu bono.");
    if (p.dias > 0) {
      parrafos.push(
        idioma === "en"
          ? `We have also extended your pass by ${p.dias} ${p.dias === 1 ? "day" : "days"}.`
          : `Además, hemos ampliado tu bono ${p.dias} ${p.dias === 1 ? "día" : "días"}.`,
      );
    }
  }
  const m = marco({ idioma, titulo, parrafos, boton: { texto: abrir(idioma), ruta: "/clases" } });
  return { para: p.para, asunto: `${titulo} · ${clase.nombre}`, ...m };
}

export function correoBonoCaduca(p: { para: string; idioma: Idioma; nombrePersona: string; nombreBono: string; caduca: string; clasesRestantes: number; esOnline: boolean }): Correo {
  const { idioma } = p;
  const nombre = escapar(p.nombrePersona);
  const fecha = escapar(soloFecha(p.caduca, idioma));
  const titulo = idioma === "en" ? "Your pass is about to expire" : "Tu bono está a punto de caducar";
  const detalleEs = p.esOnline ? "" : ` Te quedan <strong>${p.clasesRestantes}</strong> ${p.clasesRestantes === 1 ? "clase" : "clases"}.`;
  const detalleEn = p.esOnline ? "" : ` You have <strong>${p.clasesRestantes}</strong> ${p.clasesRestantes === 1 ? "class" : "classes"} left.`;
  const m = marco({
    idioma,
    titulo,
    parrafos:
      idioma === "en"
        ? [`Hi ${nombre}, your <strong>${escapar(p.nombreBono)}</strong> expires on <strong>${fecha}</strong>.${detalleEn}`, "To renew it, get in touch with Miriam."]
        : [`Hola ${nombre}, tu <strong>${escapar(p.nombreBono)}</strong> caduca el <strong>${fecha}</strong>.${detalleEs}`, "Para renovarlo, ponte en contacto con Miriam."],
    boton: { texto: abrir(idioma), ruta: "/cuenta" },
  });
  return { para: p.para, asunto: titulo, ...m };
}

// Aviso para Miriam: alguien ha reservado una clase (siempre en español).
export function correoReservaParaAdmin(p: { para: string; persona: string; prueba: boolean; clase: ClaseInfo; apuntados: number; plazas: number }): Correo {
  const cuando = escapar(fechaHora(p.clase.empieza_en, "es"));
  const titulo = "Nueva reserva";
  const m = marco({
    idioma: "es",
    titulo,
    parrafos: [
      `<strong>${escapar(p.persona)}</strong> ha reservado <strong>${escapar(p.clase.nombre)}</strong>${p.prueba ? " (clase de prueba)" : ""}.`,
      `<strong>${cuando}</strong>`,
      `Ahora hay ${p.apuntados} de ${p.plazas} plazas ocupadas.`,
    ],
    boton: { texto: "Ver las reservas", ruta: "/admin/reservas" },
  });
  return { para: p.para, asunto: `${titulo} · ${p.clase.nombre}`, ...m };
}

// Aviso para Miriam: alguien ha cancelado su reserva (siempre en español).
export function correoCancelacionParaAdmin(p: { para: string; persona: string; clase: ClaseInfo; apuntados: number; plazas: number; devuelta: boolean }): Correo {
  const cuando = escapar(fechaHora(p.clase.empieza_en, "es"));
  const titulo = "Reserva cancelada";
  const m = marco({
    idioma: "es",
    titulo,
    parrafos: [
      `<strong>${escapar(p.persona)}</strong> ha cancelado su reserva de <strong>${escapar(p.clase.nombre)}</strong>.`,
      `<strong>${cuando}</strong>`,
      `Quedan ${p.apuntados} de ${p.plazas} plazas ocupadas.`,
      p.devuelta ? "Ha cancelado a tiempo: la clase se ha devuelto a su bono." : "Ha cancelado tarde: la clase no se ha devuelto.",
    ],
    boton: { texto: "Ver las reservas", ruta: "/admin/reservas" },
  });
  return { para: p.para, asunto: `${titulo} · ${p.clase.nombre}`, ...m };
}

// Aviso para Miriam: una persona pide que se borre su cuenta.
export function correoSolicitudBorrado(p: { para: string; nombre: string; correo: string }): Correo {
  const titulo = "Petición de borrado de cuenta";
  const m = marco({
    idioma: "es",
    titulo,
    parrafos: [
      `<strong>${escapar(p.nombre)}</strong> (${escapar(p.correo)}) ha pedido que se borre su cuenta.`,
      "Los pagos se conservan por la contabilidad; se borran sus datos personales. Cuando lo hayas hecho, márcala como atendida en el panel.",
    ],
    boton: { texto: "Ir al panel", ruta: "/admin" },
  });
  return { para: p.para, asunto: titulo, ...m };
}

// Aviso para Miriam (siempre en español).
export function correoMinimoNoAlcanzado(p: { para: string; clase: ClaseInfo; apuntados: number; minimo: number }): Correo {
  const cuando = escapar(fechaHora(p.clase.empieza_en, "es"));
  const titulo = "Una clase no llega al mínimo";
  const m = marco({
    idioma: "es",
    titulo,
    parrafos: [
      `<strong>${escapar(p.clase.nombre)}</strong> · <strong>${cuando}</strong>`,
      `Hay ${p.apuntados} ${p.apuntados === 1 ? "persona apuntada" : "personas apuntadas"} y el mínimo es ${p.minimo}.`,
      "Puedes cancelarla desde el panel si lo ves necesario (se devuelve la clase a todas las apuntadas).",
    ],
    boton: { texto: "Ir al panel de clases", ruta: "/admin/reservas" },
  });
  return { para: p.para, asunto: `${titulo} · ${p.clase.nombre}`, ...m };
}

// Enlace para elegir una contraseña nueva (recuperar contraseña o crear la primera). Lo generamos nosotros, así funciona
// aunque se abra desde la app de correo o desde otro navegador. Va en el idioma que tenía la pantalla al pedirlo.
export function correoRecuperacion(p: { para: string; idioma: Idioma; ruta: string }): Correo {
  const en = p.idioma === "en";
  const m = marco({
    idioma: p.idioma,
    titulo: en ? "Choose your password" : "Elige tu contraseña",
    parrafos: en
      ? ["Press the button to choose a new password for CalisCoach. The link works once and expires after a while.", "If you did not ask for this, you can ignore this email: your password stays the same."]
      : ["Pulsa el botón para elegir una contraseña nueva en CalisCoach. El enlace sirve una sola vez y caduca pasado un tiempo.", "Si no lo has pedido tú, ignora este correo: tu contraseña sigue igual."],
    boton: { texto: en ? "Choose my password" : "Elegir mi contraseña", ruta: p.ruta },
  });
  return { para: p.para, asunto: en ? "Choose your password · CalisCoach" : "Elige tu contraseña · CalisCoach", ...m };
}

// Invitación a la app: a una persona nueva (invitada) para que cree su cuenta, o a una alumna dada de alta para que elija su contraseña.
// Va en el idioma que se elige al darla de alta.
export function correoInvitacion(p: { para: string; alumno: boolean; ruta: string; idioma?: Idioma }): Correo {
  const en = p.idioma === "en";
  const titulo = en ? (p.alumno ? "Welcome" : "You are invited") : p.alumno ? "Te damos la bienvenida" : "Te invito a mi app";
  const m = marco({
    idioma: en ? "en" : "es",
    titulo,
    parrafos: en
      ? p.alumno
        ? [
            "Miriam del Olmo has signed you up to CalisCoach, There you book your classes and see your pass and progress.",
            "Press the button to choose your password and sign in. If you were not expecting this email, you can ignore it.",
          ]
        : [
            "Miriam del Olmo invites you to CalisCoach, Create your account to get started.",
            "Press the button to create your account. If you were not expecting this email, you can ignore it.",
          ]
      : p.alumno
        ? [
            "Miriam del Olmo te ha dado de alta en CalisCoach. Desde ahí reservas tus clases, ves tu bono y tu progreso.",
            "Pulsa el botón para elegir tu contraseña y entrar. Si no esperabas este correo, puedes ignorarlo.",
          ]
        : [
            "Miriam del Olmo te invita a CalisCoach. Crea tu cuenta para empezar.",
            "Pulsa el botón para crear tu cuenta. Si no esperabas este correo, puedes ignorarlo.",
          ],
    boton: { texto: en ? (p.alumno ? "Choose my password" : "Create my account") : p.alumno ? "Elegir mi contraseña" : "Crear mi cuenta", ruta: p.ruta },
  });
  return {
    para: p.para,
    asunto: en ? (p.alumno ? "Welcome to CalisCoach" : "You are invited to CalisCoach") : p.alumno ? "Te damos la bienvenida · CalisCoach" : "Te invito a CalisCoach",
    ...m,
  };
}

// Correo de una automatización: el texto lo escribe Miriam. Se pueden usar {nombre}, {fecha}, {clase},
// {bono}, {clases} y {regalo}; una línea en blanco separa párrafos.
export function correoAutomatico(p: {
  para: string;
  idioma: Idioma;
  asunto: string;
  mensaje: string;
  valores: Record<string, string>;
  ruta: string;
}): Correo {
  const poner = (t: string) => escapar(t).replace(/\{(\w+)\}/g, (c, k: string) => (k in p.valores ? escapar(p.valores[k]) : c));
  const titulo = poner(p.asunto);
  const parrafos = poner(p.mensaje)
    .split(/\n\s*\n/)
    .map((x) => x.trim().replace(/\n/g, "<br>"))
    .filter(Boolean);
  const m = marco({ idioma: p.idioma, titulo, parrafos, boton: { texto: abrir(p.idioma), ruta: p.ruta } });
  return { para: p.para, asunto: titulo.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"'), ...m };
}

// Anuncio del tablón (solo si Miriam marca «avisar por correo»).
export function correoAnuncio(p: { para: string; idioma: Idioma; titulo: string; texto: string; enlace: string | null }): Correo {
  const en = p.idioma === "en";
  const parrafos = p.texto
    .split(/\n\s*\n/)
    .map((x) => escapar(x.trim()).replace(/\n/g, "<br>"))
    .filter(Boolean);
  if (p.enlace && /^https?:\/\//i.test(p.enlace)) parrafos.push(`<a href="${escapar(p.enlace)}">${escapar(p.enlace)}</a>`);
  const m = marco({
    idioma: p.idioma,
    titulo: escapar(p.titulo),
    parrafos,
    boton: { texto: en ? "See the notice board" : "Ver el tablón", ruta: "/tablon" },
  });
  return { para: p.para, asunto: p.titulo, ...m };
}

// Correos cortos con un único enlace (oferta, pago, turno de lista de espera), con el mismo diseño.
export function correoSimple(p: { para: string; idioma: Idioma; asunto: string; frase: string; boton: { texto: string; ruta: string } }): Correo {
  const m = marco({ idioma: p.idioma, titulo: escapar(p.asunto), parrafos: [escapar(p.frase)], boton: p.boton });
  return { para: p.para, asunto: p.asunto, ...m };
}
