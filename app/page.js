import { holidays } from './holidays';
import { searchHolidays } from './holiday-search.mjs';

const dateFormat = new Intl.DateTimeFormat('en', { dateStyle: 'long', timeZone: 'UTC' });

export default async function Home({ searchParams }) {
  const params = await searchParams;
  const submittedQuery = Array.isArray(params?.q) ? params.q[0] : params?.q;
  const query = typeof submittedQuery === 'string' ? submittedQuery : '';
  const matchingHolidays = searchHolidays(holidays, query);

  return (
    <>
      <a className="skip-link" href="#main-content">Skip to content</a>
      <header className="site-header">
        <div className="container header-inner">
          <p className="brand">Holiday calendar</p>
          <nav aria-label="Holiday sections">
            <ul id="holiday-nav">
              {matchingHolidays.map((holiday) => (
                <li key={holiday.id}><a href={`#holiday-${holiday.id}`}>{holiday.name}</a></li>
              ))}
            </ul>
          </nav>
        </div>
      </header>
      <main className="container" id="main-content" tabIndex={-1}>
        <div className="hero">
          <p className="eyebrow">A year of celebrations · 2026</p>
          <h1>American and Christian holidays</h1>
          <p className="intro">Explore American and Christian celebrations, their meaning, and the traditions that bring people together.</p>
          <p><a href="/holidays.ics">Download holiday calendar</a></p>
        </div>
        <section className="holiday-search" aria-label="Search holidays">
          <form action="/" method="get">
            <label htmlFor="holiday-query">Search holidays</label>
            <div className="search-controls">
              <input id="holiday-query" type="search" name="q" defaultValue={query} />
              <button type="submit">Search</button>
            </div>
          </form>
          <p className="search-result-count" aria-live="polite">{matchingHolidays.length} {matchingHolidays.length === 1 ? 'holiday' : 'holidays'} found</p>
          <a className="clear-search" href="/">Clear search</a>
        </section>
        <div className="collection">
          <div id="holidays">
            {matchingHolidays.length === 0 ? <p className="no-holidays">No holidays found</p> : matchingHolidays.map((holiday) => (
              <section className="holiday-section" id={`holiday-${holiday.id}`} tabIndex={-1} aria-labelledby={`holiday-title-${holiday.id}`} key={holiday.id}>
                <div className={`holiday-card theme-${holiday.theme}`}>
                  <div className="holiday-story">
                    <span className="holiday-kicker">{holiday.kicker}</span>
                    <time dateTime={holiday.date}>{dateFormat.format(new Date(holiday.date))}</time>
                    <h2 id={`holiday-title-${holiday.id}`}>{holiday.name}</h2>
                    <p>{holiday.description}</p>
                    <p>{holiday.traditions}</p>
                    <p className="holiday-summary">{holiday.summary}</p>
                    <a className="holiday-link" href={holiday.wikipedia}>Read more about {holiday.name} on Wikipedia</a>
                  </div>
                  <aside className="holiday-ideas" aria-label={`${holiday.name} gathering ideas`}>
                    <span className="holiday-motif" aria-hidden="true">{holiday.motif}</span>
                    <img className="holiday-image" src={`/images/${holiday.theme}.svg`} alt={holiday.imageAlt} width="480" height="280" loading="lazy" />
                    <span className="ideas-label">A little inspiration</span>
                    <h3>{holiday.ideasHeading}</h3>
                    <ul>
                      {holiday.ideas.map((idea) => <li key={idea}>{idea}</li>)}
                    </ul>
                  </aside>
                </div>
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
