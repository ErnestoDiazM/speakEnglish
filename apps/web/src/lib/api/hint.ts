import { HintModelOutputSchema, type HintRequest, type HintResponse } from '@speak/shared';
import { ApiError } from './errors';
import { postJson, type ApiDeps } from './http';

/** POST /api/hint ("Si te trabas"). La respuesta se valida con el esquema compartido. */
export async function requestHint(
  request: HintRequest,
  signal?: AbortSignal,
  deps?: ApiDeps,
): Promise<HintResponse> {
  const response = await postJson('/api/hint', request, signal, deps);
  const parsed = HintModelOutputSchema.safeParse(await response.json().catch(() => null));
  if (!parsed.success) throw new ApiError(502, 'INVALID_RESPONSE');
  const { suggestion, note } = parsed.data;
  return note ? { suggestion, note } : { suggestion };
}
