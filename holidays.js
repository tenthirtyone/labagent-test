const grid = document.querySelector('#holidays');
const dateFormat = new Intl.DateTimeFormat('en', { dateStyle: 'long', timeZone: 'UTC' });

function holidayCard(holiday) {
  const card = document.createElement('article');
  const date = document.createElement('time');
  date.dateTime = holiday.date;
  date.textContent = dateFormat.format(new Date(holiday.date));
  const title = document.createElement('h2');
  title.textContent = holiday.name;
  const description = document.createElement('p');
  description.textContent = holiday.description;
  card.append(date, title, description);
  return card;
}

let lastSnapshot;

async function loadHolidays() {
  try {
    const response = await fetch('holidays.json', { cache: 'no-store' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const holidays = await response.json();
    const snapshot = JSON.stringify(holidays);
    if (snapshot !== lastSnapshot) {
      grid.replaceChildren(...holidays.map(holidayCard));
      lastSnapshot = snapshot;
    }
  } catch (error) {
    if (!lastSnapshot) grid.textContent = 'Could not load holidays. Retrying…';
    console.error(error);
  } finally {
    setTimeout(loadHolidays, 5000);
  }
}

loadHolidays();
