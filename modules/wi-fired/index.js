// World info used by a reply.
//
// While building the prompt SillyTavern sends WORLD_INFO_ACTIVATED with every
// entry that went in. We keep that list and write it into the reply that the
// same generation produces (message.extra.mst_wi and the current swipe's extra,
// so each swipe keeps its own list). Each item: { w: book, u: uid, c: constant, t: title }.
// Replies recorded by breeze (extra.breeze_wi, same item shape) are shown too.
//
// The name line of the reply gets a small "월드인포 n" mark. Pressing it opens
// a list grouped by book; pressing an item opens that entry in the world info
// editor. Quiet (background) generations and impersonation are ignored; dry
// runs never send the event.

const KEY = 'mst_wi';
const OLD_KEY = 'breeze_wi';

/** @type {null | { ctx: any, genType: string, pending: any, saveTimer: any, pop: HTMLElement | null, popFor: number | null, paintRaf: number }} */
let s = null;

const st = () => SillyTavern.getContext();
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const mesById = (id) => document.querySelector(`#chat > .mes[mesid="${id}"]`);

function listOf(message) {
    const extra = message?.extra;
    const list = extra?.[KEY] ?? extra?.[OLD_KEY];
    return Array.isArray(list) ? list : null;
}

function swipeData(message) {
    const info = Array.isArray(message?.swipe_info) ? message.swipe_info[message.swipe_id ?? 0] : null;
    return info && typeof info === 'object' ? info : null;
}

function saveSoon() {
    clearTimeout(s.saveTimer);
    s.saveTimer = setTimeout(() => { try { st().saveChat?.(); } catch { /* next save carries it */ } }, 800);
}

// ---------------------------------------------------------------- events

function onStart(type, _options, dryRun) {
    if (!s || dryRun) return;
    s.genType = type || 'normal';
    if (s.genType !== 'quiet' && s.genType !== 'impersonate') s.pending = null;
}

function onActivated(entries) {
    if (!s || s.genType === 'quiet' || s.genType === 'impersonate') return;
    const list = (Array.isArray(entries) ? entries : []).map((e) => ({
        w: String(e?.world ?? ''),
        u: Number(e?.uid),
        c: !!e?.constant,
        t: String(e?.comment || (Array.isArray(e?.key) ? e.key.join(', ') : '') || '(제목 없음)').normalize('NFC'),
    }));
    s.pending = { list, chat: st().getCurrentChatId?.(), at: Date.now() };
}

function onReceived(id) {
    if (!s?.pending) return;
    const c = st();
    if (s.pending.chat !== c.getCurrentChatId?.()) return;
    const message = c.chat?.[Number(id)];
    if (!message || message.is_user || message.is_system) return;
    message.extra = message.extra || {};
    message.extra[KEY] = s.pending.list;
    const swipe = swipeData(message);
    if (swipe) {
        swipe.extra = swipe.extra || {};
        swipe.extra[KEY] = s.pending.list;
    }
    s.pending = null;
    saveSoon();
    paint(mesById(id));
}

// ---------------------------------------------------------------- marks

function paint(mes) {
    if (!s || !mes?.isConnected || mes.getAttribute('is_user') === 'true') return;
    const line = mes.querySelector('.ch_name .alignItemsBaseline') || mes.querySelector('.ch_name');
    if (!line) return;
    const list = listOf(st().chat?.[Number(mes.getAttribute('mesid'))]);
    let chip = line.querySelector(':scope > .mst-wi-chip');
    if (!list?.length) { chip?.remove(); return; }
    if (!chip) {
        chip = document.createElement('small');
        chip.className = 'mst-wi-chip interactable';
        chip.tabIndex = 0;
        chip.title = '이 답에 들어간 월드인포';
        line.appendChild(chip);
    }
    chip.textContent = `월드인포 ${list.length}`;
}

function paintAll() {
    if (!s || s.paintRaf) return;
    s.paintRaf = requestAnimationFrame(() => {
        if (!s) return;
        s.paintRaf = 0;
        document.querySelectorAll('#chat > .mes').forEach(paint);
        if (s.popFor !== null && !listOf(st().chat?.[s.popFor])) closePop();
    });
}

// ---------------------------------------------------------------- list popup

function closePop() {
    s?.pop?.remove();
    if (s) { s.pop = null; s.popFor = null; }
}

