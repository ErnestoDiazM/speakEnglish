# speak-english: dirección visual y flujo de la UI (Fase 3)

Estado: especificación para `frontend`; no hay código de app. Decisiones marcadas **[D]**.
Fuente visual: mockup "arIA" elegido por el dueño (Google Stitch, tokens Material 3). Este documento lo traduce a decisiones implementables y corrige lo que no cumple AA o no calza con el backend. No existía design system previo (`apps/web` es un esqueleto con Tailwind 4), así que esto es la fuente de verdad. Marca: **cercana, rigurosa, tranquila**; producto aireado, no denso.

## 1. Dirección estética: "Guion y tinta burdeos"

Papel cálido casi blanco, tinta casi negra y un único acento burdeos (#780026) que significa "esto es arIA" y "estás grabando". El tutor habla como un guion impreso (Instrument Serif, grande, con regla lateral y comillas tipográficas); el alumno anota en sans, y las correcciones se leen como marcas de editor: el error tachado sobre rosa pálido, la forma correcta sobre verde agua, la explicación en español.
Prueba del slop: se evita héroe centrado con frase vacía (columnas asimétricas 5/7), grilla de 3 tarjetas iguales (la selección de escenario es una lista de filas; las tarjetas de ajuste son contenido variable, no un catálogo), burbujas de chat pastel (frase del tutor como cita con regla), gradientes, glassmorphism, sombras difusas y emojis. Lo que aún podría delatar "plantilla Material": pills por todas partes y avatares circulares; se mitiga con tipografía serif protagonista y solo 2 acentos funcionales. Regla: **primary = marca y grabación; error-container = tus errores; secondary-container = ayuda y lo correcto; surface-container + barra lateral = avisos del sistema** (cuota, red), para no insinuar que el alumno se equivocó.

## 2. Tokens

### Color (tema claro único). Contrastes calculados con script de Node (WCAG 2.x)

| Token                                            | Hex               | Uso                                           | Contraste                                                           |
| ------------------------------------------------ | ----------------- | --------------------------------------------- | ------------------------------------------------------------------- |
| `background`/`surface`                           | #F9F9F7           | página                                        | base                                                                |
| `surface-container-lowest`                       | #FFFFFF           | tarjetas, dock                                | base                                                                |
| `surface-container-low`                          | #F4F4F2           | fondos suaves                                 | base                                                                |
| `surface-container`                              | #EEEEEC           | avisos, chips en reposo                       | base                                                                |
| `on-surface`                                     | #1A1C1B           | texto                                         | 16.25 sobre bg; 14.75 sobre container                               |
| `on-surface-variant`                             | #594143           | metadatos, labels                             | 8.81 bg; 9.28 white; 7.99 container; 7.00 sobre secondary-container |
| `primary`                                        | #780026           | marca, botón principal, regla del tutor       | 10.91 bg; 9.90 container                                            |
| `on-primary`                                     | #FFFFFF           | texto/ícono sobre primary                     | 11.50 (8.02 sobre primary-container #9F1239)                        |
| `secondary`                                      | #006A63           | iconos y links secundarios                    | 6.15 bg; 5.58 container                                             |
| `secondary-container` / `on-secondary-container` | #99EFE5 / #006F67 | forma correcta, banner de pista               | 4.56 (pasa AA 4.5, margen mínimo)                                   |
| `error-container` / `on-error-container`         | #FFDAD6 / #93000A | fragmento erróneo                             | 7.24                                                                |
| `outline-variant`                                | #E0BEC1           | bordes **decorativos** de tarjetas y cabecera | 1.62 (no comunica nada; permitido)                                  |
| `control-border` (nuevo)                         | #9C7F82           | borde de todo control (pills, input, chips)   | 3.45 bg; 3.64 white; 3.13 container                                 |

Hallazgos y ajustes mínimos **[D]**:

- `outline-variant` como único borde de un control da 1.62 y **falla 1.4.11** (3:1). Se conserva solo para bordes decorativos. Los controles usan `control-border` #9C7F82, el oscurecimiento mínimo que pasa 3:1 sobre los 4 fondos (el `outline` original #8C7072 también pasa con 3.87-4.49, pero pesa más; es opción si `qa` ve el borde débil). #A88A8D se probó y falla (2.98).
- `on-secondary-container` #006F67 sobre #99EFE5 pasa AA (4.56), con poco margen: se usa solo en 16 px+/600 (forma corregida) y en label 12 px se usa `on-surface` (12.92). Si algún día cambia el fondo, bajar a #005F58 (5.70).
- Fragmentos error/correcto no dependen del color: tachado (error) y subrayado sólido + peso 600 (correcto). Los rellenos pastel (1.23-1.26 contra el fondo) son decorativos.
- Foco: `outline: 2px solid on-surface; outline-offset: 2px` (16.25). Sobre `primary` (botón), anillo doble con `background` de 2 px.
- Estos pares se fijan en un test de vitest (`contrast.test.ts`) que lee los tokens: si alguien los cambia y rompe AA, falla.

**Modo oscuro: fuera de la fase [D].** Stitch genera los tokens oscuros, pero hay que re-verificar cada par (rosa/verde pastel invertidos, `control-border`, resaltados), probar la forma de onda y el dock, y duplicar capturas para el portafolio. No es barato y no aporta a la demo. Se declara `color-scheme: light`. P2.

### Tipografía (gratuita, `next/font/google`: se autoaloja en build, sin petición a Google en runtime; `display: 'swap'`, subset `latin`)

- **Instrument Serif** (solo peso 400 y cursiva): marca, display, frase del tutor. No existe negrita: el énfasis va en sans.
- **Instrument Sans** (variable 400-700): UI, texto del alumno, labels.
- **Spline Sans Mono** (400, 500): contadores ("TURNO 2 DE 8", "0:12 / 0:30"), `font-variant-numeric: tabular-nums`.
- Variables `--font-display`, `--font-ui`, `--font-mono` mapeadas en `@theme`.
- Escala (desktop/móvil, px): display 44/32 (lh 1.1) · headline-lg 34/26 (frase del tutor, lh 1.25) · headline-md 26 · title 20/16 (600) · body 18/15 (lh 1.5, máx. 65 ch) · label 14/12 (500, sentence case, tracking 0; los ejemplos de labels escritos en mayúsculas en este documento se muestran en sentence case). **[D]** Si la respuesta del tutor supera ~160 caracteres baja a headline-md (26) para que 3-4 oraciones no ocupen la pantalla.

### Espaciado, radios, sombras, motion

- Espaciado 4/8/16/24/32/48 (más 12 y 64 puntuales). Margen móvil 16, desktop 32+; columna de lectura máx. 720 px, alineada a la izquierda en desktop.
- Radios: 6 (fragmentos inline), 12 (banners, input corto), 16 (tarjetas), 20 (textarea del dock, filas de escenario), 28 (dock), full (pills, botón de grabar, avatares).
- Sombras: ninguna. Separación con borde `outline-variant` y color de superficie. El dock lleva detrás un tramo de `background` para tapar el scroll.
- Motion (solo `opacity` y `transform`): `state-change` 120 ms ease-out (hover, press, chips); `surface-enter` 240 ms `cubic-bezier(0.2,0,0,1)` (turnos, tarjetas, banners: fade + 8 px); `surface-exit` 160 ms.

### Iconos **[D]: SVG inline propios, ninguna dependencia**

`components/icons.tsx` con ~12 iconos (mic, stop, replay, volume, volume-off, keyboard, send, check, lightbulb, chat, info, ear) en rejilla 24, trazo 1.75, `currentColor`, `aria-hidden`. Razón: Material Symbols desde el CDN de Google añade petición externa, fuente de iconos de 1 MB+ y flash de ligaduras de texto; un paquete (lucide-react) sería una dependencia a aprobar sin necesidad para 12 formas. Si `frontend` prefiere paquete, es **dependencia a aprobar** por el Tech Lead; la recomendación es ninguna.

### Avatar y nombre del hablante **[D]**

- Prohibida la foto alojada en Google (privacidad, hotlink, ruptura al caer el enlace, licencias). Avatar propio: círculo de 44 px, fondo `primary-container`, inicial del personaje en Instrument Serif 24 `on-primary` (8.02). SVG/CSS en el repo, sin imagen. Avatar del usuario: círculo `surface-container`, "TÚ" label 12 px `on-surface-variant`.
- Nombre: se muestra **el personaje** (Sam, Alex, Jamie, Morgan; salen de `persona` en `apps/api/src/conversation/prompts/scenarios.ts`), con etiqueta "VOZ IA" siempre visible. La marca **arIA** vive solo en la cabecera. Razón: el personaje hace concreta la situación; "VOZ IA" mantiene la honestidad. La UI duplica los nombres en `apps/web/src/lib/scenarios.ts` (`character`, `role`, `label`, `blurb`, `starter`); es un dato de presentación, no cambia contratos. Riesgo: desincronía con el prompt; un test lo compara con `SCENARIOS`.

## 3. Rutas y pantallas

Rutas **[D]**: `/` (preparar) y `/practica?escenario=…&nivel=…` (conversación; el resumen es estado interno). Parámetros validados contra `SCENARIOS`/`LEVELS` de `@speak/shared`; inválidos o ausentes redirigen a `/`. En Next 16 `searchParams` es una Promise: leer `node_modules/next/dist/docs/` antes de implementar. `<html lang="es">`; texto en inglés con `lang="en"`.

### 3.1 `/` Preparar

- Cabecera sticky igual a la de `/practica` (marca "arIA", borde inferior) sin nivel ni "Terminar".
- Desktop: dos columnas 5/7. Izquierda: display "Habla inglés en voz alta" y una línea ("Elige una situación. El personaje responde en inglés y te corrige en español."), más nota de privacidad. Derecha: lista de escenarios y nivel. Móvil: una columna, CTA sticky.
- Escenarios: 4 filas (radio 20, borde `control-border`, avatar monograma 44, nombre en title, una línea de descripción, "Sam · gerente de contratación"). Son `role="radiogroup"` con inputs nativos visualmente ocultos. Seleccionada: borde 2 px `primary`, fondo blanco, check; no solo color. Nombres: Entrevista de trabajo, En el restaurante, Charla casual, Reunión técnica.
- Nivel: 3 chips pill radio (A2, B1, C1) con la descripción del seleccionado en una línea ("B1 · Intermedio: frases completas, vocabulario cotidiano").
- Preselección: Charla casual + B1. CTA pill primary "Empezar a practicar". Pie: "Demo gratuita con cuota diaria. No compartas datos personales." y "Ver código" (solo cuando exista la URL del repo).

### 3.2 `/practica` Conversación

Estructura (`100dvh`): **cabecera sticky** · **fila de contexto** · **transcripción** (scroll) · **banner** · **dock sticky** con `padding-bottom: env(safe-area-inset-bottom)`.

- Cabecera: "arIA" (Instrument Serif, `primary`) + "/ Charla en vivo" (en demo: "/ Charla de ejemplo") + pill "NIVEL B1" + pill "Terminar charla" (borde `control-border`; se vuelve primary al pasar el turno sugerido). Borde inferior `outline-variant`.
- Fila de contexto: icono + "Situación: Charla casual · con Jamie" (el escenario elegido; **no hay tópico libre en esta fase**) y contador mono "TURNO 2 DE 8". **[D] El contador sí tiene sentido** como largo _sugerido_, no límite: cuenta turnos enviados con éxito + 1. Al completar 8 pasa a "TURNO 9" y "Terminar charla" se enfatiza con la ayuda "Ya puedes ver tu resumen". No bloquea nada y no cambia la cuota ni el historial (que sigue máx. 12 mensajes).
- Estado inicial: tarjeta del personaje ("Jamie, alguien que acabas de conocer en un evento. Empieza tú.") y una frase sugerida en inglés por escenario, tocable para cargarla en el dock. El tutor no abre la charla porque `/api/chat` exige `userText`. Los chips "Si te trabas" ya están disponibles.
- **Turno del tutor**: avatar 44 + nombre + "VOZ IA · RESPUESTA EN VIVO" (demo: "EJEMPLO · NO ES IA EN VIVO") + hora local mono. Frase en Instrument Serif 34/26 dentro de `<blockquote>` con borde izquierdo 2 px `primary` y comillas tipográficas. Pills: "Repetir" (todos los turnos), y solo en el último turno: "1.0× normal" (ciclo 0.8× lenta / 1.0× normal / 1.2× rápida, multiplicador sobre la velocidad base por nivel) y "Silenciar voz" (`aria-pressed`). Preferencias en `localStorage` (solo UI).
- **Turno del usuario**: avatar "TÚ" + "Tu turno" + label "TU TRANSCRIPCIÓN" (si la dictó/grabó) o "ESCRITO" (si tecleó). **[D]** No se usa "TRANSCRIPCIÓN EN VIVO": Whisper transcribe tras grabar, no en vivo. Pill "0:08 · OÍR TU VOZ" solo si el turno viene de una grabación propia: reproduce el blob del turno **solo en el cliente** (entra en esta fase; ver sección 6). Frase en body 18, con fragmentos de `changes[].from` resaltados en línea.
- **Resaltado**: sobre `corrected`/`original` se divide la cadena buscando cada `from` en orden con `indexOf`, sin solapar, y se renderizan nodos de texto. Cada fragmento es un `<button>` (fondo `error-container`, texto `on-error-container`, tachado, radio 6) con `aria-label="Ajuste 2: «from». Ir a la explicación"` que enfoca y desplaza a su tarjeta. Si no se encuentra, la tarjeta existe sin fragmento. (Botones en línea de texto: exentos del objetivo mínimo 24 px, WCAG 2.5.8.)
- **Tarjetas de coaching**: grid de 2 columnas (1 en móvil), radio 16, borde `outline-variant`, fondo blanco, `tabindex="-1"` para recibir foco. Contenido: label "AJUSTE 1" (**[D]** no "GRAMÁTICA": `Corrections` no trae categoría y no se inventa), línea `from` tachado, forma correcta `to` sobre `secondary-container`/`on-secondary-container` en 600 con subrayado, explicación en español (body 15, `on-surface-variant`), botón pill "OÍR" (lee `to` con speechSynthesis). Una por cambio (máx. `MAX_CORRECTION_CHANGES` = 5). `isCorrect: true` o sin cambios: una tarjeta de ancho completo con check, "SE ENTENDIÓ PERFECTO" y "Sin ajustes en este turno", sin OÍR. `corrections: null`: nada. **No hay tarjeta de pronunciación**: Whisper no la mide; no se inventan puntajes.
- **"Si te trabas:"** chips pill (fondo `surface-container`, borde `control-border`): "Dame una idea para seguir" y "¿Cómo digo …?" (este abre un input corto en español, `maxLength` 120). Llaman a `POST /api/hint` (body `{scenario, level, history, kind: 'next-idea'|'how-to-say', query?}`; respuesta `{suggestion, note?}`). El resultado va en un banner `secondary-container` bajo los chips, `role="status"`: sugerencia en inglés (`lang="en"`, title 20) y nota en español; la sugerencia es un botón que la copia al dock (reemplaza si está vacío; si no, se agrega al final). Estados: cargando (chip con `aria-busy` y "Pensando…"), error (aviso del sistema, texto en el chip "Reintentar"), deshabilitado mientras graba, transcribe o el tutor responde. Los tipos `HintRequest`/`HintResponse` viven en `@speak/shared` (los define `backend`; web los consume, no los duplica). Mismos 429 que el chat (sección 4) más su propio límite: `TOO_MANY_REQUESTS` solo desactiva los chips con cuenta atrás, no el chat.
- **Dock inferior** sticky: tarjeta radio 28, borde `outline-variant`, fondo blanco. Dos modos:
  - **Voz** (por defecto): botón circular 56 px `primary` (mic en reposo; cuadrado de stop al grabar) · texto "Toca para hablar" / "Grabando tu voz" + contador mono "0:12 / 0:30" · forma de onda de 10 barras · pill "Escribir".
  - **Texto**: textarea auto-alto (1 a 4 líneas, `maxLength` 500 = `MAX_USER_TEXT_CHARS`, contador desde 450, `lang="en"`, `enterkeyhint="send"`, etiqueta "Tu mensaje en inglés") · pill "Hablar" · pill primary "Enviar" (Ctrl/Cmd+Enter).
  - **[D] Transcripción editable antes de enviar**: al terminar `/api/transcribe`, el dock pasa a modo Texto con la transcripción volcada, foco en el textarea y ayuda "Puedes corregir el texto antes de enviarlo". En ese estado "Hablar" se rotula "Volver a grabar" y reemplaza el texto. Un error de Whisper no genera corrección falsa ni gasta cuota.
  - Estados del botón de grabar: reposo (primary, mic); grabando (stop, anillo exterior pulsa 1→1.15 en 1.2 s, barras animadas; a ≤ 5 s el contador va en negrita y subrayado); procesando (spinner de 3 puntos, `aria-busy`, "Transcribiendo…"); deshabilitado (borde `control-border`, icono `on-surface-variant`, `aria-disabled` con motivo en `aria-describedby`: "Espera la respuesta de Jamie", "Cuota agotada", "Sin permiso de micrófono"; no `disabled`, para seguir enfocable); sin MediaRecorder (no se muestra el botón; ver sección 7).
  - **Grabar: toque para empezar, toque para parar [D]**, se detiene sola a 30 s. Mantener para hablar queda en P2.
  - **Forma de onda**: 10 barras decorativas (`aria-hidden`), altura por CSS con retardos escalonados, **no es un medidor de volumen real**; pausadas en reposo y con reduced-motion (alturas fijas). Medidor real con `AnalyserNode` es P2.
- Turno en curso: línea del usuario aparece al enviar, luego la del tutor en streaming; al llegar `corrections` se insertan resaltados y tarjetas; `done` habilita el dock. Estados del turno del tutor: esperando token (tres puntos, `role="status"` "Jamie está escribiendo"), transmitiendo (cursor de bloque; fijo con reduced-motion), completo (pills), hablando (barras pequeñas o punto fijo + "Leyendo"), cortado por error (parcial + "La respuesta se cortó. Reintentar"; el parcial NO entra al historial). Turno del usuario fallido: regla y texto "No se envió" + "Reintentar"; el texto nunca se pierde.

### 3.3 Resumen local de la sesión

"Terminar charla" con 0 turnos vuelve a `/`; con ≥ 1 abre el resumen en la misma ruta (reemplaza la transcripción; foco en su título `h1`, headline-lg serif "Esto practicaste hoy"). Todo calculado en el cliente a partir de los turnos en memoria: línea "Hoy practicaste 6 turnos. 4 tuvieron ajustes." (headline-md), sección "Para repasar" con las mismas tarjetas de coaching (hasta 5: el primer cambio de cada turno con ajustes, del más reciente al más antiguo; con OÍR) y "Frases para repetir en voz alta": `corrected` de esos turnos con botón "OÍR". Acciones: "Practicar otra vez" (primary, misma situación) y "Cambiar situación" (outlined, `/`). `SessionSummary` recibe `SessionSummaryData` por props para que la Fase 4 lo alimente desde la API sin tocar la presentación. Sin persistencia en el navegador; `beforeunload` solo si hay turnos. Los blobs de audio propios se liberan (`URL.revokeObjectURL`) al terminar.

## 4. Avisos y errores (mapa propio de códigos; nunca el `message` del servidor)

Banner de sistema: fondo `surface-container`, barra izquierda 4 px `secondary`, icono info + texto + siempre una acción, radio 12. `role="alert"` si bloquea, `role="status"` si es informativo o lleva cuenta atrás. Los de error permanecen hasta actuar.

- `QUOTA_EXHAUSTED`/429 en chat: "La cuota gratuita de hoy se agotó. Vuelve hoy a las 18:30 (hora aproximada) o prueba el modo demo." Hora de `Retry-After` (segundos o fecha HTTP) con `Intl.DateTimeFormat` en la zona del usuario; si falta, "mañana". Acción "Probar modo demo".
- `CLIENT_DAILY_LIMIT`: "Llegaste al límite de práctica de hoy en este dispositivo. Vuelve a las HH:MM."
- `TOO_MANY_REQUESTS`: "Vas muy rápido. Espera 12 s" con cuenta atrás; el envío se rehabilita solo.
- Audio: 413 "El audio es demasiado pesado. Graba un mensaje más corto."; 415/`UNSUPPORTED_AUDIO` "Tu navegador grabó un formato que no aceptamos. Escribe el mensaje."; 422 `AUDIO_TOO_LONG` "Pasaste de 30 segundos. Intenta con frases más cortas."; 422 `NO_SPEECH_DETECTED` "No te escuché. Acércate al micrófono e inténtalo de nuevo."
- Micrófono denegado: "Sin acceso al micrófono. Actívalo en el candado de la barra de direcciones o escribe tu mensaje." (foco al textarea). Red/5xx: "No pudimos conectar con la IA. Reintentar".
- **Modo demo [D]**: conversación de ejemplo pregrabada, 100 % cliente (`demo-script.ts`, tipado con `ChatTurn` y `Corrections`), sin llamar a la API ni a `/api/hint` (las pistas devuelven textos fijos del guion). Etiqueta permanente en cabecera y turnos: "Modo demo: respuestas de ejemplo, no es IA en vivo". Al volver la cuota: "La cuota ya volvió. Pasar a conversación real".

## 5. Voz del tutor (speechSynthesis)

- Todo como cadena de texto plano en `SpeechSynthesisUtterance.text`; jamás SSML ni HTML.
- Por oraciones: al completarse una oración del stream (`. ? !` + espacio o fin) se encola un utterance.
- Voz: primera con `lang` `en` (preferir `en-US`). `rate` base por nivel A2 0.85, B1 0.95, C1 1.05, multiplicada por la pill de velocidad (0.8/1.0/1.2). Silenciar cancela lo que suena y persiste.
- "OÍR" de una tarjeta usa el mismo motor con `to` y cancela lo que suene. Empezar a grabar cancela la voz. En móvil el primer `speak` debe nacer de un gesto: en el toque de "Enviar" se hace un "unlock" con utterance vacío. Sin `speechSynthesis` se ocultan los controles de voz y se avisa una vez.

## 6. Fallbacks de entrada y audio propio

- Orden: (1) MediaRecorder + `/api/transcribe`; (2) si `/api/transcribe` da 429 o no hay MediaRecorder y existe `SpeechRecognition`/`webkitSpeechRecognition`: dictado (`lang='en-US'`, `interimResults` en el textarea, texto plano) con aviso "Dictado del navegador (puede enviar el audio a su proveedor)"; (3) teclado, siempre disponible y vía accesible principal. Cuota de chat agotada bloquea voz y envío y ofrece demo. Un 429 de transcribe no bloquea el chat.
- MediaRecorder: elegir con `isTypeSupported` entre `audio/webm;codecs=opus`, `audio/mp4`, `audio/ogg;codecs=opus`; `audioBitsPerSecond` 32 000 (30 s ≈ 120 KB, bajo el límite de 300 KB); `track.stop()` al terminar.
- **"OÍR TU VOZ" [D]**: el blob de cada grabación se conserva en memoria con `URL.createObjectURL`, solo para reproducirlo localmente (nunca se reenvía ni se guarda). Máx. los últimos 8 turnos (~1 MB); se revoca al exceder, al terminar la sesión y al desmontar. Al dictar con SpeechRecognition no hay blob y la pill no aparece. Actualiza la regla anterior de "descartar el blob tras la respuesta".

## 7. Accesibilidad

- Teclado: Tab recorre cabecera, contexto, transcripción (fragmentos y tarjetas), chips, dock. Espacio/Enter en el botón de grabar, Ctrl/Cmd+Enter envía, Esc detiene la grabación y cancela la voz. Sin trampas de foco.
- Lector de pantalla: la transcripción es `role="log"` con `aria-live="off"` durante el streaming; **al `done` se anuncia una sola vez** el texto completo en una región oculta `aria-live="polite"` ("Jamie: …"). Estados ("Grabando", "Transcribiendo", "Listo, revisa tu texto", "Corrección disponible, 2 ajustes") en un `role="status"` único y persistente; errores en `role="alert"`. Contador y forma de onda `aria-hidden`; se anuncia "Quedan 10 segundos" y "Grabación detenida".
- Foco: tras transcribir, al textarea; al abrir el resumen, a su título; al cerrar un banner, a su origen; fragmento resaltado a su tarjeta. Foco visible siempre (sección 2).
- Objetivos táctiles ≥ 44 px (botón de grabar 56); zoom 200 % sin pérdida (sin alturas fijas en texto).
- `prefers-reduced-motion: reduce`: sin pulso ni barras animadas ni desplazamientos; cambios de estado inmediatos o fundidos ≤ 100 ms; cursor de streaming fijo; `scrollIntoView` sin `smooth`.
- Auto-scroll solo si el usuario está al final; si subió, botón "Ir al último mensaje".

## 8. Seguridad en el cliente

- **Todo contenido del modelo** (delta, corrections, hint, errores) se renderiza como nodos de texto de React. Prohibido `dangerouslySetInnerHTML`, markdown y SSML. El resaltado divide cadenas; no inyecta HTML. Lo mismo para `suggestion` y `note` de `/api/hint`.
- SSE con `fetch` + `ReadableStream` (POST; `EventSource` no sirve). Cada evento con `try/catch` y validación de forma; `corrections` con `CorrectionsSchema` de `@speak/shared`; `/api/hint` validado con su esquema compartido. Evento desconocido o malformado se ignora (log solo en desarrollo).
- `AbortController` por turno (se aborta al desmontar o reiniciar). Anti doble envío. Historial máx. 12 mensajes alternos user/tutor, sin turnos fallidos ni parciales.
- API desde `NEXT_PUBLIC_API_URL`. Dependencia para `backend`/`seguridad`: CORS debe permitir el origen del web. Sin keys en el cliente. Fuentes e iconos autoalojados: sin recursos de terceros en runtime.

## 9. Textos de UI (español; el personaje habla inglés)

"Empezar a practicar", "Toca para hablar", "Grabando tu voz", "Detener", "Escribir", "Hablar", "Volver a grabar", "Enviar", "Repetir", "Silenciar voz"/"Activar voz", "OÍR", "OÍR TU VOZ", "Terminar charla", "Practicar otra vez", "Cambiar situación", "Reintentar", "Probar modo demo", "Si te trabas:", "Dame una idea para seguir", "¿Cómo digo …?". Ayudas: "Toca para grabar. Hasta 30 segundos." · "Puedes corregir el texto antes de enviarlo." · "Jamie está escribiendo".

## 10. Plan de commits P1 (cada uno < ~400 líneas, pasa por `qa`; vitest ya aprobado como devDependency en `apps/web`)

1. Tokens `@theme` (incl. `control-border`), `next/font`, `lang="es"`, `icons.tsx`, config de vitest y `contrast.test.ts` (~280).
2. `lib/scenarios.ts`, `Header`, `TutorAvatar` y pantalla `/` (filas, nivel, CTA, validación de params) (~300).
3. Cliente de API: lector SSE, `/api/transcribe`, `/api/hint`, mapa de errores y `Retry-After`, con tests (~380).
4. `/practica` solo texto: hook de conversación, turnos, streaming, dock en modo Texto, historial y abortos (~390).
5. Resaltado en línea + tarjetas de coaching + estado positivo, con test del troceado de cadenas (~330).
6. "Si te trabas": chips, input "¿Cómo digo…?", banner de pista, copia al dock (~260).
7. Grabación: hook MediaRecorder, botón y estados, contador, forma de onda, flujo al textarea, errores de audio/permiso, "OÍR TU VOZ" (~390).
8. Voz del tutor: speechSynthesis por oraciones, velocidad, silenciar, Repetir y OÍR (~240).
9. Avisos de cuota/límites con hora y cuenta atrás; fallback SpeechRecognition (~300).
10. Resumen local y modo demo de un escenario (small-talk) con etiqueta "no es IA en vivo" (~390).

**Se deja fuera (P2):** modo oscuro, mantener-para-hablar, medidor real de volumen, tarjeta de pronunciación, categorías de error ("gramática"), tópico libre, demos de los otros 3 escenarios, panel "Para recordar", persistencia y resumen real (Fase 4), test E2E de Playwright con micrófono falso, capturas WebP y Open Graph para easySolutions.

## Resumen (10 líneas)

1. Dirección "Guion y tinta burdeos": papel cálido, serif protagonista (Instrument Serif), burdeos #780026 solo para marca y grabación; sin sombras ni gradientes.
2. Tokens del mockup conservados; `outline-variant` falla 1.4.11 como borde de control (1.62), así que los controles usan `control-border` #9C7F82 (3.45 mínimo 3.13); el resto pasa AA (on-secondary-container 4.56, justo).
3. Modo oscuro fuera: re-verificar cada par y capturas duplicadas no es barato; `color-scheme: light`.
4. Avatar propio: monograma con la inicial del personaje; se muestra el personaje (Sam, Alex, Jamie, Morgan) con "VOZ IA"; "arIA" solo en cabecera; sin fotos externas.
5. Iconos: SVG inline propios (~12), sin dependencias; fuentes por `next/font` autoalojadas.
6. Contador "TURNO n DE 8" se conserva como largo sugerido, no bloquea; el resumen local tiene "Para repasar" y frases para repetir con OÍR.
7. Tarjetas de ajuste una por cambio (máx. 5) con fragmentos clicables en la frase; sin categoría "gramática" ni pronunciación porque el contrato no las trae.
8. Se renombra "TRANSCRIPCIÓN EN VIVO" a "TU TRANSCRIPCIÓN" y "OÍR TU VOZ" reproduce el blob local (máx. 8 turnos, solo cliente).
9. `/api/hint` con chips y banner `secondary-container`; todo texto plano, 429 con hora de vuelta y demo etiquetado "no es IA en vivo".
10. 10 commits P1 < ~400 líneas con vitest; pendiente: backend exporte `HintRequest/Response` en shared y CORS permita el web.
