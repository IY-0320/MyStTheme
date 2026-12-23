// Patch ledger: every function this extension wraps is recorded here, so it is
// clear which module took over what, and every wrap can be undone.
//
// If another extension wrapped the same function on top of ours, we cannot put
// the original back without breaking their wrap. In that case our layer is
// switched off and simply passes calls through.

import { createLogger } from './log.js';

const log = createLogger('patch');

/** @type {{owner: string, label: string, obj: object, name: string, original: Function, wrapped: Function, layer: {active: boolean}}[]} */
const ledger = [];

/**
 * Wrap obj[name]. makeImpl receives the original and returns the replacement.
 * Returns a function that undoes the wrap.
 * @param {string} owner module id
 * @param {object} obj
 * @param {string} name
 * @param {(original: Function) => Function} makeImpl
 * @param {string} [label] readable name for the panel, e.g. 'window.fetch'
 */
export function wrap(owner, obj, name, makeImpl, label = name) {
    const original = obj[name];
    if (typeof original !== 'function') {
        throw new TypeError(`${label} is not a function`);
    }
    const others = ledger.filter((p) => p.obj === obj && p.name === name && p.layer.active);
    if (others.length) {
        log.info(`${owner} wraps ${label}, already wrapped by ${others.map((p) => p.owner).join(', ')}`);
    }

    const impl = makeImpl(original);
    const layer = { active: true };
    const wrapped = function (...args) {
        return layer.active ? impl.apply(this, args) : original.apply(this, args);
    };
    obj[name] = wrapped;

    const entry = { owner, label, obj, name, original, wrapped, layer };
    ledger.push(entry);

    return () => {
        if (!layer.active) return;
        layer.active = false;
        if (obj[name] === wrapped) {
            obj[name] = original;
        }
        const i = ledger.indexOf(entry);
        if (i !== -1) ledger.splice(i, 1);
    };
}

/**
 * Who is calling, as text. Chrome keeps only 10 lines of the call stack; with several wraps on one
 * function (each adds two lines) the real caller falls off the end, so ask for more.
 */
export function callStack(depth = 60) {
    const before = Error.stackTraceLimit;
    try {
        Error.stackTraceLimit = depth;
        return new Error().stack || '';
    } finally {
        Error.stackTraceLimit = before;
    }
}

/** For the panel: what is wrapped right now. */
export function listPatches() {
    return ledger.map((p) => ({ owner: p.owner, label: p.label, ontop: p.obj[p.name] === p.wrapped }));
}
