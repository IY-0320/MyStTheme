// Phone portraits. Keep all controls outside .mes_text: ST and translators replace it.
import { startAlbum } from './album.js';
import { button, media } from './media.js';

const layouts = { album: 0.94, beside: 118 / 326, stage: 1, melt: 0.93 };
const frame = '<svg class="mst-sk-arch" aria-hidden="true" viewBox="0 0 136 344"><path d="M3 341V69a65 65 0 1 1 130 0V341Z" stroke="currentColor" fill="none"/><path fill="currentColor" d="M120 10Q121 21 130 22Q121 23 120 34Q119 23 110 22Q119 21 120 10M133 34L137 40L133 46L129 40ZM4 242Q4 250 11 250Q4 250 4 258Q4 250 -3 250Q4 250 4 242"/></svg>';

export function startPictures(ctx, api) {
    const { portraits, openPicker } = api;
    const chat = document.getElementById('chat');
    const layout = () => Object.hasOwn(layouts, ctx.options.skyPortrait) ? ctx.options.skyPortrait : 'album';
    const folded = new WeakSet();
    const stage = document.createElement('div');
    stage.id = 'mst-sk-stage';
    const stop = button('그리는 중…  멈추기', () => portraits.stop(), 'mst-sk-stop');
    stop.hidden = true;
    document.body.append(stop);
    let sequence = 0;
    let active = true;
    let pending = false;
    const repaint = () => {
        const who = portraits.speaker();
        if (active && who) refresh(who).catch(err => ctx.log.error('Portrait refresh failed', err));
    };
    const album = startAlbum(ctx, api, (msg) => {
        folded.add(msg);
        repaint();
    }, repaint);
    const clear = () => {
        sequence++;
        stage.remove();
        stage.replaceChildren();
        chat.querySelectorAll('.mst-sk-portrait').forEach(el => el.remove());
        album.close();
    };
    ctx.cleanup(() => { active = false; clear(); stop.remove(); });

    function picture(who, url, kind, small, right) {
        const { msg, ch } = who;
        const box = document.createElement('div');
        box.className = `mst-sk-portrait mst-sk-${kind}${small ? ' small' : ''}${right ? ' right' : ''}`;
        const show = () => album.view(who, url);
        const change = () => openPicker(who, url);
        if (folded.has(msg)) {
            box.className = 'mst-sk-portrait mst-sk-fold';
            box.append(button('그림 펼치기', () => { folded.delete(msg); repaint(); }));
            return box;
        }
        const open = button('', show, 'mst-sk-photo');
        open.setAttribute('aria-label', ch.name + ' 그림 크게 보기');
        const img = media(url, ch.name);
        portraits.applyFit(img, url);
        open.append(img);
        box.append(open);
        img.addEventListener('error', () => {
            open.replaceChildren('그림을 열 수 없어요');
            open.classList.add('missing');
        }, { once: true });
        if (kind === 'album') {
            const caption = document.createElement('div');
            const name = document.createElement('b');
            name.textContent = ch.name;
            caption.append(name, button('바꾸기', change));
            box.append(caption);
        } else if (kind === 'beside' && !small) {
            box.insertAdjacentHTML('beforeend', frame);
        } else if (kind === 'stage') {
            img.loading = 'eager';
            box.append(button(ch.name, change, 'mst-sk-tag'));
            const moon = button('', () => {
                const details = chat.querySelector(`.mes[mesid="${who.id}"] .mes_reasoning_details`);
                if (!details?.offsetHeight) return album.open();
                details.open = !details.open;
                details.scrollIntoView({ block: 'nearest' });
            }, 'mst-sk-moon');
            moon.setAttribute('aria-label', '생각한 내용 또는 꿈 앨범');
            box.append(moon);
            const past = document.createElement('div');
            past.className = 'mst-sk-past';
            for (const item of album.entries(3).reverse()) {
                const tile = button('', () => album.view(item, item.url));
                tile.append(media(item.url, item.ch.name));
                past.append(tile);
            }
            box.append(past);
        }
        return box;
    }

    // Reuse the existing media element on unrelated events. A swipe can replace
    // the message content while leaving the .mes_block node in place.
    const cache = new WeakMap();
    function paint(holder, who, url, kind, before, right) {
        const old = holder.querySelector(':scope > .mst-sk-portrait');
        if (!url) { old?.remove(); return; }
        const card = kind === 'album' && url === portraits.cardUrl(who.ch);
        const small = kind !== 'stage' && (card || String(who.msg.mes || '').length < 100);
        const history = kind === 'stage' ? album.entries(3).map(item => [item.id, item.url]) : null;
        const key = JSON.stringify([kind, history, who.id, who.ch.name, url, small, right, folded.has(who.msg), who.msg.swipe_id]);
        const prior = cache.get(old);
        if (prior?.key === key && prior.msg === who.msg) {
            portraits.applyFit(old.querySelector('img,video'), url);
            return;
        }
        const box = picture(who, url, kind, small, right);
        cache.set(box, { msg: who.msg, key });
        old?.remove();
        holder.insertBefore(box, before);
    }

    async function refresh(last) {
        if (!active) return;
        const token = ++sequence;
        const kind = layout();
        const atEnd = chat.scrollHeight - chat.scrollTop - chat.clientHeight < 12;
        const top = chat.scrollTop;
        if (kind !== 'stage') {
            stage.remove();
            stage.replaceChildren();
        }
        const c = ctx.st();
        const work = [];
        let count = 0;
        for (const row of chat.querySelectorAll(':scope > .mes[mesid]')) {
            const holder = row.querySelector('.mes_block');
            const text = holder?.querySelector(':scope > .mes_text');
            if (!text) continue;
            const id = Number(row.getAttribute('mesid'));
            const who = portraits.at(id, c);
            const latest = id === last.id;
            if (!who || kind === 'stage' || (kind === 'melt' && !latest)) {
                holder.querySelector(':scope > .mst-sk-portrait')?.remove();
                continue;
            }
            const right = ++count % 2 === 0;
            work.push(portraits.resolve(who, latest).then(url => {
                if (token !== sequence || !row.isConnected || c.chat[id] !== who.msg) return;
                paint(holder, who, url, kind, text, right);
            }));
        }
        if (kind === 'stage' && last.msg) {
            const url = await portraits.resolve(last);
            if (token !== sequence) return;
            stage.classList.toggle('mst-sk-folded', folded.has(last.msg));
            if (!stage.isConnected) chat.before(stage);
            paint(stage, last, url, kind, null, false);
        } else if (!last.msg) stage.remove();
        await Promise.all(work);
        if (token === sequence && atEnd && chat.scrollTop === top) chat.scrollTop = chat.scrollHeight;
    }

    // React only to added or removed rows, never to streaming text.
    ctx.observe(chat, (records) => {
        if (pending || !records.some(r => [...r.addedNodes, ...r.removedNodes].some(n => n.matches?.('.mes')))) return;
        pending = true;
        requestAnimationFrame(() => { pending = false; repaint(); });
    }, { childList: true });
    return {
        refresh, clear,
        busy(on) { stop.hidden = !on; },
        ratio: () => layouts[layout()],
    };
}
