// In-app log. Phones have no devtools, so errors are kept in a ring buffer
// that the settings panel can show and copy.

const MAX_ENTRIES = 300;
const PREFIX = '[MyStTheme]';

/** @type {{time: number, level: string, source: string, message: string, stack?: string}[]} */
const entries = [];
const listeners = new Set();

function push(level, source, message, error) {
    const entry = {
        time: Date.now(),
        level,
        source,
        message: String(message),
        stack: error?.stack ? String(error.stack) : undefined,
    };
    entries.push(entry);
    if (entries.length > MAX_ENTRIES) entries.splice(0, entries.length - MAX_ENTRIES);

    const consoleFn = level === 'error' ? console.error : level === 'warn' ? console.warn : console.log;
    consoleFn(`${PREFIX}[${source}]`, message, error ?? '');

    for (const fn of listeners) {
        try { fn(entry); } catch { /* a broken listener must not break logging */ }
    }
}

/**
 * Create a logger bound to a source name (core, loader, a module id...).
 * @param {string} source
 */
export function createLogger(source) {
    return {
        info: (message) => push('info', source, message),
        warn: (message, error) => push('warn', source, message, error),
        error: (message, error) => push('error', source, message, error),
    };
}

export function getEntries() {
    return entries.slice();
}

export function clearEntries() {
    entries.length = 0;
    for (const fn of listeners) {
        try { fn(null); } catch { /* ignore */ }
    }
}

/** @param {(entry: object|null) => void} fn */
export function onLog(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
}

/** Plain text for copying into a bug report. */
export function formatEntries() {
    return entries.map((e) => {
        const time = new Date(e.time).toLocaleTimeString();
        const head = `${time} ${e.level.toUpperCase()} [${e.source}] ${e.message}`;
        return e.stack ? `${head}\n${e.stack}` : head;
    }).join('\n');
}

/**
 * Record uncaught errors that come from this extension's files only.
 * @param {string} baseUrl URL of the extension folder
 */
export function captureGlobalErrors(baseUrl) {
    const basePath = new URL(baseUrl).pathname;
    const isOurs = (text) => typeof text === 'string' && text.includes(basePath);
    const log = createLogger('uncaught');

    window.addEventListener('error', (event) => {
        if (isOurs(event.filename) || isOurs(event.error?.stack)) {
            log.error(event.message, event.error);
        }
    });
    window.addEventListener('unhandledrejection', (event) => {
        const reason = event.reason;
        if (isOurs(reason?.stack)) {
            log.error(reason?.message ?? String(reason), reason);
        }
    });
}
