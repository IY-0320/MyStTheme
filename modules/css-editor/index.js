// Custom CSS, lighter and easier to edit (User Settings → Custom CSS).
//
// 1. Theme switches stay smooth. Every time a theme is picked (or settings
//    sync), SillyTavern writes the whole custom CSS into the #customCSS text
//    box. A long text in a text box is slow to lay out. Here the box keeps no
//    text: its value is held in memory instead (the box's own `value` is
//    replaced on that one element), and SillyTavern reads and writes it as
//    before without noticing.
// 2. The visible editor is CodeMirror (colours, line numbers, brackets,
//    search), loaded only when the Custom CSS block first comes into view.
// 3. SillyTavern re-applies the whole CSS on every key press. Here it is
//    applied when the editor loses focus (or after a short pause, by option).
//
// Turning this off puts the text back into the box and shows it again.

const BOX_ID = 'customCSS';
const HOST_CLASS = 'mst-css-cm';
const PAUSE_MS = 700;

/** @type {null | { ctx: any, box: HTMLTextAreaElement, text: string, sent: string, view: any, host: HTMLElement | null, timer: any, io: IntersectionObserver | null, loading: boolean, hooked: boolean }} */
let s = null;

const NATIVE = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value');

/** Hand the text to SillyTavern: its own input handler saves and applies it. */
function send() {
    if (!s || s.text === s.sent) return;
    s.sent = s.text;
    s.box.dispatchEvent(new Event('input', { bubbles: true }));
}

function hookValue(box) {
    Object.defineProperty(box, 'value', {
        configurable: true,
        get() { return s ? s.text : NATIVE.get.call(box); },
        set(v) {
            if (!s) { NATIVE.set.call(box, v); return; }
            const t = String(v ?? '');
            s.text = t;
            s.sent = t; // whoever set it is about to apply it (theme switch, the big editor)
            const view = s.view;
            if (view && view.state.doc.toString() !== t) {
                view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: t } });
            }
        },
    });
}

function unhookValue(box, text) {
    delete box.value; // the own property goes, the prototype one is back
    NATIVE.set.call(box, text);
}

async function mount() {
    if (!s || s.view || s.loading) return;
    s.loading = true;
    let CM;
    try {
        CM = await import('./vendor/codemirror.js');
    } catch (error) {
        s?.ctx.log.warn('editor could not load: the plain box comes back', error);
        if (s) { s.loading = false; unhookValue(s.box, s.text); s.hooked = false; }
        return;
    }
    if (!s) return;
    const style = CM.HighlightStyle.define([
        { tag: [CM.tags.propertyName], color: 'var(--mst-css-prop, #7b5ea7)' },
        { tag: [CM.tags.className, CM.tags.tagName, CM.tags.labelName], color: 'var(--mst-css-sel, #b0487a)' },
        { tag: [CM.tags.number, CM.tags.unit, CM.tags.color, CM.tags.atom], color: 'var(--mst-css-num, #2f7d8c)' },
        { tag: [CM.tags.string], color: 'var(--mst-css-str, #6a8a2a)' },
        { tag: [CM.tags.comment], color: 'var(--mst-css-com, #8a8696)', fontStyle: 'italic' },
        { tag: [CM.tags.keyword, CM.tags.modifier, CM.tags.definitionKeyword], color: 'var(--mst-css-key, #c0662e)' },
    ]);
    const host = document.createElement('div');
    host.className = HOST_CLASS;
    s.box.after(host);
    s.box.style.display = 'none';
    s.view = new CM.EditorView({
        parent: host,
        state: CM.EditorState.create({
            doc: s.text,
            extensions: [
                CM.lineNumbers(),
                CM.history(),
                CM.drawSelection(),
                CM.indentOnInput(),
                CM.bracketMatching(),
                CM.closeBrackets(),
                CM.autocompletion(),
                CM.highlightSelectionMatches(),
                CM.syntaxHighlighting(style),
                CM.css(),
                CM.EditorView.lineWrapping,
                CM.keymap.of([...CM.closeBracketsKeymap, ...CM.defaultKeymap, ...CM.searchKeymap, ...CM.historyKeymap, ...CM.completionKeymap, CM.indentWithTab]),
                CM.EditorView.updateListener.of((u) => {
                    if (!s || !u.docChanged) return;
                    s.text = u.state.doc.toString();
                    clearTimeout(s.timer);
                    if (s.ctx.options.applyOnBlur === false) s.timer = setTimeout(send, PAUSE_MS);
                }),
                CM.EditorView.domEventHandlers({ blur: () => { clearTimeout(s?.timer); send(); } }),
            ],
        }),
    });
    s.host = host;
    s.loading = false;
    s.ctx.log.info('Custom CSS editor ready');
}

function unmount() {
    if (!s) return;
    clearTimeout(s.timer);
    send();
    s.view?.destroy();
    s.view = null;
    s.host?.remove();
    s.host = null;
    s.box.style.display = '';
}

export async function enable(ctx) {
    const box = document.getElementById(BOX_ID);
    if (!(box instanceof HTMLTextAreaElement)) throw new Error('Custom CSS box not found');
    const text = NATIVE.get.call(box);
    s = { ctx, box, text, sent: text, view: null, host: null, timer: null, io: null, loading: false, hooked: true };
    hookValue(box);
    NATIVE.set.call(box, ''); // the long text leaves the box

    watchForView();
}

/** Load the editor when the Custom CSS block is first seen. */
function watchForView() {
    if (!s || s.view || s.io) return;
    const block = s.box; // its wrapper blocks are display: contents, which never intersect
    s.io = new IntersectionObserver((entries) => {
        if (entries.some((e) => e.isIntersecting)) {
            s?.io?.disconnect();
            if (s) s.io = null;
            void mount();
        }
    });
    s.io.observe(block);
}

export async function disable() {
    if (!s) return;
    s.io?.disconnect();
    unmount();
    const { box, text, hooked } = s;
    s = null;
    if (hooked) unhookValue(box, text);
}

export function onOptionChange() {
    // applyOnBlur is read on every edit
}
