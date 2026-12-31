import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { spawn } from 'node:child_process';
import { holidays } from '../app/holidays.mjs';

const escapeHtml = (text) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#x27;');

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

test('holiday sections are stacked rather than displayed in a card grid', () => {
  const css = readFileSync('app/globals.css', 'utf8');
  assert.match(css, /\.holiday-section\s*\{[^}]*padding-block:/);
  assert.doesNotMatch(css, /grid-template-columns|display:\s*grid/);
});

test('Next.js serves the complete landing page at the root', { timeout: 60000 }, async (t) => {
  const listener = createServer();
  await new Promise((resolve, reject) => listener.once('error', reject).listen(0, '127.0.0.1', resolve));
  const port = listener.address().port;
  await new Promise(resolve => listener.close(resolve));

  const server = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'dev', '-H', '127.0.0.1', '-p', String(port)], {
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, NEXT_TELEMETRY_DISABLED: '1' },
  });
  let output = '';
  server.stdout.on('data', chunk => { output += chunk; });
  server.stderr.on('data', chunk => { output += chunk; });
  t.after(() => { server.kill('SIGTERM'); });

  const url = `http://127.0.0.1:${port}`;
  let response;
  for (let attempt = 0; attempt < 100; attempt++) {
    if (server.exitCode !== null) assert.fail(`Next.js exited early: ${output}`);
    try {
      response = await fetch(url);
      break;
    } catch {
      await new Promise(resolve => setTimeout(resolve, 200));
    }
  }
  assert.ok(response, `Next.js did not start: ${output}`);
  assert.equal(response.status, 200);
  const html = await response.text();
  // Check the server-rendered markup, not Next's serialized hydration payload.
  const markup = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, '');
  assert.match(markup, /<html lang="en"/);
  assert.match(markup, /<title>American and Christian holidays<\/title>/);
  assert.match(markup, /<meta name="description" content="Discover American and Christian holidays/);
  assert.match(markup, /<header\b[\s\S]*<nav\b[^>]*aria-label="Holiday sections"[\s\S]*id="holiday-nav"[\s\S]*<\/nav>[\s\S]*<\/header>/);
  assert.match(markup, /<main\b[\s\S]*id="holidays"[\s\S]*<\/main>/);
  assert.match(markup, /<footer\b[\s\S]*<\/footer>/);
  assert.match(markup, /<h1>American and Christian holidays<\/h1>/);
  assert.equal((markup.match(/<section\b/g) || []).length, holidays.length);
  const format = new Intl.DateTimeFormat('en', { dateStyle: 'long', timeZone: 'UTC' });
  for (const holiday of holidays) {
    assert.ok(markup.includes(`<a href="#holiday-${holiday.id}">${escapeHtml(holiday.name)}</a>`));
    assert.ok(markup.includes(`<section class="holiday-section" id="holiday-${holiday.id}" tabindex="-1" aria-labelledby="holiday-title-${holiday.id}">`));
    assert.ok(markup.includes(`<time dateTime="${holiday.date}">${format.format(new Date(holiday.date))}</time>`));
    assert.ok(markup.includes(`<h2 id="holiday-title-${holiday.id}">${escapeHtml(holiday.name)}</h2>`));
    assert.ok(markup.includes(`<p>${escapeHtml(holiday.description)}</p>`));
    assert.ok(markup.includes(`<p>${escapeHtml(holiday.traditions)}</p>`));
  }
  const cssHref = markup.match(/<link rel="stylesheet" href="([^"]+)"/);
  assert.ok(cssHref, 'page should load its stylesheet');
  const cssResponse = await fetch(new URL(cssHref[1].replaceAll('&amp;', '&'), url));
  assert.equal(cssResponse.status, 200);
  assert.match(await cssResponse.text(), /\.holiday-section/);
});
