// Audit visivo (Fase 1 del prompt dashboard): screenshot a più misure, sovrapposizioni, fps del cervello.
// Uso: VITE_DEMO=1 npx vite --port 5180  poi  node e2e/audit.mjs
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PW || 'playwright');
const URL = process.env.E2E_URL || 'http://localhost:5180';
const OUT = new globalThis.URL('./out/audit/', import.meta.url);
const SEL = ['.stellar-status', '.atlas-controlli', '.hero-comandi', '.cc .hero .stato', '.machine-star', '.stellar-kpis .kpi', '.dock', '.rail', 'header'];

const tocchi = (sel) => {
  const el = sel.flatMap((s) => [...document.querySelectorAll(s)])
    .filter((e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden' && getComputedStyle(e).display !== 'none');
  const r = el.map((e) => [e, e.getBoundingClientRect()]), out = [];
  for (let i = 0; i < r.length; i++) for (let j = i + 1; j < r.length; j++) {
    const [a, ra] = r[i], [b, rb] = r[j];
    if (a.contains(b) || b.contains(a)) continue;
    const x = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left), y = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
    if (x > 2 && y > 2) out.push(`${a.className || a.tagName} × ${b.className || b.tagName} (${Math.round(x)}×${Math.round(y)})`);
  }
  return out;
};
const fps = () => new Promise((ok) => { let n = 0; const t0 = performance.now();
  const f = () => { n++; if (performance.now() - t0 < 2000) requestAnimationFrame(f); else ok(Math.round(n / 2)); }; requestAnimationFrame(f); });
// elementi che escono dallo schermo o testo sotto 12 px
const difetti = () => {
  const W = innerWidth, out = [];
  for (const e of document.querySelectorAll('body *')) {
    if (!e.getClientRects().length || getComputedStyle(e).visibility === 'hidden') continue;
    const r = e.getBoundingClientRect(), cs = getComputedStyle(e);
    if (r.width && (r.right > W + 1 || r.left < -1) && cs.position !== 'fixed' && !e.closest('[aria-hidden=true],canvas')) out.push(`fuori: ${e.className || e.tagName}`);
    if ([...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && parseFloat(cs.fontSize) < 12) out.push(`testo ${cs.fontSize}: ${e.className || e.tagName} «${e.textContent.trim().slice(0, 20)}»`);
  }
  return [...new Set(out)].slice(0, 25);
};

const b = await chromium.launch({ channel: process.env.PW ? 'chrome' : undefined });
for (const [w, h] of [[390, 844], [360, 640], [430, 932], [768, 1024], [1440, 900]]) {
  const p = await b.newPage({ viewport: { width: w, height: h } });
  const errori = []; p.on('pageerror', (e) => errori.push(e.message));
  await p.goto(URL); await p.screenshot({ path: new globalThis.URL(`login-${w}.png`, OUT).pathname.slice(1) });
  await p.fill('input', 'menotti'); await p.click('button[type=submit]');
  await p.waitForSelector('text=Prossime azioni', { timeout: 15000 }).catch(() => {});
  await p.waitForTimeout(2500);
  await p.screenshot({ path: new globalThis.URL(`centro-${w}.png`, OUT).pathname.slice(1) });
  const t = await p.evaluate(tocchi, SEL), d = await p.evaluate(difetti), f = await p.evaluate(fps);
  await p.focus('.dock input').catch(() => {}); await p.waitForTimeout(600);
  await p.screenshot({ path: new globalThis.URL(`chat-${w}.png`, OUT).pathname.slice(1) });
  console.log(JSON.stringify({ misura: `${w}x${h}`, fps: f, sovrapposizioni: t, difetti: d, errori }, null, 1));
  await p.close();
}
await b.close();
