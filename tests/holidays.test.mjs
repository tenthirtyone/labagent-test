import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { once } from 'node:events';

const expected = [
  ['Easter', '2026-04-05', 'April 5, 2026'],
  ['Independence Day', '2026-07-04', 'July 4, 2026'],
  ['Halloween', '2026-10-31', 'October 31, 2026'],
  ['Thanksgiving', '2026-11-26', 'November 26, 2026'],
  ['Christmas', '2026-12-25', 'December 25, 2026'],
];

// Exercise the actual Next.js server, rather than a standalone copy of the page.
test('Next.js serves the complete holiday landing page', { timeout: 60000 }, async (t) => {
  const socket = createServer();
  socket.listen(0, '127.0.0.1');
  await once(socket, 'listening');
  const port = socket.address().port;
  await new Promise((resolve, reject) => socket.close((err) => err ? reject(err) : resolve()));

  const server = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'dev', '-p', String(port)], {
    env: { ...process.env, NEXT_TELEMETRY_DISABLED: '1' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let output = '';
  server.stdout.on('data', (data) => { output += data; });
  server.stderr.on('data', (data) => { output += data; });
  t.after(async () => {
    if (server.exitCode === null && server.signalCode === null) {
      server.kill();
      await once(server, 'exit');
    }
  });

  const base = `http://127.0.0.1:${port}`;
  let response;
  for (let i = 0; i < 200; i++) {
    if (server.exitCode !== null) assert.fail(`Next.js exited early: ${output}`);
    try {
      response = await fetch(base);
      break;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
  }
  assert.ok(response, `Next.js did not start: ${output}`);
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /<html lang="en"/);
  assert.match(html, /<title>American and Christian holidays<\/title>/);
  assert.match(html, /<meta name="description" content="Discover American and Christian holidays and the traditions that make them special\."/);
  assert.match(html, /<header[\s\S]*<nav aria-label="Holiday sections"[\s\S]*<ul id="holiday-nav">/);
  assert.match(html, /<main[\s\S]*<h1>American and Christian holidays<\/h1>[\s\S]*<div id="holidays">/);
  assert.match(html, /<footer[\s\S]*Celebrating American and Christian traditions/);

  const nav = html.match(/<ul id="holiday-nav">([\s\S]*?)<\/ul>/)[1];
  const links = [...nav.matchAll(/<a href="#holiday-(\d+)">([^<]+)<\/a>/g)];
  const sections = [...html.matchAll(/<section class="holiday-section" id="holiday-(\d+)" tabindex="-1" aria-labelledby="holiday-title-(\d+)">([\s\S]*?)<\/section>/g)];
  assert.equal(links.length, expected.length);
  assert.equal(sections.length, expected.length);
  assert.equal(new Set(sections.map((section) => section[1])).size, expected.length);
  for (const [i, [name, date, formatted]] of expected.entries()) {
    const [, id, titleId, content] = sections[i];
    assert.equal(links[i][1], id);
    assert.equal(links[i][2], name);
    assert.equal(titleId, id);
    assert.ok(content.includes(`<time dateTime="${date}">${formatted}</time>`));
    assert.ok(content.includes(`<h2 id="holiday-title-${id}">${name}</h2>`));
    assert.equal([...content.matchAll(/<p>[^<]+<\/p>/g)].length, 2, `${name} has description and traditions`);
  }
  assert.match(html, /Easter celebrates the resurrection of Jesus Christ/);
  assert.match(html, /families may also decorate trees, exchange gifts and share a meal/);

  const stylesheet = html.match(/<link rel="stylesheet" href="([^"]+)"/);
  assert.ok(stylesheet, 'page links to its styles');
  const css = await fetch(new URL(stylesheet[1].replaceAll('&amp;', '&'), base));
  assert.equal(css.status, 200);
  const styles = await css.text();
  assert.match(styles, /prefers-reduced-motion/);
  assert.match(styles, /\.holiday-section\s*\{[^}]*padding-block:/);
  assert.doesNotMatch(styles, /grid-template-columns|display:\s*grid/);
});
