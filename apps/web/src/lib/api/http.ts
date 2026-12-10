import { API_URL } from '../config';
import { ApiError, isAbortError } from './errors';

/** Dependencias inyectables para pruebas: nunca se toca la red real en los tests. */
export interface ApiDeps {
  fetch?: typeof fetch;
  baseUrl?: string;
}

/** fetch contra la API. Lanza ApiError si no hay respuesta o si el estado no es 2xx. */
export async function apiRequest(
  path: string,
  init: RequestInit,
  { fetch: fetchImpl = fetch, baseUrl = API_URL }: ApiDeps = {},
): Promise<Response> {
  let response: Response;
  try {
    response = await fetchImpl(`${baseUrl}${path}`, init);
  } catch (error) {
    if (isAbortError(error)) throw error;
    throw new ApiError(0, 'NETWORK_ERROR');
  }
  if (!response.ok) throw await ApiError.fromResponse(response);
  return response;
}

export function postJson(
  path: string,
  body: unknown,
  signal: AbortSignal | undefined,
  deps?: ApiDeps,
  headers: Record<string, string> = {},
): Promise<Response> {
  return apiRequest(
    path,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(body),
      signal,
    },
    deps,
  );
}
