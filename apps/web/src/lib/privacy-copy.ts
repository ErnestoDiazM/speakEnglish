/**
 * Todos los textos de privacidad y consentimiento en un solo sitio, para que el inicio, el resumen
 * y /privacidad no se desalineen. Redaccion pendiente de revision por alguien calificado.
 */
/** Responsable y contacto de la politica. Si el correo no contiene `@` se muestra como texto. */
export const PRIVACY_CONTROLLER = 'easySolutions (easysolutions.cl)';
export const PRIVACY_CONTACT_EMAIL = 'contacto@easysolutions.cl';

// TODO(legal): confirmar plazo de respuesta, edad minima y autoridad competente.
export const RESPONSE_DEADLINE = '30 días';
export const MIN_AGE = 14;
export const AUTHORITY_NOTE =
  'También puedes reclamar ante la autoridad competente en Chile. Con la Ley 21.719, será la Agencia de Protección de Datos Personales.';

export const POLICY_VERSION_LABEL = 'Versión 1';
export const POLICY_UPDATED = '10 de diciembre de 2026';

/** En los textos, este token se reemplaza por el correo de contacto (enlace `mailto:` si es real). */
export const EMAIL_TOKEN = '{correo}';

export const PRIVACY_LINK_LABEL = 'Política de privacidad';
export const PRIVACY_PATH = '/privacidad';

export const NEW_TAB_NOTE = '(se abre en otra pestaña)';

export const PRIVACY_PAGE_TITLE = 'Privacidad · arIA';
export const PRIVACY_PAGE_DESCRIPTION =
  'Qué datos trata arIA, a qué proveedores de IA se envían, cuánto se guardan y cómo ejercer tus derechos.';

/** Pantalla de inicio. */
export const HOME_NOTICE_BEFORE =
  'Demo gratuita, con cuota diaria. Antes de practicar te pedimos permiso para enviar tu voz y tu texto a proveedores de IA. No compartas datos personales. Todo el detalle está en la';

export const CONSENT_TITLE = 'Acepto enviar mi voz y mi texto a IA en EE. UU.';
export const CONSENT_HELP =
  'Groq transcribe y responde; Google y OpenRouter son respaldo. En su nivel gratuito pueden usar lo que envíes para mejorar sus modelos. El audio no se guarda.';
export const CONSENT_ALREADY = 'Ya la aceptaste antes. Si la desmarcas, la retiras.';

export const SAVE_TITLE = 'Guardar mis frases 7 días para el resumen';
export const REQUIRED_TAG = 'Obligatoria';
export const OPTIONAL_TAG = 'Opcional';
export const PRIVACY_DETAILS_SUMMARY = 'Qué implica';
export const SAVE_HELP =
  'Guardar es opcional. Si lo dejas apagado, no se guarda nada en el servidor y el resumen final es uno básico, hecho en tu navegador. Si lo activas, podrás borrar tus frases desde el resumen.';

export const PRIVACY_GROUP_LABEL = 'Confirma privacidad';

export const START_HINT_BLOCKED = 'Para practicar, marca la primera casilla de arriba.';
export const START_HINT_BLOCKED_SHORT = 'Marca la primera casilla para empezar.';
export const START_HINT_READY = 'Listo para empezar.';
export const START_HINT_PRESSED = 'Falta tu permiso para practicar. Marca la primera casilla.';

export const DEMO_LINK_LABEL = 'Ver charla de ejemplo';
export const DEMO_LINK_NOTE = '(no envía nada)';

export const FOOTER_PRIVACY_LABEL = 'Privacidad';

/** Resumen de la sesion. */
export const SUMMARY_SAVED_TITLE = 'Tu sesión guardada';
export const SUMMARY_SAVED_BODY =
  'Elegiste guardar tus frases. Guardamos lo que enviaste y sus correcciones durante 7 días para armar este resumen; después se borran solas. Tu audio no se guarda. Puedes borrarlo todo ahora.';
export const SUMMARY_DELETED = 'Listo: tus frases y correcciones se borraron del servidor.';

export const SUMMARY_UNSAVED_TITLE = 'Tu sesión no se guardó';
export const SUMMARY_UNSAVED_BODY =
  'Este es un resumen básico, hecho en tu navegador. No guardamos tus frases en el servidor. Para tener el resumen con IA, activa «Guardar mis frases 7 días para el resumen con IA» al empezar la próxima charla.';

/** Pagina /privacidad. */
export const PRIVACY_TITLE = 'Privacidad';
export const PRIVACY_SUMMARY_TITLE = 'En resumen';
export const PRIVACY_SUMMARY: readonly string[] = [
  'Tu voz y lo que escribas se envían a proveedores de IA en Estados Unidos para transcribir y responder. Solo si lo aceptas antes de empezar.',
  'El audio nunca se guarda.',
  'Tus frases solo se guardan si activas la segunda casilla, por 7 días. Puedes borrarlas desde el resumen.',
  'Este sitio no usa cookies.',
];

