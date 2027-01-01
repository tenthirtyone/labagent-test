import { holidays } from '../holidays';
import { createHolidayCalendarResponse } from '../holiday-calendar-response';

export function GET() {
  return createHolidayCalendarResponse(holidays);
}
