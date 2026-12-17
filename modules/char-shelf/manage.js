// Character list window: the folder manager (tag list) and its row drag.
// The grip has touch-action: none, so a finger on it drags at once and a
// finger elsewhere scrolls the list. Signals come from the document: moving
// the dragged row in the list would drop a pointer capture held by the row.

import * as T from './tags.js';
import { entries, allTags } from './data.js';
import { manageHtml } from './view.js';

export function html(openId, foldersOn) {
    const all = entries();
    const rows = allTags().map((tag) => {
        const keys = new Set(T.uses(tag.id));
        const users = all.filter((e) => keys.has(e.tagKey));
        return { tag, count: users.length, face: users.find((e) => e.img) ?? null };
    });
    return manageHtml(rows, { foldersOn, open: openId, types: T.TYPES, colors: T.COLORS });
}

/** Drag one row by its grip; calls done(order) when let go. */
export function dragRow(e, list, done) {
    const row = e.target.closest('[data-tagrow]');
    if (!row || !list) return;
    e.preventDefault();
    const scroller = list.closest('.mst-cs-body');
    const r0 = row.getBoundingClientRect();
    const y0 = e.clientY;
    row.classList.add('mst-cs-dragging');
    let lastY = e.clientY;
    let tr = 0;
    let timer = 0;
    const follow = () => {
        // stay under the finger while the other rows move around it
        const natural = row.getBoundingClientRect().top - tr;
        tr = Math.round(r0.top + (lastY - y0) - natural);
        row.style.translate = `0 ${tr}px`;
    };
    const move = (ev) => {
        lastY = ev.clientY;
        const rows = [...list.querySelectorAll('[data-tagrow]')].filter((x) => x !== row);
        for (const other of rows) {
            const b = other.getBoundingClientRect();
            const mid = b.top + b.height / 2;
            if (lastY < mid && other.compareDocumentPosition(row) & Node.DOCUMENT_POSITION_FOLLOWING) {
                other.before(row);
                break;
            }
            if (lastY > mid && other.compareDocumentPosition(row) & Node.DOCUMENT_POSITION_PRECEDING) {
                other.after(row);
            }
        }
        follow();
        // near the edges the list keeps scrolling
        const sb = scroller?.getBoundingClientRect();
        clearInterval(timer);
        if (sb && (lastY < sb.top + 40 || lastY > sb.bottom - 40)) {
            const step = lastY < sb.top + 40 ? -10 : 10;
            timer = setInterval(() => {
                scroller.scrollTop += step;
                follow();
            }, 30);
        }
    };
    const up = () => {
        clearInterval(timer);
        document.removeEventListener('pointermove', move);
        document.removeEventListener('pointerup', up);
        document.removeEventListener('pointercancel', up);
        row.classList.remove('mst-cs-dragging');
        row.style.translate = '';
        done([...list.querySelectorAll('[data-tagrow]')].map((x) => x.dataset.tagrow));
    };
    document.addEventListener('pointermove', move);
    document.addEventListener('pointerup', up);
    document.addEventListener('pointercancel', up);
}
