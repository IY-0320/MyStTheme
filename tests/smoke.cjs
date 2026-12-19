// Smoke test against a running SillyTavern with this extension installed.
//
//   ST_URL=http://127.0.0.1:8000 SHOT_DIR=/tmp/shots node tests/smoke.cjs
//
// Checks on desktop, iPhone, iPad and iPadOS-as-Mac:
//   device detection, panel mount, lazy loading (no request for a disabled module),
//   enable / option change / per-device off / disable, persistence after reload, safe mode.

const { chromium, devices } = require('playwright');
const fs = require('fs');
const path = require('path');

const ST_URL = process.env.ST_URL || 'http://127.0.0.1:8000/';
const SHOT_DIR = process.env.SHOT_DIR || '';
const MODULE_PATH = '/MyStTheme/modules/device-badge/';

const IPADOS_MAC_UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15';

const CASES = [
    { name: 'desktop', options: { viewport: { width: 1440, height: 900 } }, expect: 'pc' },
    { name: 'iphone', options: devices['iPhone 13'], expect: 'phone' },
    { name: 'ipad', options: devices['iPad Pro 11'], expect: 'tablet' },
    {
        name: 'ipados-mac-ua',
        options: { viewport: { width: 1180, height: 820 }, userAgent: IPADOS_MAC_UA, hasTouch: true, isMobile: false },
        init: () => Object.defineProperty(Navigator.prototype, 'maxTouchPoints', { get: () => 5 }),
        expect: 'tablet',
    },
];

let failures = 0;
function check(cond, label) {
    if (cond) console.log(`  ok   ${label}`);
    else {
        failures++;
        console.log(`  FAIL ${label}`);
    }
}

async function waitPanel(page) {
    await page.waitForSelector('#mst-settings', { state: 'attached', timeout: 60000 });
}

async function setModule(page, patch) {
    await page.evaluate(async (p) => {
        const s = SillyTavern.getContext().extensionSettings.MyStTheme;
        Object.assign(s.modules['device-badge'], p);
        SillyTavern.getContext().saveSettingsDebounced();
    }, patch);
}

async function flushSave(page) {
    // saveSettingsDebounced waits a little before writing to the server.
    await page.waitForTimeout(2500);
}

async function openPanel(page) {
    await page.evaluate(() => {
        // Open the Extensions drawer and our section.
        const toggle = document.querySelector('#extensions-settings-button .drawer-toggle');
        if (toggle && !document.querySelector('#rm_extensions_block')?.classList.contains('openDrawer')) toggle.click();
    });
    await page.waitForTimeout(600);
    // 0.1.96: the drawer holds a strip that opens MST's own window; the test module is on the 도구 tab
    if (!(await page.locator('#mst-settings').isVisible())) await page.locator('#mst-entry .mst-entry-head').click();
    await page.locator('#mst-settings .mst-tab[data-tab="tools"]').click();
    await page.waitForTimeout(400);
}

