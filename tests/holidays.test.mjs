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

const expected = [
  { id: 73, name: 'Lunar New Year', description: 'Families gather for reunion dinners and hang red lanterns to welcome the new year.', date: '2026-02-17' },
  { id: 28, name: 'Holi', description: 'Clouds of bright powder fill the streets during this Hindu festival of colors.', date: '2026-03-04' },
  { id: 95, name: 'Bastille Day', description: 'France marks its national day with parades, neighborhood dances and fireworks.', date: '2026-07-14' },
  { id: 41, name: 'Halloween', description: 'Carved pumpkins light the way for costumed trick-or-treaters on their evening rounds.', date: '2026-10-31' },
  { id: 16, name: 'Saint Lucia’s Day', description: 'Candlelit processions and saffron buns brighten the long winter nights in Sweden.', date: '2026-12-13' },
];

test('the page preserves all holiday records in their original order', () => {
  assert.deepEqual(holidays, expected);
});

test('page declares two columns on the card container', () => {
  assert.match(html, /id="holidays"/);
  const css = html.match(/#holidays\s*\{([^}]+)\}/)[1];
  assert.match(css, /display:\s*grid/);
  assert.match(css, /grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/);
});

test('renders linked holiday cards without fetching or polling', () => {
  const grid = { replaceChildren(...cards) { this.cards = cards; } };
  const nav = { replaceChildren(...items) { this.items = items; } };
  runInNewContext(scriptMatch[1], {
    document: {
      querySelector: selector => ({ '#holidays': grid, '#holiday-nav': nav, '#holiday-data': { textContent: dataMatch[1] } })[selector],
      createElement: tag => ({ tag, setAttribute(name, value) { this[name] = value; }, append(...children) { this.children = children; } }),
    },
    fetch: () => assert.fail('page must not fetch holiday data'),
    setTimeout: () => assert.fail('page must not poll for holiday data'),
  });
  assert.equal(grid.cards.length, holidays.length);
  assert.equal(nav.items.length, holidays.length);
  assert.equal(new Set(grid.cards.map(card => card.id)).size, holidays.length);
  grid.cards.forEach((card, i) => {
    assert.equal(card.tag, 'article');
    assert.equal(card.id, `holiday-${holidays[i].id}`);
    assert.equal(card.tabIndex, -1, 'fragment targets must accept focus without adding tab stops');
    assert.equal(card['aria-labelledby'], `holiday-title-${holidays[i].id}`);
    assert.equal(nav.items[i].tag, 'li');
    const [link] = nav.items[i].children;
    assert.equal(link.tag, 'a');
    assert.equal(link.href, `#${card.id}`);
    assert.equal(link.textContent, holidays[i].name);
    const [date, title, description] = card.children;
    assert.equal(date.tag, 'time');
    assert.equal(date.dateTime, holidays[i].date);
    assert.equal(date.textContent, new Intl.DateTimeFormat('en', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(holidays[i].date)));
    assert.equal(title.tag, 'h2');
    assert.equal(title.id, card['aria-labelledby']);
    assert.equal(title.textContent, holidays[i].name);
    assert.equal(description.tag, 'p');
    assert.equal(description.textContent, holidays[i].description);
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
  assert.equal(holidays.length, 5);
});
