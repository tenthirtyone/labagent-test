import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const holidays = JSON.parse(readFileSync('holidays.json', 'utf8'));
const html = readFileSync('index.html', 'utf8');
const script = readFileSync('holidays.js', 'utf8');

test('five distinct holidays with complete records, including Halloween', () => {
  assert.equal(holidays.length, 5);
  assert.equal(new Set(holidays.map(h => h.id)).size, 5);
  assert.equal(new Set(holidays.map(h => h.name)).size, 5);
  for (const holiday of holidays) {
    assert.ok(holiday.id != null);
    assert.ok(holiday.name.trim());
    assert.ok(holiday.description.trim());
    assert.equal(new Date(holiday.date).toISOString().slice(0, 10), holiday.date);
  }
  assert.match(holidays.find(h => h.name === 'Halloween').date, /-10-31$/);
});

test('page loads the script and declares two columns on the card container', () => {
  assert.match(html, /<script src="holidays.js" defer>/);
  assert.match(html, /id="holidays"/);
  const css = html.match(/#holidays\s*\{([^}]+)\}/)[1];
  assert.match(css, /display:\s*grid/);
  assert.match(css, /grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/);
});

// Keep the same DOM while advancing the page's scheduled timers.
async function openPage(data) {
  const timers = [];
  const grid = { replaceChildren(...cards) { this.cards = cards; } };
  await runInNewContext(script, {
    document: {
      querySelector: selector => selector === '#holidays' ? grid : null,
      createElement: tag => ({ tag, append(...children) { this.children = children; } }),
    },
    setTimeout: callback => timers.push(callback),
    fetch: async url => ({ ok: url === 'holidays.json', json: async () => data }),
  });
  return {
    grid,
    async tick(nextData) {
      data = nextData;
      const callback = timers.shift();
      assert.ok(callback, 'expected a scheduled check');
      await callback();
    },
  };
}

test('renders each JSON entry as a card with its date, name and description', async () => {
  const { grid } = await openPage(holidays);
  const cards = grid.cards;
  assert.equal(cards.length, holidays.length);
  cards.forEach((card, i) => {
    assert.equal(card.tag, 'article');
    const [date, title, description] = card.children;
    assert.equal(date.dateTime, holidays[i].date);
    assert.ok(date.textContent);
    assert.equal(title.textContent, holidays[i].name);
    assert.equal(description.textContent, holidays[i].description);
  });
});

test('an open page polls repeatedly and replaces cards only when JSON changes', async () => {
  const { grid, tick } = await openPage(holidays);
  const original = grid.cards;
  await tick(structuredClone(holidays));
  assert.equal(grid.cards, original);

  await tick([{ id: 12, name: 'New Year', description: 'Celebrate!', date: '2027-01-01' }]);
  const cards = grid.cards;
  assert.equal(cards.length, 1);
  const [date, title, description] = cards[0].children;
  assert.equal(date.textContent, 'January 1, 2027');
  assert.equal(title.textContent, 'New Year');
  assert.equal(description.textContent, 'Celebrate!');

  await tick(holidays);
  assert.equal(grid.cards.length, 5);
});
