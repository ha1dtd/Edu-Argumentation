#!/usr/bin/env node
/**
 * gate-theme.mjs — Dark / Light / Low-glare / Auto themes (21-12-26), in a real browser.
 *
 * Tier 1/2, browser: the REAL built bundle (app/frontend/dist) with the API stubbed in the browser:
 *     cd app/frontend && ./node_modules/.bin/vite build && node ../../gates/gate-theme.mjs
 * Env: GTH_DIST (another build), GTH_SHOTS (screenshots, default /var/tmp/pcstudy/edu-theme), GTH_SHOT=1 (take them),
 *      GATE_CHROME (a chromium binary).
 * Proves, per theme, on Home, Learn (prose, code, table, quote), Practice (answered question), AI-Quiz picker, Q&A, Live,
 * Progress (heatmap, weekly trend), Account and Settings:
 *   · <html data-theme> is set BEFORE <body> exists (no dark/light flash) and matches the saved choice;
 *   · the choice is remembered (localStorage, per device), survives a reload, and a blocked localStorage falls back to Dark;
 *   · Auto follows prefers-color-scheme (both ways); the header quick toggle and the Settings switcher both change it;
 *   · Dark is UNCHANGED (sampled computed colours equal the pre-theme values);
 *   · WCAG AA: every visible text run (shadow DOM included) is >= 4.5:1 (>= 3:1 for large text) on its real background in
 *     Light and Low-glare; Low-glare has no pure-white panel and no pure-black text; Low-glare body line-height is larger.
 * Fails when: a theme leaves a page unthemed (dark-on-dark / light-on-light), the flash returns, Dark's colours move, or a
 * contrast number drops under AA. Dark's own contrast is REPORTED, not gated (it is the pre-existing look).
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const DIST = process.env.GTH_DIST || resolve(fileURLToPath(new URL('.', import.meta.url)), '../app/frontend/dist');
const SHOTS = process.env.GTH_SHOTS || '/var/tmp/pcstudy/edu-theme';
const SHOOT = process.env.GTH_SHOT === '1';
if (!existsSync(join(DIST, 'index.html'))) { console.log(`FAIL  X0  no build at ${DIST} — run vite build first`); process.exit(2); }
mkdirSync(SHOTS, { recursive: true });
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const server = createServer((req, res) => {
  const path = new URL(req.url, 'http://x').pathname;
  let file = join(DIST, path === '/' ? 'index.html' : path);
  if (!file.startsWith(DIST) || !existsSync(file) || !extname(file)) file = join(DIST, 'index.html');
  res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream' }); res.end(readFileSync(file));
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const BASE = `http://127.0.0.1:${server.address().port}`;
const results = [];
const check = (id, pass, detail) => { results.push(pass); console.log(`${pass ? 'PASS' : 'FAIL'}  ${id}  ${detail ?? ''}`); };
const json = (route, body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

// ---- fixtures (shapes copied from gate-insights.mjs) ------------------------------------------------------------------
const LESSON = [
  '## Gradient descent', '', 'Training adjusts the weights with **gradient descent**. See [the docs](https://example.org) and `learning_rate`.', '',
  '> A small step size is safe but slow; a big one can overshoot.', '', '```python', '# update the weights', 'def step(w, g, lr=0.1):', '    return w - lr * g  # one move', '```', '',
  '| Setting | Effect |', '|---|---|', '| low rate | slow, steady |', '| high rate | fast, risky |', '', '- first point', '- second point', '',
  'Inline maths: $a^2 + b^2 = c^2$.',
].join('\n');
const SECTIONS = ['Chapter 1: Storage', 'Chapter 2: Databases'];
const bank = [];
SECTIONS.forEach((_, i) => { for (let q = 1; q <= 3; q += 1) bank.push({ question: `Gate Q c${i + 1} q${q}: which one is right for a long running job?`, options: ['Alpha option', 'Beta option', 'Gamma option', 'Delta option'], correct: 1,
  explanations: ['Alpha is wrong because it stops early.', 'Beta is right because it keeps state.', 'Gamma is wrong for cost.', 'Delta is wrong for speed.'], source: { chapter: i + 1, block: `ch0${i + 1}-b01`, question: `ch0${i + 1}-b01-q${q}` } }); });
const book = { moduleId: 't-gate-aws', tutorialData: { title: 'Gate Cloud Book', sections: SECTIONS.map((t, i) => ({ title: t, themeColor: ['indigo-500', 'teal-500'][i], items: [{ term: `Lesson ${i + 1}`, blocks: [{ type: 'text', content: LESSON }] }] })) }, quizData: bank };
const T = (n) => `2026-11-${String(n).padStart(2, '0')}T08:00:00+00:00`;
const topic = (id, name, answered, right, extra = {}) => ({ id, name, groups: ['chapters'], chapters: [1], answered, right, accuracy: answered ? Math.round((100 * right) / answered) : null, enough: answered >= 5, currentlyWrong: 0, cards: 0, lapses: 0, leeches: 0, due: 0, lastAt: T(22), trend: { recent: null, earlier: null, delta: null, label: 'not enough yet' }, ...extra });
const DB = topic('databases', 'Databases', 40, 25, { currentlyWrong: 6, cards: 18, lapses: 9, leeches: 1, trend: { recent: 55, earlier: 66, delta: -11, label: 'slipping' } });
const ST = topic('storage', 'Storage', 30, 21, { currentlyWrong: 2, cards: 12, lapses: 3, trend: { recent: 90, earlier: 62, delta: 28, label: 'improving' } });
const days = []; for (let i = 0; i < 106; i += 1) { const d = new Date(Date.UTC(2026, 7, 10 + i)); days.push({ d: d.toISOString().slice(0, 10), n: i % 5 === 0 ? 0 : (i * 7) % 23, ms: 1000 * i }); }
const weeks = Array.from({ length: 12 }, (_, i) => ({ start: new Date(Date.UTC(2026, 8, 7 + 7 * i)).toISOString().slice(0, 10), answered: 10 + i * 3, accuracy: 60 + i * 2, reviews: 5 + i, recall: 70 + i, ms: 60000 * i, grades: { again: i, hard: 1, good: 2 * i, easy: 1 } }));
const SRS = { total: 40, dueNow: 12, dueToday: 15, leeches: 1, stages: { new: 5, learning: 10, young: 15, mature: 10 }, next7: Array.from({ length: 7 }, (_, i) => ({ day: `2026-11-${24 + i}`, count: i * 3 })) };
const INSIGHTS = { module: 't-gate-aws', areaKind: 'chapter', now: T(23), topics: [ST, DB], weak: [DB, ST], improving: [ST], slipping: [DB], notStarted: ['Networking basics'], unassigned: 4, minAnswers: 5, heatmap: { from: '2026-08-10', days, max: 22 }, weeks,
  time: { totalMs: 3900000, trackedAnswers: 120, untrackedAnswers: 80, since: T(23), avgQuestionMs: 32500, byTopic: [{ id: 'databases', name: 'Databases', ms: 2400000, tracked: 70, answered: 100, avgMs: 34286 }], sessionsTotal: 1, avgSessionMs: 433000, sessions: [{ runId: 'run-a', kind: 'review', at: T(23), answered: 20, right: 17, ms: 600000, wallMs: 700000 }] },
  srs: SRS, grades: { again: 5, hard: 10, good: 30, easy: 5, total: 50, since: T(23) }, retention30: 88, reviews30: 200, calibration: { sure: { n: 10, right: 9 }, unsure: { n: 5, right: 3 }, guess: { n: 4, right: 1 } }, currentlyWrong: 8, answeredTotal: 200 };
const OVERVIEW = { now: T(23), today: { date: '2026-11-23', answered: 7, accuracy: 86, ms: 240000 }, week: { start: '2026-11-23', answered: 41, accuracy: 78, activeDays: 1, ms: 1500000, prevAnswered: 30, prevAccuracy: 70 }, streak: { current: 5, longest: 9, activeDays30: 14, lastActive: '2026-11-23' }, lastBook: 't-gate-aws',
  books: [{ module: 't-gate-aws', lastAt: T(23), lessons: 2, currentlyWrong: 8, aiAnswered: 3, answered7: 41, accuracy7: 78, ms7: 1500000, srs: SRS }], totals: { dueNow: 24, currentlyWrong: 8, cards: 80 } };
const area = (id, name, ch, answered, right) => ({ id, name, chapters: [ch], answered, right, pct: answered >= 5 ? Math.round((100 * right) / answered) : null, enough: answered >= 5, lastAt: T(22), group: 'chapters' });
const MASTERY = { module: 't-gate-aws', areaKind: 'chapter', exam: null, window: 200, minAnswers: 5, target: 80, unassigned: 4, areas: [area('ch01', SECTIONS[0], 1, 12, 10), area('ch02', SECTIONS[1], 2, 9, 5)], nextUp: { id: 'ch02', name: SECTIONS[1], reason: 'weakest', answered: 9, right: 5, pct: 56 } };

const browser = await chromium.launch({ executablePath: process.env.GATE_CHROME || chromium.executablePath() });

/** A page with the API stubbed, an optional saved choice, an optional OS scheme, an optional blocked localStorage. */
async function open(pref, { colorScheme = 'dark', width = 1366, height = 900, blockStorage = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, colorScheme });
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
  await page.addInitScript(({ pref, blockStorage }) => {
    if (blockStorage) { Storage.prototype.getItem = () => { throw new Error('blocked'); }; Storage.prototype.setItem = () => { throw new Error('blocked'); }; }
    else if (pref && !sessionStorage.getItem('__seeded')) { localStorage.setItem('edu-theme', pref); sessionStorage.setItem('__seeded', '1'); }
    // The flash check: what was <html data-theme> at the first moment <body> existed?
    window.__themeAtBody = null;
    new MutationObserver((_, obs) => { if (document.body) { window.__themeAtBody = document.documentElement.getAttribute('data-theme'); obs.disconnect(); } }).observe(document, { childList: true, subtree: true });
  }, { pref, blockStorage });
  await page.route('**/api/**', (route) => {
    const u = new URL(route.request().url()); const m = route.request().method();
    if (u.pathname === '/api/auth/me') return json(route, { account: { id: 2, username: 'gate', displayName: 'Gate Reader', isOwner: false } });
    if (u.pathname === '/api/modules') return json(route, { books: [{ file: 't-gate-aws', moduleId: 't-gate-aws', title: 'Gate Cloud Book', chapters: 2, lessons: 2, questions: 6, default: true }] });
    if (u.pathname === '/api/account/overview') return json(route, OVERVIEW);
    if (u.pathname === '/api/account/stats') return json(route, { completed: [], wrongAnswers: [], wrongTotal: 0, attempts: [] });
    if (u.pathname === '/api/account/insights') return json(route, INSIGHTS);
    if (u.pathname === '/api/mastery') return json(route, MASTERY);
    if (u.pathname === '/api/history') return json(route, { module: 't-gate-aws', filter: 'all', items: [], nextCursor: null, counts: { all: 0, wrong: 0, flagged: 0 }, runs: {} });
    if (u.pathname === '/api/answers' && m === 'POST') return json(route, { outcome: 'logged' }, 201);
    if (u.pathname === '/api/review/due') return json(route, { due: [], dueCount: 0, total: 0 });
    if (u.pathname === '/api/review/stats') return json(route, { dueNow: 0, dueToday: 0, next7: [], total: 0, leeches: 0, retention: null });
    if (u.pathname === '/api/study/prefs') return json(route, { module: 't-gate-aws', newPerDay: 20, sessionSize: 20 });
    if (u.pathname === '/api/flags') return json(route, { flags: [], count: 0 });
    if (u.pathname === '/api/progress') return json(route, { module: 't-gate-aws', completed: {} });
    if (u.pathname === '/api/general') return json(route, { ai_question_count: 5, fresh_quiz_size: 10 });
    if (u.pathname === '/api/provider') return json(route, { ready: true, model: 'stub-model', token_required: false });
    if (u.pathname === '/api/settings') return json(route, { api_url: 'https://api.example/v1/chat/completions', model: 'stub', json_mode: true, ready: true, api_key_set: true, access_token_set: false, admin_required: false, general: { ai_question_count: 5, fresh_quiz_size: 10, require_access_token: false } });
    return json(route, {});
  });
  await page.route('**/book/t-gate-aws/module.json', (route) => json(route, book));
  await page.goto(BASE, { waitUntil: 'networkidle' }); await page.waitForTimeout(700);
  // open the book once (it becomes "current"), then come back Home so every theme starts on the same screen
  await page.getByText('Gate Cloud Book', { exact: true }).first().click(); await page.waitForTimeout(900);
  await page.locator('#nav-tutorial').click(); await page.waitForTimeout(600);
  return { page, ctx, errors };
}
const nav = async (page, id) => {
  // the Practice / AI-Quiz pickers hide the menu bar while open (Esc closes them)
  if (await page.locator('#quiz-setup-screen').isVisible().catch(() => false)) { await page.keyboard.press('Escape'); await page.waitForTimeout(400); }
  await page.locator(id).click(); await page.waitForTimeout(900);
};
const theme = (page) => page.evaluate(() => document.documentElement.getAttribute('data-theme'));

