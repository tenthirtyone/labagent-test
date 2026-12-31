import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';

const holidays = JSON.parse(await readFile(new URL('../data/holidays.json', import.meta.url), 'utf8'));

function escapeHtml(value) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&#x27;');
}

async function availablePort() {
  const server = createServer();
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  return port;
}

test('holiday data retains the calendar and has valid unique records', () => {
  assert.deepEqual(holidays.map(({ name, date }) => [name, date]), [
    ['Easter', '2026-04-05'],
    ['Independence Day', '2026-07-04'],
    ['Halloween', '2026-10-31'],
    ['Thanksgiving', '2026-11-26'],
    ['Christmas', '2026-12-25'],
  ]);
  assert.equal(new Set(holidays.map(({ id }) => id)).size, holidays.length);
  for (const holiday of holidays) {
    assert.ok(holiday.description && holiday.traditions);
    assert.match(holiday.date, /^\d{4}-\d{2}-\d{2}$/);
    assert.equal(new Date(holiday.date).toISOString().slice(0, 10), holiday.date);
  }
});

test('Next.js serves the complete landing page and its styles', { timeout: 60000 }, async (t) => {
  const port = await availablePort();
  const base = `http://127.0.0.1:${port}`;
  const child = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'dev', '--hostname', '127.0.0.1', '--port', String(port)], {
    env: { ...process.env, NEXT_TELEMETRY_DISABLED: '1' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let output = '';
  child.stdout.on('data', chunk => { output += chunk; });
  child.stderr.on('data', chunk => { output += chunk; });
  t.after(async () => {
    if (child.exitCode === null && child.signalCode === null) {
      child.kill();
      await new Promise(resolve => child.once('exit', resolve));
    }
  });

  let response;
  for (let attempt = 0; attempt < 100; attempt++) {
    if (child.exitCode !== null) throw new Error(`Next.js exited early: ${output}`);
    try {
      response = await fetch(base);
      break;
    } catch {
      await delay(200);
    }
  }
  assert.ok(response, `Next.js did not start: ${output}`);
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /<html lang="en"/);
  assert.match(html, /<title>American and Christian holidays<\/title>/);
  assert.match(html, /<meta name="description" content="Discover American and Christian holidays and the traditions that make them special\."/);
  assert.match(html, /<header\b[\s\S]*<nav aria-label="Holiday sections">[\s\S]*<ul id="holiday-nav">/);
  assert.match(html, /<main\b[\s\S]*<h1>American and Christian holidays<\/h1>[\s\S]*<div id="holidays">/);
  assert.match(html, /<footer>/);

  // Assert on the server-rendered document, not Next's serialized hydration data.
  const nav = html.match(/<ul id="holiday-nav">([\s\S]*?)<\/ul>/)[1];
  const sections = [...html.matchAll(/<section class="holiday-section"[\s\S]*?<\/section>/g)].map(match => match[0]);
  assert.equal(sections.length, holidays.length);
  assert.equal((nav.match(/<li>/g) || []).length, holidays.length);
  holidays.forEach((holiday, index) => {
    assert.ok(nav.includes(`<a href="#holiday-${holiday.id}">${escapeHtml(holiday.name)}</a>`));
    const section = sections[index];
    assert.ok(section.includes(`id="holiday-${holiday.id}"`));
    assert.ok(section.includes('tabindex="-1"'));
    assert.ok(section.includes(`aria-labelledby="holiday-title-${holiday.id}"`));
    const date = new Intl.DateTimeFormat('en-US', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(holiday.date));
    assert.ok(section.includes(`<time dateTime="${holiday.date}">${date}</time>`) || section.includes(`<time datetime="${holiday.date}">${date}</time>`));
    assert.ok(section.includes(`<h2 id="holiday-title-${holiday.id}">${escapeHtml(holiday.name)}</h2>`));
    assert.ok(section.includes(`<p>${escapeHtml(holiday.description)}</p>`));
    assert.ok(section.includes(`<p>${escapeHtml(holiday.traditions)}</p>`));
  });

  const cssPath = html.match(/<link rel="stylesheet" href="([^"]+)"/);
  assert.ok(cssPath, 'page links to its stylesheet');
  const cssResponse = await fetch(new URL(cssPath[1].replaceAll('&amp;', '&'), base));
  assert.equal(cssResponse.status, 200);
  const css = await cssResponse.text();
  assert.match(css, /\.holiday-section/);
  assert.match(css, /prefers-reduced-motion/);
});
