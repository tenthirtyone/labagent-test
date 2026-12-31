import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';

const holidays = JSON.parse(await readFile(new URL('../data/holidays.json', import.meta.url), 'utf8'));

function escapeHtml(text) {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&#x27;');
}

test('the calendar contains American or Christian holidays with their 2026 dates', () => {
  assert.deepEqual(holidays.map(({ name, date }) => [name, date]), [
    ['Easter', '2026-04-05'],
    ['Independence Day', '2026-07-04'],
    ['Halloween', '2026-10-31'],
    ['Thanksgiving', '2026-11-26'],
    ['Christmas', '2026-12-25'],
  ]);
  assert.equal(new Set(holidays.map(holiday => holiday.id)).size, holidays.length);
  for (const holiday of holidays) {
    assert.ok(holiday.description, `${holiday.name} needs a description`);
    assert.ok(holiday.traditions, `${holiday.name} needs a traditions paragraph`);
  }
});

test('Next.js serves the complete, linked calendar and styles', { timeout: 60000 }, async t => {
  const socket = createServer();
  await new Promise((resolve, reject) => socket.once('error', reject).listen(0, '127.0.0.1', resolve));
  const port = socket.address().port;
  await new Promise((resolve, reject) => socket.close(error => error ? reject(error) : resolve()));

  const server = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'dev', '-H', '127.0.0.1', '-p', String(port)], {
    env: { ...process.env, NEXT_TELEMETRY_DISABLED: '1' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let output = '';
  server.stdout.on('data', chunk => { output += chunk; });
  server.stderr.on('data', chunk => { output += chunk; });
  t.after(async () => {
    if (server.exitCode === null && server.signalCode === null) {
      const exited = new Promise(resolve => server.once('exit', resolve));
      server.kill('SIGTERM');
      await exited;
    }
  });

  const base = `http://127.0.0.1:${port}`;
  let response;
  for (let i = 0; i < 200; i++) {
    if (server.exitCode !== null || server.signalCode !== null) assert.fail(`Next.js exited early:\n${output}`);
    try {
      response = await fetch(base);
      break;
    } catch {
      await delay(100);
    }
  }
  assert.ok(response, `Next.js did not start:\n${output}`);
  assert.equal(response.status, 200);
  const html = await response.text();

  await t.test('renders navigation, sections and metadata in the initial HTML', () => {
    assert.match(html, /<html lang="en"/);
    assert.match(html, /<title>American and Christian holidays<\/title>/);
    assert.match(html, /<meta name="description" content="Discover American and Christian holidays/);
    assert.match(html, /<header\b[\s\S]*?<nav\b[^>]*aria-label="Holiday sections"[\s\S]*?<ul id="holiday-nav">/);
    assert.match(html, /<main\b[\s\S]*?<h1>American and Christian holidays<\/h1>[\s\S]*?<div id="holidays">/);
    assert.match(html, /<footer\b[\s\S]*?Holiday calendar/);
    const nav = html.match(/<ul id="holiday-nav">([\s\S]*?)<\/ul>/)[1];
    const sections = [...html.matchAll(/<section\b[^>]*class="holiday-section"[\s\S]*?<\/section>/g)].map(match => match[0]);
    assert.equal(sections.length, holidays.length);
    assert.equal((nav.match(/<li>/g) || []).length, holidays.length);
    const formatter = new Intl.DateTimeFormat('en', { dateStyle: 'long', timeZone: 'UTC' });
    holidays.forEach((holiday, i) => {
      assert.ok(nav.includes(`<li><a href="#holiday-${holiday.id}">${escapeHtml(holiday.name)}</a></li>`));
      const section = sections[i];
      assert.ok(section.includes(`id="holiday-${holiday.id}"`));
      assert.ok(section.includes('tabindex="-1"'));
      assert.ok(section.includes(`aria-labelledby="holiday-title-${holiday.id}"`));
      assert.ok(section.includes(`<time dateTime="${holiday.date}">${formatter.format(new Date(holiday.date))}</time>`));
      assert.ok(section.includes(`<h2 id="holiday-title-${holiday.id}">${escapeHtml(holiday.name)}</h2>`));
      assert.ok(section.includes(`<p>${escapeHtml(holiday.description)}</p>`));
      assert.ok(section.includes(`<p>${escapeHtml(holiday.traditions)}</p>`));
    });
  });

  await t.test('serves responsive stacked layout and reduced-motion styles', async () => {
    const cssPath = html.match(/<link rel="stylesheet" href="([^"]+)"/)[1];
    const cssResponse = await fetch(new URL(cssPath, base));
    assert.equal(cssResponse.status, 200);
    const css = await cssResponse.text();
    assert.match(css, /\.holiday-section\s*\{[^}]*padding-block:/);
    assert.doesNotMatch(css, /grid-template-columns|display:\s*grid/);
    assert.match(css, /prefers-reduced-motion:\s*reduce/);
  });
});
