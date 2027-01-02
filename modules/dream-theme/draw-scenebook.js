// Drawing a portrait through SceneBook's own server plugin (/api/plugins/autopic2), so SillyTavern's image
// generation extension is not needed. SceneBook's code and settings are only read, never changed.
//
// The plugin draws one picture at a time per user and answers 409 to a second one, and SceneBook shows that
// as a failed picture. So the two take turns: a portrait waits while SceneBook is at work on the reply, a
// refused portrait asks again, and a picture SceneBook asks for while a portrait is drawn is held until it is done.

const API = '/api/plugins/autopic2/';
const TAKEN = ['model', 'scale', 'sampler', 'scheduler', 'cfgRescale', 'quality'];
const FREE_STEPS = 28;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

let ours = null; // { id, done }: the portrait the server is drawing now

/** While this theme runs, a request by SceneBook waits for a portrait under way. */
export function takeTurns(ctx) {
    ctx.wrap(window, 'fetch', (original) => async function (input, init) {
        while (ours && typeof input === 'string' && input.startsWith(`${API}generate`) && !String(init?.body).includes(ours.id)) await ours.done;
        return original.call(this, input, init);
    }, 'window.fetch');
}

/** SceneBook is analysing a reply or drawing (its badge says so). */
const atWork = () => /분석 중|생성 중/.test(document.getElementById('ap2-status')?.textContent || '');

/** The tags of the look chosen in SceneBook, put in by SceneBook's own function. */
export async function withLook(sb) {
    if (!sb.look) return sb;
    try {
        const src = [...document.querySelectorAll('script[src*="/third-party/"]')].map((s) => s.src).find((s) => /scenebook|autopic/i.test(s));
        const { withLook: put } = await import(new URL('src/framing.mjs', src).href);
        const { style, negative } = put({ style: sb.style, negative: sb.negative }, sb.look);
        return { ...sb, style, negative };
    } catch {
        return sb; // the picture is drawn without it
    }
}

async function request(c, route, body) {
    const res = await fetch(API + route, { method: body ? 'POST' : 'GET', headers: c.getRequestHeaders(), ...(body ? { body: JSON.stringify(body) } : {}) });
    let data;
    try {
        data = await res.json();
    } catch {
        throw Object.assign(new Error('씬북 서버 플러그인(autopic2)이 대답하지 않아요. 씬북의 설치 안내를 확인해 주세요.'), { code: 'NO_PLUGIN', answered: true });
    }
    if (!res.ok) throw Object.assign(new Error(data?.error || `서버 응답 ${res.status}`), { code: data?.code, answered: true });
    return data;
}

/** The phone slept or the line was cut: the server draws on, so look for the finished picture. Never asks for a new one. */
async function find(c, id, error) {
    for (let i = 0, missing = 0; i < 65; i++) {
        await wait(i ? 3000 : 800);
        let job;
        try {
            job = (await request(c, 'jobs')).jobs?.find((x) => x.id === id);
        } catch {
            continue;
        }
        if (!job && ++missing > 1) break;
        if (job?.status === 'done') return job;
        if (job && job.status !== 'running') throw new Error(job.error || error.message);
    }
    throw error;
}

async function once(c, body) {
    const job = request(c, 'generate', body).catch((e) => (e.answered ? Promise.reject(e) : find(c, body.id, e)));
    const turn = { id: body.id, done: job.then(() => {}, () => {}) };
    ours = turn;
    turn.done.then(() => { if (ours === turn) ours = null; });
    return job;
}

/**
 * @returns {Promise<string>} the address of the finished picture ('' when stopped)
 */
export async function drawWithSceneBook(c, { prompt, negative, width, height, signal, manual }) {
    const set = c.extensionSettings.autopic2;
    const config = {
        ...Object.fromEntries(TAKEN.filter((k) => set[k] !== undefined).map((k) => [k, set[k]])),
        // inside what NovelAI draws for free on Opus; references cost Anlas for every picture, so none are sent
        steps: Math.min(FREE_STEPS, Number(set.steps) || 23),
        budgetGuard: true,
        references: [],
        seed: -1,
        width,
        height,
        style: '',
        negative: '',
    };
    const body = { id: crypto.randomUUID(), scene: { title: 'MST 그림', prompt, negative }, config };
    const until = Date.now() + 6 * 60000;
    const stopped = new Promise((resolve) => signal?.addEventListener('abort', () => resolve(null), { once: true }));
    // SceneBook starts on a new reply a moment later than we do, and its pictures of the scene go first
    if (!manual) await Promise.race([wait(2500), stopped]);
    for (;;) {
        while (!manual && atWork() && Date.now() < until && !signal?.aborted) await wait(700);
        if (signal?.aborted) return '';
        try {
            // A stop only lets go of the answer: the server draws on, and SceneBook still waits for its turn.
            return (await Promise.race([once(c, body), stopped]))?.url ?? '';
        } catch (e) {
            if (e.code !== 'BUSY' || Date.now() > until) throw e; // refused before anything was asked of NovelAI
            await Promise.race([wait(2500), stopped]);
        }
    }
}
