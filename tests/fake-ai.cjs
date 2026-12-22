// Fake OpenAI-compatible server for tests: streams a long reply slowly.
// Usage: node tests/fake-ai.cjs  (PORT=5005, STEP_MS=8). Tests that need it start it themselves.
const http = require('http');
const PORT = Number(process.env.PORT || 5005);
const para = (i) => `Paragraph ${i}. The rain kept falling on the old station roof while the lamps flickered one by one. `.repeat(3);
let lastTask = null;
let lastAny = null; // every chat request (the roleplay prompt too)
let rounds = 0;
let statusRounds = 0;
const REPLY = Array.from({ length: 14 }, (_, i) => para(i + 1)).join('\n\n');
http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
        if (req.url.endsWith('/models')) {
            res.writeHead(200, { 'Content-Type': 'application/json' });
            return res.end(JSON.stringify({ object: 'list', data: [{ id: 'fake-model', object: 'model' }] }));
        }
        let json = {};
        try { json = JSON.parse(body || '{}'); } catch {}
        if (req.url.endsWith('/lastany')) {
            res.writeHead(200, { 'Content-Type': 'application/json' });
            return res.end(JSON.stringify(lastAny));
        }
        if (json.messages) lastAny = json;
        if (req.url.endsWith('/last')) {
            res.writeHead(200, { 'Content-Type': 'application/json' });
            return res.end(JSON.stringify(lastTask));
        }
        // status board task (MST status-board): fill the asked lines; STATUS_FAIL=1 answers nonsense
        const sysText = String((json.messages || []).find((m) => m.role === 'system')?.content || '');
        if (/translate a small status panel/.test(sysText)) {
            lastTask = json;
            const user = String([...(json.messages || [])].reverse().find((m) => m.role === 'user')?.content || '');
            const out = user.split('\n').map((l) => l.replace(/^([^:]+):\s*(.*)$/, (a, k, v) => `${k}: [번역] ${v}`)).join('\n');
            return setTimeout(() => {
                res.writeHead(200, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ id: 'x', object: 'chat.completion', model: 'fake-model', choices: [{ index: 0, message: { role: 'assistant', content: out }, finish_reason: 'stop' }] }));
            }, Number(process.env.STATUS_MS || 600));
        }
        if (/상태창을 채우는 도우미/.test(sysText)) {
            lastTask = json;
            statusRounds++;
            const who = (sysText.match(/상태를 적을 사람: (.*)/)?.[1] || 'Someone').split(', ');
            const block = (name, k) => `[${name}]\n날짜: 12.19 토요일 · 오후 3:2${statusRounds % 10}\n장소: ${k ? `${name}의 방` : '낡은 역 대합실, 비 피하는 중'}\n옷차림: 젖은 회색 코트\n몸상태: 조금 추움\n속마음: 비가 그치면 같이 걸을 수 있을까.\n괜히 설렌다. (${statusRounds})${/표정 낱말/.test(sysText) ? `\n표정 낱말: ${k ? '짜증' : '설렘'}` : ''}`;
            const out = process.env.STATUS_FAIL === '1' && statusRounds % 2 === 1
                ? 'I cannot do that.'
                : `날씨: 비\n${who.map(block).join('\n')}`;
            const wait = Number(process.env.STATUS_MS || 600);
            return setTimeout(() => {
                res.writeHead(200, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ id: 'x', object: 'chat.completion', model: 'fake-model', choices: [{ index: 0, message: { role: 'assistant', content: out }, finish_reason: 'stop' }] }));
            }, wait);
        }
        // paragraph rewrite task (MST para-regen): answer the asked paragraphs in tags
        const lastUser = [...(json.messages || [])].reverse().find((m) => m.role === 'user');
        if (/Paragraph rewrite task/.test(String(lastUser?.content || ''))) {
            lastTask = json;
            const nums = (String(lastUser.content).match(/Rewrite ONLY these paragraphs: ([^.]*)\./)?.[1] || '').match(/\d+/g) || [];
            const out = nums.map((n) => `<p${n}>\nRewritten paragraph ${n}, round ${++rounds}.\n</p${n}>`).join('\n');
            res.writeHead(200, { 'Content-Type': 'application/json' });
            return res.end(JSON.stringify({ id: 'x', object: 'chat.completion', model: 'fake-model', choices: [{ index: 0, message: { role: 'assistant', content: out }, finish_reason: 'stop' }] }));
        }
        // floor rewrite task (MST floor manager): rewrite noted paragraphs, fix the next one as related,
        // remove a paragraph whose note says "delete"
        if (/\[Floor rewrite task\]/.test(String(lastUser?.content || ''))) {
            lastTask = json;
            const req = (String(lastUser.content).match(/<requests>\n([\s\S]*?)\n<\/requests>/)?.[1] || '').split('\n');
            const paraNums = (String(lastUser.content).match(/<message [^>]*>([\s\S]*?)<\/message>/)?.[1].match(/<p(\d+)>/g) || []).map((x) => Number(x.slice(2, -1)));
            const noted = req.map((l) => l.match(/^p(\d+): (.*)$/)).filter(Boolean).map((x) => [Number(x[1]), x[2]]);
            const out = [];
            const done = new Set();
            ++rounds;
            for (const [n, note] of noted) {
                done.add(n);
                out.push(/delete/i.test(note) ? `<p${n} delete="1"></p${n}>` : `<p${n}>Rewritten floor paragraph ${n}, round ${rounds}.</p${n}>`);
            }
            const rel = paraNums.find((n) => !done.has(n) && done.has(n - 1));
            if (rel) out.push(`<p${rel} related="kept it consistent">Related fix ${rel}, round ${rounds}.</p${rel}>`);
            if (!noted.length && /Overall:/.test(req.join('\n'))) out.push(`<p1>Overall rewrite 1, round ${rounds}.</p1>`);
            res.writeHead(200, { 'Content-Type': 'application/json' });
            return res.end(JSON.stringify({ id: 'x', object: 'chat.completion', model: 'fake-model', choices: [{ index: 0, message: { role: 'assistant', content: `<edits>\n${out.join('\n')}\n</edits>` }, finish_reason: 'stop' }] }));
        }
        // translation requests (Interpres, LLM Translator): answer in Korean, one line per paragraph
        const all = (json.messages || []).map((m) => (typeof m.content === 'string' ? m.content : '')).join('\n');
        if (/translat|번역/i.test(all) && !json.stream) {
            const last = [...(json.messages || [])].reverse().find((m) => m.role === 'user');
            const text = String(last?.content || '').replace(/^[\s\S]*?===\s*PASSAGE START\s*===\s*\n?/i, '').replace(/\n?===\s*PASSAGE END\s*===[\s\S]*$/i, '');
            const paras = text.split(/\n\s*\n/).filter((x) => x.trim());
            // about as long as the source, or the translator rejects it as cut off
            const out = paras.map((p, i) => `${i + 1}번째 문단: ` + '비가 낡은 역 지붕 위로 계속 내리고 있었고 등불이 하나씩 깜빡였어요. '.repeat(Math.max(1, Math.ceil(p.length / 40)))).join('\n\n');
            res.writeHead(200, { 'Content-Type': 'application/json' });
            return res.end(JSON.stringify({ id: 'x', object: 'chat.completion', model: 'fake-model', choices: [{ index: 0, message: { role: 'assistant', content: out }, finish_reason: 'stop' }] }));
        }
        const wait = Number(process.env.FIRST_MS || 0); // a model that thinks before the first word
        if (wait && !req.__waited) { req.__waited = true; return setTimeout(() => req.emit('end'), wait); }
        if (!json.stream) {
            res.writeHead(200, { 'Content-Type': 'application/json' });
            return res.end(JSON.stringify({ id: 'x', object: 'chat.completion', model: 'fake-model', choices: [{ index: 0, message: { role: 'assistant', content: REPLY }, finish_reason: 'stop' }] }));
        }
        res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
        const words = REPLY.split(/(?<= )/);
        let i = 0;
        const step = Number(process.env.STEP_MS || 8);
        const t = setInterval(() => {
            if (i >= words.length) {
                clearInterval(t);
                res.write(`data: ${JSON.stringify({ choices: [{ index: 0, delta: {}, finish_reason: 'stop' }] })}\n\n`);
                res.write('data: [DONE]\n\n');
                return res.end();
            }
            const chunk = words.slice(i, i + 4).join('');
            i += 4;
            res.write(`data: ${JSON.stringify({ id: 'x', object: 'chat.completion.chunk', model: 'fake-model', choices: [{ index: 0, delta: { content: chunk }, finish_reason: null }] })}\n\n`);
        }, step);
        res.on('close', () => clearInterval(t));
    });
}).listen(PORT, '127.0.0.1', () => console.log('fake ai on', PORT));
