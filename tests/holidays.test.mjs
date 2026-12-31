import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { spawn } from 'node:child_process';
import { parse } from 'parse5';

const holidays = JSON.parse(await readFile(new URL('../data/holidays.json', import.meta.url), 'utf8'));
let server;
let baseUrl;
let document;
let output = '';

function descendants(node) {
  return [node, ...(node.childNodes || []).flatMap(descendants)];
}
function attr(node, name) {
  return node.attrs?.find(attribute => attribute.name === name)?.value;
}
function text(node) {
  return descendants(node).filter(child => child.nodeName === '#text').map(child => child.value).join('');
}
function find(node, predicate) {
  return descendants(node).find(predicate);
}

before(async () => {
  const listener = createServer();
  await new Promise(resolve => listener.listen(0, '127.0.0.1', resolve));
  const port = listener.address().port;
  await new Promise((resolve, reject) => listener.close(error => error ? reject(error) : resolve()));
  baseUrl = `http://127.0.0.1:${port}`;
  server = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'dev', '--hostname', '127.0.0.1', '--port', String(port)], {
    env: { ...process.env, NEXT_TELEMETRY_DISABLED: '1' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  server.stdout.on('data', chunk => { output += chunk; });
  server.stderr.on('data', chunk => { output += chunk; });
  const deadline = Date.now() + 60000;
  while (Date.now() < deadline) {
    if (server.exitCode !== null) throw new Error(`Next.js exited early: ${output}`);
    try {
      const response = await fetch(baseUrl);
      assert.equal(response.status, 200, `landing page returned ${response.status}`);
      document = parse(await response.text());
      return;
    } catch (error) {
      if (error instanceof assert.AssertionError) throw error;
      await new Promise(resolve => setTimeout(resolve, 250));
    }
  }
  throw new Error(`Next.js did not start: ${output}`);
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
    assert.ok(holiday.description, `${holiday.name} needs a description`);
    assert.ok(holiday.traditions, `${holiday.name} needs a traditions paragraph`);
  }
});

test('the Next.js landing page renders linked and labelled holiday sections in its HTML', () => {
  const header = find(document, node => node.tagName === 'header');
  const main = find(document, node => node.tagName === 'main');
  assert.ok(header && main && find(document, node => node.tagName === 'footer'));
  assert.equal(text(find(main, node => node.tagName === 'h1')), 'American and Christian holidays');
  const nav = find(header, node => node.tagName === 'nav' && attr(node, 'aria-label') === 'Holiday sections');
  assert.ok(nav);
  const links = descendants(nav).filter(node => node.tagName === 'a');
  const collection = find(main, node => attr(node, 'id') === 'holidays');
  assert.ok(collection);
  const sections = descendants(collection).filter(node => node.tagName === 'section');
  assert.equal(sections.length, holidays.length);
  assert.equal(links.length, holidays.length);
  holidays.forEach((holiday, i) => {
    const section = sections[i];
    assert.equal(attr(section, 'id'), `holiday-${holiday.id}`);
    assert.equal(attr(section, 'class'), 'holiday-section');
    assert.equal(attr(section, 'tabindex'), '-1');
    assert.equal(attr(section, 'aria-labelledby'), `holiday-title-${holiday.id}`);
    assert.equal(attr(links[i], 'href'), `#holiday-${holiday.id}`);
    assert.equal(text(links[i]), holiday.name);
    const children = section.childNodes.filter(node => node.tagName);
    assert.deepEqual(children.map(node => node.tagName), ['time', 'h2', 'p', 'p']);
    assert.equal(attr(children[0], 'datetime'), holiday.date);
    assert.equal(text(children[0]), new Intl.DateTimeFormat('en', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(holiday.date)));
    assert.equal(attr(children[1], 'id'), `holiday-title-${holiday.id}`);
    assert.equal(text(children[1]), holiday.name);
    assert.equal(text(children[2]), holiday.description);
    assert.equal(text(children[3]), holiday.traditions);
  });
});

test('the landing page serves its metadata and responsive stacked styling', async () => {
  assert.equal(attr(find(document, node => node.tagName === 'html'), 'lang'), 'en');
  assert.equal(text(find(document, node => node.tagName === 'title')), 'American and Christian holidays');
  assert.match(attr(find(document, node => node.tagName === 'meta' && attr(node, 'name') === 'description'), 'content'), /Discover American and Christian holidays/);
  const stylesheet = find(document, node => node.tagName === 'link' && attr(node, 'rel') === 'stylesheet');
  assert.ok(stylesheet);
  const response = await fetch(new URL(attr(stylesheet, 'href'), baseUrl));
  assert.equal(response.status, 200);
  const css = await response.text();
  assert.match(css, /\.holiday-section\s*\{[^}]*padding-block:/);
  assert.match(css, /prefers-reduced-motion/);
  assert.doesNotMatch(css, /grid-template-columns|display:\s*grid/);
});
