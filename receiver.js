/**
 * Quizmaster's Google Cast receiver (D-71): the page a Chromecast opens for the shared Cast app.
 * It waits for a remote to send its server's big-screen link, then shows that big screen
 * full-size in a frame. Every Quizmaster server on HTTPS casts with it, so nobody needs a Google
 * registration of their own. Plain JavaScript, no build: published as is on GitHub Pages.
 */

/** The remote's message channel (src/shared/cast.ts has the same). */
export const NAMESPACE = 'urn:x-cast:app.quizmaster';

const RECEIVER_SDK = 'https://www.gstatic.com/cast/sdk/libs/caf_receiver/v3/cast_receiver_framework.js';

/**
 * The big-screen address in a remote's message, if it is one: a Quizmaster big screen
 * (`/screen/<id>#<token>`), over HTTPS (or this page's own protocol, for local tests), marked as
 * cast (`?cast`, so it plays sound without a tap). Anything else: null.
 *
 * @param {unknown} data
 * @param {string} pageProtocol
 * @returns {string | null}
 */
export function screenLinkFrom(data, pageProtocol = 'https:') {
  const raw =
    data && typeof data === 'object' ? /** @type {{ screenUrl?: unknown }} */ (data).screenUrl : null;
  if (typeof raw !== 'string' || raw.length > 600) return null;
  let url;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== pageProtocol) return null;
  if (url.username || url.password) return null;
  if (!/^\/screen\/[\w-]+$/.test(url.pathname)) return null;
  if (!/^[\w-]{16,128}$/.test(url.hash.slice(1))) return null;
  url.search = 'cast';
  return url.href;
}

const TEXT = {
  en: {
    waiting: 'Waiting for the host’s phone to send a game…',
    failed: 'Casting could not start. Try again from the host’s phone.',
  },
  de: {
    waiting: 'Warte darauf, dass das Handy der Spielleitung ein Spiel schickt…',
    failed: 'Das Streamen konnte nicht starten. Versuch es noch einmal vom Handy der Spielleitung.',
  },
  el: {
    waiting: 'Περιμένουμε το κινητό του παρουσιαστή να στείλει ένα παιχνίδι…',
    failed: 'Η μετάδοση δεν ξεκίνησε. Δοκίμασε ξανά από το κινητό του παρουσιαστή.',
  },
};

/** @returns {{ waiting: string; failed: string }} */
function text() {
  const lang = /** @type {keyof typeof TEXT} */ ((navigator.language || 'en').slice(0, 2));
  return TEXT[lang] ?? TEXT.en;
}

/** @param {string} src */
function loadScript(src) {
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src;
    s.onload = resolve;
    s.onerror = reject;
    document.head.append(s);
  });
}

/** Show a big screen: a new frame each time, so the same game sent again reconnects. */
function show(/** @type {string} */ url) {
  document.getElementById('screen')?.remove();
  const frame = document.createElement('iframe');
  frame.id = 'screen';
  frame.title = 'Quizmaster';
  frame.allow = 'autoplay; fullscreen; screen-wake-lock';
  frame.src = url;
  document.body.append(frame);
  document.body.classList.add('showing');
}

async function start() {
  const status = /** @type {HTMLElement} */ (document.getElementById('status'));
  status.textContent = text().waiting;
  try {
    // A test may stand in for Google's library: then it is already there.
    if (!window.cast?.framework?.CastReceiverContext) await loadScript(RECEIVER_SDK);
    const framework = window.cast.framework;
    const context = framework.CastReceiverContext.getInstance();
    context.addCustomMessageListener(NAMESPACE, (/** @type {{ data: unknown }} */ e) => {
      const url = screenLinkFrom(e.data, location.protocol);
      if (url) show(url);
    });
    const options = new framework.CastReceiverOptions();
    // A quiz plays no Cast media: never close for being idle.
    options.disableIdleTimeout = true;
    options.skipPlayersLoad = true;
    options.customNamespaces = { [NAMESPACE]: framework.system.MessageType.JSON };
    context.start(options);
  } catch {
    status.textContent = text().failed;
  }
}

if (typeof document !== 'undefined') void start();
