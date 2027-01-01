/** Return holidays whose name or description contains the trimmed query. */
export function searchHolidays(holidays, query) {
  const normalizedQuery = (typeof query === 'string' ? query : '').trim().toLowerCase();
  if (!normalizedQuery) return holidays;

  return holidays.filter((holiday) => (
    holiday.name.toLowerCase().includes(normalizedQuery)
    || holiday.description.toLowerCase().includes(normalizedQuery)
  ));
}
