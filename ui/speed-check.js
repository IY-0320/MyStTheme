// Two read-only reports for the 도구 tab (user 2026-12-20: "채팅을 열고 닫을 때 로딩이 오래 걸리는 건 …? /
// 새로고침하거나 처음 실행할 때 로딩 오래 걸리는 것도 왜 그런지"):
//   chatSizeReport()  what the open chat file is made of (answer text, the same text kept again in the
//                     swipe list, reasoning, swipes not in use, other extras), from the chat in memory
//   bootTimeReport()  how long this page's start took, by step: SillyTavern's own files, extensions,
//                     character list, settings, other lists, the chat, pictures (resource timing)
// Neither changes anything. Imported only when a button is pressed.

const enc = new TextEncoder();
const bytes = (v) => (v === undefined ? 0 : enc.encode(JSON.stringify(v)).length);
const mb = (n) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(2)}MB` : `${Math.round(n / 1024)}KB`);
const pct = (n, all) => (all ? `${Math.round((n / all) * 100)}%` : '-');
const sec = (ms) => `${(ms / 1000).toFixed(1)}초`;

export function chatSizeReport() {
    const c = SillyTavern.getContext();
    const chat = c.chat || [];
    if (!chat.length || (c.characterId === undefined && !c.groupId)) return '먼저 채팅을 열어 주세요.';

    // the file: one line of chat metadata, then one line per message
    const head = bytes({ chat_metadata: c.chatMetadata ?? {} });
    let total = head;
    let mes = 0, dup = 0, unused = 0, unusedCount = 0, withSwipes = 0, reasoning = 0, swipeInfo = 0, rest = 0;
    const extraByKey = new Map();
    const restByKey = new Map(); // other top-level fields of a message
    const infoByKey = new Map(); // inside swipe_info: its fields, and its extra's fields as "extra.x"
    const bump = (map, k, b) => map.set(k, (map.get(k) || 0) + b);

    for (const m of chat) {
        const all = bytes(m) + 1;
        total += all;
        let known = 0;
        const t = bytes(m.mes);
        mes += t; known += t;
        if (Array.isArray(m.swipes)) {
            const cur = Number(m.swipe_id) || 0;
            const others = m.swipes.length - 1;
            if (others > 0) withSwipes++;
            m.swipes.forEach((s, i) => {
                const b = bytes(s);
                if (i === cur) dup += b;
                else { unused += b; unusedCount++; }
                known += b;
            });
        }
        if (Array.isArray(m.swipe_info)) {
            const b = bytes(m.swipe_info);
            swipeInfo += b; known += b;
            for (const info of m.swipe_info) {
                if (!info || typeof info !== 'object') continue;
                for (const [k, v] of Object.entries(info)) {
                    if (k === 'extra' && v && typeof v === 'object') for (const [x, w] of Object.entries(v)) bump(infoByKey, `extra.${x}`, bytes(w));
                    else bump(infoByKey, k, bytes(v));
                }
            }
        }
        if (m.extra && typeof m.extra === 'object') {
            for (const [k, v] of Object.entries(m.extra)) {
                const b = bytes(v);
                if (k === 'reasoning') reasoning += b;
                else extraByKey.set(k, (extraByKey.get(k) || 0) + b);
                known += b;
            }
        }
        rest += Math.max(0, all - known);
        for (const [k, v] of Object.entries(m)) {
            if (k === 'mes' || k === 'swipes' || k === 'swipe_info' || k === 'extra') continue;
            bump(restByKey, k, bytes(v));
        }
    }
    const extras = [...extraByKey].sort((a, b) => b[1] - a[1]);
    const extraSum = extras.reduce((a, [, b]) => a + b, 0);
    const line = (name, n) => `- ${name}: ${mb(n)} (${pct(n, total)})`;

    const out = [
        `이 채팅 크기: 약 ${mb(total)} (메시지 ${chat.length}개)`,
        '',
        line('답·입력 글', mes),
        line('같은 글이 스와이프 목록에 한 번 더 (실리태번 저장 방식)', dup),
        line('추론', reasoning),
        line(`지금 안 보이는 스와이프 ${unusedCount}개 (스와이프 있는 메시지 ${withSwipes}개)`, unused),
        line('스와이프마다 따로 저장된 정보 (스와이프별 추론·시간 등)', swipeInfo),
        line('그 밖의 메시지 정보 (확장이 붙인 것)', extraSum),
        line('채팅 정보·이름·시간 등', head + rest),
    ];
    if (extras.length) {
        out.push('', '그 밖의 메시지 정보 중 큰 것:');
        for (const [k, b] of extras.slice(0, 6)) out.push(`  ${k}: ${mb(b)}`);
    }
    const top = (title, map, n = 6) => {
        const list = [...map].sort((a, b) => b[1] - a[1]).slice(0, n).filter(([, b]) => b >= 1024);
        if (list.length) out.push('', title, ...list.map(([k, b]) => `  ${k}: ${mb(b)}`));
    };
    top('스와이프마다 따로 저장된 정보 중 큰 것:', infoByKey);
    top('메시지의 다른 칸 중 큰 것:', restByKey);
    const meta = c.chatMetadata && typeof c.chatMetadata === 'object' ? new Map(Object.entries(c.chatMetadata).map(([k, v]) => [k, bytes(v)])) : new Map();
    top(`채팅 정보(chat_metadata, ${mb(head)}) 중 큰 것:`, meta);
    out.push('', '열 때 이 파일을 통째로 읽고, 답이 오거나 고칠 때마다 통째로 다시 저장해요. 지금은 보기만 하고 아무것도 바꾸지 않았어요.');
    return out.join('\n');
}

/** Which step a fetched file belongs to. */
function stepOf(url) {
    let p;
    try { p = new URL(url, location.href).pathname; } catch { return null; }
    const third = p.match(/\/scripts\/extensions\/third-party\/([^/]+)\//);
    if (third) return { step: 'ext', name: decodeURIComponent(third[1]) };
    if (p.startsWith('/scripts/extensions/')) return { step: 'ext' }; // SillyTavern's own extensions: counted, not listed
    if (p === '/api/characters/all') return { step: 'chars' };
    if (p === '/api/chats/get' || p === '/api/chats/group/get') return { step: 'chat' };
    if (p === '/api/settings/get') return { step: 'settings' };
    if (p.startsWith('/api/plugins/')) return { step: 'plugin', name: p };
    if (p.startsWith('/api/')) return { step: 'api', name: p };
    if (p.startsWith('/thumbnail') || /\.(png|jpe?g|webp|gif|avif|svg)$/i.test(p) || p.startsWith('/characters/') || p.startsWith('/User Avatars/') || p.startsWith('/backgrounds/')) return { step: 'pics' };
    return { step: 'core' };
}

export async function bootTimeReport() {
    const { bootMarks } = await import('../core/boot-mark.js');
    const nav = performance.getEntriesByType('navigation')[0];
    const res = performance.getEntriesByType('resource');
    // only what was fetched while starting (up to the first screen, or 60 s if that never came)
    const until = bootMarks.firstChat || bootMarks.appReady || 60000;
    const steps = new Map();
    const add = (key, name, e) => {
        const s = steps.get(key) || { n: 0, size: 0, start: Infinity, end: 0, items: new Map(), list: [] };
        s.n++;
        s.size += e.decodedBodySize || e.encodedBodySize || e.transferSize || 0;
        s.start = Math.min(s.start, e.startTime);
        s.end = Math.max(s.end, e.responseEnd || e.startTime + e.duration);
        if (name) {
            const it = s.items.get(name) || { start: Infinity, end: 0, size: 0 };
            it.start = Math.min(it.start, e.startTime);
            it.end = Math.max(it.end, e.responseEnd);
            it.size += e.decodedBodySize || e.encodedBodySize || e.transferSize || 0;
            s.items.set(name, it);
        }
        s.list.push(e);
        steps.set(key, s);
    };
    for (const e of res) {
        if (e.startTime > until) continue;
        const k = stepOf(e.name);
        if (k) add(k.step, k.name, e);
    }
    const span = (s) => (s ? `${sec(s.start)} ~ ${sec(s.end)} (${s.n}개, ${mb(s.size)})` : '없음');
    const wait = (s) => {
        const e = s?.list[0];
        if (!e) return '';
        const server = e.responseStart && e.requestStart ? e.responseStart - e.requestStart : 0;
        const down = e.responseStart ? e.responseEnd - e.responseStart : 0;
        return server ? `  서버가 준비하는 데 ${sec(server)}, 받는 데 ${sec(down)}` : '';
    };

    const out = ['처음 켤 때 걸린 시간 (페이지를 연 순간부터)', ''];
    if (nav) out.push(`- 페이지 뼈대 준비: ${sec(nav.domContentLoadedEventEnd)}`);
    if (bootMarks.mstStart) out.push(`- MST가 켜진 때: ${sec(bootMarks.mstStart)}`);
    out.push(`- 실리태번 준비 끝: ${bootMarks.appReady ? sec(bootMarks.appReady) : '(못 잼)'}`);
    out.push(`- 첫 화면${bootMarks.firstWhere ? `(${bootMarks.firstWhere})` : ''} 다 그림: ${bootMarks.firstChat ? sec(bootMarks.firstChat) : '(못 잼)'}`);
    // the last starts on this device (index.js keeps them): one start swings by 2 seconds or more
    let hist = [];
    try { hist = JSON.parse(localStorage.getItem('mst-boot-history') || '[]'); } catch { /* none */ }
    if (hist.length >= 2) {
        const last = hist.slice(-5).map((h) => h.ready);
        const mid = [...last].sort((a, b) => a - b)[Math.floor(last.length / 2)];
        out.push(`- 최근 ${last.length}번 준비 끝: ${last.map((ms) => (ms / 1000).toFixed(1)).join(' / ')}초 (가운데 값 ${sec(mid)})`);
    }
    out.push('', '단계별로 파일을 받은 때:');
    out.push(`- 실리태번 기본 파일: ${span(steps.get('core'))}`);
    out.push(`- 확장 파일(실리태번 기본 확장 포함): ${span(steps.get('ext'))}`);
    out.push(`- 설정: ${span(steps.get('settings'))}`);
    out.push(`- 캐릭터 목록: ${span(steps.get('chars'))}`);
    if (wait(steps.get('chars'))) out.push(wait(steps.get('chars')));
    out.push(`- 그 밖의 목록(프리셋·월드인포·배경 등): ${span(steps.get('api'))}`);
    out.push(`- 채팅: ${span(steps.get('chat'))}`);
    if (wait(steps.get('chat'))) out.push(wait(steps.get('chat')));
    out.push(`- 사진: ${span(steps.get('pics'))}`);

    // SillyTavern switches extensions on one after another: it adds each one's <script id="<name>-js">,
    // waits for it to run, then goes on to the next. So the time from one extension's script to the
    // next one's is about what it kept the start waiting. (Other files of an extension can be fetched
    // earlier, e.g. SillyTavern itself imports parts of some built-in ones, so only that script counts.)
    const startOf = new Map();
    for (const e of res) if (!startOf.has(e.name)) startOf.set(e.name, e.startTime);
    const firsts = new Map();
    const dirOf = new Map(); // name → its folder path
    const noted = new Map(bootMarks.scripts.map((x) => [x.src, x.t]));
    for (const el of document.querySelectorAll('script[id$="-js"][src*="/scripts/extensions/"]')) {
        // noted by MST when added (extensions after MST); before MST, the file timing if there is one
        const own = el.src.includes('/third-party/MyStTheme/') ? bootMarks.mstStart || undefined : undefined;
        const t = noted.get(el.src) ?? own ?? startOf.get(el.src);
        if (t === undefined || t > (bootMarks.appReady || until)) continue;
        let p;
        try { p = new URL(el.src).pathname; } catch { continue; }
        const m = p.match(/^\/scripts\/extensions\/(?:third-party\/)?([^/]+)\//);
        if (!m) continue;
        firsts.set(p.includes('/third-party/') ? decodeURIComponent(m[1]) : `기본: ${decodeURIComponent(m[1])}`, t);
        dirOf.set(p.includes('/third-party/') ? decodeURIComponent(m[1]) : `기본: ${decodeURIComponent(m[1])}`, p.slice(0, p.indexOf(m[1]) + m[1].length + 1));
    }
    const order = [...firsts].sort((a, b) => a[1] - b[1]);
    if (order.length > 1) {
        const readyAt = bootMarks.appReady || until;
        // the last extension has no next one to end its turn: end it when its own files are in,
        // and count what SillyTavern does after that as its own line (it used to land on the last one)
        const [lastName, lastT] = order[order.length - 1];
        const lastDir = dirOf.get(lastName);
        let lastEnd = lastT;
        for (const e of res) {
            if (e.startTime < lastT - 1 || e.startTime > readyAt) continue;
            let p = '';
            try { p = new URL(e.name, location.href).pathname; } catch { continue; }
            if (lastDir && p.startsWith(lastDir)) lastEnd = Math.max(lastEnd, Math.min(readyAt, e.responseEnd));
        }
        const cost = order.map(([name, t], i) => [name, (i + 1 < order.length ? order[i + 1][1] : lastEnd) - t]);
        const total = cost.reduce((a, [, ms]) => a + ms, 0);
        out.push('', `확장별로 켜는 데 걸린 시간 (실리태번이 하나씩 차례로 켜요, 모두 ${sec(total)}):`);
        const at = new Map(order);
        // for the slow ones: how much of that time went to waiting for its files, and to the phone being busy
        const detail = (name, ms) => {
            const t = at.get(name), end = t + ms, dir = dirOf.get(name);
            let net = 0;
            for (const e of res) {
                if (e.startTime < t - 1 || e.startTime > end) continue;
                let p = '';
                try { p = new URL(e.name, location.href).pathname; } catch { continue; }
                if (dir && p.startsWith(dir)) net = Math.max(net, Math.min(end, e.responseEnd) - t);
            }
            let cpu = 0;
            for (const [st, d] of bootMarks.longTasks) cpu += Math.max(0, Math.min(end, st + d) - Math.max(t, st));
            if (ms < 800) return '';
            const parts = [`파일 기다림 ${sec(net)}`];
            if (bootMarks.longTasks.length) parts.push(`폰이 바쁨 ${sec(cpu)}`);
            // other slow requests that were under way in that time (not this extension's files)
            const others = [];
            for (const e of res) {
                const from = Math.max(t, e.startTime), to = Math.min(end, e.responseEnd || e.startTime);
                if (to - from < 300) continue;
                let p = '';
                try { p = decodeURIComponent(new URL(e.name, location.href).pathname); } catch { continue; }
                if (dir && p.startsWith(dir)) continue;
                others.push([p.replace(/^\/scripts\/extensions\/(third-party\/)?/, '확장 '), to - from]);
            }
            others.sort((a, b) => b[1] - a[1]);
            const tail = others.slice(0, 3).map(([p, d]) => `\n      그사이 오래 걸린 요청: ${p.length > 70 ? `${p.slice(0, 70)}…` : p} ${sec(d)}`).join('');
            const idx = order.findIndex(([n]) => n === name);
            const next = idx >= 0 && idx + 1 < order.length ? `\n      다음 차례: ${order[idx + 1][0]}` : '';
            return ` (${parts.join(', ')})${tail}${next}`;
        };
        cost.sort((a, b) => b[1] - a[1]).slice(0, 15)
            .forEach(([name, ms]) => out.push(`  ${name}: ${sec(ms)}${detail(name, ms)}`));
        // SillyTavern's own finishing work after the last extension is on
        const wrap = readyAt - lastEnd;
        if (wrap > 0) {
            const slow = [];
            for (const e of res) {
                const from = Math.max(lastEnd, e.startTime), to = Math.min(readyAt, e.responseEnd || e.startTime);
                if (to - from < 200) continue;
                let p = '';
                try { p = decodeURIComponent(new URL(e.name, location.href).pathname); } catch { continue; }
                slow.push([p.replace(/^\/scripts\/extensions\/(third-party\/)?/, '확장 '), to - from]);
            }
            slow.sort((a, b) => b[1] - a[1]);
            out.push(`  확장 다 켠 뒤 실리태번 마무리: ${sec(wrap)} (확장 탓 아니에요)`);
            for (const [p, d] of slow.slice(0, 4)) out.push(`      그사이 오래 걸린 요청: ${p.length > 70 ? `${p.slice(0, 70)}…` : p} ${sec(d)}`);
        }
        out.push('  (켜진 뒤에 따로 하는 일은 빠져 있어요. 끈 확장은 안 나오고, MST보다 먼저 켜진 기본 확장 몇 개는 못 잴 수 있어요.)');
    }

    // MST's own modules start one after another next to SillyTavern's extensions
    const { moduleTimes } = await import('../core/loader.js');
    const mods = moduleTimes.filter((m) => m.start <= (bootMarks.appReady || until) + 5000);
    if (mods.length) {
        const first = Math.min(...mods.map((m) => m.start)), last = Math.max(...mods.map((m) => m.end));
        let cpu = 0;
        for (const [st, d] of bootMarks.longTasks) cpu += Math.max(0, Math.min(last, st + d) - Math.max(first, st));
        out.push('', `MST 기능 켜기: ${sec(first)} ~ ${sec(last)} (${mods.length}개${bootMarks.longTasks.length ? `, 그동안 폰이 바쁨 ${sec(cpu)}` : ''}). 오래 걸린 것:`);
        [...mods].sort((a, b) => (b.end - b.start) - (a.end - a.start)).slice(0, 6)
            .forEach((m) => out.push(`  ${m.id}: ${sec(m.end - m.start)}${m.loaded ? ` (파일 기다림 ${sec(m.loaded - m.start)}, 켜는 일 ${sec(m.end - m.loaded)})` : ''}`));
    }

    const ext = steps.get('ext');
    if (ext?.items.size) {
        out.push('', '확장별 파일 받은 폭 (첫 파일~마지막 파일, 나중에 불러오는 파일까지):');
        [...ext.items].sort((a, b) => (b[1].end - b[1].start) - (a[1].end - a[1].start)).slice(0, 8)
            .forEach(([name, it]) => out.push(`  ${name}: ${sec(it.end - it.start)} (${mb(it.size)})`));
    }
    const api = steps.get('api');
    if (api?.items.size) {
        out.push('', '오래 걸린 목록:');
        [...api.items].sort((a, b) => (b[1].end - b[1].start) - (a[1].end - a[1].start)).slice(0, 5)
            .forEach(([name, it]) => out.push(`  ${name}: ${sec(it.end - it.start)} (${mb(it.size)})`));
    }
    if (bootMarks.bufferFull) out.push('', '(받은 파일이 너무 많아 일부는 못 셌어요)');
    out.push('', '새로고침한 직후에 눌러야 정확해요. 아무것도 바꾸지 않았어요.');
    return out.join('\n');
}

/**
 * What SillyTavern's settings answer (sent whole at every start) is made of. Fetches it once (as big as it
 * is: it can take a few seconds) and reads it; nothing is saved.
 */
/** A short name for one item of a list: its name, title or id when it has one. */
function itemName(v, i) {
    if (v && typeof v === 'object') for (const f of ['name', 'title', 'label', 'id', 'key']) if (typeof v[f] === 'string' && v[f]) return `#${i + 1} ${v[f].length > 40 ? `${v[f].slice(0, 40)}…` : v[f]}`;
    return `#${i + 1}`;
}

