#!/usr/bin/env node
/**
 * gate-tabs.mjs — the top-bar tab order and the Progress / Account split (02-12-26), in a real browser.
 *
 * Tier 1/2, browser: the REAL built bundle (app/frontend/dist) with the API stubbed in the browser:
 *     cd app/frontend && ./node_modules/.bin/vite build && node ../../gates/gate-tabs.mjs
 * Env: GT_DIST (another build), GT_SHOTS (screenshots, default /var/tmp/pcstudy/tabs-shots), GATE_CHROME (a chromium binary).
 * User order (Daniel, 02-12-26): "Home, Learn, Practice, AI-Quiz, Q&A, Live, Progress, Account and Setting".
 * Proves: the nine tabs, in exactly that order, by id and by label, at 390 (dropdown) / 768 / 1024 / 1280 / 1440; the row
 * never wraps, never overlaps the log-out icon and never scrolls the page sideways; the dropdown fits the phone; every tab
 * lands on its own screen (and its own address: /progress, /account, /settings, /qna, /live); /account and /progress open
 * directly; Account no longer carries the study numbers and Progress no longer carries the password form; Account's link
 * "Open Progress" goes to Progress; the legacy /account page link still lands on a sensible page.
 * Fails when: a tab moves, a tab is missing or doubled, the row wraps or collides at any width, a tab opens the wrong screen,
 * or the study numbers come back to Account.
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const DIST = process.env.GT_DIST || process.env.GI_DIST || resolve(fileURLToPath(new URL('.', import.meta.url)), '../app/frontend/dist');
const SHOTS = process.env.GT_SHOTS || '/var/tmp/pcstudy/tabs-shots';
if (!existsSync(join(DIST, 'index.html'))) { console.log(`FAIL  X0  no build at ${DIST} — run vite build first`); process.exit(2); }
mkdirSync(SHOTS, { recursive: true });
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const server = createServer((req, res) => {
  const path = new URL(req.url, 'http://x').pathname;
  let file = join(DIST, path === '/' ? 'index.html' : path);
  if (!file.startsWith(DIST) || !existsSync(file) || !extname(file)) file = join(DIST, 'index.html');        // SPA: /progress, /account ...
  res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream' }); res.end(readFileSync(file));
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const BASE = `http://127.0.0.1:${server.address().port}`;
const results = [];
const check = (id, pass, detail) => { results.push(pass); console.log(`${pass ? 'PASS' : 'FAIL'}  ${id}  ${detail ?? ''}`); };
const json = (route, body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
const browser = await chromium.launch({ executablePath: process.env.GATE_CHROME || chromium.executablePath() });

const ORDER_IDS = ['nav-tutorial', 'nav-learn', 'nav-quiz', 'nav-generated-quiz', 'nav-qna', 'nav-live', 'nav-progress', 'nav-account', 'nav-settings'];
const ORDER_LABELS = ['HOME', 'LEARN', 'PRACTICE', 'AI-QUIZ', 'Q&A', 'LIVE', 'PROGRESS', 'ACCOUNT', 'SETTINGS'];
const T = '2026-12-01T08:00:00+00:00';
const OVERVIEW = { now: T, today: { date: '2026-12-01', answered: 7, accuracy: 86, ms: 240000 }, week: { start: '2026-11-30', answered: 41, accuracy: 78, activeDays: 1, ms: 1500000, prevAnswered: 30, prevAccuracy: 70 },
  streak: { current: 5, longest: 9, activeDays30: 14, lastActive: '2026-12-01' }, lastBook: 'geron-homl3', books: [], totals: { dueNow: 24, currentlyWrong: 8, cards: 80 } };

async function open(width, height, path = '/') {
  const page = await (await browser.newContext({ viewport: { width, height } })).newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
  await page.route('**/api/**', (route) => {
    const u = new URL(route.request().url());
    if (u.pathname === '/api/auth/me') return json(route, { account: { id: 2, username: 'gate', displayName: 'Gate Reader', isOwner: false } });
    if (u.pathname === '/api/modules') return json(route, { books: [{ file: 'geron-homl3', moduleId: 'geron-homl3', title: 'Gate Geron', chapters: 1, lessons: 1, questions: 0, default: true }] });
    if (u.pathname === '/api/account/overview') return json(route, OVERVIEW);
    if (u.pathname === '/api/account/stats') return json(route, { completed: [], wrongAnswers: [], wrongTotal: 0, attempts: [] });
    if (u.pathname === '/api/provider') return json(route, { ready: false, model: '', token_required: false });
    if (u.pathname === '/api/general') return json(route, { ai_question_count: 5, fresh_quiz_size: 10 });
    return json(route, {});
  });
  await page.route('**/book/geron-homl3/module.json', (route) => json(route, { moduleId: 'geron-homl3', tutorialData: { title: 'Gate Geron', sections: [{ title: 'Chapter 1: Basics', themeColor: 'indigo-500', items: [{ term: 'L', blocks: [{ type: 'text', content: 'x' }] }] }] }, quizData: [] }));
  await page.goto(BASE + path, { waitUntil: 'networkidle' }); await page.waitForTimeout(700);
  return { page, errors };
}
const click = async (page, id, phone) => { if (phone) { if (!(await page.locator(id).isVisible())) { await page.locator('#menu-btn').click(); await page.waitForTimeout(250); } } await page.locator(id).click(); await page.waitForTimeout(700); };
const visibleScreens = (page) => page.evaluate(() => [...document.querySelectorAll('[id$="-screen"]')].filter((e) => e.getClientRects().length).map((e) => e.id));

