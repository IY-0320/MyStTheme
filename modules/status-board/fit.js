// Room for the card in themes that lay a reply out as a grid.
//
// Some themes turn .mes into a grid (with .mes_block as display: contents) and give the reply text a
// fixed row. The card, a new item in that grid, would land in whatever cell is free: often a column a
// few pixels wide. There it is put into the reply text's own cell, and the text keeps a margin as tall
// as the card, above or below. Other themes are left alone.

const texts = new WeakMap(); // card slot -> its .mes_text
let sizes = null;

function gridOf(el) {
    for (let p = el.parentElement; p; p = p.parentElement) {
        const d = getComputedStyle(p).display;
        if (d !== 'contents') return /grid/.test(d) ? p : null;
    }
    return null;
}

function clearText(text) {
    if (!text?.mstSbSide) return;
    text.style.removeProperty(text.mstSbSide);
    delete text.mstSbSide;
    delete text.mstSbBase;
}

function room(slot) {
    const text = texts.get(slot);
    if (!text?.mstSbSide) return;
    const h = Math.ceil(slot.getBoundingClientRect().height);
    const want = `${Math.round(text.mstSbBase + h + 16)}px`; // 16: the slot's own 8px margins
    if (text.style.getPropertyValue(text.mstSbSide) !== want) text.style.setProperty(text.mstSbSide, want, 'important');
}

export function fit(slot, text, above) {
    const row = gridOf(slot) ? getComputedStyle(text) : null;
    if (!row || row.gridRowStart === 'auto') { // no grid, or one that follows the order in the page
        unfit(slot);
        slot.classList.toggle('mst-sb-wide', !!row);
        return;
    }
    const side = above ? 'margin-top' : 'margin-bottom';
    if (texts.get(slot) !== text || text.mstSbSide !== side) {
        unfit(slot);
        text.mstSbBase = parseFloat(getComputedStyle(text).getPropertyValue(side)) || 0;
        text.mstSbSide = side;
        texts.set(slot, text);
    }
    slot.style.gridRow = `${row.gridRowStart} / ${row.gridRowEnd}`;
    slot.style.gridColumn = `${row.gridColumnStart} / ${row.gridColumnEnd}`;
    slot.style.alignSelf = above ? 'start' : 'end';
    slot.style.justifySelf = 'stretch';
    // over the text's empty margin, so touches reach the card
    slot.style.position = 'relative';
    slot.style.zIndex = '1';
    sizes ||= new ResizeObserver((list) => list.forEach((e) => room(e.target)));
    sizes.observe(slot);
    room(slot);
}

export function unfit(slot) {
    sizes?.unobserve(slot);
    clearText(texts.get(slot));
    texts.delete(slot);
    slot.removeAttribute('style');
}

/** Take a slot off the page and give its text back the margin it had. */
export function drop(slot) {
    if (!slot) return;
    unfit(slot);
    slot.remove();
}
