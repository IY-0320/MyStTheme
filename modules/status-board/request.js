// Status board: building the request, sending it, reading the answer.
//
// The request is its own call, never part of the roleplay prompt: a connection profile chosen for
// the status board (SillyTavern's Connection Manager), or the current connection through
// generateRaw when no profile is chosen. It carries a short instruction, the items to fill, the
// previous status (so values carry on) and the last few messages. The answer is plain lines
// "항목: 값"; anything else in it is ignored.

const st = () => SillyTavern.getContext();

export const WEATHER = {
    sun: ['맑음', '해', '화창', 'sunny', 'clear', 'sun', '晴'],
    cloud: ['흐림', '구름', '흐린', 'cloudy', 'cloud', '曇'],
    rain: ['비', '소나기', '장마', 'rain', 'rainy', '雨'],
    snow: ['눈', '눈보라', 'snow', 'snowy', '雪'],
    storm: ['천둥', '번개', '폭풍', 'storm', 'thunder', '雷', '嵐'],
    fog: ['안개', 'fog', 'mist', '霧'],
    night: ['밤', '달', 'night', 'moon', '夜'],
};
const WEATHER_WORDS = '맑음 / 흐림 / 비 / 눈 / 천둥 / 안개 / 밤';
export const WEATHER_LABEL = '날씨';

export function profiles() {
    const c = st();
    if (c.extensionSettings?.disabledExtensions?.includes('connection-manager')) return [];
    const list = c.extensionSettings?.connectionManager?.profiles;
    return Array.isArray(list) ? list.filter((p) => p?.id).map((p) => ({ id: p.id, name: String(p.name ?? p.id) })) : [];
}

/** Message text for the transcript: no reasoning, no HTML tags, not endless. */
function plain(text, max = 2500) {
    let t = String(text ?? '');
    t = t.replace(/<(think|thinking|details)[\s\S]*?<\/\1>/gi, '');
    t = t.replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<[^>]+>/g, '');
    t = t.replace(/\n{3,}/g, '\n\n').trim();
    return t.length > max ? `${t.slice(0, max)}…` : t;
}

/** Find the status stored on the message before `id` (for carrying values on). */
export function previousStatus(chat, id) {
    for (let i = id - 1; i >= 0; i--) {
        const st0 = chat[i]?.extra?.mst_status;
        if (st0?.values) return st0;
    }
    return null;
}

export function buildMessages({ id, items, weather, history, charDesc, extra, lang }) {
    const c = st();
    const chat = c.chat || [];
    const sub = (t) => (typeof c.substituteParams === 'function' ? c.substituteParams(String(t ?? '')) : String(t ?? ''));
    const char = c.name2 || '캐릭터';
    const lines = items.map((it) => `${it.label}: (${sub(it.desc || '') || '한 줄'})`);
    if (weather) lines.splice(1, 0, `${WEATHER_LABEL}: (${WEATHER_WORDS} 중 하나)`);
    const sys = [
        `너는 롤플레이의 상태창을 채우는 도우미야. 아래 이야기를 읽고 ${char}의 "지금" 상태를 적어.`,
        '아래 형식의 줄만 그대로 써. 한 항목에 한 줄, 대표 내용 하나만 짧게. 다른 말, 꾸밈, 따옴표, 마크다운은 쓰지 마.',
        '괄호 안은 그 칸에 쓸 내용 설명이야. 설명은 쓰지 말고 값만 써.',
        '이야기에 안 나온 칸은 전 상태창 값을 그대로 이어 써.',
        lang ? `값은 ${lang}로 써. 항목 이름(콜론 앞)은 바꾸지 마.` : '값은 이야기와 같은 언어로 써. 항목 이름(콜론 앞)은 바꾸지 마.',
        '',
        ...lines,
        extra ? `\n추가 지시: ${sub(extra)}` : '',
    ].filter((x) => x !== '').join('\n');

    const parts = [];
    if (charDesc) {
        const ch = c.characters?.[c.characterId];
        const desc = plain(sub(ch?.description || ''), 3000);
        if (desc) parts.push(`[${char} 설정]\n${desc}`);
    }
    const prev = previousStatus(chat, id);
    if (prev) {
        const pl = Object.entries(prev.values).map(([k, v]) => `${k}: ${v}`);
        if (prev.weather) pl.push(`${WEATHER_LABEL}: ${prev.weather}`);
        parts.push(`[전 상태창]\n${pl.join('\n')}`);
    }
    const from = Math.max(0, id - Math.max(1, history) + 1);
    const talk = [];
    for (let i = from; i <= id; i++) {
        const m = chat[i];
        if (!m || m.is_system) continue;
        const text = plain(m.mes);
        if (text) talk.push(`${m.name || (m.is_user ? c.name1 : char)}: ${text}`);
    }
    parts.push(`[최근 이야기]\n${talk.join('\n\n')}`);
    parts.push('위 형식대로 지금 상태창을 써 줘.');
    return [
        { role: 'system', content: sys },
        { role: 'user', content: parts.join('\n\n') },
    ];
}