async function runCase(browser, c) {
    console.log(`\n[${c.name}]`);
    const context = await browser.newContext({ ...c.options, deviceScaleFactor: c.options.deviceScaleFactor ?? 1 });
    if (c.init) await context.addInitScript(c.init);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error' && /MyStTheme/.test(m.text())) errors.push(m.text()); });
    const requests = [];
    page.on('request', (r) => requests.push(r.url()));

    // Start from a known state: module off.
    await page.goto(ST_URL);
    await waitPanel(page);
    await setModule(page, { enabled: false, devices: { pc: true, tablet: true, phone: true } });
    await flushSave(page);

    // Fresh load with the module off: it must not be requested at all.
    requests.length = 0;
    await page.reload();
    await waitPanel(page);
    await page.waitForTimeout(1500);
    check(!requests.some((u) => u.includes(MODULE_PATH)), 'disabled module is not downloaded');

    const kind = await page.evaluate(() => ['pc', 'tablet', 'phone'].find((k) => document.documentElement.classList.contains(`mst-device-${k}`)));
    check(kind === c.expect, `device detected as ${c.expect} (got ${kind})`);

    await openPanel(page);

    // Enable through the panel checkbox.
    await page.locator('#mst-settings [data-role="enabled"][data-module="device-badge"]').check();
    await page.waitForSelector('.mst-device-badge', { timeout: 5000 }).catch(() => null);
    check(await page.locator('.mst-device-badge').count() === 1, 'badge appears when enabled');
    // Every position must be inside the screen (SillyTavern's <html> has a transform and zero height,
    // which pushes bottom-anchored fixed elements off screen).
    for (const pos of ['bottom-left', 'bottom-right', 'top-left', 'top-right']) {
        await page.evaluate((p) => { document.querySelector('.mst-device-badge').dataset.position = p; }, pos);
        const inView = await page.evaluate(() => {
            const r = document.querySelector('.mst-device-badge').getBoundingClientRect();
            return r.width > 0 && r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight && r.right <= innerWidth;
        });
        check(inView, `badge inside the screen at ${pos}`);
    }
    await page.evaluate(() => { document.querySelector('.mst-device-badge').dataset.position = 'bottom-left'; });
    check(requests.some((u) => u.includes(MODULE_PATH)), 'module downloaded only after enabling');
    check((await page.locator('[data-status-for="device-badge"]').textContent()) === '켜짐', 'status shows 켜짐');

    // Option change (live, no restart).
    await page.locator('[data-more="device-badge"]').click();
    await page.locator('#mst-settings select[data-module="device-badge"][data-key="position"]').selectOption('top-right');
    check(await page.locator('.mst-device-badge').getAttribute('data-position') === 'top-right', 'option change applied live');

    if (SHOT_DIR) {
        fs.mkdirSync(SHOT_DIR, { recursive: true });
        await page.screenshot({ path: path.join(SHOT_DIR, `${c.name}-panel.png`) });
    }

    // Persistence across reload.
    await flushSave(page);
    await page.reload();
    await waitPanel(page);
    await page.waitForSelector('.mst-device-badge', { timeout: 10000 }).catch(() => null);
    check(await page.locator('.mst-device-badge').count() === 1, 'enabled state survives reload');

    // Per-device off for the current device.
    await openPanel(page);
    await page.locator('[data-more="device-badge"]').click();
    await page.locator(`.mst-chip[data-module="device-badge"][data-device="${c.expect}"]`).click();
    await page.waitForTimeout(300);
    check(await page.locator('.mst-device-badge').count() === 0, 'badge removed when this device is switched off');
    check(/에서는 꺼짐/.test(await page.locator('[data-status-for="device-badge"]').textContent()), 'status explains device off');
    await page.locator(`.mst-chip[data-module="device-badge"][data-device="${c.expect}"]`).click();
    await page.waitForTimeout(300);
    check(await page.locator('.mst-device-badge').count() === 1, 'badge back when device switched on');

    // Disable through the panel.
    await page.locator('#mst-settings [data-role="enabled"][data-module="device-badge"]').uncheck();
    await page.waitForTimeout(300);
    check(await page.locator('.mst-device-badge').count() === 0, 'badge removed when disabled');
    check(await page.locator('link[data-mst-module="device-badge"]').count() === 0, 'module css removed when disabled');

    // Safe mode: module on in settings, but nothing runs.
    await setModule(page, { enabled: true });
    await flushSave(page);
    await page.goto(new URL('?mst-safe', ST_URL).href);
    await waitPanel(page);
    await page.waitForTimeout(1500);
    check(await page.locator('.mst-device-badge').count() === 0, 'safe mode starts with modules off');
    check(await page.evaluate(() => document.documentElement.classList.contains('mst-safe-mode')), 'safe mode class set');
    check(await page.locator('#mst-settings .mst-safe').count() === 1, 'safe mode notice shown');

    // Clean up for the next case.
    await setModule(page, { enabled: false, options: { position: 'bottom-left', showWidth: true } });
    await flushSave(page);

    check(errors.length === 0, `no page errors${errors.length ? `: ${errors.join(' | ')}` : ''}`);
    await context.close();
}

(async () => {
    const browser = await chromium.launch();
    try {
        for (const c of CASES) await runCase(browser, c);
    } finally {
        await browser.close();
    }
    console.log(failures ? `\n${failures} check(s) failed` : '\nall checks passed');
    process.exit(failures ? 1 : 0);
})();
