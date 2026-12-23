// Status board: building the request, sending it, reading the answer.
//
// The request is its own call, never part of the roleplay prompt: a connection profile chosen for
// the status board (SillyTavern's Connection Manager), or the current connection through
// generateRaw when no profile is chosen. It carries a short instruction, the items to fill, the
// previous status (so values carry on) and the last few messages. The answer is plain lines
// "항목: 값"; anything else in it is ignored.

import { MOOD_LABEL, MOOD_FORM, ADULT_RULE, readMood } from './moods.js';

const st = () => SillyTavern.getContext();

export const WEATHER = {
    sun: ['맑음', '해', '화창', 'sunny', 'clear', 'sun', '晴'],
    cloud: ['흐림', '구름', '흐린', 'cloudy', 'cloud', '曇', '阴', '陰', '多云', '多雲'],
    rain: ['비', '소나기', '장마', 'rain', 'rainy', '雨'],
    snow: ['눈', '눈보라', 'snow', 'snowy', '雪'],
    storm: ['천둥', '번개', '폭풍', 'storm', 'thunder', '雷', '嵐'],
    fog: ['안개', 'fog', 'mist', '霧', '雾'],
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

// ------------------------------------------------------------ Memoria line
//
// Memoria (a memory extension) reads time / date / place / weather lines from the reply text itself.
// With the 'memoria' option the status board leaves such lines at the end of the reply, inside an
// HTML comment so nothing shows on screen and the Interpres translator keeps it untouched. The comment
// opens with "<!-- >" so Memoria, which drops anything between "<" and the first ">", still sees the
// lines. The comment sits in a hidden <div>: tools that pair a translation with its original paragraph by
// paragraph (QuickActions) leave out tag blocks the translation lacks, and SceneBook does not count a
// div as a paragraph, so its pictures keep their places. (0.1.126-0.1.128 used a <mst-status> tag; those
// lines are still recognised.) The roleplay prompt never carries it: the module takes it out of every
// outgoing prompt.

export const MARK_RX = /\n*<(mst-status|div class="mst-status" hidden)><!-- >\n[\s\S]*?\n--><\/(?:mst-status|div)>/g;
const KIND_RX = [
    ['날짜', /날짜|일자|date|day|日付/i],
    ['시간', /시간|시각|time|clock|時刻/i],
    ['장소', /장소|위치|place|location|where|場所/i],
];

/** The hidden lines for a status (its first person: the scene), or '' when there is no date / time. */
export function markText(status, items) {
    const values = status?.persons?.[0]?.values || {};
    const lines = [];
    for (const [name, rx] of KIND_RX) {
        const it = items.find((x) => rx.test(x.label));
        const v = it && String(values[it.label] || '').replace(/\s+/g, ' ').replace(/-->/g, '').trim();
        if (v) lines.push(`${name}: ${v.slice(0, 100)}`);
    }
    if (!lines.some((l) => /^(날짜|시간):/.test(l))) return '';
    const w = String(status.weather || '').replace(/\s+/g, ' ').replace(/-->/g, '').trim();
    if (w) lines.push(`날씨: ${w.slice(0, 40)}`);
    return `<div class="mst-status" hidden><!-- >\n${lines.join('\n')}\n--></div>`;
}

/** The reply text with the hidden lines put at its end (an older one taken out first). */
export function withMark(text, mark) {
    const bare = String(text ?? '').replace(MARK_RX, '').replace(/\s+$/, '');
    return mark ? `${bare}\n\n${mark}` : bare;
}

/** Take the hidden lines out of a prompt text. */
export const stripMark = (text) => String(text ?? '').replace(MARK_RX, '');

/** The same string hash SillyTavern uses (cyrb53), to keep the Interpres stamp in step. */
export function strHash(str, seed = 0) {
    let h1 = 0xdeadbeef ^ seed;
    let h2 = 0x41c6ce57 ^ seed;
    for (let i = 0; i < str.length; i++) {
        const ch = str.charCodeAt(i);
        h1 = Math.imul(h1 ^ ch, 2654435761);
        h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return 4294967296 * (2097151 & h2) + (h1 >>> 0);
}

/** Message text for the transcript: no reasoning, no HTML tags, not endless. `end`: keep the end of a long one. */
function plain(text, max, end = false) {
    let t = String(text ?? '');
    t = t.replace(MARK_RX, '');
    t = t.replace(/<(think|thinking|details)[\s\S]*?<\/\1>/gi, '');
    t = t.replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<[^>]+>/g, '');
    t = t.replace(/\n{3,}/g, '\n\n').trim();
    if (t.length <= max) return t;
    return end ? `…${t.slice(-max)}` : `${t.slice(0, max)}…`;
}

/**
 * A stored status in its current shape: { persons: [{ name, values }], weather, weatherKey, at, lang,
 * show, tr: { persons, weather, lang, at } }. Statuses from before several people (one `values`) are
 * read as one person with no name.
 */
export function norm(v) {
    if (!v || typeof v !== 'object') return null;
    const one = (x) => (Array.isArray(x?.persons) && x.persons.length ? x.persons : x?.values ? [{ name: '', values: x.values }] : null);
    const persons = one(v);
    if (!persons) return null;
    const out = { ...v, persons };
    delete out.values;
    if (v.tr) {
        const tp = one(v.tr);
        if (tp) { out.tr = { ...v.tr, persons: tp }; delete out.tr.values; } else delete out.tr;
    }
    return out;
}

/** Find the status stored on the message before `id` (for carrying values on). */
export function previousStatus(chat, id) {
    for (let i = id - 1; i >= 0; i--) {
        const st0 = norm(chat[i]?.extra?.mst_status);
        if (st0) return st0;
    }
    return null;
}

const sameName = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();

/** The previous values of one person: by name, or the only person of an old unnamed status. */
export function prevFor(prev, name, index) {
    if (!prev) return null;
    return prev.persons.find((p) => sameName(p.name, name))?.values || (prev.persons.length === 1 && !prev.persons[0].name && index === 0 ? prev.persons[0].values : null);
}

const blocks = (persons, items, weather) => {
    const out = [];
    if (weather) out.push(`${WEATHER_LABEL}: ${weather}`);
    for (const p of persons) {
        out.push(`[${p.name}]`);
        for (const it of items) out.push(`${it.label}: ${String(p.values?.[it.label] ?? '').replace(/\n/g, ' ')}`);
    }
    return out.join('\n');
};

/**
 * people: resolved names (at least one). descs: [{ name, text }] about them (people-desc.js).
 * lang: language name for the values ('' = the story's own); fixedLang: the user chose it, so it wins
 * over the language of the story and of the previous status. mood: ask for one mood word per person too.
 */
export function buildMessages({ id, items, weather, history, descs = [], extra, lang, fixedLang, people, mood }) {
    const c = st();
    const chat = c.chat || [];
    const sub = (t) => (typeof c.substituteParams === 'function' ? c.substituteParams(String(t ?? '')) : String(t ?? ''));
    const char = c.name2 || '캐릭터';
    const many = people.length > 1;
    // in an item's description {{char}} means the person being filled in
    const desc = (it) => sub(String(it.desc || '').replace(/\{\{char\}\}/gi, many ? '이 사람' : people[0])) || '한 줄';
    const form = [];
    if (weather) form.push(`${WEATHER_LABEL}: (${WEATHER_WORDS} 중 하나, 장면 전체에 한 번)`);
    for (const name of people) {
        form.push(`[${name}]`);
        for (const it of items) form.push(`${it.label}: (${desc(it)})`);
        if (mood) form.push(MOOD_FORM);
    }
    const sys = [
        `너는 롤플레이의 상태창을 채우는 도우미야. 아래 이야기를 읽고 ${people.join(', ')}의 "지금" 상태를 적어.`,
        `상태를 적을 사람: ${people.join(', ')}`,
        '아래 형식의 줄만 그대로 써. [이름] 줄 다음에 그 사람의 항목을 써. 한 항목에 한 줄, 대표 내용 하나만 짧게. 다른 말, 꾸밈, 따옴표, 마크다운은 쓰지 마.',
        '괄호 안은 그 칸에 쓸 내용 설명이야. 설명은 쓰지 말고 값만 써.',
        '이야기에 안 나온 칸은 전 상태창 값을 그대로 이어 써. 이번 이야기에 안 나온 사람도 전 상태를 이어 쓰거나 짐작해서 채워.',
        lang ? `값은 ${lang}로 써.${fixedLang ? ` 이야기나 전 상태창이 다른 언어여도 값은 모두 ${lang}로 옮겨 써. 날씨는 위에 적힌 낱말 그대로 써.` : ''} 항목 이름(콜론 앞)과 [이름] 줄은 바꾸지 마.` : '값은 이야기와 같은 언어로 써. 항목 이름(콜론 앞)과 [이름] 줄은 바꾸지 마.',
        mood ? `'${MOOD_LABEL}'은 어느 언어로 쓰든 목록의 낱말 그대로 하나만 써. ${ADULT_RULE}` : '',
        '',
        ...form,
        extra ? `\n추가 지시: ${sub(extra)}` : '',
    ].filter((x) => x !== '').join('\n');

    const parts = [];
    for (const d of descs) parts.push(`[${d.name} 설정]\n${plain(d.text, 6000)}`);
    const prev = previousStatus(chat, id);
    if (prev) {
        const named = people.map((name, i) => ({ name, values: prevFor(prev, name, i) })).filter((p) => p.values);
        if (named.length) parts.push(`[전 상태창]\n${blocks(named, items, prev.weather)}`);
    }
    const from = Math.max(0, id - Math.max(1, history) + 1);
    const talk = [];
    for (let i = from; i <= id; i++) {
        const m = chat[i];
        if (!m || m.is_system) continue;
        // the state "now" is at the end of a reply: the newest one gets the most room
        const text = plain(m.mes, i === id ? 8000 : 2000, true);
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

/** One person's "항목: 값" lines. Returns the values, or null when less than half came back. */
function readValues(lines, items) {
    const out = {};
    const labels = items.map((it) => it.label);
    let last = null;
    for (const line of lines) {
        const m = line.match(/^\s*([^:：]{1,20})\s*[:：]\s*(.*)$/);
        if (m) {
            const key = m[1].trim();
            const label = labels.find((l) => l === key) || labels.find((l) => key.includes(l) || l.includes(key));
            if (label && !(label in out)) { out[label] = clean(m[2]); last = label; continue; }
            last = null;
        } else if (last && line.trim() && items.find((it) => it.label === last)?.kind === 'thought') {
            out[last] = `${out[last]} ${clean(line)}`.trim(); // a thought may run over two lines
        }
    }
    const filled = labels.filter((l) => out[l]);
    if (filled.length < Math.ceil(labels.length / 2)) return null;
    for (const l of labels) if (!(l in out)) out[l] = '';
    return out;
}

/**
 * Read the answer: an optional weather line, then "[이름]" blocks of "항목: 값" lines. Without blocks
 * and with one person, all lines belong to that person. A person the answer left out keeps `fallback`
 * (their previous values) or gets empty values. Returns { persons, weather } or null.
 */
export function parse(text, items, weather, people, fallback = () => null) {
    const answer = String(text ?? '').replace(/<(think|thinking)[\s\S]*?<\/\1>/gi, '');
    const lines = answer.split('\n').map((raw) => raw.replace(/^\s*(?:[-*•▶►✓✔]|\d+[.)])\s*/, '').replace(/\*\*/g, '').replace(/^#+\s*/, ''));
    let w = '';
    const groups = [];
    let cur = { name: null, lines: [], mood: '' };
    for (const line of lines) {
        const head = line.match(/^\s*[[【［(]\s*([^\]】］)]{1,40}?)\s*[\]】］)]\s*:?\s*$/);
        if (head) { groups.push(cur); cur = { name: head[1].trim(), lines: [], mood: '' }; continue; }
        const mm = line.match(/^\s*표정\s*낱말\s*[:：]\s*(.*)$/);
        if (mm) { cur.mood = readMood(clean(mm[1])); continue; }
        const wm = weather && line.match(/^\s*([^:：]{1,20})\s*[:：]\s*(.*)$/);
        if (wm && wm[1].includes(WEATHER_LABEL) && !items.some((it) => it.label === wm[1].trim())) { w = clean(wm[2]); continue; }
        cur.lines.push(line);
    }
    groups.push(cur);
    const named = groups.filter((g) => g.name !== null);
    const found = new Map();
    const moods = new Map(); // by the values they came with
    if (!named.length) {
        if (people.length === 1) {
            const v = readValues(groups[0].lines, items);
            if (v) { found.set(0, v); moods.set(v, groups[0].mood); }
        }
    } else {
        const free = [];
        for (const g of named) {
            const v = readValues(g.lines, items);
            if (!v) continue;
            moods.set(v, g.mood);
            let i = people.findIndex((p, k) => !found.has(k) && sameName(p, g.name));
            if (i < 0) i = people.findIndex((p, k) => !found.has(k) && (g.name.toLowerCase().includes(p.toLowerCase()) || p.toLowerCase().includes(g.name.toLowerCase())));
            if (i < 0) free.push(v); else found.set(i, v);
        }
        for (const v of free) { const i = people.findIndex((_, k) => !found.has(k)); if (i >= 0) found.set(i, v); }
    }
    if (!found.size) return null;
    const empty = () => Object.fromEntries(items.map((it) => [it.label, '']));
    const persons = people.map((name, i) => {
        const values = found.get(i) || fallback(name, i) || empty();
        const mood = moods.get(values);
        return mood ? { name, values, mood } : { name, values };
    });
    return { persons, weather: w };
}

// ------------------------------------------------------------ translation (Interpres settings)

export const LANG_NAMES = { ko: 'Korean', en: 'English', ja: 'Japanese', zh: 'Chinese', es: 'Spanish', fr: 'French', de: 'German', ru: 'Russian', pt: 'Portuguese', it: 'Italian', vi: 'Vietnamese', th: 'Thai', id: 'Indonesian' };
const langName = (code) => LANG_NAMES[code] || String(code || '');

/** The languages offered for the status itself: [code, name in the menu, name told to the AI]. */
export const STATUS_LANGS = [
    ['ko', '한국어', '한국어(Korean)'],
    ['en', 'English', '영어(English)'],
    ['ja', '日本語', '일본어(Japanese)'],
    ['zh-CN', '中文 (간체)', '중국어 간체(Simplified Chinese)'],
    ['zh-TW', '中文 (번체)', '중국어 번체(Traditional Chinese)'],
];
/** 'zh-CN' and Interpres's 'zh' are the same language here. */
export const sameLang = (a, b) => !!a && !!b && String(a).split('-')[0].toLowerCase() === String(b).split('-')[0].toLowerCase();
/** A status's own language (a code, or the words the user typed) as a name for the translator. */
export const statusLangName = (lang) => ({ 'zh-CN': 'Simplified Chinese', 'zh-TW': 'Traditional Chinese' }[lang] || langName(lang));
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
    const lines = blocks(status.persons, items, status.weather).split('\n');
    const terms = glossary();
    const sys = [
        `You translate a small status panel of a roleplay from ${from || 'its language'} into ${to}.`,
        'Keep every line as "label: value" and keep the "[name]" lines exactly. Do not change the labels (the part before the colon); translate only the values.',
        'Keep the meaning and tone, keep it short, add nothing. Output only the lines.',
        terms.length ? `Use this glossary:\n${terms.map((g) => `${g.src} = ${g.dst}`).join('\n')}` : '',
    ].filter(Boolean).join('\n');
    return [
        { role: 'system', content: sys },
        { role: 'user', content: lines.join('\n') },
    ];
}