// ---- the contrast audit (runs in the page; walks shadow roots; composites translucent backgrounds) --------------------------
const AUDIT = () => {
  const parse = (c) => { const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(/[\s,/]+/).filter(Boolean).map(Number); return { r: p[0], g: p[1], b: p[2], a: p[3] === undefined ? 1 : p[3] }; };
  const lum = ({ r, g, b }) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const over = (top, under) => ({ r: top.r * top.a + under.r * (1 - top.a), g: top.g * top.a + under.g * (1 - top.a), b: top.b * top.a + under.b * (1 - top.a), a: 1 });
  const parentOf = (n) => n.parentElement || (n.getRootNode() instanceof ShadowRoot ? n.getRootNode().host : null);
  const bgOf = (el) => { // returns {rgb, unknown}
    const stack = []; let n = el; let unknown = false;
    while (n) { const cs = getComputedStyle(n); if (cs.backgroundImage !== 'none') unknown = true; const c = parse(cs.backgroundColor); if (c && c.a > 0) { stack.push(c); if (c.a >= 1) break; } n = parentOf(n); }
    let acc = { r: parseFloat(getComputedStyle(document.documentElement).backgroundColor === 'rgba(0, 0, 0, 0)' ? 255 : 255), g: 255, b: 255, a: 1 };
    const bodyBg = parse(getComputedStyle(document.body).backgroundColor); if (bodyBg && bodyBg.a > 0) acc = { ...bodyBg, a: 1 };
    for (let i = stack.length - 1; i >= 0; i -= 1) acc = over(stack[i], acc);
    return { rgb: acc, unknown };
  };
  const bad = []; let min = 99; let count = 0; const seen = new Set();
  const visit = (root) => {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let t; while ((t = walker.nextNode())) {
      if (!t.nodeValue.trim()) continue;
      const el = t.parentElement; if (!el || seen.has(el)) continue; seen.add(el);
      if (['SCRIPT', 'STYLE', 'NOSCRIPT'].includes(el.tagName)) continue;
      const rects = el.getClientRects(); if (!rects.length) continue;
      const cs = getComputedStyle(el); if (cs.visibility === 'hidden' || cs.display === 'none' || Number(cs.opacity) === 0) continue;
      let hidden = false; for (let n = el; n; n = parentOf(n)) { const s = getComputedStyle(n); if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) === 0) { hidden = true; break; } } if (hidden) continue;
      if (el.closest && el.closest('[disabled],[aria-disabled="true"]')) continue;
      const fg0 = parse(cs.color); if (!fg0) continue;
      const { rgb, unknown } = bgOf(el); if (unknown) continue;
      let op = 1; for (let n = el; n; n = parentOf(n)) op *= Number(getComputedStyle(n).opacity); const fg = over({ ...fg0, a: fg0.a * op }, rgb);
      const l1 = lum(fg); const l2 = lum(rgb); const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
      const px = parseFloat(cs.fontSize); const large = px >= 24 || (px >= 18.66 && Number(cs.fontWeight) >= 700);
      const need = large ? 3 : 4.5; count += 1; min = Math.min(min, ratio);
      if (ratio < need) bad.push({ sel: (el.id ? '#' + el.id : el.tagName.toLowerCase()) + (typeof el.className === 'string' && el.className ? '.' + el.className.split(/\s+/).slice(0, 3).join('.') : ''), text: t.nodeValue.trim().slice(0, 28), ratio: Math.round(ratio * 100) / 100, need, fg: cs.color, bg: `rgb(${Math.round(rgb.r)},${Math.round(rgb.g)},${Math.round(rgb.b)})` });
    }
    root.querySelectorAll('*').forEach((e) => { if (e.shadowRoot) visit(e.shadowRoot); });
  };
  visit(document.body);
  return { count, min: Math.round(min * 100) / 100, bad };
};

