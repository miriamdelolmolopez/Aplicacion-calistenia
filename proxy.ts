import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

// Rutas que solo puede ver quien ha iniciado sesión.
const PRIVADAS = ["/inicio", "/perfil", "/ajustes", "/pagos", "/cuenta", "/datos", "/crear-contrasena", "/admin", "/clases", "/rutina", "/entreno", "/progreso", "/saber-mas", "/aprende", "/ayuda", "/academia", "/biblioteca", "/tablon", "/notificaciones", "/chat", "/entrenador"];

export async function proxy(request: NextRequest) {
  let respuesta = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(lista) {
          lista.forEach(({ name, value }) => request.cookies.set(name, value));
          respuesta = NextResponse.next({ request });
          lista.forEach(({ name, value, options }) =>
            respuesta.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  // Renueva la sesión si hace falta y comprueba quién es (verifica la firma del token; no hace falta preguntar a Supabase).
  const { data: datosSesion } = await supabase.auth.getClaims();
  const user = datosSesion?.claims ?? null;

  const ruta = request.nextUrl.pathname;
  const esPrivada = PRIVADAS.some((p) => ruta === p || ruta.startsWith(p + "/"));

  if (user && ["/", "/entrar", "/registro"].includes(ruta) && !request.nextUrl.searchParams.has("error")) {
    const inicio = request.nextUrl.clone();
    inicio.pathname = "/inicio";
    inicio.search = "";
    return NextResponse.redirect(inicio);
  }

  if (!user && esPrivada) {
    const destino = request.nextUrl.clone();
    destino.pathname = "/entrar";
    destino.search = "";
    return NextResponse.redirect(destino);
  }

  return respuesta;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|.*\\.(?:png|jpg|jpeg|svg|ico|webp)$).*)",
  ],
};
