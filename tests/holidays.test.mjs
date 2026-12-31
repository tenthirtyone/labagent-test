import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { parse } from 'parse5';

const holidays = JSON.parse(await readFile(new URL('../app/holidays.json', import.meta.url), 'utf8'));
let server;
let origin;
let document;
let output = '';

function elements(node, predicate) {
  return [
    ...(node.tagName && predicate(node) ? [node] : []),
    ...(node.childNodes || []).flatMap(child => elements(child, predicate)),
  ];
}
const attr = (node, name) => node.attrs?.find(attribute => attribute.name === name)?.value;
const text = node => node.nodeName === '#text' ? node.value : (node.childNodes || []).map(text).join('');
const byTag = (node, tag) => elements(node, element => element.tagName === tag);
const byId = (node, id) => elements(node, element => attr(element, 'id') === id);

before(async () => {
  const socket = createServer();
  await new Promise(resolve => socket.listen(0, '127.0.0.1', resolve));
  const port = socket.address().port;
  await new Promise(resolve => socket.close(resolve));
  origin = `http://127.0.0.1:${port}`;
  server = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'dev', '-H', '127.0.0.1', '-p', String(port)], {
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  server.stdout.on('data', chunk => { output += chunk; });
  server.stderr.on('data', chunk => { output += chunk; });

  const deadline = Date.now() + 60000;
  while (Date.now() < deadline) {
    if (server.exitCode !== null) throw new Error(`Next.js exited early:\n${output}`);
    try {
      const response = await fetch(origin);
      if (response.ok) {
        document = parse(await response.text());
        return;
      }
    } catch { /* Wait for the server to listen. */ }
    await delay(250);
  }
  throw new Error(`Next.js did not serve the landing page:\n${output}`);
});

after(async () => {
  if (server && server.exitCode === null) {
    server.kill();
    await new Promise(resolve => server.once('exit', resolve));
  }
});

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
    assert.ok(holiday.description);
    assert.ok(holiday.traditions);
  }
});

test('Next.js serves the landing page and metadata in the initial HTML', () => {
  assert.equal(attr(byTag(document, 'html')[0], 'lang'), 'en');
  assert.equal(text(byTag(document, 'title')[0]), 'American and Christian holidays');
  assert.equal(attr(elements(document, el => el.tagName === 'meta' && attr(el, 'name') === 'description')[0], 'content'),
    'Discover American and Christian holidays and the traditions that make them special.');
  assert.equal(text(byTag(document, 'h1')[0]), 'American and Christian holidays');
  assert.equal(byTag(document, 'header').length, 1);
  assert.equal(byTag(document, 'main').length, 1);
  assert.equal(byTag(document, 'footer').length, 1);
});

test('navigation links to labelled, focusable sections with dates and traditions', () => {
  const nav = byTag(byTag(document, 'header')[0], 'nav')[0];
  assert.equal(attr(nav, 'aria-label'), 'Holiday sections');
  const links = byTag(byId(nav, 'holiday-nav')[0], 'a');
  const sections = byTag(byId(byTag(document, 'main')[0], 'holidays')[0], 'section');
  assert.equal(links.length, holidays.length);
  assert.equal(sections.length, holidays.length);
  holidays.forEach((holiday, i) => {
    const section = sections[i];
    const titleId = `holiday-title-${holiday.id}`;
    assert.equal(attr(links[i], 'href'), `#holiday-${holiday.id}`);
    assert.equal(text(links[i]), holiday.name);
    assert.equal(attr(section, 'id'), `holiday-${holiday.id}`);
    assert.equal(attr(section, 'class'), 'holiday-section');
    assert.equal(attr(section, 'tabindex'), '-1');
    assert.equal(attr(section, 'aria-labelledby'), titleId);
    const time = byTag(section, 'time')[0];
    assert.equal(attr(time, 'datetime'), holiday.date);
    assert.equal(text(time), new Intl.DateTimeFormat('en', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(holiday.date)));
    assert.equal(attr(byTag(section, 'h2')[0], 'id'), titleId);
    assert.equal(text(byTag(section, 'h2')[0]), holiday.name);
    assert.deepEqual(byTag(section, 'p').map(text), [holiday.description, holiday.traditions]);
  });
});

test('the served stylesheet preserves stacked sections and reduced-motion support', async () => {
  const stylesheets = elements(document, el => el.tagName === 'link' && attr(el, 'rel') === 'stylesheet');
  assert.ok(stylesheets.length);
  const css = (await Promise.all(stylesheets.map(async link => {
    const response = await fetch(new URL(attr(link, 'href'), origin));
    assert.equal(response.status, 200);
    return response.text();
  }))).join('\n');
  assert.match(css, /\.holiday-section\s*\{[^}]*padding-block:/);
  assert.doesNotMatch(css, /grid-template-columns|display:\s*grid/);
  assert.match(css, /prefers-reduced-motion:\s*reduce/);
});
