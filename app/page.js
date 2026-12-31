import holidays from './holidays.json';

const dateFormat = new Intl.DateTimeFormat('en', {
  dateStyle: 'long',
  timeZone: 'UTC',
});

export default function Home() {
  return (
    <>
      <header className="site-header">
        <div className="container header-inner">
          <p className="brand">Holiday calendar</p>
          <nav aria-label="Holiday sections">
            <ul id="holiday-nav">
              {holidays.map((holiday) => (
                <li key={holiday.id}><a href={`#holiday-${holiday.id}`}>{holiday.name}</a></li>
              ))}
            </ul>
          </nav>
        </div>
      </header>
      <main className="container">
        <div className="hero">
          <p className="eyebrow">A year of celebrations · 2026</p>
          <h1>American and Christian holidays</h1>
          <p className="intro">Explore American and Christian celebrations, their meaning, and the traditions that bring people together.</p>
        </div>
        <div className="collection">
          <div id="holidays">
            {holidays.map((holiday) => (
              <section
                key={holiday.id}
                className="holiday-section"
                id={`holiday-${holiday.id}`}
                tabIndex={-1}
                aria-labelledby={`holiday-title-${holiday.id}`}
              >
                <time dateTime={holiday.date}>{dateFormat.format(new Date(holiday.date))}</time>
                <h2 id={`holiday-title-${holiday.id}`}>{holiday.name}</h2>
                <p>{holiday.description}</p>
                <p>{holiday.traditions}</p>
              </section>
            ))}
          </div>
        </div>
      </main>
      <footer>
        <div className="container"><p>Holiday calendar · Celebrating American and Christian traditions</p></div>
      </footer>
    </>
  );
}