/** The biggest parts of a value, going down into the biggest ones (3 levels at most). */
function insideOf(v, pad, depth, out) {
    if (!v || typeof v !== 'object') return;
    const list = Array.isArray(v);
    const parts = (list ? v.map((x, i) => [itemName(x, i), x]) : Object.entries(v)).map(([n, x]) => [n, x, bytes(x)]).sort((a, b) => b[2] - a[2]);
    if (list && depth === 0) out.push(`${pad}(목록 ${v.length}개)`);
    for (const [n, x, b] of parts.slice(0, 5)) {
        if (b < 10 * 1024) break;
        out.push(`${pad}${n}: ${mb(b)}${x && typeof x === 'object' && !Array.isArray(x) ? '' : Array.isArray(x) ? ` (${x.length}개)` : ''}`);
        if (depth < 2 && b >= 100 * 1024) insideOf(x, `${pad}  `, depth + 1, out);
    }
}

export async function settingsSizeReport() {
    const c = SillyTavern.getContext();
    const res = await fetch('/api/settings/get', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({}) });
    if (!res.ok) return `설정을 못 받았어요 (${res.status}).`;
    const text = await res.text();
    const all = enc.encode(text).length;
    const data = JSON.parse(text);
    const out = [`실리태번이 켤 때 받는 설정: 약 ${mb(all)}`, ''];
    const parts = Object.entries(data).map(([k, v]) => [k, bytes(v)]).sort((a, b) => b[1] - a[1]);
    out.push('나눠 보면:');
    const label = { settings: '기본 설정 파일(settings.json, 저장할 때 통째로 다시 보냄)', openai_settings: '채팅 완성 프리셋들', textgenerationwebui_presets: '텍스트 완성 프리셋들', koboldai_settings: 'Kobold 프리셋들', novelai_settings: 'NovelAI 프리셋들', themes: 'UI 테마들', quickReplyPresets: '빠른 답장(QR) 세트들', instruct: '지시 템플릿들', context: '컨텍스트 템플릿들', sysprompt: '시스템 프롬프트들', reasoning: '추론 템플릿들', world_names: '월드인포 이름', movingUIPresets: '움직이는 UI 프리셋' };
    for (const [k, b] of parts.slice(0, 10)) if (b >= 1024) out.push(`- ${label[k] || k}: ${mb(b)}`);

    // the presets: the biggest ones by name
    const names = data.openai_setting_names || [];
    const presets = (data.openai_settings || []).map((p, i) => [names[i] ?? `#${i}`, enc.encode(String(p)).length]).sort((a, b) => b[1] - a[1]);
    if (presets.length) out.push('', `채팅 완성 프리셋 ${presets.length}개 중 큰 것:`, ...presets.slice(0, 5).map(([n, b]) => `  ${n}: ${mb(b)}`));

    let st = null;
    try { st = typeof data.settings === 'string' ? JSON.parse(data.settings) : data.settings; } catch { /* leave it */ }
    if (st && typeof st === 'object') {
        const inner = Object.entries(st).map(([k, v]) => [k, bytes(v)]).sort((a, b) => b[1] - a[1]);
        out.push('', '기본 설정 파일 안에서 큰 칸:', ...inner.slice(0, 6).filter(([, b]) => b >= 1024).map(([k, b]) => `  ${k}: ${mb(b)}`));
        const ext = st.extension_settings && typeof st.extension_settings === 'object' ? Object.entries(st.extension_settings).map(([k, v]) => [k, bytes(v)]).sort((a, b) => b[1] - a[1]) : [];
        if (ext.length) out.push('', `확장이 저장한 정보(extension_settings, ${ext.length}칸) 중 큰 것:`, ...ext.slice(0, 15).filter(([, b]) => b >= 1024).map(([k, b]) => `  ${k}: ${mb(b)}`));
        // what the biggest blocks are made of (user 2026-12-20: tavern_helper 2.5MB, scenebookSettingsHistory 1.2MB)
        for (const [k, b] of ext.slice(0, 3)) {
            if (b < 200 * 1024) continue;
            out.push('', `${k} (${mb(b)}) 안쪽:`);
            insideOf(st.extension_settings[k], '  ', 0, out);
        }
    }
    out.push('', '보기만 하고 아무것도 바꾸지 않았어요.');
    return out.join('\n');
}

