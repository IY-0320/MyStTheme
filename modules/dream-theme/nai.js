// Dreamcore theme: a NovelAI picture of the character for the side panel (stage 2-3).
//
// Nothing in SceneBook+ is changed: its saved settings are only read.
//   - Art style: SceneBook+ main prompt (style) and negative prompt.
//   - Look: SceneBook+ people list (account, then character, then chat layer),
//     the person whose name matches the character: appearance + outfit + negative.
//     No person there: the look is asked once from the card description and kept.
//   - Expression and pose: the latest reply is turned into a few English tags by
//     the connection profile SceneBook+ uses for its scene analysis (else the chat).
// The picture is drawn by SceneBook's server plugin with SceneBook's model settings
// (draw-scenebook.js); without SceneBook, by SillyTavern's own image generation
// (/imagine quiet=true). Either way it is not posted to the chat and a copy lands in
// the character's gallery. Its address is kept on the message (extra), so each
// reply / swipe keeps its own picture.
import { drawWithSceneBook, withLook } from './draw-scenebook.js';

const SB = 'autopic2';
// NovelAI Opus draws for free up to 1024×1024 pixels and 28 steps: stay inside that
const MAX_PIXELS = 1024 * 1024;
const FREE_STEPS = 28;
let frameRatio = 88 / 300;

// NovelAI draws a head and shoulders well on its usual tall page. On a page as narrow as the tall frames it
// draws the whole body with a small face, so those frames show the middle of a usual page instead.
const NARROWEST = 832 / 1216;

/** A size for the picture frame, sides in steps of 64, never past the free pixel count. */
export function pictureSize(targetRatio) {
    if (!targetRatio) {
        const r = document.querySelector('#mst-side .mst-side-photo')?.getBoundingClientRect();
        if (r && r.width > 20 && r.height > 20) frameRatio = r.width / r.height;
    }
    const ratio = Math.min(1, Math.max(NARROWEST, targetRatio || frameRatio));
    let height = Math.floor(Math.sqrt(MAX_PIXELS / ratio) / 64) * 64;
    let width = Math.floor((height * ratio) / 64 + 0.001) * 64;
    while (width * height > MAX_PIXELS) height -= 64;
    width = Math.max(320, width);
    return { width, height };
}

const EXPRESSION_SYSTEM = [
    'You turn a roleplay reply into image tags for a single character portrait.',
    'Write only Danbooru-style English tags, comma separated, on one line.',
    'The picture shows the head and chest only, with the face large and clearly visible.',
    'Describe the named character only: facial expression, eyes and gaze, mouth, blush or tears, head tilt, and a hand or a held thing only if it is near the face.',
    'No legs, no whole-body pose, no camera or framing tags, nothing that covers or turns away the face.',
    'At most 14 tags. No hair, eye color, body type or clothing unless the reply changes them. No names, no sentences, no explanations.',
    'End with one background tag: a single plain color that fits the mood of the reply (for example orange background, light blue background, pastel pink background).',
    'Only if the reply clearly names a place, use one short simple place tag instead (for example classroom, kitchen, park).',
    'No dark, horror, chaotic or abstract backgrounds unless the reply is clearly frightening.',
].join(' ');

// Background words in the shared art style would fight the plain background asked for above.
const BACKGROUND_WORDS = /\b(background|backdrop|scenery|landscape|foliage|bokeh)\b/i;
const noBackground = (text) => String(text ?? '').split(',').filter(t => !BACKGROUND_WORDS.test(t)).join(',');
// Another framing than ours pulls the face small or out of the picture.
const FRAMING_WORDS = /\b(full body|cowboy shot|upper body|lower body|wide shot|very wide shot|close-?up|portrait|from behind|back turned|head out of frame|multiple views|4koma)\b/i;
const noFraming = (text) => String(text ?? '').split(',').filter(t => !FRAMING_WORDS.test(t)).join(',');
const FRAMING = 'solo, upper body, face focus, simple background';

