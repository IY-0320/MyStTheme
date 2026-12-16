// Fake OpenAI-compatible server for tests: streams a long reply slowly.
// Usage: node tests/fake-ai.cjs  (PORT=5005, STEP_MS=8). Tests that need it start it themselves.
const http = require('http');
const PORT = Number(process.env.PORT || 5005);
const para = (i) => `Paragraph ${i}. The rain kept falling on the old station roof while the lamps flickered one by one. `.repeat(3);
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
