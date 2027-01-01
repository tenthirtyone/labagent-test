const PRODUCT_ID = '-//Holiday Calendar//Holiday Calendar//EN';
const CONTENT_LINE_LIMIT = 75;

function validateDate(date) {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new TypeError('Holiday dates must use YYYY-MM-DD format.');
  }

  const [year, month, day] = date.split('-').map(Number);
  const leapYear = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const daysByMonth = [31, leapYear ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (year === 0 || month < 1 || month > 12 || day < 1 || day > daysByMonth[month - 1]) {
    throw new RangeError(`Invalid calendar date: ${date}`);
  }
  return { year, month, day };
}

function validateRecords(records) {
  if (!Array.isArray(records)) throw new TypeError('Holidays must be provided as an array.');

  const ids = new Set();
  return records.map((record) => {
    if (!record || typeof record !== 'object' || !Number.isSafeInteger(record.id) || record.id <= 0) {
      throw new TypeError('Each holiday must have a positive safe-integer ID.');
    }
    if (ids.has(record.id)) throw new TypeError(`Duplicate holiday ID: ${record.id}`);
    ids.add(record.id);
    if (typeof record.name !== 'string' || record.name.trim() === '') {
      throw new TypeError('Each holiday must have a non-blank name.');
    }
    if (typeof record.description !== 'string') {
      throw new TypeError('Each holiday must have a string description.');
    }
    // RFC 5545 content lines cannot carry control characters other than tabs
    // and escaped newlines, or lone UTF-16 surrogates that are not valid UTF-8.
    for (const text of [record.name, record.description]) {
      if (/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f\ud800-\udfff]/u.test(text)) {
        throw new TypeError('Holiday text contains characters that cannot be represented in iCalendar.');
      }
    }
    const parsedDate = validateDate(record.date);
    return { id: record.id, name: record.name, description: record.description, date: record.date, parsedDate };
  });
}

function nextCalendarDay({ year, month, day }) {
  const leapYear = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const daysByMonth = [31, leapYear ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (day < daysByMonth[month - 1]) return `${pad(year, 4)}${pad(month)}${pad(day + 1)}`;
  if (month < 12) return `${pad(year, 4)}${pad(month + 1)}01`;
  if (year === 9999) throw new RangeError('Holiday date has no representable following calendar day.');
  return `${pad(year + 1, 4)}0101`;
}

function pad(value, width = 2) {
  return String(value).padStart(width, '0');
}

function escapeText(value) {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function foldContentLine(line) {
  const physicalLines = [];
  let current = '';
  let byteLength = 0;

  for (const character of line) {
    const characterBytes = Buffer.byteLength(character, 'utf8');
    if (byteLength + characterBytes > CONTENT_LINE_LIMIT) {
      physicalLines.push(current);
      current = ' ';
      byteLength = 1;
    }
    current += character;
    byteLength += characterBytes;
  }
  physicalLines.push(current);
  return physicalLines.join('\r\n');
}

function formatTimestamp(now) {
  const date = now instanceof Date ? now : new Date(now);
  if (!Number.isFinite(date.getTime()) || date.getUTCFullYear() < 1 || date.getUTCFullYear() > 9999) {
    throw new TypeError('Generation time must be a valid date with a four-digit year.');
  }
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

/** Serialize holiday records into an RFC 5545 iCalendar document. */
export function serializeHolidayCalendar(records, { now = new Date() } = {}) {
  const generationTime = formatTimestamp(now);
  const validated = validateRecords(records);
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    `PRODID:${PRODUCT_ID}`,
    'CALSCALE:GREGORIAN',
  ];

  for (const holiday of validated) {
    const start = holiday.date.replace(/-/g, '');
    lines.push(
      'BEGIN:VEVENT',
      `UID:${holiday.id}-${start}@holiday-calendar.local`,
      `DTSTAMP:${generationTime}`,
      `DTSTART;VALUE=DATE:${start}`,
      `DTEND;VALUE=DATE:${nextCalendarDay(holiday.parsedDate)}`,
      `SUMMARY:${escapeText(holiday.name)}`,
      `DESCRIPTION:${escapeText(holiday.description)}`,
      'END:VEVENT',
    );
  }

  lines.push('END:VCALENDAR');
  return `${lines.map(foldContentLine).join('\r\n')}\r\n`;
}