// ---- 1. the order and the fit, at five widths ---------------------------------------------------------------------------
for (const w of [390, 768, 1024, 1280, 1440]) {
  const { page, errors } = await open(w, w === 390 ? 844 : 900);
  if (w < 768) await page.locator('#menu-btn').click();
  await page.waitForTimeout(300);
  const tabs = await page.$$eval('#primary-nav > button', (bs) => bs.map((b) => {
    const r = b.getBoundingClientRect();
    return { id: b.id, label: b.textContent.replace(/\s+/g, ' ').trim(), top: Math.round(r.top), left: Math.round(r.left), right: Math.round(r.right), bottom: Math.round(r.bottom), w: Math.round(r.width), h: Math.round(r.height), vis: b.getClientRects().length > 0 };
  }));
  check(`T1 ${w}px: nine tabs in the exact order by id`, JSON.stringify(tabs.map((t) => t.id)) === JSON.stringify(ORDER_IDS), tabs.map((t) => t.id).join(','));
  check(`T2 ${w}px: ...and by label: Home, Learn, Practice, AI-Quiz, Q&A, Live, Progress, Account, Settings`, JSON.stringify(tabs.map((t) => t.label)) === JSON.stringify(ORDER_LABELS), tabs.map((t) => t.label).join(','));
  const logout = await page.locator('#nav-logout').boundingBox();
  let fit;
  if (w < 768) {
    // the dropdown: stacked, every row on screen, inside the viewport, and the order top-to-bottom is the order
    const sorted = [...tabs].sort((a, b) => a.top - b.top).map((t) => t.id);
    fit = tabs.every((t) => t.vis && t.left >= 0 && t.right <= w && t.h >= 44) && JSON.stringify(sorted) === JSON.stringify(ORDER_IDS) && new Set(tabs.map((t) => t.top)).size === 9;
  } else {
    // the row: one line (same top), left to right in order, no overlap with the log-out icon, inside the viewport
    const inOrder = tabs.every((t, i) => i === 0 || t.left >= tabs[i - 1].right - 1);
    fit = tabs.every((t) => t.vis && Math.abs(t.top - tabs[0].top) <= 2 && t.h >= 44 - 1 && t.left >= 0) && inOrder && tabs[8].right <= logout.x && tabs[8].right <= w;
  }
  check(`T3 ${w}px: the tabs fit (${w < 768 ? 'dropdown, 9 stacked rows on screen' : 'one row, ordered, clear of log-out'}), >= 44 px high`, fit, JSON.stringify(tabs.map((t) => [t.left, t.right, t.top, t.h])) + ' logout ' + JSON.stringify(logout));
  const sideways = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  check(`T4 ${w}px: the page does not scroll sideways, no page errors`, sideways <= 0 && errors.length === 0, `overflow ${sideways} ${errors.join('|')}`);
  await page.screenshot({ path: `${SHOTS}/tabs-${w}.png` });
  await page.close();
}