const LOOK_SYSTEM = [
    'You turn a character description into image tags for a portrait.',
    'Write only Danbooru-style English tags, comma separated, on one line.',
    'Cover: gender and age look (1girl / 1boy / 1other, adult if stated), hair color and style, eye color, skin, body type, notable features, usual outfit and accessories.',
    'At most 24 tags. No personality, no story, no names, no explanations.',
].join(' ');

function cleanTags(text, max) {
    let s = String(text ?? '');
    s = s.replace(/<think>[\s\S]*?<\/think>/gi, '').replace(/<thinking>[\s\S]*?<\/thinking>/gi, '');
    s = s.replace(/```[a-z]*\n?|```/gi, ' ');
    const line = s.split('\n').map(x => x.trim()).filter(Boolean).find(x => x.includes(',')) ?? s.trim();
    const seen = new Set();
    return line.replace(/^(tags|output)\s*:\s*/i, '').split(',')
        .map(t => t.trim().replace(/^["'`*-]+|["'`*.]+$/g, '').replace(/\s+/g, ' '))
        .filter(t => t && t.length <= 48 && !/[{}<>]/.test(t))
        .filter((t) => {
            const k = t.toLowerCase();
            if (seen.has(k)) return false;
            seen.add(k);
            return true;
        })
        .slice(0, max)
        .join(', ');
}

const join = (...parts) => parts.map(p => String(p ?? '').trim().replace(/^,+|,+$/g, '').trim()).filter(Boolean).join(', ');

/** SceneBook+ settings as they apply to this chat (read only). */
export function sceneBook(c) {
    const acc = c.extensionSettings?.[SB];
    if (!acc || typeof acc !== 'object') return null;
    let library = Array.isArray(acc.library) ? acc.library : [];
    const key = c.groupId ? null : c.characters?.[c.characterId]?.avatar;
    const cv = key ? acc.characterVisuals?.[key] : null;
    if (cv && Array.isArray(cv.library)) library = cv.library;
    const chatVisual = c.chatMetadata?.[SB]?.visual;
    if (chatVisual && Array.isArray(chatVisual.library)) library = chatVisual.library;
    return {
        look: typeof acc.look === 'string' ? acc.look : '',
        style: typeof acc.style === 'string' ? acc.style : '',
        negative: typeof acc.negative === 'string' ? acc.negative : '',
        library,
        profileId: acc.profileId || acc.separateProfileId || '',
    };
}

export function findPerson(library, name) {
    const want = String(name ?? '').trim().toLowerCase();
    if (!want) return null;
    const people = (library ?? []).filter(p => p && typeof p.name === 'string' && p.name.trim());
    return people.find(p => p.name.trim().toLowerCase() === want)
        ?? people.find(p => want.split(/\s+/)[0] === p.name.trim().toLowerCase().split(/\s+/)[0])
        ?? null;
}

async function ask(ctx, profileId, system, user, signal) {
    const c = ctx.st();
    const messages = [{ role: 'system', content: system }, { role: 'user', content: user }];
    if (profileId) {
        const p = c.extensionSettings.connectionManager?.profiles?.find(x => x.id === profileId);
        const Service = c.ConnectionManagerRequestService;
        if (p && Service?.sendRequest) {
            const res = await Service.sendRequest(p.id, messages, 400, { stream: false, signal, extractData: true, includePreset: true });
            return typeof res === 'string' ? res : String(res?.content ?? '');
        }
    }
    return String(await c.generateRaw({ prompt: messages, responseLength: 400, trimNames: false }) ?? '');
}

/**
 * Everything to send for one picture.
 * @returns {Promise<{prompt: string, negative: string, look: string, tags: string, from: string}>}
 */
export async function buildPortrait(ctx, { ch, msg, looks, signal }) {
    const c = ctx.st();
    const book = sceneBook(c);
    const sb = book && await withLook(book);
    const person = sb ? findPerson(sb.library, ch.name) : null;
    let look = '';
    let from = 'card';
    if (person) {
        look = join(person.appearance, person.outfit);
        from = 'scenebook';
    } else if (looks[ch.avatar]) {
        look = looks[ch.avatar];
    } else {
        const desc = String(ch.description ?? ch.data?.description ?? '').slice(0, 3000);
        if (desc.trim()) {
            look = cleanTags(await ask(ctx, sb?.profileId, LOOK_SYSTEM, `Character: ${ch.name}\n\nDescription:\n${desc}\n\nTags:`, signal), 24);
            if (look) looks[ch.avatar] = look;
        }
    }
    signal?.throwIfAborted();
    const reply = String(msg?.mes ?? '').replace(/\{\{img::[^}]*\}\}/gi, '').slice(-2500);
    const tags = reply.trim()
        ? cleanTags(await ask(ctx, sb?.profileId, EXPRESSION_SYSTEM, `Character: ${ch.name}\n\nLatest reply:\n${reply}\n\nTags:`, signal), 15)
        : '';
    return {
        prompt: join(noFraming(noBackground(sb?.style)), look, noFraming(tags), FRAMING),
        negative: join(sb?.negative, person?.negative, 'multiple people, full body, head out of frame, text, speech bubble, watermark, detailed background, dark background, horror, chaotic background'),
        look,
        tags,
        from,
    };
}

/** Why a picture cannot be made right now, or '' when it can. */
export function cannotDraw(c) {
    if (sceneBook(c)) return '';
    if (!c.SlashCommandParser?.commands?.imagine) return '실리태번 이미지 생성 확장이 꺼져 있어요.';
    if (c.extensionSettings.sd?.source !== 'novel') return '실리태번 이미지 생성 설정에서 소스를 NovelAI로 골라 주세요.';
    return '';
}

let warnedSteps = false;

/** A small copy in the character's gallery, so the chat loads light and the picture stays when SceneBook's own list is tidied. */
async function keepCopy(c, url, folder) {
    try {
        const image = await createImageBitmap(await (await fetch(url)).blob());
        const canvas = document.createElement('canvas');
        canvas.width = image.width;
        canvas.height = image.height;
        canvas.getContext('2d').drawImage(image, 0, 0);
        image.close();
        const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/webp', 0.9));
        const data = await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result.split(',')[1]);
            reader.onerror = reject;
            reader.readAsDataURL(blob);
        });
        const res = await fetch('/api/images/upload', {
            method: 'POST',
            headers: c.getRequestHeaders(),
            body: JSON.stringify({ image: data, format: blob.type.split('/')[1], ch_name: folder, filename: `mst-${url.split('/').pop().split('.')[0]}` }),
        });
        const { path } = await res.json();
        return path ? path.split('/').map(encodeURIComponent).join('/') : url;
    } catch {
        return url;
    }
}

/** One picture, not posted to the chat. Returns its address, '' when stopped. */
export async function drawPicture(c, { prompt, negative, ratio, signal, manual, folder }) {
    const { width, height } = pictureSize(ratio);
    if (sceneBook(c)) {
        const url = await drawWithSceneBook(c, { prompt, negative, width, height, signal, manual });
        return url && !signal?.aborted ? keepCopy(c, url, folder) : '';
    }
    const cmd = c.SlashCommandParser.commands.imagine;
    const steps = Number(c.extensionSettings.sd?.steps);
    if (steps > FREE_STEPS && !c.extensionSettings.sd?.novel_anlas_guard && !warnedSteps) {
        warnedSteps = true;
        toastr.warning(`이미지 생성 설정의 단계(steps)가 ${steps}예요. ${FREE_STEPS} 넘으면 Opus도 Anlas가 들어요. ${FREE_STEPS} 이하로 맞추거나 "Anlas 가드"를 켜 주세요.`, 'NAI 그림');
    }
    const url = await cmd.callback({ _abortController: signal, quiet: 'true', width: String(width), height: String(height), negative, extend: 'false' }, prompt);
    return typeof url === 'string' ? url : '';
}
