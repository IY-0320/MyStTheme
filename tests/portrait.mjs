// Offline tests for reply, swipe and cancellation boundaries. No network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startPortrait } from '../modules/dream-theme/portrait.js';
import { pictureSize } from '../modules/dream-theme/nai.js';

function setup() {
    const side = { naiAuto: true, looks: {}, pick: {}, fit: {} };
    const calls = [];
    const handlers = {};
    const events = [];
    const user = { is_user: true, mes: 'hello' };
    const first = { mes: 'first', original_avatar: 'a.png', swipe_id: 0, swipes: ['first', 'next'], swipe_info: [{}, {}] };
    const second = { mes: 'second', original_avatar: 'b.png' };
    const st = {
        eventTypes: { MESSAGE_RECEIVED: 'received', CHAT_CHANGED: 'changed' },
        characters: [{ name: 'A', avatar: 'a.png' }, { name: 'B', avatar: 'b.png' }],
        groupId: 'one', getCurrentChatId() { return this.groupId; },
        chat: [user, first, second],
        extensionSettings: { sd: { source: 'novel' } },
        generateRaw: async () => 'smile',
        SlashCommandParser: { commands: { imagine: { callback: async args => {
            calls.push(args);
            return 'portrait.png';
        } } } },
    };
    const ctx = {
        st: () => st, on: (name, fn) => { handlers[name] = fn; },
        cleanup: fn => { handlers.cleanup = fn; }, log: console,
    };
    const api = startPortrait(ctx, side, { ratio: () => 1, busy: on => events.push(on), changed() {} });
    return { side, first, second, api, st, handlers, calls, events };
}

test('group speaker, per-message avatar and per-swipe records', async () => {
    const { api, st, first, second, calls } = setup();
    assert.equal(api.speaker().ch.name, 'B');
    assert.equal(api.at(1).ch.name, 'A');
    assert.equal(api.at(0), null);
    assert.equal(await api.resolve(api.at(2)), '/characters/b.png');
    assert.equal(await api.resolve(api.at(1), false), null);
    const job = api.draw(1, true);
    await new Promise(resolve => setImmediate(resolve));
    await job;
    assert.equal(calls.length, 1);
    assert.equal(first.swipe_info[0].extra.mst_portrait, first.extra.mst_portrait);
    assert.equal(first.swipe_info[1].extra, undefined);
    assert.equal(second.extra, undefined);
    await api.dropNai(st.chat[1]);
    assert.equal(first.swipe_info[0].extra.mst_portrait, undefined);
});

test('a cancelled prompt cannot submit an image, even if tag generation ignores abort', async () => {
    const { api, calls, events } = setup();
    const job = api.draw(1, true);
    api.stop();
    await job;
    assert.deepEqual(calls, []);
    assert.deepEqual(events, [true, false]);
});

test('switching chats clears the waiting request and invalidates the in-flight result', async () => {
    const { api, st, first, handlers, calls } = setup();
    const work = Promise.withResolvers();
    st.SlashCommandParser.commands.imagine.callback = args => { calls.push(args); return work.promise; };
    const job = api.draw(1, false);
    await new Promise(resolve => setImmediate(resolve));
    await api.draw(2, false);
    st.groupId = 'two';
    handlers.changed();
    assert.equal(calls[0]._abortController.aborted, true);
    work.resolve('old.png');
    await job;
    assert.equal(calls.length, 1);
    assert.equal(first.extra, undefined);
});

test('disabling auto cancels pending auto, never overwrites a different swipe', async () => {
    const { api, first, calls, side } = setup();
    const job = api.draw(1, false);
    await api.draw(2, false);
    first.swipe_id = 1;
    first.mes = 'next';
    side.naiAuto = false;
    await job;
    assert.equal(calls.length, 0);
    assert.equal(first.extra, undefined);
});

test('auto off, Continue, extension messages, and copied swipe data', async () => {
    const { first, side, handlers, calls } = setup();
    for (const type of ['continue', 'appendFinal', 'append', 'extension', 'first_message', 'quiet']) handlers.received(2, type);
    side.naiAuto = false;
    const rec = { url: 'a.png' };
    first.swipe_id = 1;
    first.extra = { mst_portrait: rec };
    first.swipe_info = [{ extra: { mst_portrait: rec } }, { extra: { mst_portrait: rec } }];
    handlers.received(1, 'swipe');
    assert.equal(first.extra.mst_portrait, undefined);
    assert.equal(first.swipe_info[0].extra.mst_portrait.url, 'a.png');
    assert.equal(first.swipe_info[1].extra.mst_portrait, undefined);
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(calls.length, 0);
});

test('each requested aspect ratio stays within the pixel cap', () => {
    for (const ratio of [0.94, 118 / 326, 1, 0.93]) {
        const { width, height } = pictureSize(ratio);
        assert.ok(width % 64 === 0 && height % 64 === 0 && width * height <= 1024 * 1024);
        // a page too narrow gets a whole body with a small face
        assert.ok(width / height > 0.68);
    }
});
