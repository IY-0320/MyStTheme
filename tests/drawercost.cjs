// Opening the extensions drawer: frame times and CSS selector cost (MST share). Not pass/fail.
// Usage: node tests/drawercost.cjs   (MST=0 for all MST modules off)
const { chromium } = require('playwright');
const { S22U, phoneCpu } = require('/home/user/MyStTheme/tests/device.cjs');
const BASE = '/scripts/extensions/third-party/MyStTheme';
const USER_ON = ['dream-theme', 'light-ui', 'chat-files-lite', 'request-diet', 'mobile-input', 'preset-collapse', 'css-editor', 'wi-phone', 'long-chat'];
const MST = process.env.MST !== '0';
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext(S22U); const page = await ctx.newPage();
  await page.goto('http://127.0.0.1:8000/');
  const ready = () => page.waitForFunction(() => { try { return !!SillyTavern.getContext().extensionSettings.MyStTheme && !document.getElementById('preloader'); } catch { return false; } }, null, { timeout: 120000 });
  await ready();
  await page.evaluate(async ({ BASE, USER_ON, MST }) => { const c = SillyTavern.getContext(); const mods = c.extensionSettings.MyStTheme.modules; const { MODULES } = await import(`${BASE}/core/registry.js`);
    for (const m of MODULES) mods[m.id].enabled = MST && (m.enabled || USER_ON.includes(m.id)) && m.category !== 'test'; c.saveSettingsDebounced(); }, { BASE, USER_ON, MST });
  await page.waitForTimeout(2500); await page.reload(); await ready(); await page.waitForTimeout(6000);
  await phoneCpu(page, 4);
  if (process.env.CSS) await page.addStyleTag({ content: process.env.CSS });
  const cdp = await ctx.newCDPSession(page);
  for (const round of [1, 2]) {
    const events = []; cdp.on('Tracing.dataCollected', (e) => events.push(...e.value));
    const done = new Promise((r) => cdp.once('Tracing.tracingComplete', r));
    await cdp.send('Tracing.start', { categories: 'devtools.timeline,disabled-by-default-devtools.timeline,disabled-by-default-blink.debug', transferMode: 'ReportEvents' });
    await page.evaluate(async () => { document.querySelector('#extensions-settings-button .drawer-toggle').click(); await new Promise((r) => setTimeout(r, 1500)); });
    await cdp.send('Tracing.end'); await done; cdp.removeAllListeners('Tracing.dataCollected');
    const sum = new Map(); const names = new Map();
    for (const e of events) if (e.ph === 'M' && e.name === 'thread_name') names.set(e.pid + ':' + e.tid, e.args.name);
    for (const e of events) { if (e.ph !== 'X' || !e.dur) continue; const th = names.get(e.pid + ':' + e.tid) || '?'; const k = th.replace(/\d+/g, '') + ' | ' + e.name; sum.set(k, (sum.get(k) || 0) + e.dur / 1000); }
    const big = events.filter((e) => e.ph === 'X' && /^(Layout|UpdateLayoutTree)$/.test(e.name) && e.dur > 8000).map((e) => `${e.name} ${Math.round(e.dur / 1000)}ms ${JSON.stringify(e.args?.elementCount ?? e.args?.beginData ?? '')} ${JSON.stringify(e.args?.endData?.layoutRoots?.length ?? '')}`); console.log(big.join('\n'));
    const st = new Map();
    for (const e of events) { const ss = e.args?.selector_stats?.selector_timings; if (!ss) continue; for (const x of ss) { const o = st.get(x.selector) || { t: 0, m: 0, a: 0 }; o.t += x['elapsed (us)']; o.m += x.match_count; o.a += x.match_attempts; st.set(x.selector, o); } }
    let tot = 0; for (const v of st.values()) tot += v.t;
    let mst = 0, mstN = 0, univ = 0; for (const [k, v] of st) { if (/mst-|mst-dream/.test(k)) { mst += v.t; mstN++; if (v.a >= 1000) univ += v.t; } }
    console.log('selector total ms', Math.round(tot / 1000), 'selectors', st.size, 'MST ms', Math.round(mst / 1000), 'MST selectors', mstN, 'MST tried on every element ms', Math.round(univ / 1000));
    require('fs').writeFileSync(require('path').join(require('os').tmpdir(), 'selstat-' + round + '.json'), JSON.stringify([...st].sort((a, b) => b[1].t - a[1].t)));
    [...st].sort((a, b) => b[1].t - a[1].t).slice(0, 25).forEach(([k, v]) => console.log('   ', (v.t / 1000).toFixed(1).padStart(6), String(v.a).padStart(7), String(v.m).padStart(6), k.slice(0, 150)));
    console.log('round', round); [...sum].filter(([k]) => /CrRendererMain \| (ProxyMain::BeginMainFrame|UpdateLayoutTree|Layout|Paint|RunTask)$/.test(k)).sort((a, b) => b[1] - a[1]).forEach(([k, v]) => console.log('   ', v.toFixed(0).padStart(6), k));
    await page.evaluate(() => document.querySelector('#extensions-settings-button .drawer-toggle').click()); await page.waitForTimeout(1500);
  }
  console.log('extension blocks', await page.evaluate(() => document.querySelectorAll('#extensions_settings > *, #extensions_settings2 > *').length), 'elements in drawer', await page.evaluate(() => document.querySelectorAll('#rm_extensions_block *').length));
  await b.close();
})();
