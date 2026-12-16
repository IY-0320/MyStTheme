// Device detection.
// "kind" (pc / tablet / phone) decides which modules run. It is detected once
// at load and can be overridden in settings.
// Layout should follow the viewport width instead, so width classes are kept
// up to date separately (an iPad in split view can be as narrow as a phone).

/** @typedef {'pc'|'tablet'|'phone'} DeviceKind */

export const DEVICE_KINDS = /** @type {const} */ (['pc', 'tablet', 'phone']);
export const DEVICE_LABELS = { pc: 'PC', tablet: '태블릿', phone: '폰' };

const WIDTH_CLASSES = [
    { cls: 'mst-w-narrow', query: '(max-width: 767.98px)' },
    { cls: 'mst-w-medium', query: '(min-width: 768px) and (max-width: 1199.98px)' },
    { cls: 'mst-w-wide', query: '(min-width: 1200px)' },
];

/** Detect what the browser is running on. */
export function detectDevice() {
    const ua = navigator.userAgent || '';
    const maxTouch = navigator.maxTouchPoints || 0;

    // iPadOS Safari reports itself as a Mac; a Mac with a touch screen is an iPad.
    const isIPad = /iPad/.test(ua) || (/Macintosh/.test(ua) && maxTouch > 1);
    const isIPhone = /iPhone|iPod/.test(ua);
    const isAndroid = /Android/.test(ua);
    const isAndroidPhone = isAndroid && /Mobile/.test(ua);

    const coarse = matchMedia('(pointer: coarse)').matches;
    const canHover = matchMedia('(hover: hover)').matches;
    const touch = maxTouch > 0 || 'ontouchstart' in window;
    const shortSide = Math.min(screen.width || 0, screen.height || 0);

    /** @type {DeviceKind} */
    let kind;
    if (isIPhone || isAndroidPhone) kind = 'phone';
    else if (isIPad || isAndroid) kind = 'tablet';
    else if (coarse && !canHover) kind = shortSide > 0 && shortSide < 600 ? 'phone' : 'tablet';
    else kind = 'pc';

    return {
        detectedKind: kind,
        isIOS: isIPad || isIPhone,
        isIPad,
        isAndroid,
        touch,
        standalone: matchMedia('(display-mode: standalone)').matches || navigator.standalone === true,
    };
}

/**
 * Resolve the kind in use from the detected one and the settings override.
 * @param {ReturnType<typeof detectDevice>} info
 * @param {string} override 'auto' or a device kind
 * @returns {DeviceKind}
 */
export function resolveKind(info, override) {
    return DEVICE_KINDS.includes(/** @type {any} */ (override)) ? /** @type {DeviceKind} */ (override) : info.detectedKind;
}

/**
 * Put device classes on <html> so CSS can use them.
 * @param {ReturnType<typeof detectDevice>} info
 * @param {DeviceKind} kind
 */
export function applyDeviceClasses(info, kind) {
    const root = document.documentElement.classList;
    for (const k of DEVICE_KINDS) root.toggle(`mst-device-${k}`, k === kind);
    root.toggle('mst-ios', info.isIOS);
    root.toggle('mst-ipad', info.isIPad);
    root.toggle('mst-android', info.isAndroid);
    root.toggle('mst-touch', info.touch);
    root.toggle('mst-standalone', info.standalone);
}

let widthWatching = false;

/** Keep width classes on <html> in sync with the viewport. Call once. */
export function watchWidthClasses() {
    if (widthWatching) return;
    widthWatching = true;
    const root = document.documentElement.classList;
    for (const { cls, query } of WIDTH_CLASSES) {
        const mq = matchMedia(query);
        root.toggle(cls, mq.matches);
        mq.addEventListener('change', (e) => root.toggle(cls, e.matches));
    }
}
