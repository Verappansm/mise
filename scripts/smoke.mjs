// Headless smoke test: visits every screen, fails on runtime errors, and checks
// the core promise end to end (edit a line → its frame flags → review clears it).
// Usage: node scripts/smoke.mjs [baseUrl] [screenshotDir]
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';

const base = process.argv[2] ?? 'http://localhost:5179';
const shots = process.argv[3];
if (shots) mkdirSync(shots, { recursive: true });
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
const errors = [];
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
const snap = async (name) => { if (shots) await page.screenshot({ path: `${shots}/${name}.png` }); };
const check = (cond, msg) => { if (!cond) { errors.push(`FAIL: ${msg}`); } else console.log(`ok  ${msg}`); };

const routes = [
  ['landing', '/'], ['system', '/system'], ['home', '/app'],
  ['story', '/p/low-tide/story'], ['script', '/p/low-tide/script'], ['board', '/p/low-tide/board'],
  ['shots', '/p/low-tide/shots'], ['look', '/p/low-tide/look'], ['review-ws', '/p/ondu-first-light/review'],
  ['av', '/p/ondu-first-light/script'], ['treatment', '/p/ondu-first-light/treatment'], ['print', '/p/low-tide/script?print=1'],
];
for (const [name, path] of routes) {
  await page.goto(base + path, { waitUntil: 'networkidle' });
  await page.waitForTimeout(250);
  const text = await page.locator('body').innerText();
  check(text.length > 50, `${name} renders (${text.length} chars)`);
  await snap(name);
}

// Split page view
await page.goto(base + '/p/low-tide/script');
await page.getByRole('tab', { name: 'Split page' }).first().click();
await page.waitForTimeout(200);
check(await page.getByText('Visual', { exact: true }).count() > 0, 'split page renders');
await snap('split');
await page.getByRole('tab', { name: 'Screenplay' }).first().click();
await page.waitForTimeout(50);

// Core promise: edit a line covered by 14C, the board flags it, review clears it
await page.goto(base + '/p/low-tide/board');
await page.waitForTimeout(200);
const flagsBefore = await page.getByText('Script changed', { exact: true }).count();
check(flagsBefore === 2, `board starts with 2 flagged frames (got ${flagsBefore})`);
await page.goto(base + '/p/low-tide/script');
const line = page.locator('.el-dialogue', { hasText: "Then we don't stop." });
await line.click({ timeout: 8000 }).catch(async (e) => { await snap('FAIL-script'); console.log('dialogue count', await page.locator('.el-dialogue').count(), 'url', page.url()); throw e; });
await page.keyboard.press('End');
await page.keyboard.type(' Not tonight.');
await page.waitForTimeout(400);
await page.goto(base + '/p/low-tide/board');
await page.waitForTimeout(300);
const flagsAfter = await page.getByText('Script changed', { exact: true }).count();
check(flagsAfter === 3, `editing Meera's line flags 14C too (got ${flagsAfter})`);
await page.getByRole('button', { name: 'Review change' }).first().click();
await page.getByRole('dialog', { name: 'Review change' }).getByRole('button', { name: 'Mark reviewed' }).click();
await page.waitForTimeout(300);
check(await page.getByText('Script changed', { exact: true }).count() === flagsAfter - 1, 'mark reviewed clears one flag');
await snap('board-after');

// Screenplay typing flow: Enter after action makes action; CAPS line becomes a character cue
await page.goto(base + '/p/low-tide/script?scene=' + 'x');
const last = page.locator('.el').last();
await last.click();
await page.keyboard.press('End');
await page.keyboard.press('Enter');
await page.keyboard.type('ANU');
await page.keyboard.press('Enter');
await page.keyboard.type('Keep going.');
await page.waitForTimeout(300);
check(await page.locator('.el-character', { hasText: 'ANU' }).count() >= 2, 'CAPS + Enter becomes a character cue');
check(await page.locator('.el-dialogue', { hasText: 'Keep going.' }).count() === 1, 'Enter after cue gives dialogue');

// Client review: name, approve
await page.goto(base + '/r/ondu-first-light');
await page.getByRole('button', { name: 'Start reviewing' }).click();
await page.waitForTimeout(200);
await snap('client-review');
await page.getByRole('button', { name: /Approve Round 2/ }).click();
await page.waitForTimeout(200);
check(await page.getByText(/Round 2 approved by/).count() === 1, 'client approval is recorded');

// Persistence: reload keeps the approval
await page.reload({ waitUntil: 'networkidle' });
await page.waitForTimeout(300);
check(await page.getByText(/Round 2 approved by/).count() === 1, 'approval survives reload (IndexedDB)');

await browser.close();
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
console.log('smoke: all good');