function openPop(id, chip) {
    const list = listOf(st().chat?.[id]);
    if (!list?.length) return;
    closePop();
    const byBook = new Map();
    for (const it of list) {
        if (!byBook.has(it.w)) byBook.set(it.w, []);
        byBook.get(it.w).push(it);
    }
    const pop = document.createElement('div');
    pop.className = 'mst-wi-pop';
    pop.innerHTML = [...byBook].map(([w, items]) => `<div class="mst-wi-book">${esc(w || '(이름 없음)')}</div>`
        + items.map((it) => `<div class="mst-wi-item interactable" tabindex="0" data-w="${esc(w)}" data-u="${esc(it.u)}" title="월드인포 편집기에서 보기"><span class="mst-wi-dot ${it.c ? 'is-const' : 'is-key'}"></span><span>${esc(it.t)}</span></div>`).join('')).join('')
        + '<small class="mst-wi-legend"><span class="mst-wi-dot is-const"></span>항상 들어감 <span class="mst-wi-dot is-key"></span>키워드로 들어감</small>';
    pop.addEventListener('click', (e) => {
        const item = e.target.closest('.mst-wi-item');
        if (!item) return;
        closePop();
        openInEditor(item.dataset.w, Number(item.dataset.u));
    });
    document.body.appendChild(pop);
    s.pop = pop;
    s.popFor = id;
    // place under the mark, kept inside the screen (top-anchored: see notes section 4)
    const r = chip.getBoundingClientRect();
    const w = Math.min(320, window.innerWidth - 16);
    pop.style.width = `${w}px`;
    pop.style.left = `${Math.max(8, Math.min(r.left, window.innerWidth - w - 8))}px`;
    const below = window.innerHeight - r.bottom - 12;
    const h = pop.offsetHeight;
    pop.style.top = `${below >= Math.min(h, 220) ? r.bottom + 4 : Math.max(8, r.top - Math.min(h, r.top - 12) - 4)}px`;
    pop.style.maxHeight = `${Math.max(160, below >= Math.min(h, 220) ? below : r.top - 16)}px`;
}

/** Open the world info editor on the book, then show the entry. */
async function openInEditor(book, uid) {
    const $ = window.jQuery;
    if (!$) return;
    if (!$('#WorldInfo').is(':visible')) $('#WIDrawerIcon').trigger('click');
    const select = document.getElementById('world_editor_select');
    const option = select ? [...select.options].find((o) => o.textContent === book) : null;
    if (!option) {
        toastr.warning(`월드인포 "${book}"를 찾지 못했어요. 이름이 바뀌었거나 지워졌을 수 있어요.`);
        return;
    }
    if (select.value !== option.value) $(select).val(option.value).trigger('change');
    // wait for the entries to be drawn, then find this one
    for (let i = 0; i < 40; i++) {
        await new Promise((r) => setTimeout(r, 100));
        const entry = document.querySelector(`#world_popup_entries_list .world_entry[uid="${uid}"]`);
        if (entry) {
            entry.scrollIntoView({ block: 'center' });
            const toggle = entry.querySelector('.inline-drawer-toggle');
            const content = entry.querySelector('.inline-drawer-content');
            if (toggle && (!content || getComputedStyle(content).display === 'none')) toggle.click();
            entry.classList.add('mst-wi-flash');
            setTimeout(() => entry.classList.remove('mst-wi-flash'), 1600);
            return;
        }
    }
    toastr.info('이 항목이 지금 쪽에 없어요. 월드인포 창에서 검색해 주세요.');
}

function onChatClick(e) {
    const chip = e.target.closest?.('.mst-wi-chip');
    if (!chip || !s) return;
    e.preventDefault();
    e.stopPropagation();
    const id = Number(chip.closest('.mes')?.getAttribute('mesid'));
    if (s.popFor === id) closePop();
    else openPop(id, chip);
}

function onDocDown(e) {
    if (!s?.pop) return;
    if (e.target.closest?.('.mst-wi-pop, .mst-wi-chip')) return;
    closePop();
}

// ---------------------------------------------------------------- module

export async function enable(ctx) {
    s = { ctx, genType: 'normal', pending: null, saveTimer: 0, pop: null, popFor: null, paintRaf: 0 };
    const t = ctx.st().eventTypes;
    ctx.on(t.GENERATION_STARTED, onStart);
    ctx.on(t.WORLD_INFO_ACTIVATED, onActivated);
    ctx.on(t.MESSAGE_RECEIVED, onReceived);
    ctx.on(t.CHARACTER_MESSAGE_RENDERED, (id) => paint(mesById(id)));
    for (const ev of [t.MESSAGE_SWIPED, t.MESSAGE_DELETED, t.MESSAGE_UPDATED, t.MORE_MESSAGES_LOADED]) {
        if (ev) ctx.on(ev, paintAll);
    }
    ctx.on(t.CHAT_CHANGED, () => { closePop(); if (s) s.pending = null; paintAll(); });
    const chat = document.getElementById('chat');
    if (chat) {
        ctx.listen(chat, 'click', onChatClick, true);
        ctx.listen(chat, 'scroll', closePop, { passive: true });
    }
    ctx.listen(document, 'pointerdown', onDocDown, true);
    ctx.listen(document, 'keydown', (e) => { if (e.key === 'Escape') closePop(); });
    ctx.cleanup(() => {
        closePop();
        document.querySelectorAll('.mst-wi-chip').forEach((el) => el.remove());
        if (s?.paintRaf) cancelAnimationFrame(s.paintRaf);
        clearTimeout(s?.saveTimer);
    });
    paintAll();
}

export async function disable() {
    s = null;
}

export function onOptionChange() {}