// --- account picture (user 2026-12-20; the buttons were taken out again, only the way back is used). Without its own account picture SillyTavern's /api/users/me
// reads the whole settings.json and sends the persona picture as text on every start (1.6~2.4MB here).
// A tiny account picture of its own skips both. Persona and character pictures stay as they are.
const TINY_AVATAR = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAwCAYAAABXAvmHAAAA3ElEQVR42u2Z0RWDMAhFkzdFR+kEHboTdJRuob89PdqAQXlQ+I5wbyCeo2mtwje6ZbLX871I1t0ft04jIIU+S6Z7gVuJdG/wWREwwR+pASb4I7XABq+tCUZ4TW2wwksZwAwvYQE7/IgJLXggwu7/YsvVAebd32PMdwbCCkQYny3WGqESKIESKIESyCFg+bvv7PhkrRGiEogwRt+M+UaIuQtbbDkPMWMX9pigfYAJfjhCDBIjBswm8IQXH2IPCWlNWCe8El79Gr1CQlvj/65ZrUXcLrpnZCJ9e1SMYgXtCmxSvhvVHwAAAABJRU5ErkJggg==';

/** Set (on) or clear (off) the tiny account picture. Returns a message for the person. */
export async function tinyAccountPicture(on) {
    const c = SillyTavern.getContext();
    const me = await fetch('/api/users/me', { headers: c.getRequestHeaders() });
    if (!me.ok) return `계정 정보를 못 받았어요 (${me.status}).`;
    const user = await me.json();
    if (!user?.handle) return '계정 이름을 못 찾았어요.';
    const now = String(user.avatar || '');
    const isTiny = now === TINY_AVATAR;
    if (on && isTiny) return '이미 작은 계정 사진이에요. 바꿀 게 없어요.';
    if (!on && !isTiny) return `지금 계정 사진은 MST가 정한 작은 사진이 아니라서 그대로 뒀어요 (지금 크기 ${mb(enc.encode(now).length)}).`;
    const res = await fetch('/api/users/change-avatar', {
        method: 'POST',
        headers: c.getRequestHeaders(),
        body: JSON.stringify({ handle: user.handle, avatar: on ? TINY_AVATAR : '' }),
    });
    if (!res.ok) return `바꾸지 못했어요 (${res.status}).`;
    return on
        ? `계정 사진을 작은 사진으로 정했어요 (${mb(enc.encode(now).length)} → 1KB 아래). 다음에 켤 때부터 빨라져요. 페르소나·캐릭터 사진은 그대로예요.`
        : '계정 사진을 원래대로 되돌렸어요 (다시 지금 페르소나 사진을 써요).';
}

