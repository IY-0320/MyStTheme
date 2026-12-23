// Settings stored in SillyTavern's extensionSettings under one key.
//
// extensionSettings.MyStTheme = {
//   schema: 1,
//   device: 'auto' | 'pc' | 'tablet' | 'phone',
//   modules: { [id]: { enabled, devices: { pc, tablet, phone }, options: { ... } } },
// }

import { MODULES, getModuleMeta } from './registry.js';
import { DEVICE_KINDS } from './device.js';

export const SETTINGS_KEY = 'MyStTheme';
const SCHEMA = 1;
const DEVICE_CHOICES = ['auto', ...DEVICE_KINDS];

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

function defaultOptions(meta) {
    const out = {};
    for (const opt of meta.options ?? []) out[opt.key] = structuredClone(opt.default);
    return out;
}

function defaultRecord(meta) {
    return {
        enabled: Boolean(meta.enabled),
        devices: { ...meta.devices },
        options: defaultOptions(meta),
    };
}

/** Keep an option value only if it fits the option's type. */
function sanitizeOption(opt, value) {
    switch (opt.type) {
        case 'bool':
            return typeof value === 'boolean' ? value : opt.default;
        case 'number': {
            const n = Number(value);
            if (!Number.isFinite(n)) return opt.default;
            const min = opt.min ?? -Infinity;
            const max = opt.max ?? Infinity;
            return Math.min(max, Math.max(min, n));
        }
        case 'select':
            return opt.choices.some((c) => c.value === value) ? value : opt.default;
        case 'checks':
            // a list of picked choice values, in choice order
            return Array.isArray(value)
                ? opt.choices.map((c) => c.value).filter((v) => value.includes(v))
                : structuredClone(opt.default);
        default:
            return value ?? opt.default;
    }
}

/** Fill missing or broken parts of one module record. Unknown keys are kept. */
function normalizeRecord(meta, record) {
    const base = defaultRecord(meta);
    if (!isObject(record)) return base;

    const out = { ...record };
    out.enabled = typeof record.enabled === 'boolean' ? record.enabled : base.enabled;

    out.devices = isObject(record.devices) ? { ...record.devices } : {};
    for (const kind of DEVICE_KINDS) {
        if (typeof out.devices[kind] !== 'boolean') out.devices[kind] = base.devices[kind] ?? true;
    }

    out.options = isObject(record.options) ? { ...record.options } : {};
    for (const opt of meta.options ?? []) {
        out.options[opt.key] = Object.hasOwn(out.options, opt.key)
            ? sanitizeOption(opt, out.options[opt.key])
            : structuredClone(opt.default);
    }
    return out;
}

function normalize(raw) {
    const s = isObject(raw) ? raw : {};
    // Future schema migrations go here, keyed on s.schema.
    s.schema = SCHEMA;
    if (!DEVICE_CHOICES.includes(s.device)) s.device = 'auto';
    // extensions switched on after the start (core/ext-later.js)
    s.later = Array.isArray(s.later) ? s.later.filter((n) => typeof n === 'string') : [];
    // the daily extension update check waits (core/update-later.js)
    if (typeof s.updateLater !== 'boolean') s.updateLater = true;
    if (!isObject(s.modules)) s.modules = {};
    delete s.modules['wand-drawer']; // removed: the user did not use it
    for (const meta of MODULES) {
        s.modules[meta.id] = normalizeRecord(meta, s.modules[meta.id]);
    }
    return s;
}

/** Load (and repair) the settings object. Returns the live object inside extensionSettings. */
export function loadSettings() {
    const { extensionSettings } = SillyTavern.getContext();
    const before = JSON.stringify(extensionSettings[SETTINGS_KEY] ?? null);
    extensionSettings[SETTINGS_KEY] = normalize(extensionSettings[SETTINGS_KEY]);
    if (JSON.stringify(extensionSettings[SETTINGS_KEY]) !== before) saveSettings();
    return extensionSettings[SETTINGS_KEY];
}

/** The live settings object. Always read through this; never keep it across chat or settings reloads. */
export function getSettings() {
    const { extensionSettings } = SillyTavern.getContext();
    if (!isObject(extensionSettings[SETTINGS_KEY])) return loadSettings();
    return extensionSettings[SETTINGS_KEY];
}

export function saveSettings() {
    SillyTavern.getContext().saveSettingsDebounced();
}

/** @param {string} id */
export function getModuleRecord(id) {
    return getSettings().modules[id];
}

/**
 * Set one option of a module, sanitized. Returns the stored value.
 * @param {string} id
 * @param {string} key
 * @param {any} value
 */
export function setModuleOption(id, key, value) {
    const meta = getModuleMeta(id);
    const opt = meta?.options?.find((o) => o.key === key);
    const record = getModuleRecord(id);
    record.options[key] = opt ? sanitizeOption(opt, value) : value;
    saveSettings();
    return record.options[key];
}

/** Settings as JSON text, for moving them to another device. */
export function exportSettings() {
    return JSON.stringify({ app: SETTINGS_KEY, ...getSettings() }, null, 2);
}

/**
 * Replace settings with imported JSON text. Throws on invalid input.
 * @param {string} text
 */
export function importSettings(text) {
    const parsed = JSON.parse(text);
    if (!isObject(parsed) || (parsed.app !== undefined && parsed.app !== SETTINGS_KEY) || !isObject(parsed.modules)) {
        throw new Error('MyStTheme 설정 파일이 아니에요.');
    }
    delete parsed.app;
    const { extensionSettings } = SillyTavern.getContext();
    extensionSettings[SETTINGS_KEY] = normalize(parsed);
    saveSettings();
    return extensionSettings[SETTINGS_KEY];
}
