# ADR 0005: Persistencia de sesiones y resumen final

- Estado: Aceptado
- Fecha: 2026-12-10
- Amended by ADR 0006 (persistence is opt-in)

## Contexto

La demo es pública y no tiene cuentas. Hoy el historial vive solo en el navegador y se manda
completo en cada `POST /api/chat`. La Fase 4 debe guardar sesiones y entregar un resumen final.
Restricciones: MVC estricto (Prisma solo dentro de repositories), DTOs con class-validator, zod
para salidas del LLM, todo gratis (ADR 0003) y datos personales mínimos (el audio nunca se guarda).

## Decisión

### 1. Modelo de datos (Prisma)

- `Session`: `id` (UUID v4), `tokenHash` (SHA-256 hex), `scenario` y `level` (String, validados por
  DTO; los enums viven en `@speak/shared`), `createdAt`, `updatedAt` (sube con cada turno),
  `endedAt?`, `summary Json?`. Índice por `updatedAt` para la retención.
- `Turn`: `id`, `sessionId` (FK, `onDelete: Cascade`), `position`, `userText`,
  `corrections Json?` (forma de `CorrectionsSchema`), `createdAt`. `@@unique([sessionId, position])`
  cubre el orden y las búsquedas por sesión.
- No se guarda: IP ni hash de cliente (el tope diario de sesiones va en `quota_usage`, que se
  purga), audio, ni el texto del tutor (no hace falta para el resumen).
- Descartado: tablas `Correction` y `Vocabulary`. Los errores recurrentes se agrupan al pedir el
  resumen (máximo 20 turnos x 5 cambios); una tabla sería sobreingeniería sin consultas que la usen.
- Tablas `sessions` y `turns` (`@@map`).

### 2. Identidad sin cuentas (sin cookies, sin IDOR)

- `POST /api/sessions` devuelve `{ sessionId, token }`. El token son 32 bytes aleatorios en
  base64url, se muestra una sola vez y en BD solo queda su SHA-256.
- El cliente lo manda en la cabecera `X-Session-Token` y lo guarda solo en memoria.
- Autorización en una sola consulta `WHERE id = $1 AND tokenHash = $2`. Id inexistente y token
  incorrecto dan el mismo `404 SESSION_NOT_FOUND`: no hay oráculo de existencia. SHA-256 sin sal
  basta porque el token tiene 256 bits de entropía.
- El id es un UUID v4 y nunca se usa solo.

### 3. Fuente de verdad del historial: el cliente (se mantiene)

- El cliente sigue mandando `history` a `/api/chat`; el servidor lo sanea y normaliza como hoy.
  El servidor persiste aparte y el resumen se calcula solo con lo guardado.
- A favor: PR pequeño, el saneado no cambia, el modo demo sigue igual y no hay lectura de BD en el
  camino del chat.
- En contra: lo enviado y lo guardado pueden divergir si falla un guardado (mejor esfuerzo, con warn).
- Descartado por ahora: reconstruir el historial desde la BD. Se puede retomar en la Fase 7.

### 4. Cuándo se guarda un turno

- `ConversationService` no cambia. Un `SessionTurnRecorder` envuelve el generador de eventos: al
  recibir `corrections` guarda el turno antes de reenviarlo. Si el cliente corta antes, no se guarda.
- `corrections: null` se guarda como turno sin ajustes; un error del stream no se guarda.
- El controller sigue delgado: antes de abrir el SSE autoriza la sesión, así 404/409/429 salen como
  HTTP normal por el filtro global.
- `position` se asigna en una transacción del repository.

### 5. Resumen final

- `POST /api/sessions/:id/summary`: autoriza, devuelve el resumen cacheado si existe (sin cuota),
  marca `endedAt` y construye siempre primero el resumen local.
- Se llama al LLM solo si hay al menos un turno con ajustes, reservando antes 1 unidad del tope por
  cliente; el router descuenta la cuota de la app y del proveedor. Además hay un tope global diario
  de resúmenes (`SUMMARIES_PER_DAY`) para que no compitan con el chat por los tokens de Groq.
- Salida del modelo validada con `SessionSummaryModelOutputSchema` (zod, en shared): `achievements`
  (1-3 frases en español), `recurringErrors` (máx. 3: `pattern`, `explanation`, `examples` de
  `from`/`to`), `practicePhrases` (3-5 frases en inglés) y `suggestedLevel` (A2, B1, C1 o null).
  `turns` y `adjustedTurns` los calcula el servidor, nunca el modelo.
