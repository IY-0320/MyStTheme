// Preset screen, folded (Chat Completion).
//
// SillyTavern's preset panel is long: sliders, then many option blocks, and
// the prompt list (the part used every day) at the very bottom. The less used
// blocks are moved into one folding section ("프리셋 설정") at the place of the
// first one, closed by default; the prompt list stays where it is.
// Blocks keep their ids and SillyTavern's handlers, so they work the same
// inside the fold. Turning this off puts every block back where it was.
// While the fold is closed the moved blocks are not laid out, which also makes
// opening the panel lighter on phones.

const WRAP_ID = 'mst-preset-fold';

/** @type {null | { ctx: any, moved: { el: Element, mark: Comment }[], wrap: HTMLElement | null, timer: any }} */
let s = null;

function blocks() {
    const out = [];
    const range = document.getElementById('range_block_openai');
    if (range) out.push(range);
    const box = document.getElementById('openai_settings');
    if (box) {
        const first = box.querySelector(':scope > div');
        if (first && !first.querySelector('#completion_prompt_manager')) out.push(first);
        for (const b of box.querySelectorAll(':scope > div.range-block.m-t-1')) out.push(b);
    }
    // drop nested ones and ones already in the fold
    return out.filter((el, i) => !el.closest(`#${WRAP_ID}`) && !out.some((o, j) => j !== i && o.contains(el)));
}

function build() {
    if (!s || s.wrap?.isConnected) return;
    if (document.getElementById('te-preset-wrapper')) return; // another extension already folds this
    const list = blocks();
    if (!list.length) return;

    const wrap = document.createElement('div');
    wrap.id = WRAP_ID;
    wrap.className = 'inline-drawer wide100p flexFlowColumn';
    wrap.innerHTML = `
        <div class="inline-drawer-toggle inline-drawer-header">
            <b>프리셋 설정</b>
            <small class="opacity50p">온도·길이·옵션 칸</small>
            <div class="fa-solid fa-circle-chevron-down inline-drawer-icon down"></div>
        </div>
        <div class="inline-drawer-content" style="display: none;"></div>`;
    list[0].before(wrap);
    const content = wrap.querySelector('.inline-drawer-content');
    for (const el of list) {
        const mark = document.createComment('mst-preset-fold');
        el.before(mark);
        content.append(el);
        s.moved.push({ el, mark });
    }
    s.wrap = wrap;
    s.ctx.log.info(`folded ${list.length} preset blocks`);
}

function unbuild() {
    if (!s) return;
    for (const { el, mark } of s.moved) {
        if (mark.isConnected) mark.replaceWith(el);
    }
    s.moved = [];
    s.wrap?.remove();
    s.wrap = null;
}

export async function enable(ctx) {
    s = { ctx, moved: [], wrap: null, timer: null };
    build();
    // SillyTavern can draw the panel later (API switch, first load); look again when it changes
    const panel = document.getElementById('left-nav-panel');
    if (panel) {
        ctx.observe(panel, () => {
            if (!s || s.wrap?.isConnected) return;
            clearTimeout(s.timer);
            s.timer = setTimeout(build, 200);
        }, { childList: true, subtree: true });
    }
    ctx.cleanup(() => clearTimeout(s?.timer));
}

export async function disable() {
    unbuild();
    s = null;
}
