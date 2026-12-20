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

    const ext = steps.get('ext');
    if (ext?.items.size) {
        out.push('', '오래 걸린 확장 (첫 파일을 받기 시작해서 마지막 파일까지):');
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
