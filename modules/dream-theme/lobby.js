/**
 * Dreamcore theme stage 6 (part 1): the lobby's top corner.
 * While no chat is open (SillyTavern's start screen), a kaomoji with a small
 * speech bubble sits top left and a round "나" button top right (opens the
 * persona drawer). SillyTavern's own start screen stays below.
 * The rest of the lobby comes after the person redraws it.
 */

import { openDrawer } from './tools.js';

export function startLobby(ctx) {
    const root = document.documentElement;
    const sheld = document.getElementById('sheld');
    if (!sheld) return null;
    const st = () => SillyTavern.getContext();

    const el = document.createElement('div');
    el.id = 'mst-lobby';
    el.innerHTML = `
        <div class="mst-lb-kao" aria-hidden="true">⸜( ◜࿁◝ )⸝</div>
        <div class="mst-lb-say">여기 와 본 적 있지?</div>
        <button type="button" class="mst-lb-me" title="페르소나" aria-label="페르소나">나</button>`;
    sheld.append(el);
    ctx.cleanup(() => el.remove());

    ctx.listen(el.querySelector('.mst-lb-me'), 'click', () => openDrawer('persona-management-button'));

    const inLobby = () => {
        const c = st();
        return !c.groupId && (c.characterId === undefined || c.characterId === null || c.characterId === '');
    };
    const chat = document.getElementById('chat');
    function update() {
        root.classList.toggle('mst-lobby', inLobby());
        root.classList.toggle('mst-lb-welcome', !!chat?.querySelector(':scope > .welcomePanel'));
    }
    update();
    // the welcome panel comes and goes as a direct child of #chat (only childList of #chat itself is watched)
    if (chat) ctx.observe(chat, () => update(), { childList: true });
    const ev = st().eventTypes;
    ctx.on(ev.CHAT_CHANGED, update);
    if (ev.APP_READY) ctx.on(ev.APP_READY, update);
    ctx.cleanup(() => root.classList.remove('mst-lobby', 'mst-lb-welcome'));
    return { update };
}
