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
await page.addInitScript(() => { if (!sessionStorage.getItem('tour-test')) localStorage.setItem('mise:tour-seen:local', '1'); });
const errors = [];
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
const snap = async (name) => { if (shots) await page.screenshot({ path: `${shots}/${name}.png` }); };
const check = (cond, msg) => { if (!cond) { errors.push(`FAIL: ${msg}`); } else console.log(`ok  ${msg}`); };

const routes = [
  ['landing', '/'], ['system', '/system'], ['home', '/app'],
  ['story', '/p/low-tide/story'], ['script', '/p/low-tide/script'], ['board', '/p/low-tide/board'],
  ['shots', '/p/low-tide/shots'], ['look', '/p/low-tide/look'], ['review-ws', '/p/ondu-first-light/review'],
  ['av', '/p/ondu-first-light/script'], ['characters', '/p/low-tide/characters'], ['sets', '/p/low-tide/sets'], ['schedule', '/p/low-tide/schedule'], ['treatment', '/p/ondu-first-light/treatment'], ['print', '/p/low-tide/script?print=1'],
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

// Characters: profile fields save
await page.goto(base + '/p/low-tide/characters');
await page.getByPlaceholder('Add a trait…').fill('Brave');
await page.getByPlaceholder('Add a trait…').press('Enter');
await page.waitForTimeout(200);
check(await page.getByText('Brave', { exact: true }).count() >= 1, 'character trait added');

// Writing modes: story and dialogue edit the same script
await page.goto(base + '/p/low-tide/script');
await page.getByRole('tab', { name: 'Story' }).first().click();
await page.waitForTimeout(200);
check(await page.getByText('Use as screenplay action').count() >= 1, 'story mode shows scene prose');
await snap('story-mode');
await page.getByRole('tab', { name: 'Dialogue' }).first().click();
await page.waitForTimeout(200);
const said = page.getByLabel('MEERA says').first();
await said.click();
await page.keyboard.press('End');
await page.keyboard.press('Enter');
await page.keyboard.type('Hold on.');
await page.waitForTimeout(300);
await snap('dialogue-mode');
await page.getByRole('tab', { name: 'Screenplay' }).first().click();
await page.waitForTimeout(300);
check(await page.locator('.el-dialogue', { hasText: 'Hold on.' }).count() === 1, 'dialogue mode line appears in the screenplay');

// Cue in the scene inspector
await page.getByRole('button', { name: 'Add music, sequence or camera move' }).first().click();
await page.getByRole('button', { name: 'Fight or action' }).click();
await page.waitForTimeout(200);
check(await page.getByPlaceholder('Who fights, the moves in order, how it ends').count() === 1, 'fight sequence cue added');

// Schedule: plan by set fills days
await page.goto(base + '/p/low-tide/schedule');
await page.getByRole('button', { name: 'Plan by set' }).first().click();
await page.waitForTimeout(300);
check(await page.getByText('Every scene is on a shoot day.').count() === 1, 'plan by set schedules every scene');
await snap('schedule-planned');
await page.getByRole('tab', { name: 'By act' }).click();
await page.waitForTimeout(200);
await snap('schedule-acts');

// Sets: draw a wall on the plan
await page.goto(base + '/p/low-tide/sets');
const pad = page.getByLabel('Drawing area');
const box = await pad.boundingBox();
const before = await page.locator('svg path').count();
await page.mouse.move(box.x + 40, box.y + 40); await page.mouse.down(); await page.mouse.move(box.x + 200, box.y + 40, { steps: 5 }); await page.mouse.up();
await page.waitForTimeout(200);
check(await page.locator('svg path').count() > before, 'a wall can be drawn on the set plan');
await snap('sets-drawn');

// New project opens on writing
await page.goto(base + '/app');
await page.getByRole('button', { name: 'New project' }).first().click();
await page.getByLabel('Title').fill('Smoke Test Film');
await page.locator('.dialog button.panel').first().click();
await page.waitForTimeout(300);
check(/\/script$/.test(page.url()) && await page.getByText('Use as screenplay action').count() === 0 && await page.getByLabel(/Story of scene/).count() === 1, 'new project opens on story writing');

// Guided tour: first visit offers it; every step should find what it points at
await page.evaluate(() => { sessionStorage.setItem('tour-test', '1'); localStorage.removeItem('mise:tour-seen:local'); });
await page.goto(base + '/app');
await page.waitForTimeout(300);
check(await page.getByRole('dialog', { name: 'Welcome' }).count() === 1, 'first visit offers the tour');
await page.getByRole('button', { name: 'Take the tour' }).click();
const missing = [];
for (let i = 0; i < 40; i++) {
  await page.waitForTimeout(450);
  const title = await page.locator('.tour-card .serif').textContent().catch(() => null);
  if (!title) break;
  const spot = await page.locator('.tour-spot').count();
  if (!spot && i > 0) missing.push(title);
  if (shots && [1, 6, 13, 17, 19].includes(i)) await snap(`tour-${String(i).padStart(2, '0')}`);
  const next = page.locator('.tour-card .btn.primary');
  await next.click();
}
console.log('tour steps without a highlight:', missing.join(' | ') || 'none');
check(await page.locator('.tour').count() === 0, 'tour runs to the end');
check(missing.length <= 2, `tour highlights its targets (${missing.length} centred)`);
await page.keyboard.press('?');
await page.waitForTimeout(200);
check(await page.getByRole('dialog', { name: 'Help' }).count() === 1, '? opens help');
await snap('help');
await page.keyboard.press('Escape');

await browser.close();
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
console.log('smoke: all good');
