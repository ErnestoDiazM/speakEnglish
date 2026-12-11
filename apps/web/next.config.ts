import path from 'node:path';
import type { NextConfig } from 'next';

const isDev = process.env.NODE_ENV !== 'production';
const apiOrigin = new URL(process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001').origin;

/**
 * CSP estatica. Lo que se relaja y por que:
 * - script-src 'unsafe-inline': Next inyecta scripts en linea (arranque y payload RSC) y una CSP
 *   estatica no puede llevar nonce. La alternativa estricta (nonce por peticion con proxy.ts)
 *   obliga a renderizar TODAS las paginas en dinamico; se descarta mientras la app no pinte
 *   HTML del modelo: todo texto externo se renderiza como nodo de texto de React, nunca como HTML.
 * - 'unsafe-eval' y ws: solo en desarrollo (React/HMR).
 * - style-src 'unsafe-inline': next/font y Next emiten <style> en linea; Tailwind sale en un .css propio.
 * - connect-src: la propia web y el origen de la API (el navegador la llama directo).
 */
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  `connect-src 'self' ${apiOrigin}${isDev ? ' ws://localhost:* http://localhost:*' : ''}`,
  "media-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

const securityHeaders = [
  { key: 'Content-Security-Policy', value: contentSecurityPolicy },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  // El microfono solo para esta pagina; sin camara ni geolocalizacion.
  { key: 'Permissions-Policy', value: 'microphone=(self), camera=(), geolocation=()' },
  // Aisla la ventana de otros origenes (mitiga ataques tipo Spectre/XS-Leaks).
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
  // HSTS solo en produccion: en desarrollo (http://localhost) fijaria HTTPS en el navegador.
  ...(isDev
    ? []
    : [{ key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' }]),
];

const nextConfig: NextConfig = {
  output: 'standalone',
  // Sin `X-Powered-By: Next.js`: no anuncia el framework.
  poweredByHeader: false,
  outputFileTracingRoot: path.join(import.meta.dirname, '../../'),
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }];
  },
};

export default nextConfig;
