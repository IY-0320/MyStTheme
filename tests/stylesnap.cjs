// Computed style of every element in 12 screens, hashed, to prove a CSS rewrite changes nothing.
// Usage: node tests/stylesnap.cjs out.json  (ONLY_LOBBY=1 for a quick run). Compare two files key by key.
// The weirdcore caption (.mst-wc-cap) is random and always differs.
// Snapshot computed styles of every element in several screens; write JSON to argv[2].
const { chromium } = require('playwright');
const { S22U } = require('/home/user/MyStTheme/tests/device.cjs');
const BASE = '/scripts/extensions/third-party/MyStTheme';
const USER_ON = ['dream-theme', 'light-ui', 'chat-files-lite', 'request-diet', 'mobile-input', 'preset-collapse', 'css-editor', 'wi-phone', 'long-chat'];
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext(S22U); const page = await ctx.newPage();
  await page.goto('http://127.0.0.1:8000/');
  const ready = () => page.waitForFunction(() => { try { return !!SillyTavern.getContext().extensionSettings.MyStTheme && !document.getElementById('preloader'); } catch { return false; } }, null, { timeout: 120000 });
  await ready();
  await page.evaluate(async ({ BASE, USER_ON, ALL }) => { const c = SillyTavern.getContext(); const mods = c.extensionSettings.MyStTheme.modules; const { MODULES } = await import(`${BASE}/core/registry.js`);
    for (const m of MODULES) mods[m.id].enabled = m.category !== 'test' && (ALL || m.enabled || USER_ON.includes(m.id)); c.saveSettingsDebounced(); }, { BASE, USER_ON, ALL: process.env.ALL === '1' });
  await page.waitForTimeout(2500); await page.reload(); await ready(); await page.waitForTimeout(6000);
  await page.addStyleTag({ content: '*, *::before, *::after { animation-play-state: paused !important; animation-delay: 0s !important; animation-duration: 0s !important; transition: none !important; caret-color: auto; }' });
  const snap = (label) => page.evaluate((label) => {
    const out = {}; let i = 0;
    const PSEUDO = ['::before', '::after', '::selection', '::placeholder', '::-webkit-scrollbar'];
    for (const el of document.querySelectorAll('body *')) {
      if (el.closest('#mst-wc-over, script, style')) continue;
      const key = label + '|' + (i++) + '|' + el.tagName + '#' + el.id + '.' + (typeof el.className === 'string' ? el.className.split(' ').filter((x) => !/^mst-wc-b-|hover|focus/.test(x)).join('.') : '');
      const cs = getComputedStyle(el); let s = '';
      const props = []; for (let k = 0; k < cs.length; k++) { const p = cs[k]; if (p.startsWith('--') || /^(animation|transition)/.test(p)) continue; props.push(p); } props.sort(); for (const p of props) s += p + ':' + cs.getPropertyValue(p) + ';';
      for (const ps of PSEUDO) { const c = getComputedStyle(el, ps); s += ps + '{' + c.content + c.backgroundColor + c.backgroundImage + c.color + c.border + c.inset + c.filter + c.boxShadow + c.transform + c.display + c.opacity + c.width + '}'; }
      let h1 = 0xdeadbeef, h2 = 0x41c6ce57; for (let k = 0; k < s.length; k++) { const ch = s.charCodeAt(k); h1 = Math.imul(h1 ^ ch, 2654435761); h2 = Math.imul(h2 ^ ch, 1597334677); } out[key] = (h2 >>> 0).toString(36) + (h1 >>> 0).toString(36) + (window.__dump && window.__dump.test(key) ? ' ' + s : '');
    }
    return out;
  }, label);
  if (process.env.DUMP) await page.evaluate((d) => { window.__dump = new RegExp(d); }, process.env.DUMP);
  const all = {};
  const take = async (label) => Object.assign(all, await snap(label));
  await take('lobby');
  if (process.env.ONLY_LOBBY) { require('fs').writeFileSync(process.argv[2], JSON.stringify(all)); await b.close(); return; }
  await page.evaluate(async () => { const c = SillyTavern.getContext(); await c.selectCharacterById(c.characters.findIndex((x) => x.avatar === 'default_Seraphina.png')); });
  await page.waitForTimeout(3000); await take('chat');
  for (const d of ['#user-settings-button', '#ai-config-button', '#WI-SP-button', '#rightNavHolder', '#extensions-settings-button', '#backgrounds-button', '#advanced-formatting-button', '#sys-settings-button', '#persona-management-button']) {
    const ok = await page.evaluate((d) => { const t = document.querySelector(d + ' .drawer-toggle') || document.querySelector(d + ' > .drawer-toggle') || document.querySelector(d); if (!t) return false; t.click(); return true; }, d);
    if (!ok) { console.log('no', d); continue; }
    await page.waitForTimeout(1800);
    if (d === '#extensions-settings-button') await page.evaluate(() => { const h = document.querySelector('#mst-settings .inline-drawer-toggle, #mst-settings-root .inline-drawer-toggle, [id^="mst-settings"] .inline-drawer-toggle'); h?.click(); });
    await page.waitForTimeout(800);
    await take('drawer' + d);
    await page.evaluate((d) => { const t = document.querySelector(d + ' .drawer-toggle') || document.querySelector(d); t?.click(); }, d);
    await page.waitForTimeout(1200);
  }
  require('fs').writeFileSync(process.argv[2], JSON.stringify(all));
  console.log('elements', Object.keys(all).length);
  await b.close();
})();
