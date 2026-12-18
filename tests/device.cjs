// The user's own phone, for every phone test: Galaxy S22 Ultra (screen resolution FHD+ 1080 x 2316),
// SillyTavern opened in an Android WebView app ("ST launcher"). The app window is the screen minus the
// status bar and the gesture bar.
const S22U = Object.freeze({
    viewport: { width: 384, height: 790 },
    screen: { width: 384, height: 823 },
    deviceScaleFactor: 2.8125,
    isMobile: true,
    hasTouch: true,
    userAgent: 'Mozilla/5.0 (Linux; Android 15; SM-S908N Build/AP3A.240905.015.A2; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.6778.200 Mobile Safari/537.36',
});

/**
 * Slow the page's CPU down to about a 2022 phone (4x), for timing and heat checks.
 * @param {import('playwright').Page} page
 */
async function phoneCpu(page, rate = 4) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate });
    return cdp;
}

module.exports = { S22U, phoneCpu };