const THEMES = ['dark', 'light', 'lowglare'];
const PAGES = [
  ['home', async () => {}],
  ['learn', async (page) => { await nav(page, '#nav-learn'); await page.waitForTimeout(500); }],
  ['practice', async (page) => { await nav(page, '#nav-tutorial'); await nav(page, '#nav-quiz'); await page.locator('#setup-all-btn').click(); await page.locator('#setup-start-btn').click(); await page.waitForTimeout(900);
      await page.locator('#options-container .option-card').nth(0).click(); await page.waitForTimeout(900); }],
  ['aiquiz', async (page) => { await nav(page, '#nav-tutorial'); await nav(page, '#nav-generated-quiz'); }],
  ['qna', async (page) => { await nav(page, '#nav-tutorial'); await nav(page, '#nav-qna'); }],
  ['live', async (page) => { await nav(page, '#nav-live'); }],
  ['progress', async (page) => { await nav(page, '#nav-progress'); await page.locator('#progress-tab-learning').click().catch(() => {}); await page.waitForTimeout(600); }],
  ['account', async (page) => { await nav(page, '#nav-account'); }],
  ['settings', async (page) => { await nav(page, '#nav-settings'); }],
];
const SHOT_PAGES = new Set(['home', 'learn', 'practice', 'progress', 'settings']);
const summary = {};

