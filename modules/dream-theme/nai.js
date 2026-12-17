// Dreamcore theme: a NovelAI picture of the character for the side panel (stage 2-3).
//
// Nothing in SceneBook+ is changed: its saved settings are only read.
//   - Art style: SceneBook+ main prompt (style) and negative prompt.
//   - Look: SceneBook+ people list (account, then character, then chat layer),
//     the person whose name matches the character: appearance + outfit + negative.
//     No person there: the look is asked once from the card description and kept.
//   - Expression and pose: the latest reply is turned into a few English tags by
//     the connection profile SceneBook+ uses for its scene analysis (else the chat).
// The picture is made by SillyTavern's own image generation (/imagine quiet=true),
// so it is not posted to the chat, uses the NovelAI key saved in SillyTavern, and
// lands in the character's gallery. Its address is kept on the message (extra),
// so each reply / swipe keeps its own picture.

const SB = 'autopic2';
const WIDTH = 832;
const HEIGHT = 1216;

const EXPRESSION_SYSTEM = [
    'You turn a roleplay reply into image tags for a single character portrait.',
    'Write only Danbooru-style English tags, comma separated, on one line.',
    'Describe the named character only: facial expression, eyes and gaze, mouth, blush or tears, head tilt, body pose, arms and hands, what they hold.',
    'At most 14 tags. No hair, eye color, body type, clothing or background unless the reply changes them. No names, no sentences, no explanations.',
].join(' ');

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
    const sb = sceneBook(c);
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
    const reply = String(msg?.mes ?? '').replace(/\{\{img::[^}]*\}\}/gi, '').slice(-2500);
    const tags = reply.trim()
        ? cleanTags(await ask(ctx, sb?.profileId, EXPRESSION_SYSTEM, `Character: ${ch.name}\n\nLatest reply:\n${reply}\n\nTags:`, signal), 14)
        : '';
    return {
        prompt: join(sb?.style, look, tags, 'solo, cowboy shot'),
        negative: join(sb?.negative, person?.negative, 'multiple people, text, speech bubble, watermark'),
        look,
        tags,
        from,
    };
}

/** Why a picture cannot be made right now, or '' when it can. */
export function cannotDraw(c) {
    if (!c.SlashCommandParser?.commands?.imagine) return '실리태번 이미지 생성 확장이 꺼져 있어요.';
    if (c.extensionSettings.sd?.source !== 'novel') return '실리태번 이미지 생성 설정에서 소스를 NovelAI로 골라 주세요.';
    return '';
}

/** SillyTavern's /imagine without posting to the chat. Returns the picture's address. */
export async function drawPicture(c, prompt, negative) {
    const cmd = c.SlashCommandParser.commands.imagine;
    const url = await cmd.callback({ quiet: 'true', width: String(WIDTH), height: String(HEIGHT), negative, extend: 'false' }, prompt);
    return typeof url === 'string' ? url : '';
}
