/**
 * El navegador llama directo a la API (que restringe CORS a WEB_ORIGIN). Next sustituye estas
 * referencias en build: tienen que escribirse literalmente como `process.env.NEXT_PUBLIC_*`.
 */
export const API_URL = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001').replace(
  /\/+$/,
  '',
);

/** URL del repo publico; sin ella no se muestra el enlace "Ver codigo". */
export const REPO_URL: string | null = process.env.NEXT_PUBLIC_REPO_URL || null;

/** Perfil del autor en EasySolutions: enlace "Desarrollado por" de la cabecera. */
export const DEVELOPER_URL = 'https://easysolutions.cl/ernestodiaz';