export const WITHDRAW_BUTTON = 'Retirar mi consentimiento';
export const WITHDRAW_DONE =
  'Listo: ya no aceptas el envío de tu voz y tu texto. Si quieres practicar, tendrás que volver a aceptarlo.';
export const WITHDRAW_NONE = 'No tenías un consentimiento guardado en este navegador.';

export interface ListItem {
  /** Primera palabra o frase en negrita. */
  lead?: string;
  text: string;
}

export type PrivacyBlock =
  | { type: 'p'; text: string }
  | { type: 'list'; items: readonly ListItem[] }
  | { type: 'dl'; items: readonly { term: string; text: string }[] }
  | { type: 'withdraw' };

export interface PrivacySection {
  id?: string;
  title: string;
  blocks: readonly PrivacyBlock[];
}

export const PRIVACY_SECTIONS: readonly PrivacySection[] = [
  {
    title: '1. Quién responde por tus datos',
    blocks: [
      {
        type: 'p',
        text: `Este servicio lo opera ${PRIVACY_CONTROLLER}. Si tienes preguntas o quieres ejercer tus derechos, escribe a ${EMAIL_TOKEN}.`,
      },
    ],
  },
  {
    title: '2. Qué datos tratamos y para qué',
    blocks: [
      {
        type: 'list',
        items: [
          {
            lead: 'Tu voz.',
            text: 'Se envía para convertirla en texto y que el personaje pueda responderte. Se usa solo para eso.',
          },
          {
            lead: 'Lo que escribes o dices, ya transcrito.',
            text: 'Se envía para generar la respuesta del personaje y tus correcciones.',
          },
          {
            lead: 'Tus correcciones y el resumen.',
            text: 'Se generan a partir de lo anterior para mostrarte qué mejorar.',
          },
          {
            lead: 'Una huella de tu conexión.',
            text: 'Para evitar abusos y respetar la cuota diaria gratuita, usamos tu dirección IP de forma momentánea. Para contar el uso diario guardamos solo un código derivado de ella (un hash con clave). Nunca guardamos tu IP tal cual ni la juntamos con tus frases.',
          },
        ],
      },
      {
        type: 'p',
        text: 'No necesitas crear cuenta ni darnos tu nombre. Te pedimos que no compartas datos personales ni sensibles en la conversación.',
      },
    ],
  },
  {
    title: '3. En qué nos basamos: tu consentimiento',
    blocks: [
      {
        type: 'p',
        text: 'Tratamos tu voz y tu texto porque tú lo aceptas antes de empezar, marcando la casilla correspondiente. No está premarcada y puedes retirarla cuando quieras (ver «Cómo retirar tu consentimiento»). Guardar tus frases es una segunda decisión, aparte y opcional. Si no aceptas, puedes ver una charla de ejemplo: es un guion que no envía nada a nadie.',
      },
    ],
  },
  {
    title: '4. A quién se lo enviamos y a qué país',
    blocks: [
      {
        type: 'p',
        text: 'Para practicar con el personaje usamos servicios de IA con servidores en Estados Unidos:',
      },
      {
        type: 'dl',
        items: [
          {
            term: 'Groq',
            text: 'Transcribe tu voz y genera las respuestas y correcciones. Es el proveedor principal.',
          },
          {
            term: 'Google AI Studio',
            text: 'Respaldo, por si Groq no está disponible o se agotó la cuota.',
          },
          { term: 'OpenRouter', text: 'Respaldo adicional.' },
        ],
      },
      {
        type: 'p',
        text: 'Usamos los niveles gratuitos de estos servicios. En ese nivel, los proveedores pueden usar el contenido que envías para mejorar sus modelos. Por eso te pedimos que no compartas datos personales. Lo que cada proveedor hace con los datos se rige por sus propias condiciones.',
      },
      {
        type: 'p',
        text: 'Si el dictado de tu navegador entra como respaldo para transcribir, el audio puede ir al proveedor de tu navegador (por ejemplo, Google en Chrome). Eso ocurre fuera de nuestro control.',
      },
    ],
  },
  {
    title: '5. Cuánto tiempo guardamos tus datos',
    blocks: [
      {
        type: 'list',
        items: [
          {
            lead: 'Por defecto: nada.',
            text: 'Si no activas el guardado, no se guarda en nuestro servidor ninguna de tus frases ni correcciones. El resumen del final se arma en tu navegador.',
          },
          {
            lead: 'Si activas «Guardar mis frases 7 días»:',
            text: 'guardamos las frases que enviaste y sus correcciones durante 7 días, y después se borran automáticamente. Puedes borrarlas antes, desde el resumen, con el botón «Borrar mi sesión».',
          },
          {
            text: 'El código derivado de tu IP para la cuota diaria se borra a los 3 días.',
          },
          {
            text: 'Los proveedores de IA conservan lo que reciben según sus propias condiciones, que no controlamos.',
          },
        ],
      },
    ],
  },
  {
    title: '6. Lo que no guardamos',
    blocks: [
      {
        type: 'list',
        items: [
          {
            lead: 'Tu audio.',
            text: 'Se envía a Groq para transcribirlo y no queda en nuestro servidor. La opción «Oír tu voz» usa una copia temporal que vive solo en tu navegador.',
          },
          { lead: 'Tu dirección IP, tal cual.', text: '' },
          { lead: 'Tu nombre, correo o cualquier cuenta:', text: 'no los pedimos.' },
        ],
      },
    ],
  },
  {
    title: '7. Cookies y almacenamiento en tu navegador',
    blocks: [
      {
        type: 'p',
        text: 'Este sitio no usa cookies. En tu navegador guardamos solo estas cosas, y solo para que la aplicación funcione:',
      },
      {
        type: 'list',
        items: [
          {
            text: 'Tu elección sobre el consentimiento (con la versión de esta política), para no preguntarte de nuevo en cada pestaña.',
          },
          { text: 'Ajustes de la interfaz.' },
          {
            text: 'Mientras la pestaña esté abierta, tu elección de guardar o no tus frases. Se descarta al cerrarla.',
          },
        ],
      },
      { type: 'p', text: 'No usamos herramientas de analítica ni publicidad.' },
    ],
  },
  {
    id: 'derechos',
    title: '8. Tus derechos',
    blocks: [
      {
        type: 'p',
        text: 'Puedes pedir: acceso (saber qué datos tuyos tenemos), rectificación (corregir datos inexactos), supresión (que borremos tus datos), oposición (que dejemos de tratarlos) y portabilidad (recibir tus datos en un formato que puedas reutilizar).',
      },
      { type: 'p', text: 'Cómo ejercerlos:' },
      {
        type: 'list',
        items: [
          {
            lead: 'Borrar tus frases guardadas:',
            text: 'mientras tengas abierto el resumen de la sesión, pulsa «Borrar mi sesión». Se eliminan del servidor al instante.',
          },
          {
            lead: 'Para lo demás, o si ya cerraste el resumen:',
            text: `escribe a ${EMAIL_TOKEN}. Como no tenemos cuentas, no podemos saber qué frases son tuyas: ayúdanos indicando la fecha y hora aproximadas y alguna frase que dijiste. Te respondemos dentro de ${RESPONSE_DEADLINE}.`,
          },
          { text: 'Recuerda que, además, las frases guardadas se borran solas a los 7 días.' },
        ],
      },
    ],
  },
  {
    id: 'retirar',
    title: '9. Cómo retirar tu consentimiento',
    blocks: [
      { type: 'p', text: 'Puedes hacerlo cuando quieras, sin consecuencias:' },
      {
        type: 'list',
        items: [
          {
            text: 'En la pantalla de inicio, desmarca la casilla «Acepto enviar mi voz y mi texto…».',
          },
          { text: 'O aquí mismo, con el botón de abajo.' },
        ],
      },
      {
        type: 'p',
        text: 'Retirarlo impide nuevas conversaciones con el personaje hasta que lo aceptes de nuevo. No deshace lo ya enviado a los proveedores. Para pedir que se borren tus frases guardadas, mira la sección de derechos.',
      },
      { type: 'withdraw' },
    ],
  },
  {
    title: '10. Menores de edad',
    blocks: [
      {
        type: 'p',
        text: `Este servicio no está dirigido a menores de ${MIN_AGE} años. Si eres menor, usa el servicio con la compañía de una persona adulta responsable.`,
      },
    ],
  },
  {
    title: '11. Reclamos',
    blocks: [
      {
        type: 'p',
        text: `Si crees que tus datos no se tratan como corresponde, primero escríbenos a ${EMAIL_TOKEN}. ${AUTHORITY_NOTE}`,
      },
    ],
  },
  {
    title: '12. Cambios en esta política',
    blocks: [
      {
        type: 'p',
        text: 'Si cambiamos algo que afecte lo que aceptaste, subimos la versión, actualizamos la fecha y te volvemos a pedir tu consentimiento la próxima vez que entres.',
      },
      { type: 'p', text: `${POLICY_VERSION_LABEL} · Última actualización: ${POLICY_UPDATED}` },
    ],
  },
];
