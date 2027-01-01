import { serializeHolidayCalendar } from './holiday-calendar.mjs';

export function createHolidayCalendarHandler(records, serialize = serializeHolidayCalendar) {
  return function GET() {
    try {
      const calendar = serialize(records);
      return new Response(calendar, {
        status: 200,
        headers: {
          'Content-Type': 'text/calendar; charset=utf-8',
          'Content-Disposition': 'attachment; filename="holidays.ics"',
        },
      });
    } catch {
      return new Response('Unable to generate holiday calendar.', {
        status: 500,
        headers: { 'Content-Type': 'text/plain; charset=utf-8' },
      });
    }
  };
}
