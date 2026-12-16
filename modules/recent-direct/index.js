// Recent chats on the home screen: open the chat directly.
//
// When a recent chat is pressed on the home screen, SillyTavern first selects
// the character, which loads and draws that character's *last opened* chat,
// and only then switches to the pressed chat and draws again. With long
// chats that is two full loads.
// Right before SillyTavern handles the press, the character's "last opened
// chat" is set to the pressed one, so selecting the character opens it at
// once. SillyTavern writes the same value itself when a chat is opened, so
// the end result is the same, only one load shorter.
// - Group chats are left alone.
// - With lazy-loaded characters (server setting), a character is only a
//   summary until it is opened and the full load would overwrite the value,
//   so the full character is fetched first and the press is replayed.
// - While a reply is being generated SillyTavern does not switch characters;
//   then the press is left to SillyTavern untouched.

/** @type {null | { ctx: any, replaying: Element | null }} */
let s = null;

function generating() {
    const stop = document.getElementById('mes_stop');
    return !!stop && getComputedStyle(stop).display !== 'none';
}

async function onClick(event) {
    if (!s) return;
    const item = event.target instanceof Element ? event.target.closest('#chat .recentChat') : null;
    if (!item || item.classList.contains('group')) return;
    // Buttons inside the row (rename, delete, pin) do their own thing.
    if (event.target.closest('.renameChat, .deleteChat, .pinChat, button')) return;
    if (s.replaying === item) {
        s.replaying = null;
        return;
    }
    const avatar = item.getAttribute('data-avatar');
    const fileName = item.getAttribute('data-file');
    if (!avatar || !fileName || generating()) return;

    const c = s.ctx.st();
    const ch = c.characters.find((x) => x.avatar === avatar);
    if (!ch) return;
    const name = fileName.replace(/\.jsonl$/i, '');
    if (String(c.characterId) === String(c.characters.indexOf(ch))) return; // same character: no double load anyway

    if (ch.shallow && typeof c.getOneCharacter === 'function') {
        // Hold the press, load the full character, then press again.
        event.stopImmediatePropagation();
        event.preventDefault();
        try {
            await c.getOneCharacter(avatar);
        } catch (err) {
            s?.ctx.log.warn(`could not load ${avatar}: ${err.message}`);
        }
        if (!s) return;
        const full = s.ctx.st().characters.find((x) => x.avatar === avatar);
        if (full) full.chat = name;
        s.replaying = item;
        item.click();
        return;
    }
    ch.chat = name;
}

export async function enable(ctx) {
    s = { ctx, replaying: null };
    // Window capture: runs before SillyTavern's own listener on the row.
    ctx.listen(window, 'click', onClick, true);
}

export async function disable() {
    s = null;
}
