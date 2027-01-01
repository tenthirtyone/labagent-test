const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const encoder = new TextEncoder();

function validateDate(value) {
  if (typeof value !== 'string') throw new TypeError('Holiday dates must be strings.');
  const match = DATE_PATTERN.exec(value);
  if (!match) throw new TypeError(`Invalid holiday date: ${value}`);
  const [, yearText, monthText, dayText] = match;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const daysInMonth = [31, year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0) ? 29 : 28,
    31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  if (!daysInMonth || day < 1 || day > daysInMonth) throw new TypeError(`Invalid holiday date: ${value}`);
  return { year, month, day };
}

function nextCalendarDay(value) {
  let { year, month, day } = validateDate(value);
  const daysInMonth = [31, year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0) ? 29 : 28,
    31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  day += 1;
  if (day > daysInMonth[month - 1]) {
    day = 1;
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
  }
  if (year > 9999) throw new TypeError('Holiday end date exceeds the iCalendar year range.');
  return `${String(year).padStart(4, '0')}${String(month).padStart(2, '0')}${String(day).padStart(2, '0')}`;
}

function compactDate(value) {
  const { year, month, day } = validateDate(value);
  return `${String(year).padStart(4, '0')}${String(month).padStart(2, '0')}${String(day).padStart(2, '0')}`;
}

function validateRecords(records) {
  if (!Array.isArray(records)) throw new TypeError('Holiday records must be an array.');
  const seenIds = new Set();
  for (const record of records) {
    if (!record || typeof record !== 'object') throw new TypeError('Each holiday must be an object.');
    if (!Number.isSafeInteger(record.id) || record.id < 1) throw new TypeError('Holiday IDs must be positive safe integers.');
    if (seenIds.has(record.id)) throw new TypeError(`Duplicate holiday ID: ${record.id}`);
    seenIds.add(record.id);
    if (typeof record.name !== 'string' || record.name.trim().length === 0) throw new TypeError('Holiday names must not be blank.');
    if (typeof record.description !== 'string') throw new TypeError('Holiday descriptions must be strings.');
    if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(record.name) || /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(record.description)) {
      throw new TypeError('Holiday text cannot contain unsupported control characters.');
    }
    validateDate(record.date);
  }
}

function escapeText(value) {
  return value.replace(/\\/g, '\\\\').replace(/\r\n|\r|\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
}

function foldLine(line) {
  const physicalLines = [];
  let current = '';
  let bytes = 0;
  for (const character of line) {
    const width = encoder.encode(character).length;
    if (bytes + width > 75) {
      physicalLines.push(current);
      current = ' ';
      bytes = 1;
    }
    current += character;
    bytes += width;
  }
  physicalLines.push(current);
  return physicalLines.join('\r\n');
}

function timestamp(value) {
  const date = value instanceof Date ? new Date(value.getTime()) : new Date(value);
  if (!Number.isFinite(date.getTime())) throw new TypeError('Generation time must be a valid date.');
  const iso = date.toISOString();
  if (!/^\d{4}-/.test(iso)) throw new TypeError('Generation time exceeds the iCalendar year range.');
  return iso.replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

/** Serialize stored holiday records as an RFC 5545 iCalendar document. */
export function serializeHolidayCalendar(records, generatedAt = new Date()) {
  validateRecords(records);
  const stamp = timestamp(generatedAt);
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Holiday Calendar//US Holidays//EN'];
  for (const holiday of records) {
    lines.push(
      'BEGIN:VEVENT',
      `UID:${holiday.id}-${compactDate(holiday.date)}@holiday-calendar.local`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${compactDate(holiday.date)}`,
      `DTEND;VALUE=DATE:${nextCalendarDay(holiday.date)}`,
      `SUMMARY:${escapeText(holiday.name)}`,
      `DESCRIPTION:${escapeText(holiday.description)}`,
      'END:VEVENT',
    );
  }
  lines.push('END:VCALENDAR');
  return `${lines.map(foldLine).join('\r\n')}\r\n`;
}
