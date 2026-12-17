// Character list window: SillyTavern's own card editor (or group editor)
// shown inside the window. Nothing is rebuilt: the editor block is lent from
// the right drawer and given back, so typing and saving stay SillyTavern's.
//
// SillyTavern fills the editor for the open chat when its "selected
// character" button is pressed. While the block is lent, a hidden block
// (SillyTavern switched its drawer to another page) means "give it back".

const IDS = { char: 'rm_ch_create_block', group: 'rm_group_chats_block' };

/** @type {null | {block: HTMLElement, mark: Comment, watch: MutationObserver, kind: string}} */
let lent = null;

const shown = (el) => !!el && el.style.display !== 'none';

/**
 * Fill SillyTavern's editor for the open chat and move it into host.
 * @returns {Promise<boolean>}
 */
export async function lend(host, kind, onGone) {
    giveBack();
    document.getElementById('rm_button_selected_ch')?.click();
    const block = document.getElementById(IDS[kind]);
    // the group page is switched to after a short wait in SillyTavern
    for (let i = 0; i < 20 && !shown(block); i++) await new Promise((r) => setTimeout(r, 25));
    if (!block || !shown(block) || !host.isConnected) return false;
    const mark = document.createComment('mst-cs-editor');
    block.before(mark);
    host.append(block);
    const watch = new MutationObserver(() => {
        if (!shown(block)) {
            giveBack();
            onGone?.();
        }
    });
    watch.observe(block, { attributes: true, attributeFilter: ['style'] });
    lent = { block, mark, watch, kind };
    return true;
}

/** Put the editor back in the drawer where it came from. */
export function giveBack() {
    if (!lent) return;
    lent.watch.disconnect();
    if (lent.mark.isConnected) lent.mark.replaceWith(lent.block);
    else document.getElementById('right-nav-panel')?.append(lent.block);
    lent = null;
}

export const isLent = () => !!lent;
export const lentKind = () => lent?.kind ?? null;
