// Regex list, lighter.
//
// Every time a regex script is switched on or off in the Regex panel,
// SillyTavern rebuilds the whole regex list and reloads the open chat from
// the server, drawing every message again. With a long chat each press
// freezes the screen for a while.
//
// This module takes over just the on/off switch of a script row:
// - the script's "disabled" flag is changed and saved the same way
//   SillyTavern saves it (global: settings, scoped: character card,
//   preset: preset extension field),
// - only that row's switch is updated,
// - the chat is reloaded once, when the Regex panel is no longer on screen
//   (panel folded or extensions window closed), instead of on every press.
// The prompt sent to the AI uses the new switches right away (SillyTavern
// reads them each time it builds a prompt); only the look of messages that
// are already on screen waits for the reload.
// Everything else in the panel (edit, delete, move, bulk actions) is left
// to SillyTavern.

const CONTAINERS = {
    saved_regex_scripts: 'global',
    saved_scoped_scripts: 'scoped',
    saved_preset_scripts: 'preset',
};

/** @type {null | { ctx: any, pending: boolean, poll: number, told: boolean }} */
let s = null;

function scriptsOf(type) {
    const c = s.ctx.st();
    if (type === 'global') return c.extensionSettings.regex ?? [];
    if (type === 'scoped') return c.characters?.[c.characterId]?.data?.extensions?.regex_scripts ?? [];
    if (type === 'preset') return c.getPresetManager?.()?.readPresetExtensionField?.({ path: 'regex_scripts' }) ?? [];
    return [];
}

async function save(type, list) {
    const c = s.ctx.st();
    if (type === 'global') {
        c.saveSettingsDebounced();
    } else if (type === 'scoped') {
        await c.writeExtensionField(c.characterId, 'regex_scripts', list);
    } else if (type === 'preset') {
        await c.getPresetManager().writePresetExtensionField({ path: 'regex_scripts', value: list });
    }
}

function panelVisible() {
    const el = document.getElementById('saved_regex_scripts');
    if (!el || !el.isConnected) return false;
    if (typeof el.checkVisibility === 'function') return el.checkVisibility();
    return el.offsetParent !== null;
}

function schedule() {
    if (!s || s.poll) return;
    // Checked twice a second, only while a reload is waiting.
    s.poll = setInterval(() => {
        if (!s) return;
        if (!s.pending) {
            clearInterval(s.poll);
            s.poll = 0;
            return;
        }
        if (!panelVisible()) runReload();
    }, 500);
}

async function runReload() {
    if (!s?.pending) return;
    s.pending = false;
    const c = s.ctx.st();
    if (c.getCurrentChatId?.() === undefined) return;
    s.ctx.log.info('regex panel closed: reloading the chat once');
    try {
        await c.reloadCurrentChat();
    } catch (err) {
        s?.ctx.log.warn(`chat reload failed: ${err.message}`);
    }
}

async function onClick(event) {
    if (!s) return;
    const toggle = event.target instanceof Element ? event.target.closest('.regex-toggle-on, .regex-toggle-off') : null;
    const label = toggle?.closest('.regex-script-label');
    const container = label?.closest('.regex-script-container');
    const type = container ? CONTAINERS[container.id] : null;
    if (!toggle || !label || !type) return;
    const row = label.closest('[id]');
    if (!row || row === container) return;

    const list = scriptsOf(type);
    const script = list.find((x) => x.id === row.id);
    if (!script) return; // unknown row: let SillyTavern handle it

    event.stopPropagation();
    event.preventDefault();

    const disabled = toggle.classList.contains('regex-toggle-on'); // the "on" icon means "press to disable"
    script.disabled = disabled;
    const box = label.querySelector('.disable_regex');
    if (box) box.checked = disabled;
    try {
        await save(type, list);
    } catch (err) {
        s?.ctx.log.error(`could not save regex switch: ${err.message}`);
        toastr.error('정규식 켜기/끄기를 저장하지 못했어요.', 'MyStTheme');
        return;
    }
    if (!s) return;
    if (s.ctx.st().getCurrentChatId?.() !== undefined) {
        s.pending = true;
        schedule();
        if (!s.told) {
            s.told = true;
            toastr.info('정규식 칸을 닫으면 채팅 화면에 한 번에 반영돼요.', 'MyStTheme', { timeOut: 2500 });
        }
    }
}

export async function enable(ctx) {
    s = { ctx, pending: false, poll: 0, told: false };
    // Capture on window: runs before the handlers SillyTavern put on the switch icons.
    ctx.listen(window, 'click', onClick, true);
    ctx.on(ctx.st().eventTypes.CHAT_CHANGED, () => {
        // A freshly drawn chat already follows the current switches.
        if (s) s.pending = false;
    });
    ctx.cleanup(() => {
        if (s?.poll) clearInterval(s.poll);
    });
}

export async function disable() {
    // Do not leave the screen out of date.
    if (s?.pending) await runReload();
    if (s?.poll) clearInterval(s.poll);
    s = null;
}
