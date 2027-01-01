import test from 'node:test';
import assert from 'node:assert/strict';
import { serializeHolidayCalendar } from '../app/holiday-calendar.mjs';
import { createHolidayCalendarHandler } from '../app/holiday-calendar-route.mjs';

const fixture = {
  id: 7,
  name: 'Easter, again; \u2728',
  description: 'Line one\\path, with; punctuation\nand a second line.',
  date: '2026-04-05',
};

function unfoldCalendar(calendar) {
  const physicalLines = calendar.slice(0, -2).split('\r\n');
  const logicalLines = [];
  for (const line of physicalLines) {
    if (line.startsWith(' ')) logicalLines[logicalLines.length - 1] += line.slice(1);
    else logicalLines.push(line);
  }
  return logicalLines;
}

function decodeText(value) {
  let result = '';
  for (let index = 0; index < value.length; index += 1) {
    if (value[index] !== '\\') {
      result += value[index];
      continue;
    }
    const escaped = value[++index];
    result += escaped === 'n' || escaped === 'N' ? '\n' : escaped;
  }
  return result;
}

function eventsFrom(calendar) {
  const lines = unfoldCalendar(calendar);
  const events = [];
  let event;
  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') event = {};
    else if (line === 'END:VEVENT') { events.push(event); event = undefined; }
    else if (event) {
      const separator = line.indexOf(':');
      event[line.slice(0, separator)] = line.slice(separator + 1);
    }
  }
  return events;
}

test('serializes source details as stable all-day events with injected UTC timestamps', () => {
  const records = [fixture];
  const first = serializeHolidayCalendar(records, { now: new Date('2026-01-02T03:04:05.678Z') });
  const second = serializeHolidayCalendar(records, { now: new Date('2027-05-06T07:08:09.000Z') });
  const event = eventsFrom(first)[0];
  const laterEvent = eventsFrom(second)[0];
  assert.match(first, /^BEGIN:VCALENDAR\r\nVERSION:2\.0\r\nPRODID:/);
  assert.ok(first.endsWith('END:VCALENDAR\r\n'));
  assert.match(first, /\r\nDTSTART;VALUE=DATE:20260405\r\n/);
  assert.match(first, /\r\nDTEND;VALUE=DATE:20260406\r\n/);
  assert.equal(event['SUMMARY'], 'Easter\\, again\\; ✨');
  assert.equal(decodeText(event['SUMMARY']), fixture.name);
  assert.equal(decodeText(event['DESCRIPTION']), fixture.description);
  assert.equal(event['DTSTAMP'], '20260102T030405Z');
  assert.equal(laterEvent['UID'], event['UID']);
  assert.equal(laterEvent['DTSTAMP'], '20270506T070809Z');
  const reordered = serializeHolidayCalendar([{ ...fixture, id: 9 }, { ...fixture, id: 7 }], { now: new Date(0) });
  assert.equal(eventsFrom(reordered)[1]['UID'], event['UID']);
  assert.equal(eventsFrom(serializeHolidayCalendar([{ ...fixture, id: 8 }, { ...fixture, id: 9 }], { now: new Date(0) }))[1]['UID'], '9-20260405@holiday-calendar.local');
});

test('calendar-day arithmetic covers month, year, leap-day boundaries independent of timezone', () => {
  for (const [date, expectedEnd] of [
    ['2026-12-31', '20270101'],
    ['2028-02-28', '20280229'],
    ['2028-02-29', '20280301'],
    ['0001-01-01', '00010102'],
  ]) {
    const event = eventsFrom(serializeHolidayCalendar([{ ...fixture, date }], { now: new Date(0) }))[0];
    assert.equal(event['DTEND;VALUE=DATE'], expectedEnd);
  }
});

test('validates input records and calendar dates; empty input is a valid calendar', () => {
  for (const date of ['2027-02-29', '2026-02-30', '2026-2-03', 'not-a-date']) {
    assert.throws(() => serializeHolidayCalendar([{ ...fixture, date }]), /date/i, date);
  }
  const invalidRecords = [
    [{ ...fixture, id: 0 }],
    [{ ...fixture, id: '7' }],
    [{ ...fixture }, { ...fixture }],
    [{ ...fixture, name: '  ' }],
    [{ ...fixture, description: undefined }],
  ];
  for (const records of invalidRecords) assert.throws(() => serializeHolidayCalendar(records));
  const empty = serializeHolidayCalendar([], { now: new Date(0) });
  assert.match(empty, /BEGIN:VCALENDAR/);
  assert.equal(eventsFrom(empty).length, 0);
});

test('folds UTF-8 content lines to at most 75 bytes and keeps UTF-8 characters intact', () => {
  const name = '✨é'.repeat(100) + ',;\\';
  const description = `before\nBEGIN:VEVENT\r${'漢字'.repeat(100)}`;
  const output = serializeHolidayCalendar([{ ...fixture, name, description }], { now: new Date(0) });
  const physicalLines = output.slice(0, -2).split('\r\n');
  assert.ok(physicalLines.every((line) => Buffer.byteLength(line, 'utf8') <= 75));
  assert.ok(physicalLines.slice(1).filter((line) => line.startsWith(' ')).every((line) => Buffer.byteLength(line, 'utf8') <= 75));
  const event = eventsFrom(output)[0];
  assert.equal(decodeText(event['SUMMARY']), name);
  assert.equal(decodeText(event['DESCRIPTION']), description.replace(/\r\n|\r|\n/g, '\n'));
  assert.equal(eventsFrom(output).length, 1);
});

test('route responds with attachment headers and converts serialization failures to plain 500', async () => {
  const success = await createHolidayCalendarHandler([fixture], (records) => serializeHolidayCalendar(records, { now: new Date(0) }))();
  assert.equal(success.status, 200);
  assert.equal(success.headers.get('content-type'), 'text/calendar; charset=utf-8');
  assert.match(success.headers.get('content-disposition'), /attachment; filename="holidays\.ics"/);
  const failure = await createHolidayCalendarHandler([], () => { throw new Error('private details'); })();
  assert.equal(failure.status, 500);
  assert.equal(failure.headers.get('content-type'), 'text/plain; charset=utf-8');
  assert.equal(await failure.text(), 'Unable to generate holiday calendar.');
});

test('rejects text that cannot be represented in an iCalendar TEXT value', () => {
  for (const text of ['bad\u0000text', 'bad\u000btext', 'bad\u007ftext', 'bad\ud800text', 'bad\udc00text']) {
    for (const field of ['name', 'description']) {
      assert.throws(() => serializeHolidayCalendar([{ ...fixture, [field]: text }]), /text/i, `${field}: ${JSON.stringify(text)}`);
    }
  }
  const event = eventsFrom(serializeHolidayCalendar([{ ...fixture, description: 'tab\t and emoji 😀' }]))[0];
  assert.equal(decodeText(event.DESCRIPTION), 'tab\t and emoji 😀');
});

test('rejects generation timestamps outside the four-digit calendar year range', () => {
  for (const now of [new Date('+010000-01-01T00:00:00Z'), new Date('-000001-01-01T00:00:00Z')]) {
    assert.throws(() => serializeHolidayCalendar([fixture], { now }), /generation time/i);
  }
});
