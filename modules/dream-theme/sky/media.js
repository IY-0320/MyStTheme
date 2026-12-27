const video = /\.(mp4|webm|m4v|mov)(?:[?#]|$)/i;

export function button(label, click, cls = '') {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = cls;
    el.textContent = label;
    el.addEventListener('click', click);
    return el;
}

export function media(url, label, full = false) {
    const clip = video.test(url);
    const el = document.createElement(clip ? 'video' : 'img');
    if (clip) {
        el.playsInline = true;
        el.preload = 'metadata';
        el.muted = true;
        el.controls = full;
    } else {
        el.decoding = 'async';
        el.loading = full ? 'eager' : 'lazy';
        el.alt = label;
    }
    el.src = url;
    return el;
}
