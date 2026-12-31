import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';

const holidays = JSON.parse(readFileSync(new URL('../app/holidays.json', import.meta.url), 'utf8'));

test('the calendar contains American and Christian holidays with their 2026 dates', () => {
  assert.deepEqual(holidays.map(({ name, date }) => [name, date]), [
    ['Easter', '2026-04-05'],
    ['Independence Day', '2026-07-04'],
    ['Halloween', '2026-10-31'],
    ['Thanksgiving', '2026-11-26'],
    ['Christmas', '2026-12-25'],
  ]);
  assert.equal(new Set(holidays.map(({ id }) => id)).size, holidays.length);
  for (const holiday of holidays) {
    assert.ok(holiday.description);
    assert.ok(holiday.traditions);
  }
});

// Request the actual Next.js development server so this also checks the root route,
// server-rendered content, and the stylesheet served to a browser.
test('Next.js serves the landing page with linked holiday sections', { timeout: 60000 }, async (t) => {
  const reservation = createServer();
  await new Promise((resolve) => reservation.listen(0, '127.0.0.1', resolve));
  const { port } = reservation.address();
  await new Promise((resolve, reject) => reservation.close((error) => error ? reject(error) : resolve()));

  const server = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'dev', '-p', String(port), '-H', '127.0.0.1'], {
    env: { ...process.env, NEXT_TELEMETRY_DISABLED: '1' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let output = '';
  server.stdout.on('data', (data) => { output += data; });
  server.stderr.on('data', (data) => { output += data; });
  t.after(() => { server.kill(); });
  const url = `http://127.0.0.1:${port}`;
  let response;
  for (let i = 0; i < 200; i++) {
    if (server.exitCode !== null) assert.fail(`Next.js exited early:\n${output}`);
    try {
      response = await fetch(url);
      break;
    } catch {
      await delay(200);
    }
  }
  assert.ok(response, `Next.js did not start:\n${output}`);
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /<html lang="en"/);
  assert.match(html, /<title>American and Christian holidays<\/title>/);
  assert.match(html, /<meta name="description" content="Discover American and Christian holidays and the traditions that make them special\."/);
  assert.match(html, /<h1>American and Christian holidays<\/h1>/);
  assert.match(html, /<header\b/);
  assert.match(html, /<nav aria-label="Holiday sections"/);
  assert.match(html, /<main\b/);
  assert.match(html, /<footer\b/);
  const navigation = html.match(/<ul id="holiday-nav">([\s\S]*?)<\/ul>/)?.[1];
  assert.ok(navigation);
  const sections = [...html.matchAll(/<section\b[^>]*class="holiday-section"[^>]*>[\s\S]*?<\/section>/g)].map((match) => match[0]);
  assert.equal(sections.length, holidays.length);
  const escapeHtml = (text) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#x27;');
  for (const [index, holiday] of holidays.entries()) {
    assert.ok(navigation.includes(`<a href="#holiday-${holiday.id}">${escapeHtml(holiday.name)}</a>`));
    const section = sections[index];
    assert.ok(section.includes(`id="holiday-${holiday.id}"`));
    assert.ok(section.includes('tabindex="-1"'));
    assert.ok(section.includes(`aria-labelledby="holiday-title-${holiday.id}"`));
    const date = new Intl.DateTimeFormat('en', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(holiday.date));
    assert.ok(section.includes(`<time dateTime="${holiday.date}">${date}</time>`));
    assert.ok(section.includes(`<h2 id="holiday-title-${holiday.id}">${escapeHtml(holiday.name)}</h2>`));
    assert.ok(section.includes(`<p>${escapeHtml(holiday.description)}</p>`));
    assert.ok(section.includes(`<p>${escapeHtml(holiday.traditions)}</p>`));
  }
  const cssPath = html.match(/<link[^>]+href="([^"]+\.css[^\"]*)"/)?.[1];
  assert.ok(cssPath, 'page must link to its stylesheet');
  const cssResponse = await fetch(new URL(cssPath.replaceAll('&amp;', '&'), url));
  assert.equal(cssResponse.status, 200);
  const css = await cssResponse.text();
  assert.match(css, /\.site-header/);
  assert.match(css, /prefers-reduced-motion/);
});
