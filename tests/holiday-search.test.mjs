import test from 'node:test';
import assert from 'node:assert/strict';
import { searchHolidays } from '../app/holiday-search.mjs';

const holidays = [
  { id: 1, name: 'Easter', description: 'Celebrates resurrection.' },
  { id: 2, name: 'A Spring Festival', description: 'A joyful gathering.' },
  { id: 3, name: 'Christmas', description: 'A winter celebration.' },
];

test('search matches name or description case-insensitively in original order', () => {
  assert.deepEqual(searchHolidays(holidays, '  eAsTeR  '), [holidays[0]]);
  assert.deepEqual(searchHolidays(holidays, 'RESURRECTION'), [holidays[0]]);
  assert.deepEqual(searchHolidays(holidays, 'spring'), [holidays[1]]);
  assert.deepEqual(searchHolidays(holidays, 'a'), holidays);
});

test('missing-like blank input returns all records and does not mutate records', () => {
  const original = structuredClone(holidays);
  const result = searchHolidays(holidays, '   ');
  assert.equal(result, holidays);
  assert.deepEqual(holidays, original);

  const frozenRecords = Object.freeze(holidays.map((holiday) => Object.freeze({ ...holiday })));
  assert.deepEqual(searchHolidays(frozenRecords, 'RESURRECTION'), [frozenRecords[0]]);
  assert.deepEqual(frozenRecords, original);
});

test('query characters are literal substrings, not regular expressions', () => {
  assert.deepEqual(searchHolidays(holidays, '.*'), []);
  const records = [{ id: 4, name: 'Regex .* is literal', description: 'Example' }];
  assert.deepEqual(searchHolidays(records, '.*'), records);
});
