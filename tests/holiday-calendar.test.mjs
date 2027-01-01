import test from 'node:test';
import assert from 'node:assert/strict';
import { serializeHolidayCalendar } from '../app/holiday-calendar.mjs';
import { createHolidayCalendarResponse } from '../app/holiday-calendar-response.js';

const fixture = (date = '2026-04-05', extras = {}) => ({
  id: 1, name: 'Easter', description: 'A spring holiday', date, ...extras,
});
const fixedTime = new Date('2026-01-02T03:04:05.678Z');

function unfoldCalendar(text) {
  assert.ok(text.endsWith('\r\n'));
  assert.doesNotMatch(text.replaceAll('\r\n', ''), /\n|\r/);
  const physical = text.slice(0, -2).split('\r\n');
  for (const line of physical) assert.ok(Buffer.byteLength(line, 'utf8') <= 75, `line is within limit: ${line}`);
  const unfolded = [];
  for (const line of physical) {
    if (line.startsWith(' ')) unfolded[unfolded.length - 1] += line.slice(1);
    else unfolded.push(line);
  }
  return unfolded;
}

function decodeText(value) {
  let decoded = '';
  for (let i = 0; i < value.length; i++) {
    if (value[i] === '\\') {
      const next = value[++i];
      decoded += next === 'n' ? '\n' : next;
    } else decoded += value[i];
  }
  return decoded;
}

test('serializes events in source order with stable IDs, UTC stamps, and all-day dates', () => {
  const records = [fixture(), fixture('2026-07-04', { id: 2, name: 'Independence Day' })];
  const result = unfoldCalendar(serializeHolidayCalendar(records, fixedTime));
  assert.deepEqual(result.slice(0, 3), [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Holiday Calendar//US Holidays//EN',
  ]);
  assert.equal(result.at(-1), 'END:VCALENDAR');
  assert.deepEqual(result.filter((line) => line.startsWith('UID:')), [
    'UID:1-20260405@holiday-calendar.local', 'UID:2-20260704@holiday-calendar.local',
  ]);
  assert.equal(result.filter((line) => line.startsWith('DTSTAMP:')).length, 2);
  assert.ok(result.includes('DTSTAMP:20260102T030405Z'));
  assert.ok(result.includes('DTSTART;VALUE=DATE:20260405'));
  assert.ok(result.includes('DTEND;VALUE=DATE:20260406'));
  assert.ok(result.indexOf('SUMMARY:Easter') < result.indexOf('SUMMARY:Independence Day'));
});

test('computes following days across year, month, and leap-day boundaries without local time', () => {
  for (const [date, end] of [
    ['2026-12-31', '20270101'], ['2028-02-28', '20280229'], ['2028-02-29', '20280301'],
  ]) {
    const lines = unfoldCalendar(serializeHolidayCalendar([fixture(date)], fixedTime));
    assert.ok(lines.includes(`DTEND;VALUE=DATE:${end}`));
  }
});

test('rejects impossible dates and invalid records, while allowing an empty calendar', () => {
  for (const date of ['2027-02-29', '2026-02-30', '2026-2-01', 'not-a-date']) {
    assert.throws(() => serializeHolidayCalendar([fixture(date)], fixedTime), /date/i);
  }
  for (const records of [
    [{ ...fixture(), id: undefined }], [{ ...fixture(), id: 0 }],
    [fixture(), fixture('2026-04-06', { id: 1 })],
    [{ ...fixture(), name: '  ' }], [{ ...fixture(), description: null }],
  ]) assert.throws(() => serializeHolidayCalendar(records, fixedTime));
  const empty = unfoldCalendar(serializeHolidayCalendar([], fixedTime));
  assert.equal(empty.filter((line) => line === 'BEGIN:VEVENT').length, 0);
  assert.equal(empty.at(-1), 'END:VCALENDAR');
});

test('UIDs do not depend on order or generation time', () => {
  const records = [fixture(), fixture('2026-07-04', { id: 2, name: 'July Fourth' })];
  const first = unfoldCalendar(serializeHolidayCalendar(records, fixedTime));
  const later = unfoldCalendar(serializeHolidayCalendar([...records].reverse(), new Date('2030-09-08T09:10:11Z')));
  assert.deepEqual(first.filter((line) => line.startsWith('UID:')).sort(), later.filter((line) => line.startsWith('UID:')).sort());
  assert.ok(first.includes('DTSTAMP:20260102T030405Z'));
  assert.ok(later.includes('DTSTAMP:20300908T091011Z'));
});

test('escapes text, folds by UTF-8 byte without splitting characters, and round-trips long text', () => {
  const name = `Name \\,;\n${'é🌷'.repeat(45)}`;
  const description = `Line one\\,;\r\nline two ${'🕯️ö'.repeat(40)}`;
  const lines = unfoldCalendar(serializeHolidayCalendar([fixture('2026-04-05', { name, description })], fixedTime));
  assert.equal(decodeText(lines.find((line) => line.startsWith('SUMMARY:')).slice(8)), name);
  assert.equal(decodeText(lines.find((line) => line.startsWith('DESCRIPTION:')).slice(12)), description.replace(/\r\n|\r|\n/g, '\n'));
});

test('calendar response reports serialization failures as plain 500 errors', async () => {
  const response = createHolidayCalendarResponse([{ ...fixture(), date: '2026-02-30' }], fixedTime);
  assert.equal(response.status, 500);
  assert.match(response.headers.get('content-type'), /^text\/plain/);
  assert.equal(response.headers.get('content-disposition'), null);
  assert.equal(await response.text(), 'Unable to generate holiday calendar.');
});

test('rejects dates and timestamps that cannot fit iCalendar four-digit years', () => {
  assert.throws(() => serializeHolidayCalendar([fixture('9999-12-31')], fixedTime));
  assert.throws(() => serializeHolidayCalendar([fixture()], new Date('+010000-01-01T00:00:00Z')));
  assert.throws(() => serializeHolidayCalendar([fixture()], new Date('-000001-01-01T00:00:00Z')));
  assert.match(serializeHolidayCalendar([fixture('9999-12-30')], fixedTime), /DTEND;VALUE=DATE:99991231\r\n/);
});
