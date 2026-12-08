#!/usr/bin/env node
/**
 * gate-quota-split.mjs — the three daily review quotas on screen, 08-12-26.
 *
 * Tier 1/2, browser: the REAL built bundle (app/frontend/dist) with the API stubbed in the browser:
 *     cd app/frontend && ./node_modules/.bin/vite build && node ../../gates/gate-quota-split.mjs
 * Proves: Home (current book), the review panel and Progress show "Chapter a/100 · Practice b/100 · AI c/30"; a book
 * without practice sets shows no Practice part; the panel lists chapter rows, then practice rows, then AI, and says
 * how many practice cards wait; the AI-Quiz "AI / day" stepper starts at the saved number, saves aiPerDay and stops
 * at 20 and 50. The server rules are in gate-srs-backend.py.
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const DIST = process.env.MA_DIST || resolve(fileURLToPath(new URL('.', import.meta.url)), '../app/frontend/dist');
if (!existsSync(join(DIST, 'index.html'))) { console.log(`FAIL  X0  no build at ${DIST} — run vite build first`); process.exit(2); }
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const server = createServer((req, res) => {
  const path = new URL(req.url, 'http://x').pathname; let file = join(DIST, path);
  if (!file.startsWith(DIST) || !existsSync(file) || !extname(file)) file = join(DIST, 'index.html');
  res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream' }); res.end(readFileSync(file));
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const BASE = `http://127.0.0.1:${server.address().port}`;
const results = [];
const check = (id, pass, detail) => { results.push(pass); console.log(`${pass ? 'PASS' : 'FAIL'}  ${id}  ${detail ?? ''}`); };
const section = (title, term) => ({ title, themeColor: 'indigo-500', items: [{ term, blocks: [{ type: 'text', content: 'Hello.' }] }] });
const mk = (q, ch) => ({ question: q, options: ['A', 'B', 'C', 'D'], correct: 0, source: { chapter: ch, block: `ch0${ch}-b01`, question: `ch0${ch}-b01-q1` } });
const module_ = { moduleId: 'geron-homl3', tutorialData: { title: 'Test book', sections: [section('Chapter 1: Cloud', 'One'), section('Practice 1: Cloud', 'Set one')] }, quizData: [mk('Q1', 1), mk('Q2', 2)] };
const q = (done, cap, due, held) => ({ done, cap, due, held });
const quotas = (practice = true) => ({ chapter: q(12, 100, 2, 0), practice: practice ? { ...q(40, 100, 3, 5), parked: 0 } : null, ai: q(5, 30, 4, 0) });
const blocks = (practice) => ({
  blocks: [{ block: 'other', due: 4, quota: 'ai' }, { block: 'ch02-b01', due: 3, quota: 'practice' }, { block: 'ch01-b01', due: 2, quota: 'chapter' }],
  dueCount: 9, quotas: quotas(practice), held: 0, practiceWaiting: practice ? 5 : 0, practiceDailyCap: 100, practiceHeld: 0, dailyCap: 100, aiDueCount: 4, aiHeld: 0, aiDailyCap: 30, heldBlocks: [], upcoming: [], total: 20,
});
const overview = {
  today: { date: '2026-12-08', answered: 0, accuracy: null, ms: 0 }, week: { start: '2026-12-07', answered: 0, accuracy: null, activeDays: 0, ms: 0, prevAnswered: 0, prevAccuracy: null },
  streak: { current: 0, longest: 0, activeDays30: 0, lastActive: null }, lastBook: 'geron-homl3', totals: { dueNow: 9, currentlyWrong: 0, cards: 20 },
  books: [{ module: 'geron-homl3', lastAt: '2026-12-08T01:00:00Z', lessons: 1, currentlyWrong: 0, aiAnswered: 0, answered7: 0, accuracy7: null, ms7: 0, srs: { total: 20, dueNow: 9, dueToday: 9, leeches: 0, stages: { new: 0, learning: 0, young: 0, mature: 0 }, next7: [] } }],
};
const json = (route, body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
const browser = await chromium.launch({ executablePath: chromium.executablePath() });
async function open(path, { practice = true, width = 1366 } = {}) {
  const page = await (await browser.newContext({ viewport: { width, height: 800 } })).newPage();
  const posts = [];
  let aiPerDay = 30;
  const errors = []; page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
  await page.route('**/api/**', (route) => {
    const u = new URL(route.request().url());
    if (u.pathname === '/api/auth/me') return json(route, { account: { id: 1, username: 't', displayName: 'T', isOwner: true } });
    if (u.pathname === '/api/modules') return json(route, { books: [{ file: 'geron-homl3', book: 'geron-homl3', base: 'book/geron-homl3/', moduleId: 'geron-homl3', title: 'Test book', chapters: 2, lessons: 2, questions: 2, default: true }] });
    if (u.pathname === '/api/review/due-blocks') return json(route, blocks(practice));
    if (u.pathname === '/api/study/prefs') {
      if (route.request().method() === 'POST') { const body = JSON.parse(route.request().postData() || '{}'); posts.push(body); aiPerDay = body.aiPerDay; return json(route, body); }
      return json(route, { newPerDay: 20, sessionSize: 20, aiPerDay });
    }
    if (u.pathname === '/api/review/due') return json(route, { due: [], dueCount: 4, total: 10 });
    if (u.pathname === '/api/account/overview') return json(route, overview);
    if (u.pathname === '/api/progress') return json(route, { module: 'geron-homl3', completed: {} });
    if (u.pathname === '/api/general') return json(route, { ai_question_count: 5, fresh_quiz_size: 10 });
    if (u.pathname === '/api/provider') return json(route, { ready: true, model: 'm', token_required: false });
    return json(route, {});
  });
  await page.route('**/book/geron-homl3/module.json', (route) => json(route, module_));
  await page.goto(BASE + path, { waitUntil: 'networkidle' }); await page.waitForTimeout(800);
  return { page, errors, posts };
}
const text = async (page, sel) => (await page.locator(sel).first().innerText()).replace(/\s+/g, ' ').trim();
const LINE = 'Reviewed today: Chapter 12/100 · Practice 40/100 · AI 5/30';