export async function send({ profileId, messages, maxTokens, usePreset, signal }) {
    const c = st();
    if (profileId) {
        const p = profiles().find((x) => x.id === profileId);
        if (!p) throw new Error('고른 연결 프로필을 찾지 못했어요');
        const Service = c.ConnectionManagerRequestService;
        if (!Service?.sendRequest) throw new Error('연결 관리자(Connection Manager)를 쓸 수 없어요');
        const res = await Service.sendRequest(p.id, messages, maxTokens, { stream: false, signal, extractData: true, includePreset: !!usePreset });
        return typeof res === 'string' ? res : String(res?.content ?? '');
    }
    if (typeof c.generateRaw !== 'function') throw new Error('지금 연결로 보낼 수 없어요');
    return String(await c.generateRaw({ prompt: messages, trimNames: false, responseLength: maxTokens }) ?? '');
}

const clean = (v) => String(v ?? '').replace(/^[\s"'“”‘’「」『』*_`]+|[\s"'“”‘’「」『』*_`]+$/g, '').replace(/^\((.*)\)$/, '$1').trim();

export function weatherKey(text) {
    const t = String(text ?? '').toLowerCase();
    for (const [key, words] of Object.entries(WEATHER)) {
        if (words.some((w) => t.includes(w))) return key;
    }
    return '';
}

/** Read "항목: 값" lines. Returns { values, weather } or null when too little came back. */
export function parse(text, items, weather) {
    const out = {};
    let w = '';
    const answer = String(text ?? '').replace(/<(think|thinking)[\s\S]*?<\/\1>/gi, '');
    const labels = items.map((it) => it.label);
    let last = null;
    for (const raw of answer.split('\n')) {
        const line = raw.replace(/^\s*(?:[-*•▶►✓✔]|\d+[.)])\s*/, '').replace(/\*\*/g, '');
        const m = line.match(/^\s*([^:：]{1,20})\s*[:：]\s*(.*)$/);
        if (m) {
            const key = m[1].trim();
            const label = labels.find((l) => l === key) || labels.find((l) => key.includes(l) || l.includes(key));
            if (weather && !label && key.includes(WEATHER_LABEL)) { w = clean(m[2]); last = null; continue; }
            if (label && !(label in out)) { out[label] = clean(m[2]); last = label; continue; }
            last = null;
        } else if (last && line.trim() && items.find((it) => it.label === last)?.kind === 'thought') {
            out[last] = `${out[last]} ${clean(line)}`.trim(); // a thought may run over two lines
        }
    }
    const filled = labels.filter((l) => out[l]);
    if (filled.length < Math.ceil(labels.length / 2)) return null;
    for (const l of labels) if (!(l in out)) out[l] = '';
    return { values: out, weather: w };
}

// ------------------------------------------------------------ translation (Interpres settings)

export const LANG_NAMES = { ko: 'Korean', en: 'English', ja: 'Japanese', zh: 'Chinese', es: 'Spanish', fr: 'French', de: 'German', ru: 'Russian', pt: 'Portuguese', it: 'Italian', vi: 'Vietnamese', th: 'Thai', id: 'Indonesian' };
const langName = (code) => LANG_NAMES[code] || String(code || '');
const INTERPRES_KEY = 'interpres_codeblocks';

/**
 * Read the Interpres translator's settings (read only). Returns null when it is not installed or turned
 * off in SillyTavern's extension list.
 */
export function interpres() {
    const c = st();
    const s = c.extensionSettings?.[INTERPRES_KEY];
    if (!s || typeof s !== 'object') return null;
    const off = c.extensionSettings?.disabledExtensions || [];
    if (off.some((x) => /Interpres/i.test(String(x)))) return null;
    return {
        enabled: s.enabled !== false,
        autoIn: s.autoIn !== false,
        viewLang: String(s.viewLang || 'ko'),
        storyLang: String(s.storyLang || 'en'),
        profileId: s.apiMode === 'profile' && s.profileId ? String(s.profileId) : '',
        viewName: langName(s.viewLang || 'ko'),
        storyName: langName(s.storyLang || 'en'),
    };
}

/** This chat's Interpres glossary (names and terms), only when its store belongs to this chat. */
function glossary() {
    const c = st();
    const store = c.chatMetadata?.[INTERPRES_KEY];
    const id = c.getCurrentChatId?.();
    if (!store || !id || String(store.chatId) !== String(id) || !Array.isArray(store.glossary)) return [];
    return store.glossary.filter((g) => g?.src && g?.dst).slice(0, 80);
}

export function buildTranslateMessages({ items, status, from, to }) {
    const lines = items.map((it) => `${it.label}: ${String(status.values?.[it.label] ?? '').replace(/\n/g, ' ')}`);
    if (status.weather) lines.push(`${WEATHER_LABEL}: ${status.weather}`);
    const terms = glossary();
    const sys = [
        `You translate a small status panel of a roleplay from ${from || 'its language'} into ${to}.`,
        'Keep every line as "label: value". Do not change the labels (the part before the colon); translate only the values.',
        'Keep the meaning and tone, keep it short, add nothing. Output only the lines.',
        terms.length ? `Use this glossary:\n${terms.map((g) => `${g.src} = ${g.dst}`).join('\n')}` : '',
    ].filter(Boolean).join('\n');
    return [
        { role: 'system', content: sys },
        { role: 'user', content: lines.join('\n') },
    ];
}