// ---- 2. every tab opens its own screen and its own address -----------------------------------------------------------------
{
  const { page, errors } = await open(1440, 900);
  const want = { 'nav-learn': ['tutorial-screen', null], 'nav-qna': ['qna-screen', '/qna'], 'nav-live': ['live-screen', '/live'], 'nav-progress': ['progress-screen', '/progress'], 'nav-account': ['account-screen', '/account'], 'nav-settings': ['settings-screen', '/settings'] };
  let allOk = true; const log = [];
  for (const [id, [screen, path]] of Object.entries(want)) {
    await click(page, '#' + id, false);
    const vis = await visibleScreens(page); const here = new URL(page.url()).pathname;
    const ok = vis.includes(screen) && (path === null || here === path) && (await page.locator('#' + id).getAttribute('aria-current')) === 'true';
    if (!ok) allOk = false; log.push(`${id}: ${vis.join('+')} ${here}`);
  }
  check('T5 Learn / Q&A / Live / Progress / Account / Settings each open their own screen (+ address) and carry the underline', allOk, log.join(' | '));
  for (const [id, mode] of [['nav-quiz', 'Practice'], ['nav-generated-quiz', 'AI-Quiz']]) {
    await click(page, '#nav-tutorial', false);
    await click(page, '#' + id, false);
    const open = (await visibleScreens(page)).includes('quiz-setup-screen');
    check(`T6 ${mode} opens the picker`, open, '');
    await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  }
  await click(page, '#nav-tutorial', false);
  check('T7 Home goes back to the library and is underlined', (await page.locator('#nav-tutorial').getAttribute('aria-current')) === 'true' && new URL(page.url()).pathname === '/', page.url());
  check('T8 no page errors across the walk', errors.length === 0, errors.join('|'));
  await page.close();
}

// ---- 3. the split: Account = who you are, Progress = the numbers ---------------------------------------------------------------
{
  const { page, errors } = await open(1440, 900, '/account');
  const acc = await visibleScreens(page);
  const accText = await page.locator('#account-screen').innerText();
  check('S1 /account opens the Account page directly: name, "Signed in as", Sign out, Change password', acc.includes('account-screen') && /Gate Reader/.test(accText) && /Signed in as\s*gate/.test(accText) && (await page.locator('#account-signout-btn').isVisible()) && (await page.locator('#account-password-form').isVisible()), acc.join(','));
  const gone = await page.locator('#account-screen #overview-tiles, #account-screen #account-insights, #account-screen #weak-list, #account-screen #history-details, #account-screen #insights-time').count();
  check('S2 Account carries none of the study numbers (tiles, insights, weak list, history, time)', gone === 0, `found ${gone}`);
  await page.locator('#account-open-progress').click(); await page.waitForTimeout(800);
  check('S3 Account → "Open Progress" lands on /progress with the tiles', (await visibleScreens(page)).includes('progress-screen') && new URL(page.url()).pathname === '/progress' && (await page.locator('#overview-tiles [data-tile]').count()) === 5, page.url());
  check('S4 no page errors', errors.length === 0, errors.join('|'));
  await page.close();
}
{
  const { page, errors } = await open(1440, 900, '/progress');
  const vis = await visibleScreens(page);
  check('S5 /progress opens the Progress page directly, Overview first, underlined tab', vis.includes('progress-screen') && !vis.includes('account-screen') && (await page.locator('#nav-progress').getAttribute('aria-current')) === 'true' && (await page.locator('#progress-tab-overview').getAttribute('aria-selected')) === 'true', vis.join(','));
  const stray = await page.locator('#progress-screen #account-password-form, #progress-screen #account-list, #progress-screen #account-signout-btn').count();
  check('S6 Progress carries no password form, accounts list or sign-out', stray === 0, `found ${stray}`);
  const tabs = await page.$$eval('#progress-sections [role="tab"]', (ts) => ts.map((t) => t.textContent.trim()));
  check('S7 Progress has its four sections: Overview · Learning · Time · Mastery', JSON.stringify(tabs) === JSON.stringify(['Overview', 'Learning', 'Time', 'Mastery']), tabs.join(','));
  const only = await page.evaluate(() => ['overview', 'learning', 'time', 'mastery'].filter((s) => { const e = document.getElementById(s === 'learning' ? 'account-insights' : 'progress-' + s); return e && e.getClientRects().length; }));
  check('S8 only the chosen section is on screen', only.join(',') === 'overview', only.join(','));
  check('S9 no page errors', errors.length === 0, errors.join('|'));
  await page.close();
}
{
  const { page, errors } = await open(1440, 900, '/settings');
  check('S10 /settings opens Settings with the shared page header (eyebrow, title)', (await visibleScreens(page)).includes('settings-screen') && /Settings/.test(await page.locator('#settings-title').innerText()) && errors.length === 0, errors.join('|'));
  await page.close();
}

await browser.close(); server.close();
const bad = results.filter((r) => !r).length;
console.log(`\n${results.length - bad}/${results.length} passed · screenshots in ${SHOTS}`);
process.exit(bad ? 1 : 0);