{
  const { page, errors, posts } = await open('/');
  check('H1 Home shows the three quotas of the current book', (await text(page, '#home-quotas')) === LINE, await text(page, '#home-quotas'));
  await page.locator('#review-reminder').click(); await page.waitForTimeout(300);
  check('R1 the review panel shows the same line', (await text(page, '#review-reminder-quotas')) === LINE, await text(page, '#review-reminder-quotas'));
  const rows = await page.locator('#review-reminder-chapters li').allInnerTexts();
  check('R2 rows: chapter, then practice, then AI (whatever order the server sent)', rows.length === 3 && /Chapter 1: Cloud/.test(rows[0]) && /Practice 1: Cloud/.test(rows[1]) && /AI-written \(own limit 30 a day\)/.test(rows[2]), rows.map((r) => r.replace(/\n/g, ' ')).join(' | '));
  check('R3 practice cards waiting are said with the practice limit', /5 more practice questions are waiting for tomorrow \(practice limit 100\)/.test(await text(page, '#review-reminder-practice-waiting')));
  await page.keyboard.press('Escape');
  await page.locator('#start-generated-btn').click(); await page.waitForTimeout(900);
  const value = () => text(page, '#ai-per-day-value');
  check('A1 AI-Quiz: the "AI / day" stepper starts at 30', (await value()) === '30', await value());
  const more = page.locator('#ai-per-day button[aria-label="More AI cards per day"]');
  const less = page.locator('#ai-per-day button[aria-label="Fewer AI cards per day"]');
  for (let i = 0; i < 4; i += 1) await more.click();
  await page.waitForTimeout(1000);
  check('A2 stops at 50 and saves aiPerDay 50', (await value()) === '50' && (await more.isDisabled()) && posts.at(-1)?.aiPerDay === 50, JSON.stringify(posts.at(-1)));
  for (let i = 0; i < 6; i += 1) await less.click();
  await page.waitForTimeout(1000);
  check('A3 stops at 20 and saves aiPerDay 20; the other prefs go unchanged', (await value()) === '20' && (await less.isDisabled()) && posts.at(-1)?.aiPerDay === 20 && posts.at(-1)?.sessionSize === 20 && posts.at(-1)?.newPerDay === 20, JSON.stringify(posts.at(-1)));
  check('A4 no page errors', errors.length === 0, errors.join('|'));
  await page.context().close();
}
{
  const { page, errors } = await open('/progress');
  check('G1 Progress: the book card shows the three quotas', (await text(page, '#quotas-geron-homl3')) === LINE);
  check('G2 no page errors', errors.length === 0, errors.join('|'));
  await page.context().close();
}
{
  const { page, errors } = await open('/', { practice: false, width: 390 });
  check('N1 a book without practice sets shows Chapter and AI only', (await text(page, '#home-quotas')) === 'Reviewed today: Chapter 12/100 · AI 5/30', await text(page, '#home-quotas'));
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check('N2 no sideways scroll at 390 px', wide <= 0, String(wide));
  check('N3 no page errors', errors.length === 0, errors.join('|'));
  await page.context().close();
}
await browser.close(); server.close();
console.log(`\n${results.filter(Boolean).length}/${results.length} PASS`);
process.exit(results.every(Boolean) ? 0 : 1);
