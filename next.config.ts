import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  allowedDevOrigins: ["127.0.0.1"], // solo en pruebas: permite abrir a la vez la vista de alumno/a y la de entrenadora
  // La versión publicada, para que la app instalada sepa si tiene que recargarse (ver ActualizadorApp).
  env: { NEXT_PUBLIC_BUILD: process.env.VERCEL_GIT_COMMIT_SHA ?? "dev" },
  // Direcciones antiguas que pueden venir dentro de un aviso.
  async redirects() {
    return [
      { source: "/clases/mis-reservas", destination: "/clases?v=mias", permanent: false },
      { source: "/notificaciones", destination: "/avisos", permanent: false },
      { source: "/cuenta", destination: "/perfil", permanent: false },
      { source: "/admin/usuarios/:id", destination: "/admin/clientes/:id", permanent: false },
    ];
  },
  async headers() {
    return [
      {
        // Fotos de ejemplo: el nombre lleva la versión (-v2), así que el móvil puede guardarlas un año.
        source: "/fotos/:ruta*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
    ];
  },
};

export default nextConfig;
