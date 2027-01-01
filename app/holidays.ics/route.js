import { holidays } from '../holidays';
import { createHolidayCalendarHandler } from '../holiday-calendar-route.mjs';

export const GET = createHolidayCalendarHandler(holidays);