for (const th of THEMES) {
  const { page, errors } = await open(th);
  const atBody = await page.evaluate(() => window.__themeAtBody);
  check(`F1 ${th}: data-theme is "${th}" before <body> exists (no flash), and after load`, atBody === th && (await theme(page)) === th, `atBody=${atBody} now=${await theme(page)}`);
  summary[th] = { pages: {} };
  for (const [name, go] of PAGES) {
    await go(page);
    await page.waitForTimeout(300);
    const r = await page.evaluate(AUDIT);
    summary[th].pages[name] = { n: r.count, min: r.min, bad: r.bad };
    if (SHOOT && SHOT_PAGES.has(name)) await page.screenshot({ path: `${SHOTS}/${th}-${name}.png` });
  }
  const worst = Math.min(...Object.values(summary[th].pages).map((p) => p.min));
  const bads = Object.entries(summary[th].pages).flatMap(([n, p]) => p.bad.map((b) => ({ page: n, ...b })));
  summary[th].min = worst; summary[th].bad = bads;
  if (th === 'dark') check(`C0 dark: contrast REPORTED only (pre-existing look): min ${worst}:1, ${bads.length} runs under AA`, true, JSON.stringify(bads.slice(0, 6)));
  else check(`C1 ${th}: every visible text run is >= AA (4.5:1 body, 3:1 large) on all 9 screens — min ${worst}:1 over ${Object.values(summary[th].pages).reduce((s, p) => s + p.n, 0)} runs`, bads.length === 0, JSON.stringify(bads.slice(0, 8)));
  check(`E1 ${th}: no page errors`, errors.length === 0, errors.join('|'));
  await page.context().close();
}

