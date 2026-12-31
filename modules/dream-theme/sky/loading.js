// The new sky corridor: a picture, two lines of words and the moon on its way, while another chat opens.
// When it shows and goes is the classic design's work (../loading.js); here is only the look.
// The start screen shows the same ten scenes through the MST server plugin (cover.css, cover.json).

import { startLoading } from '../loading.js';
import { PALETTES } from './palettes.js';
import { esc } from './shell.js';

const LAST = 'mst-sk-scene';
let scenes = null;

const pictureUrl = (color, id) => new URL(`./img/load/${color}-${id}.webp`, import.meta.url).href;

/** One of the ten, never the one shown last. */
function next(list) {
    const last = sessionStorage.getItem(LAST);
    const rest = list.filter((s) => s.id !== last);
    const scene = rest[Math.floor(Math.random() * rest.length)] ?? list[0];
    if (scene) sessionStorage.setItem(LAST, scene.id);
    return scene;
}

/** Whose chat the tapped element opens: [name, chat file], empty when it does not say. */
function whose(hit, c) {
    const chid = hit.getAttribute('chid') ?? hit.dataset.chid;
    const group = hit.getAttribute('data-group') || hit.getAttribute('grid') || hit.dataset.grid || hit.dataset.group;
    const avatar = hit.getAttribute('data-avatar') || hit.dataset.avatar;
    const character = chid != null && chid !== '' ? c.characters[Number(chid)] : c.characters.find((x) => avatar && x.avatar === avatar);
    const party = group ? c.groups?.find((g) => String(g.id) === String(group)) : null;
    const file = (hit.getAttribute('data-file') || hit.getAttribute('file_name') || '').replace(/\.jsonl$/, '');
    if (party || character) return [(party ?? character).name, file];
    // a past chat belongs to whoever is open now
    if (file) return [c.groupId ? c.groups?.find((g) => g.id === c.groupId)?.name : c.characters[c.characterId]?.name, file];
    return ['', ''];
}

export function startSkyLoading(ctx) {
    const color = () => (Object.hasOwn(PALETTES, ctx.options.skyColor) ? ctx.options.skyColor : 'dawn');
    let scene = null;
    let words = ['', ''];
    let picture = null; // kept while it loads, so the browser does not drop it

    const read = () => fetch(new URL('./cover.json', import.meta.url)).then((r) => r.json()).then((j) => { scenes = j.scenes; }).catch(() => {});
    ctx.timeout(() => { if (!scenes) read(); }, 6000);

    /** Choose the scene at the tap, so its picture is ready when the screen shows. */
    async function choose() {
        if (!scenes) await read();
        scene = scenes?.length ? next(scenes) : null;
        if (!scene) return;
        picture = new Image();
        picture.src = pictureUrl(color(), scene.id);
    }

    const screen = startLoading(ctx, {
        prepare(hit) { words = whose(hit, ctx.st()); choose(); },
        html() {
            const [name, chat] = words;
            const title = name ? `${name}에게 가는 중` : scene?.title ?? '하늘 복도를 지나는 중';
            const sub = name && chat ? chat : scene?.sub ?? '';
            const pic = scene ? `url('${pictureUrl(color(), scene.id)}')` : 'var(--sk-bg)';
            return `<div class="mst-sk-cover" data-time="${scene?.time ?? ''}" style="--pic:${pic}"><p><b>${esc(title)}</b><span>${esc(sub)}</span></p><i></i></div>`;
        },
    });
    // the library opens a chat by itself, not by a tap on SillyTavern's lists
    ctx.listen(window, 'mst:chat-opening', ({ detail }) => { words = [detail?.name ?? '', '']; choose(); screen.schedule(); });
    ctx.listen(window, 'mst:chat-not-opened', screen.hide);
}