// --- chat open times (core/chat-mark.js notes them; user 2026-12-20 "채팅 열고 닫는 게 느려")

/** Where the time went in the last chat opens. */
export async function chatOpenReport() {
    const { chatMarks: m, handlerRuns } = await import('../core/chat-mark.js');
    if (!m.gets.length) return '아직 채팅을 연 기록이 없어요. 채팅을 한 번 열고 다시 눌러 주세요. (MST가 켜진 뒤에 연 채팅만 적혀요.)';
    const after = (list, t) => list.find((x) => x > t);
    const out = ['채팅 열기 시간 (최근 것부터, 이번에 페이지를 연 뒤로)', ''];
    const gets = [...m.gets].reverse().slice(0, 5);
    const nowT = performance.now();
    gets.forEach((g, i) => {
        const tap = [...m.presses].reverse().find((t) => t <= g.start && t >= g.start - 8000);
        const from = tap ?? g.start;
        const save = m.saves.filter((x) => x.start >= from - 50 && x.start <= g.start).sort((a, b) => b.size - a.size)[0];
        const firstMes = after(m.firstMes, g.end);
        const changed = after(m.changed, g.end);
        const loaded = changed !== undefined ? after(m.loaded, changed) : undefined;
        const painted = loaded !== undefined ? after(m.painted, loaded) : undefined;
        const endT = painted ?? loaded ?? changed ?? g.end;
        let busy = 0;
        for (const [st, d] of m.longTasks) busy += Math.max(0, Math.min(endT, st + d) - Math.max(from, st));
        const ago = Math.round((nowT - g.start) / 1000);
        out.push(`${i + 1}. ${ago < 90 ? `${ago}초 전` : `${Math.round(ago / 60)}분 전`}: 모두 ${sec(endT - from)}${tap === undefined ? ' (누른 때를 못 찾아서 요청부터 셈)' : ''}`);
        if (tap !== undefined) out.push(`   누른 뒤 요청 보내기까지 (앞 채팅 저장·화면 비우기): ${sec(g.start - tap)}${save ? ` — 그중 앞 채팅 저장 ${sec(save.end - save.start)} (${mb(save.size)})` : ''}`);
        out.push(`   서버가 채팅 파일 준비: ${sec(g.wait - g.start)}`);
        out.push(`   받기: ${sec(g.end - g.wait)} (${mb(g.size)}${g.sent && g.sent < g.size * 0.9 ? `, 압축해서 ${mb(g.sent)}` : ''})`);
        if (firstMes !== undefined) {
            out.push(`   폰이 받은 글을 읽고 준비: ${sec(firstMes - g.end)}`);
            if (changed !== undefined) out.push(`   메시지 그리기: ${sec(changed - firstMes)}`);
        } else if (changed !== undefined) out.push(`   읽고 메시지 그리기: ${sec(changed - g.end)}`);
        if (loaded !== undefined) {
            out.push(`   확장들이 '채팅 바뀜'을 처리: ${sec(loaded - changed)}`);
            const run = [...handlerRuns].reverse().find((r) => r.at <= changed + 5 && r.at >= changed - 2000);
            if (run && run.list.length) {
                const sum = new Map();
                for (const [name, ms] of run.list) sum.set(name, (sum.get(name) || 0) + ms);
                const top = [...sum].sort((a, b) => b[1] - a[1]).filter(([, ms]) => ms >= 20).slice(0, 8);
                for (const [name, ms] of top) out.push(`      ${name}: ${sec(ms)}`);
                if (!top.length) out.push('      (하나하나는 모두 0.02초 안쪽)');
            }
        }
        if (painted !== undefined) out.push(`   화면에 나오기: ${sec(painted - loaded)}`);
        if (m.longTasks.length) out.push(`   그동안 폰이 바쁨: ${sec(busy)}`);
        out.push('');
    });
    const c = SillyTavern.getContext();
    out.push(`지금 채팅: 메시지 ${c.chat?.length ?? 0}개, 화면에 그려진 것 ${document.querySelectorAll('#chat > .mes').length}개`);
    if (m.saves.length) {
        out.push('', '최근 채팅 저장 (답이 올 때·채팅을 닫을 때마다):');
        for (const x of [...m.saves].reverse().slice(0, 5)) out.push(`  ${sec(x.end - x.start)} (${mb(x.size)}, 서버 답까지 ${sec(x.wait - x.start)})`);
    }
    out.push('', '아무것도 바꾸지 않았어요.');
    return out.join('\n');
}