// ---- Dark is unchanged: computed colours equal the pre-theme values ----------------------------------------------------------
{
  const { page } = await open('dark');
  const got = await page.evaluate(() => {
    const probe = (cls) => { const e = document.createElement('div'); e.className = cls; e.textContent = 'x'; document.body.appendChild(e); const c = getComputedStyle(e); const r = { color: c.color, bg: c.backgroundColor, border: c.borderTopColor }; e.remove(); return r; };
    return { body: { bg: getComputedStyle(document.body).backgroundColor, color: getComputedStyle(document.body).color }, header: getComputedStyle(document.querySelector('header')).backgroundColor,
      white: probe('text-white').color, g400: probe('text-gray-400').color, g800: probe('bg-gray-800').bg, g700b: probe('border border-gray-700').border, brand: probe('bg-brand-600').bg, b400: probe('text-brand-400').color,
      green: probe('text-green-400').color, amber: probe('text-amber-300').color, a30: probe('bg-gray-900/60').bg, kbrand: probe('text-brand-600').color, red7: probe('bg-red-700').bg };
  });
  const want = { body: { bg: 'rgb(17, 24, 39)', color: 'rgb(203, 213, 225)' }, header: 'rgba(17, 24, 39, 0.75)', white: 'rgb(255, 255, 255)', g400: 'rgb(156, 163, 175)', g800: 'rgb(31, 41, 55)', g700b: 'rgb(55, 65, 81)', brand: 'rgb(239, 91, 91)', b400: 'rgb(248, 113, 113)',
    green: 'rgb(74, 222, 128)', amber: 'rgb(252, 211, 77)', a30: 'rgba(17, 24, 39, 0.6)', kbrand: 'rgb(239, 91, 91)', red7: 'rgb(185, 28, 28)' };
  check('D1 Dark is unchanged: 13 sampled computed colours equal the pre-theme values', JSON.stringify(got) === JSON.stringify(want), JSON.stringify(got) === JSON.stringify(want) ? '' : JSON.stringify(got));
}

