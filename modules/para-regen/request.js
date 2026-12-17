// Paragraph regeneration: the request side. SillyTavern builds the prompt
// itself (a dry run of a swipe of the last reply, so the reply is left out and
// the preset, card, world info and history come in as for a normal reply),
// then the task goes at the end. The request goes out on the connection in
// use, or on a connection profile picked in the window, without switching
// SillyTavern's own connection.

let ctx = null;
const st = () => ctx.st();

export function init(c) {
    ctx = c;
}

export function done() {
    ctx = null;
}

/** Connection profiles of the Connection Manager (empty when it is off). */
export function profiles() {
    const c = st();
    if (c.extensionSettings?.disabledExtensions?.includes('connection-manager')) return [];
    const list = c.extensionSettings?.connectionManager?.profiles;
    return Array.isArray(list) ? list.filter((p) => p?.id).map((p) => ({ id: p.id, name: String(p.name ?? p.id), api: p.api, model: p.model })) : [];
}

/** True while SillyTavern is sending or receiving a reply. */
export function generating() {
    const stop = document.getElementById('mes_stop');
    return !!stop && getComputedStyle(stop).display !== 'none';
}

/** The prompt SillyTavern would send for a new swipe of the last reply (chat completion only). */
export async function buildPrompt() {
    const c = st();
    if (c.mainApi !== 'openai') throw new Error('채팅 완성(Chat Completion) 연결에서만 쓸 수 있어요');
    let got = null;
    const take = (data) => {
        if (data?.dryRun && Array.isArray(data.chat)) got = structuredClone(data.chat);
    };
    c.eventSource.on(c.eventTypes.CHAT_COMPLETION_PROMPT_READY, take);
    try {
        await c.generate('swipe', {}, true);
    } finally {
        c.eventSource.removeListener(c.eventTypes.CHAT_COMPLETION_PROMPT_READY, take);
    }
    if (!got) throw new Error('프롬프트를 만들지 못했어요');
    // a prefill at the end would be answered as the story, not the task
    while (got.length && got[got.length - 1]?.role === 'assistant') got.pop();
    return got.map((m) => ({ role: m.role, content: m.content, ...(m.name ? { name: m.name } : {}) }));
}

/** Send the task. Returns the answer text and what it was made with. */
export async function send({ profileId, messages, signal }) {
    const c = st();
    if (profileId) {
        const p = profiles().find((x) => x.id === profileId);
        if (!p) throw new Error('고른 연결 프로필을 찾지 못했어요');
        const Service = c.ConnectionManagerRequestService;
        if (!Service?.sendRequest) throw new Error('연결 관리자(Connection Manager)를 쓸 수 없어요');
        const max = Number(c.chatCompletionSettings?.openai_max_tokens) || 4096;
        const res = await Service.sendRequest(p.id, messages, max, { stream: false, signal, extractData: true, includePreset: true });
        const text = typeof res === 'string' ? res : String(res?.content ?? '');
        return { text, model: p.model || '', api: p.api || '', via: p.name };
    }
    const text = await c.generateRaw({ prompt: messages, trimNames: false });
    const s = c.chatCompletionSettings ?? {};
    let model = '';
    try {
        model = typeof c.getChatCompletionModel === 'function' ? c.getChatCompletionModel() : '';
    } catch { /* not known */ }
    return { text: String(text ?? ''), model: model || '', api: s.chat_completion_source || '', via: '' };
}
