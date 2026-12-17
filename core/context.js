// The object every module receives in enable(ctx) / disable(ctx).
// Everything a module registers through ctx is undone automatically when the
// module is switched off, so modules never leak listeners, timers or styles.

import { createLogger } from './log.js';
import { observe as sharedObserve } from './observer.js';
import { wrap as ledgerWrap } from './patch.js';
import { getModuleRecord, saveSettings, setModuleOption } from './settings.js';

/**
 * @param {object} meta registry entry
 * @param {{ baseUrl: string, device: object }} env
 */
export function createContext(meta, env) {
    /** @type {Function[]} */
    const disposers = [];
    const log = createLogger(meta.id);
    const moduleUrl = new URL(`modules/${meta.id}/`, env.baseUrl);

    const ctx = {
        id: meta.id,
        meta,
        log,
        /** Device info: { kind, detectedKind, isIOS, isIPad, isAndroid, touch, standalone } */
        device: env.device,

        /** SillyTavern context. Call each time; do not keep the result. */
        st: () => SillyTavern.getContext(),

        /** URL of a file inside this module's folder. */
        url: (path) => new URL(path, moduleUrl).href,

        /** Current options of this module (read-only view; use setOption to change). */
        get options() {
            return getModuleRecord(meta.id).options;
        },
        setOption: (key, value) => setModuleOption(meta.id, key, value),

        /** The module's own saved data (lists, orders), kept in its settings record. Live object. */
        data() {
            const record = getModuleRecord(meta.id);
            if (!record.data || typeof record.data !== 'object' || Array.isArray(record.data)) record.data = {};
            return record.data;
        },
        /** Save after changing data(). */
        saveData: () => saveSettings(),

        /** Run fn when the module is switched off. */
        cleanup(fn) {
            disposers.push(fn);
            return fn;
        },

        /** Listen to a SillyTavern event. Returns an unsubscribe function. */
        on(eventType, handler) {
            const { eventSource } = SillyTavern.getContext();
            eventSource.on(eventType, handler);
            return ctx.cleanup(() => eventSource.removeListener(eventType, handler));
        },

        /** addEventListener with automatic removal. */
        listen(target, type, handler, options) {
            target.addEventListener(type, handler, options);
            return ctx.cleanup(() => target.removeEventListener(type, handler, options));
        },

        /** Watch DOM changes through the shared observer. */
        observe(target, callback, options) {
            return ctx.cleanup(sharedObserve(target, callback, options));
        },

        timeout(fn, ms) {
            const id = setTimeout(fn, ms);
            return ctx.cleanup(() => clearTimeout(id));
        },

        interval(fn, ms) {
            const id = setInterval(fn, ms);
            return ctx.cleanup(() => clearInterval(id));
        },

        /** Add a <style> element owned by this module. */
        addStyle(cssText) {
            const el = document.createElement('style');
            el.dataset.mstModule = meta.id;
            el.textContent = cssText;
            document.head.appendChild(el);
            ctx.cleanup(() => el.remove());
            return el;
        },

        /** Add a class to <html> while the module runs. */
        rootClass(className) {
            document.documentElement.classList.add(className);
            return ctx.cleanup(() => document.documentElement.classList.remove(className));
        },

        /** Wrap a function through the patch ledger. */
        wrap(obj, name, makeImpl, label) {
            return ctx.cleanup(ledgerWrap(meta.id, obj, name, makeImpl, label));
        },

        /** Undo everything, newest first. Used by the loader. */
        async dispose() {
            while (disposers.length) {
                const fn = disposers.pop();
                try {
                    await fn();
                } catch (error) {
                    log.error('Cleanup failed', error);
                }
            }
        },
    };
    return ctx;
}