// ---- Low-glare specifics -----------------------------------------------------------------------------------------------------
{
  const { page } = await open('lowglare');
  await nav(page, '#nav-learn');
  const facts = await page.evaluate(() => {
    const cs = (e) => getComputedStyle(e);
    const lh = (e) => parseFloat(cs(e).lineHeight) / parseFloat(cs(e).fontSize);
    const all = [...document.querySelectorAll('body *')].filter((e) => e.getClientRects().length);
    const pure = (c) => /^rgba?\((255, 255, 255|0, 0, 0)(,|\))/.test(c);
    const whiteBg = all.filter((e) => /^rgb\(255, 255, 255\)$/.test(cs(e).backgroundColor)).length;
    const blackText = all.filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.nodeValue.trim()) && /^rgb\(0, 0, 0\)$/.test(cs(e).color)).length;
    return { whiteBg, blackText, bodyBg: cs(document.body).backgroundColor, bodyColor: cs(document.body).color, readerLh: lh(document.querySelector('#tutorial-content')), bodyLh: lh(document.body), pure: pure(cs(document.body).backgroundColor) };
  });
  const { page: dpage } = await open('dark'); await nav(dpage, '#nav-learn');
  const dLh = await dpage.evaluate(() => parseFloat(getComputedStyle(document.querySelector('#tutorial-content')).lineHeight) / parseFloat(getComputedStyle(document.querySelector('#tutorial-content')).fontSize));
  check('G1 Low-glare: page is off-white paper (not #fff), no pure-white panel, no pure-black text', !facts.pure && facts.whiteBg === 0 && facts.blackText === 0, JSON.stringify(facts));
  check('G2 Low-glare: reading line-height is larger than Dark\'s', facts.readerLh > dLh + 0.05, `low-glare ${facts.readerLh.toFixed(2)} vs dark ${dLh.toFixed(2)}`);
}

