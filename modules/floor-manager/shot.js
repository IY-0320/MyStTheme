// Screenshot of one floor as a PNG file.
//
// The floor's own block in the chat is captured when it is on the page; when
// it is not (not loaded yet, or folded away by a light-chat module), a copy is
// built from SillyTavern's message template with the formatted text and put
// off screen inside #chat so the theme's styles apply.
// The capture library (snapdom, MIT) is loaded only on the first screenshot.

let lib = null;

const EXCLUDE = [
    '.mes_buttons', '.extraMesButtons', '.mes_edit_buttons', '.swipe_left', '.swipe_right',
    '.swipeRightBlock', '.swipes-counter', '.mst-pr-btn', '.mes_ghost', '.mesIDDisplay', '.tokenCounterDisplay',
    '.mes_timer', '.mes_edit_done', '.mes_edit_cancel',
];

function pickBg(el) {
    for (let n = el; n && n !== document.documentElement; n = n.parentElement) {
        const c = getComputedStyle(n).backgroundColor;
        if (c && c !== 'transparent' && !/rgba\([^)]*,\s*0\)$/.test(c)) return c;
    }
    const v = getComputedStyle(document.body).getPropertyValue('--SmartThemeBlurTintColor').trim();
    return v || '#222';
}

function stamp(d = new Date()) {
    const p = (v) => String(v).padStart(2, '0');
    return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

function buildCopy(c, n) {
    const m = c.chat[n];
    const tpl = document.querySelector('#message_template .mes');
    const chat = document.getElementById('chat');
    if (!tpl || !chat) return null;
    const el = /** @type {HTMLElement} */ (tpl.cloneNode(true));
    el.setAttribute('mesid', String(n));
    el.setAttribute('is_user', String(!!m.is_user));
    el.setAttribute('is_system', String(!!m.is_system));
    el.setAttribute('ch_name', m.name ?? '');
    const name = el.querySelector('.name_text');
    if (name) name.textContent = m.name ?? '';
    // borrow the avatar from a shown message of the same speaker
    const same = [...chat.querySelectorAll('.mes')].find((x) => x.getAttribute('ch_name') === (m.name ?? '') && x.getAttribute('is_user') === String(!!m.is_user));
    const img = el.querySelector('.avatar img');
    const src = same?.querySelector('.avatar img')?.getAttribute('src');
    if (img && src) img.setAttribute('src', src);
    else el.querySelector('.avatar')?.remove();
    const text = el.querySelector('.mes_text');
    const body = typeof m.extra?.display_text === 'string' && m.extra.display_text ? m.extra.display_text : (m.mes ?? '');
    if (text) text.innerHTML = c.messageFormatting(body, m.name, !!m.is_system, !!m.is_user, n);
    Object.assign(el.style, { position: 'absolute', left: '-100000px', top: '0', width: `${chat.clientWidth || 600}px` });
    chat.appendChild(el);
    return el;
}

function download(blob, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}

/** Returns { file, copy } where copy says the chat block was not on the page. */
export async function shoot(ctx, n) {
    const c = ctx.st();
    const m = c.chat[n];
    if (!m) throw new Error('no such floor');
    let el = /** @type {HTMLElement | null} */ (document.querySelector(`#chat .mes[mesid="${n}"]`));
    let temp = null;
    if (!el || !el.offsetHeight) {
        temp = buildCopy(c, n);
        el = temp;
    }
    if (!el) throw new Error('no message block');
    try {
        lib ??= import(ctx.url('vendor/snapdom.mjs'));
        const { snapdom } = await lib;
        const cap = await snapdom(el, { backgroundColor: pickBg(el), exclude: EXCLUDE, excludeMode: 'remove' });
        const blob = await cap.toBlob({ format: 'png', scale: 2 });
        const file = `${String(m.name || 'floor').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '').trim() || 'floor'} #${n} ${stamp()}.png`;
        download(blob, file);
        return { file, copy: !!temp, blob };
    } finally {
        temp?.remove();
    }
}
