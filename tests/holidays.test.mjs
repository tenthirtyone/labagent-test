import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const html = readFileSync('index.html', 'utf8');
const dataMatch = html.match(/<script id="holiday-data" type="application\/json">\s*([\s\S]*?)\s*<\/script>/);
assert.ok(dataMatch, 'page must contain embedded holiday data');
const holidays = JSON.parse(dataMatch[1]);
const scriptMatch = html.match(/<script>\s*([\s\S]*?)\s*<\/script>/);
assert.ok(scriptMatch, 'page must contain its rendering script');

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
  assert.doesNotMatch(html, /Lunar New Year|Holi\b|Bastille Day|Saint Lucia/i);
});

test('holiday sections are stacked rather than displayed in a card grid', () => {
  assert.match(html, /id="holidays"/);
  assert.match(html, /\.holiday-section\s*\{[^}]*padding-block:/);
  assert.doesNotMatch(html, /grid-template-columns|display:\s*grid/);
});

test('renders linked, labelled holiday sections without fetching or polling', () => {
  const sections = { replaceChildren(...children) { this.children = children; } };
  const nav = { replaceChildren(...items) { this.items = items; } };
  runInNewContext(scriptMatch[1], {
    document: {
      querySelector: selector => ({ '#holidays': sections, '#holiday-nav': nav, '#holiday-data': { textContent: dataMatch[1] } })[selector],
      createElement: tag => ({ tag, setAttribute(name, value) { this[name] = value; }, append(...children) { this.children = children; } }),
    },
    fetch: () => assert.fail('page must not fetch holiday data'),
    setTimeout: () => assert.fail('page must not poll for holiday data'),
  });
  assert.equal(sections.children.length, holidays.length);
  assert.equal(nav.items.length, holidays.length);
  assert.equal(new Set(sections.children.map(section => section.id)).size, holidays.length);
  sections.children.forEach((section, i) => {
    assert.equal(section.tag, 'section');
    assert.equal(section.className, 'holiday-section');
    assert.equal(section.id, `holiday-${holidays[i].id}`);
    assert.equal(section.tabIndex, -1, 'fragment targets must accept focus without adding tab stops');
    assert.equal(section['aria-labelledby'], `holiday-title-${holidays[i].id}`);
    assert.equal(nav.items[i].tag, 'li');
    const [link] = nav.items[i].children;
    assert.equal(link.tag, 'a');
    assert.equal(link.href, `#${section.id}`);
    assert.equal(link.textContent, holidays[i].name);
    const [date, title, description, traditions] = section.children;
    assert.equal(section.children.length, 4);
    assert.equal(date.tag, 'time');
    assert.equal(date.dateTime, holidays[i].date);
    assert.equal(date.textContent, new Intl.DateTimeFormat('en', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(holidays[i].date)));
    assert.equal(title.tag, 'h2');
    assert.equal(title.id, section['aria-labelledby']);
    assert.equal(title.textContent, holidays[i].name);
    assert.equal(description.tag, 'p');
    assert.equal(description.textContent, holidays[i].description);
    assert.equal(traditions.tag, 'p');
    assert.equal(traditions.textContent, holidays[i].traditions);
  });
});

test('page has no external scripts or separate JSON file', () => {
  assert.doesNotMatch(html, /<script\b[^>]*\bsrc\s*=/i);
  assert.equal(existsSync('holidays.json'), false);
});

test('page provides header navigation, main content and a footer', () => {
  assert.match(html, /<header\b[\s\S]*<nav\b[^>]*aria-label="Holiday sections"[\s\S]*id="holiday-nav"[\s\S]*<\/nav>[\s\S]*<\/header>/);
  assert.match(html, /<main\b[\s\S]*id="holidays"[\s\S]*<\/main>/);
  assert.match(html, /<footer\b[\s\S]*<\/footer>/);
  assert.match(html, /<h1>American and Christian holidays<\/h1>/);
});