// ---- remembered, quick toggle, Settings switcher, Auto, blocked storage -----------------------------------------------------
{
  const { page, ctx } = await open(null);
  check('R1 no saved choice: Dark (the default), nothing stored', (await theme(page)) === 'dark' && (await page.evaluate(() => localStorage.getItem('edu-theme'))) === null);
  const seen = [];
  for (let i = 0; i < 4; i += 1) { await page.locator('#theme-toggle').click(); await page.waitForTimeout(150); seen.push(await theme(page) + ':' + (await page.evaluate(() => localStorage.getItem('edu-theme')))); }
  check('R2 header quick toggle cycles Dark → Light → Low glare → Auto → Dark and saves each step', seen.join(' ') === 'light:light lowglare:lowglare dark:auto dark:dark', seen.join(' '));
  await page.locator('#theme-toggle').click(); await page.locator('#theme-toggle').click(); // -> lowglare
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(500);
  check('R3 the choice survives a reload (Low glare)', (await theme(page)) === 'lowglare' && (await page.evaluate(() => window.__themeAtBody)) === 'lowglare');
  await nav(page, '#nav-settings');
  const checked = await page.$$eval('#theme-seg button', (bs) => bs.map((b) => b.dataset.themeOption + ':' + b.getAttribute('aria-pressed')).join(' '));
  check('S1 Settings shows the four choices and marks the current one', checked === 'dark:false light:false lowglare:true auto:false', checked);
  await page.locator('[data-theme-option="light"]').click(); await page.waitForTimeout(200);
  check('S2 Settings switcher sets Light at once and saves it', (await theme(page)) === 'light' && (await page.evaluate(() => localStorage.getItem('edu-theme'))) === 'light');
  const tick = await page.locator('#theme-toggle').getAttribute('data-theme-pref');
  check('S3 the header toggle follows the Settings choice', tick === 'light', tick);
  await ctx.close();
}
for (const [scheme, want] of [['light', 'light'], ['dark', 'dark']]) {
  const { page, ctx } = await open('auto', { colorScheme: scheme });
  check(`A1 Auto + OS ${scheme}: theme is ${want}, set before <body>`, (await theme(page)) === want && (await page.evaluate(() => window.__themeAtBody)) === want);
  if (scheme === 'light') { await page.emulateMedia({ colorScheme: 'dark' }); await page.waitForTimeout(200); check('A2 Auto follows the OS live (light → dark)', (await theme(page)) === 'dark'); }
  await ctx.close();
}
{
  const { page, errors, ctx } = await open(null, { blockStorage: true });
  check('B1 localStorage blocked: Dark, no errors, toggle still works for the session', (await theme(page)) === 'dark' && errors.length === 0 && await (async () => { await page.locator('#theme-toggle').click(); return (await theme(page)) === 'light'; })(), errors.join('|'));
  await ctx.close();
}
{ // the head script sits before the stylesheet and the module script
  const html = readFileSync(join(DIST, 'index.html'), 'utf8');
  const iScript = html.indexOf("localStorage.getItem('edu-theme')"); const iCss = html.search(/<link[^>]+rel="stylesheet"[^>]*assets/); const iMod = html.indexOf('type="module"');
  check('F2 built index.html: the inline theme script comes before the app stylesheet and bundle', iScript > 0 && (iCss < 0 || iScript < iCss) && iScript < iMod, `script@${iScript} css@${iCss} module@${iMod}`);
}

console.log('\nCONTRAST SUMMARY (min ratio per page)');
for (const th of THEMES) console.log(`  ${th.padEnd(9)} ` + Object.entries(summary[th].pages).map(([n, p]) => `${n} ${p.min}`).join(' · '));
await browser.close(); server.close();
const failed = results.filter((r) => !r).length;
console.log(`\n${results.length - failed}/${results.length} passed${SHOOT ? ` · screenshots in ${SHOTS}` : ''}`);
process.exit(failed ? 1 : 0);