- Prompt versionado (`summary-v1`). Recibe solo el texto del alumno y las correcciones, entre fences
  como en el chat; no recibe el texto del tutor.
- Presupuesto: entrada <= ~1.5k tokens; salida hasta 1200 tokens por el razonamiento oculto de
  gpt-oss. `LLM_MAX_TOKENS` sube su default a 1500 (cada llamada ya pasa su propio `maxTokens`).
  A verificar con `finishReason` real en la prueba manual de la Fase 5.
- Cualquier fallo del LLM devuelve 200 con `source: "local"`, nunca 5xx. Solo se cachea
  `source: "llm"`.
- El resumen local (`summarizeCorrections`) es una función pura en `@speak/shared`, usada por la API
  como fallback y por la web como vista inmediata.

### 6. Contratos (`packages/shared/src/session.ts`)

- `SESSION_TOKEN_HEADER = 'x-session-token'`, `MAX_SESSION_TURNS = 20`.
- `CreateSessionRequest { scenario, level }`, `CreateSessionResponse { sessionId, token }`.
- `SessionSummary { source; turns; adjustedTurns; achievements; recurringErrors; practicePhrases;
suggestedLevel }` y el schema zod de la salida del modelo.
- `ChatRequestDto` gana `sessionId` obligatorio. El modo demo no llama a la API.

### 7. Endpoints, errores y límites

| Endpoint                         | Entrada                       | Salida                     | Errores                                                             |
| -------------------------------- | ----------------------------- | -------------------------- | ------------------------------------------------------------------- |
| `POST /api/sessions`             | `CreateSessionRequestDto`     | 201 `{ sessionId, token }` | 400, 429 `CLIENT_DAILY_LIMIT`                                       |
| `POST /api/chat`                 | + `sessionId`, cabecera token | SSE                        | + 404 `SESSION_NOT_FOUND`, 409 `SESSION_CLOSED`, 409 `SESSION_FULL` |
| `POST /api/sessions/:id/summary` | id, cabecera token            | 200 `SessionSummary`       | 404, 409 `SESSION_EMPTY`                                            |
| `DELETE /api/sessions/:id`       | id, cabecera token            | 204                        | 404                                                                 |

- Tope de sesiones por cliente y día: métrica `SESSIONS` del proveedor `client` en `quota_usage`
  (`SESSIONS_PER_CLIENT_PER_DAY`, 10). Así no se guarda ningún hash de cliente junto al texto.
- Throttler `sessions` (`SESSION_RATE_LIMIT_PER_HOUR`, 20 por IP) y máximo 20 turnos por sesión.
- CORS debe permitir la cabecera `X-Session-Token` (preflight), con test cross-origin.

### 8. Retención

- `RetentionService` (al arrancar y cada 6 h con `setInterval(...).unref()`): borra sesiones con
  `updatedAt` anterior a `SESSION_RETENTION_DAYS` (7; turnos en cascada) y filas de `quota_usage`
  de más de 3 días (cubre el desfase horario de Gemini). Cumple lo anunciado en el ADR 0003.
- `RETENTION_ENABLED` (true por defecto) permite apagarlo en tests. El borrado es idempotente.
- Sin `@nestjs/schedule`: un solo job sin cron no justifica la dependencia.

### 9. Cambios en la web

- `lib/api/sessions.ts` (crear, resumen, borrar). La sesión se crea de forma perezosa en el primer
  envío y se descarta al reiniciar o cambiar de situación.
- Al terminar, `SessionSummary` muestra primero el resumen local y lo enriquece con la respuesta de
  la API; si falla, se queda con el local. El modo demo no llama a la API.

## Alternativas descartadas

- Cookies de sesión: la web llama cross-origin sin credenciales.
- JWT firmado: complica la revocación y el borrado sin aportar nada aquí.
- bcrypt para el token: coste sin beneficio con 256 bits de entropía.
- Persistir desde el controller o el hook: rompe la capa delgada y mezcla SSE con BD.

## Consecuencias

- El historial del chat y el guardado pueden divergir (guardado de mejor esfuerzo).
- Un resumen consume 2-3k tokens del presupuesto diario de Groq; lo acotan el tope por cliente, el
  tope global de resúmenes y el fallback local.
- Sin cuentas no hay recuperación: perder el token es perder la sesión (aceptable en una demo).
