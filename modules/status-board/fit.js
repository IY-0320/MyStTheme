// Room for the card in themes that change how a reply is laid out.
//
// Some themes turn .mes into a grid or a wrapping flex row (with .mes_block as display: contents) and
// give each part of the reply a fixed cell or an order number. The card is a part they do not know:
// it would land in a free cell, or first in the row beside the avatar, a few pixels wide.
// - grid: it goes into the reply text's own cell, and the text keeps a margin as tall as the card
// - flex: it takes the text's order number and a full line of its own
// Other themes are left alone.

const texts = new WeakMap(); // card slot -> its .mes_text
let sizes = null;

/** The box that lays el out, looking through display: contents. */
function parentBox(el) {
    for (let p = el.parentElement; p; p = p.parentElement) {
        const style = getComputedStyle(p);
        if (style.display !== 'contents') return style;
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

/**
 * What the page's layout says about a slot's place. Reading it makes the browser bring its styles up to
 * date, so with several cards all are read first and then changed.
 */
export function look(slot, text) {
    const style = parentBox(slot);
    const box = { display: style?.display || '', flexDirection: style?.flexDirection || '', flexWrap: style?.flexWrap || '' };
    if (!/grid|flex/.test(box.display)) return { box, row: null };
    const { order, paddingLeft, paddingRight, gridRowStart, gridRowEnd, gridColumnStart, gridColumnEnd } = getComputedStyle(text);
    return { box, row: { order, paddingLeft, paddingRight, gridRowStart, gridRowEnd, gridColumnStart, gridColumnEnd } };
}

export function fit(slot, text, above, { box, row } = look(slot, text)) {
    const isFlex = /flex/.test(box.display);
    if (isFlex) {
        unfit(slot);
        slot.style.order = row.order; // same number: the order in the page decides above or below
        if (box.flexDirection.startsWith('row') && box.flexWrap !== 'nowrap') {
            // a whole line, as far in as the text is; the usual 520px limit becomes padding on the right
            slot.style.flex = '0 0 100%';
            slot.style.maxWidth = 'none';
            slot.style.boxSizing = 'border-box';
            slot.style.paddingLeft = row.paddingLeft;
            slot.style.paddingRight = `max(${row.paddingRight}, calc(100% - ${row.paddingLeft} - 520px))`;
        }
        return;
    }
    if (!row || row.gridRowStart === 'auto') { // neither, or a grid that follows the order in the page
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
    slot.classList.remove('mst-sb-wide');
}

/** Take a slot off the page and give its text back the margin it had. */
export function drop(slot) {
    if (!slot) return;
    unfit(slot);
    slot.remove();
}
