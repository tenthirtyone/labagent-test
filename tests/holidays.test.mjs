import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:net';
import { spawn } from 'node:child_process';
import { holidays } from '../app/holidays.mjs';

let server;
let baseUrl;
let output = '';

before(async () => {
  const listener = createServer();
  await new Promise((resolve, reject) => listener.once('error', reject).listen(0, '127.0.0.1', resolve));
  const { port } = listener.address();
  await new Promise(resolve => listener.close(resolve));
  baseUrl = `http://127.0.0.1:${port}`;
  server = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'dev', '--hostname', '127.0.0.1', '--port', String(port)], {
    env: { ...process.env, NEXT_TELEMETRY_DISABLED: '1' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  server.stdout.on('data', chunk => { output += chunk; });
  server.stderr.on('data', chunk => { output += chunk; });
  const deadline = Date.now() + 60000;
  while (Date.now() < deadline) {
    if (server.exitCode !== null) throw new Error(`Next.js exited early:\n${output}`);
    try {
      const response = await fetch(baseUrl);
      if (response.ok) return;
    } catch {
      // The development server is still starting.
    }
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  throw new Error(`Next.js did not start:\n${output}`);
});

after(async () => {
  if (server && server.exitCode === null) {
    server.kill();
    await new Promise(resolve => server.once('exit', resolve));
  }
});

const escapeHtml = text => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#x27;');

test('the calendar contains the original holidays and valid data', () => {
  assert.deepEqual(holidays.map(({ name, date }) => [name, date]), [
    ['Easter', '2026-04-05'],
    ['Independence Day', '2026-07-04'],
    ['Halloween', '2026-10-31'],
    ['Thanksgiving', '2026-11-26'],
    ['Christmas', '2026-12-25'],
  ]);
  assert.equal(new Set(holidays.map(holiday => holiday.id)).size, holidays.length);
  for (const holiday of holidays) {
    assert.match(holiday.date, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(holiday.description && holiday.traditions);
  }
});

test('Next.js serves the complete landing page and navigation on the server', async () => {
  const response = await fetch(baseUrl);
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /<html lang="en"/);
  assert.match(html, /<title>American and Christian holidays<\/title>/);
  assert.match(html, /<meta name="description" content="Discover American and Christian holidays and the traditions that make them special\."/);
  assert.match(html, /<header\b[\s\S]*<nav aria-label="Holiday sections">[\s\S]*<ul id="holiday-nav">/);
  assert.match(html, /<main\b[\s\S]*<h1>American and Christian holidays<\/h1>/);
  assert.match(html, /<footer>/);
  const nav = html.match(/<ul id="holiday-nav">([\s\S]*?)<\/ul>/)?.[1];
  assert.ok(nav);
  assert.equal((nav.match(/<li>/g) || []).length, holidays.length);
  const dateFormat = new Intl.DateTimeFormat('en', { dateStyle: 'long', timeZone: 'UTC' });
  for (const holiday of holidays) {
    assert.ok(nav.includes(`<a href="#holiday-${holiday.id}">${escapeHtml(holiday.name)}</a>`));
    const section = html.match(new RegExp(`<section class="holiday-section" id="holiday-${holiday.id}"[^>]*>([\\s\\S]*?)</section>`));
    assert.ok(section, `missing section for ${holiday.name}`);
    assert.match(section[0], new RegExp(`tabindex="-1"[^>]*aria-labelledby="holiday-title-${holiday.id}"`));
    assert.ok(section[1].includes(`<time dateTime="${holiday.date}">${dateFormat.format(new Date(holiday.date))}</time>`));
    assert.ok(section[1].includes(`<h2 id="holiday-title-${holiday.id}">${escapeHtml(holiday.name)}</h2>`));
    assert.ok(section[1].includes(`<p>${escapeHtml(holiday.description)}</p>`));
    assert.ok(section[1].includes(`<p>${escapeHtml(holiday.traditions)}</p>`));
  }
  const stylesheet = html.match(/<link rel="stylesheet" href="([^"]+)"/);
  assert.ok(stylesheet, 'page should load its stylesheet');
  const cssResponse = await fetch(new URL(stylesheet[1].replaceAll('&amp;', '&'), baseUrl));
  assert.equal(cssResponse.status, 200);
  assert.match(await cssResponse.text(), /\.holiday-section/);
});
