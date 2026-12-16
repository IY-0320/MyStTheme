// SillyTavern internals, for the few features that cannot be done with
// SillyTavern.getContext() and events alone.
//
// The user allowed this (2026-12-16) for: recent chats shown from memory,
// prompt manager quick toggle / drag / lazy render, world info autocomplete.
// Rules:
// - Only modules listed above use this file. Everything else stays on getContext().
// - Imports go through here so a SillyTavern update that moves or renames a
//   file fails in one place, with a clear message, and the module shows an error
//   instead of breaking the page.
// - Always check that what you got still looks the way you expect (functions exist).

// The extension lives at <root>/scripts/extensions/third-party/<folder>/,
// so SillyTavern's own files are four folders up. The URL must be exactly the
// one SillyTavern itself uses, or the browser loads a second, separate copy.
const ROOT = new URL('../../../../', new URL('../', import.meta.url));

const cache = new Map();

/**
 * Import a SillyTavern module, e.g. internal('scripts/openai.js').
 * @param {string} path relative to SillyTavern's public folder
 */
export function internal(path) {
    if (!cache.has(path)) {
        const url = new URL(path, ROOT).href;
        cache.set(path, import(url).catch((err) => {
            cache.delete(path);
            throw new Error(`SillyTavern file ${path} could not be loaded (${err.message}). SillyTavern may have changed.`);
        }));
    }
    return cache.get(path);
}

/**
 * Throw a readable error if obj is missing any of the named functions.
 * @param {any} obj
 * @param {string[]} names
 * @param {string} what readable name for the error
 */
export function expectFunctions(obj, names, what) {
    const missing = names.filter((n) => typeof obj?.[n] !== 'function');
    if (missing.length) {
        throw new Error(`${what}: ${missing.join(', ')} not found. SillyTavern may have changed.`);
    }
}
