import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { once } from 'node:events';

const expected = [
  ['Easter', '2026-04-05', 'April 5, 2026'],
  ['Independence Day', '2026-07-04', 'July 4, 2026'],
  ['Halloween', '2026-10-31', 'October 31, 2026'],
  ['Thanksgiving', '2026-11-26', 'November 26, 2026'],
  ['Christmas', '2026-12-25', 'December 25, 2026'],
];

const exportedDescriptions = [
  'Easter celebrates the resurrection of Jesus Christ and is a central holiday in Christianity.',
  'Independence Day commemorates the adoption of the Declaration of Independence on July 4, 1776.',
  "Halloween is widely celebrated in the United States on October 31, the evening before All Saints' Day.",
  'Thanksgiving is a United States holiday observed on the fourth Thursday in November, often devoted to gratitude and gathering.',
  'Christmas celebrates the birth of Jesus Christ and is observed by Christians around the world.',
];

const themedContent = [
  ['easter', '🌷', 'Fresh blooms &amp; new beginnings', 'pastel eggs'],
  ['independence', '🇺🇸', 'A backyard kind of celebration', 'fireworks'],
  ['halloween', '🎃', 'Pumpkins on the porch', 'jack-o’-lanterns'],
  ['thanksgiving', '🍂', 'A place for everyone at the table', 'gratitude'],
  ['christmas', '🎄', 'Comfort, joy &amp; a little sparkle', 'ornaments'],
];

function decodeCalendarText(value) {
  return value.replace(/\\([\\,;nN])/g, (_, escaped) => escaped === 'n' || escaped === 'N' ? '\n' : escaped);
}

const holidayDetails = [
  ['easter', 'Painted Easter eggs and spring flowers', 'movable feast', 'https://en.wikipedia.org/wiki/Easter'],
  ['independence', 'Red, white and blue fireworks in the night sky', 'Declaration of Independence on July 4, 1776', 'https://en.wikipedia.org/wiki/Independence_Day_(United_States)'],
  ['halloween', 'A glowing jack-o’-lantern under a crescent moon', 'All Saints’ Day', 'https://en.wikipedia.org/wiki/Halloween'],
  ['thanksgiving', 'A pumpkin and autumn leaves', 'President Abraham Lincoln proclaimed a national Thanksgiving Day', 'https://en.wikipedia.org/wiki/Thanksgiving_(United_States)'],
  ['christmas', 'A decorated Christmas tree with gifts and stars', 'public holiday in the United States', 'https://en.wikipedia.org/wiki/Christmas'],
];

// Exercise the actual Next.js server, rather than a standalone copy of the page.
test('Next.js serves the complete holiday landing page', { timeout: 60000 }, async (t) => {
  const socket = createServer();
  socket.listen(0, '127.0.0.1');
  await once(socket, 'listening');
  const port = socket.address().port;
  await new Promise((resolve, reject) => socket.close((err) => err ? reject(err) : resolve()));

  const server = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'dev', '-p', String(port)], {
    env: { ...process.env, NEXT_TELEMETRY_DISABLED: '1' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let output = '';
  server.stdout.on('data', (data) => { output += data; });
  server.stderr.on('data', (data) => { output += data; });
  t.after(async () => {
    if (server.exitCode === null && server.signalCode === null) {
      server.kill();
      await once(server, 'exit');
    }
  });

  const base = `http://127.0.0.1:${port}`;
  let response;
  for (let i = 0; i < 200; i++) {
    if (server.exitCode !== null) assert.fail(`Next.js exited early: ${output}`);
    try {
      response = await fetch(base);
      break;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
  }
  assert.ok(response, `Next.js did not start: ${output}`);
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /<html lang="en"/);
  assert.match(html, /<title>American and Christian holidays<\/title>/);
  assert.match(html, /<meta name="description" content="Discover American and Christian holidays and the traditions that make them special\."/);
  const body = html.match(/<body[^>]*>([\s\S]*?)<\/body>/)?.[1];
  assert.ok(body, 'page has a body');
  const skipLinkIndex = body.indexOf('<a class="skip-link" href="#main-content">Skip to content</a>');
  assert.notEqual(skipLinkIndex, -1, 'skip link points to main content');
  assert.doesNotMatch(body.slice(0, skipLinkIndex), /<(?:a|button|input|select|textarea)\b|\stabindex=/i,
    'no focusable element precedes the skip link');
  assert.ok(skipLinkIndex < body.indexOf('<header'), 'skip link precedes header navigation');
  assert.match(html, /<a href="\/holidays\.ics">Download holiday calendar<\/a>/, 'calendar download has a clear label');
  assert.match(html, /<header[\s\S]*<nav aria-label="Holiday sections"[\s\S]*<ul id="holiday-nav">/);
  assert.match(html, /<main class="container" id="main-content" tabindex="-1">[\s\S]*<h1>American and Christian holidays<\/h1>[\s\S]*<div id="holidays">/);
  assert.equal([...html.matchAll(/\bid="main-content"/g)].length, 1, 'skip link target is unique');
  assert.match(html, /<footer[\s\S]*Celebrating American and Christian traditions/);

  const nav = html.match(/<ul id="holiday-nav">([\s\S]*?)<\/ul>/)[1];
  const links = [...nav.matchAll(/<a href="#holiday-(\d+)">([^<]+)<\/a>/g)];
  const sections = [...html.matchAll(/<section class="holiday-section" id="holiday-(\d+)" tabindex="-1" aria-labelledby="holiday-title-(\d+)">([\s\S]*?)<\/section>/g)];
  assert.equal(links.length, expected.length);
  assert.equal(sections.length, expected.length);
  assert.equal(new Set(sections.map((section) => section[1])).size, expected.length);
  for (const [i, [name, date, formatted]] of expected.entries()) {
    const [, id, titleId, content] = sections[i];
    assert.equal(links[i][1], id);
    assert.equal(links[i][2], name);
    assert.equal(titleId, id);
    assert.ok(content.includes(`<time dateTime="${date}">${formatted}</time>`));
    assert.ok(content.includes(`<h2 id="holiday-title-${id}">${name}</h2>`));
    assert.equal([...content.matchAll(/<p>[^<]+<\/p>/g)].length, 2, `${name} has description and traditions`);
    const [theme, motif, heading, detail] = themedContent[i];
    assert.ok(content.includes(`class="holiday-card theme-${theme}"`), `${name} has its own theme`);
    assert.ok(content.includes(`aria-hidden="true">${motif}</span>`), `${name} has a decorative motif`);
    assert.ok(content.includes(`aria-label="${name} gathering ideas"`));
    assert.ok(content.includes(`<h3>${heading}</h3>`));
    const ideas = content.match(/<aside[^>]*>([\s\S]*?)<\/aside>/)[1];
    assert.equal([...ideas.matchAll(/<li>/g)].length, 3, `${name} has gathering ideas`);
    assert.ok(ideas.includes(detail), `${name} has holiday-specific inspiration`);
    const [image, alt, summary, wikipedia] = holidayDetails[i];
    assert.ok(content.includes(`src="/images/${image}.svg"`), `${name} has a festive image`);
    assert.ok(content.includes(`alt="${alt}"`), `${name} image has descriptive alternative text`);
    assert.ok(content.includes(summary), `${name} has an additional summary detail`);
    assert.ok(content.replaceAll('<!-- -->', '').includes(`href="${wikipedia}">Read more about ${name} on Wikipedia</a>`), `${name} links to its Wikipedia article`);
    const imageResponse = await fetch(`${base}/images/${image}.svg`);
    assert.equal(imageResponse.status, 200, `${name} image is served`);
    assert.match(await imageResponse.text(), /<svg\b/);
  }
  assert.match(html, /Easter celebrates the resurrection of Jesus Christ/);
  assert.match(html, /families may also decorate trees, exchange gifts and share a meal/);

  const download = await fetch(`${base}/holidays.ics`);
  assert.equal(download.status, 200);
  assert.equal(download.headers.get('content-type'), 'text/calendar; charset=utf-8');
  assert.equal(download.headers.get('content-disposition'), 'attachment; filename="holidays.ics"');
  const calendar = await download.text();
  assert.ok(calendar.endsWith('\r\n'));
  const eventBlocks = calendar.replace(/\r\n /g, '').split('BEGIN:VEVENT\r\n').slice(1).map((block) => block.split('\r\nEND:VEVENT')[0].split('\r\n'));
  assert.equal(eventBlocks.length, expected.length);
  for (const [i, [name, date]] of expected.entries()) {
    const event = eventBlocks[i];
    const compactDate = date.replaceAll('-', '');
    assert.ok(event.includes(`DTSTART;VALUE=DATE:${compactDate}`));
    const dateNext = ['20260406', '20260705', '20261101', '20261127', '20261226'][i];
    assert.ok(event.includes(`DTEND;VALUE=DATE:${dateNext}`));
    assert.ok(event.includes(`SUMMARY:${name}`));
    const description = event.find((line) => line.startsWith('DESCRIPTION:'));
    assert.ok(description, `${name} has a description`);
    assert.equal(decodeCalendarText(description.slice('DESCRIPTION:'.length)), exportedDescriptions[i]);
  }

  const stylesheet = html.match(/<link rel="stylesheet" href="([^"]+)"/);
  assert.ok(stylesheet, 'page links to its styles');
  const css = await fetch(new URL(stylesheet[1].replaceAll('&amp;', '&'), base));
  assert.equal(css.status, 200);
  const styles = await css.text();
  assert.match(styles, /\.skip-link\s*\{[^}]*position:\s*fixed/);
  assert.match(styles, /\.skip-link:not\(:focus\)\s*\{[^}]*transform:/);
  assert.match(styles, /a:focus-visible[^}]*outline:/);
  assert.match(styles, /prefers-reduced-motion/);
  assert.match(styles, /\.holiday-section\s*\{[^}]*padding-block:/);
  assert.doesNotMatch(styles, /grid-template-columns|display:\s*grid/);
  const palettes = themedContent.map(([theme]) => {
    const rule = styles.match(new RegExp(`\\.theme-${theme}\\s*\\{([^}]+)\\}`));
    assert.ok(rule, `${theme} palette is present in the served stylesheet`);
    for (const token of ['--ink:', '--accent:', '--paper:', '--panel:', '--edge:']) {
      assert.ok(rule[1].includes(token), `${theme} defines ${token}`);
    }
    return rule[1];
  });
  assert.equal(new Set(palettes).size, themedContent.length, 'each holiday has a distinct palette');
  assert.match(styles, /@media \(max-width: 52rem\)/);
  assert.match(html, /<form action="\/" method="get">/);
  assert.match(html, /<label for="holiday-query">Search holidays<\/label>/);
  assert.match(html, /name="q"/);
  assert.match(html, />Search<\/button>/);

  const assertSearchPage = async (search, expectedNames, queryValue) => {
    const url = `${base}/${search ? `?${search}` : ''}`;
    const result = await fetch(url);
    assert.equal(result.status, 200, url);
    const page = await result.text();
    const navHtml = page.match(/<ul id="holiday-nav">([\s\S]*?)<\/ul>/)?.[1] ?? '';
    const resultLinks = [...navHtml.matchAll(/<a href="#holiday-(\d+)">([^<]+)<\/a>/g)];
    const resultSections = [...page.matchAll(/<section class="holiday-section" id="holiday-(\d+)" tabindex="-1" aria-labelledby="holiday-title-(\d+)">/g)];
    assert.deepEqual(resultLinks.map((link) => link[2]), expectedNames, `${url} navigation names`);
    assert.deepEqual(resultSections.map((section) => section[1]), resultLinks.map((link) => link[1]), `${url} navigation and sections agree in order`);
    assert.match(page, new RegExp(`<p class="search-result-count" aria-live="polite">[\\s\\S]*?${expectedNames.length}<!-- -->[\\s\\S]*?found<\\/p>`));
    const input = page.match(/<input\b[^>]*name="q"[^>]*>/)?.[0] ?? page.match(/<input\b[^>]*>/)?.[0];
    assert.ok(input, `${url} has a search input`);
    assert.ok(input.includes(`value="${queryValue}"`), `${url} retains the submitted query`);
    if (expectedNames.length === 0) {
      assert.match(page, /No holidays found/);
      assert.equal(resultLinks.length, 0);
      assert.equal(resultSections.length, 0);
    }
    if (search) assert.match(page, /<a class="clear-search" href="\/">Clear search<\/a>/);
    return page;
  };

  const filteredPage = await assertSearchPage('q=%20%20eAsTeR%20%20', ['Easter'], '  eAsTeR  ');
  const downloadLink = filteredPage.match(/<a href="([^"]+)">Download holiday calendar<\/a>/);
  assert.ok(downloadLink, 'filtered results retain the download link');
  const filteredDownload = await fetch(new URL(downloadLink[1], base));
  assert.equal(filteredDownload.status, 200);
  const filteredCalendar = await filteredDownload.text();
  assert.equal((filteredCalendar.match(/BEGIN:VEVENT\r\n/g) || []).length, expected.length);
  for (const [name] of expected) assert.ok(filteredCalendar.includes(`SUMMARY:${name}\r\n`));
  await assertSearchPage('q=resurrection', ['Easter'], 'resurrection');
  await assertSearchPage('', expected.map(([name]) => name), '');
  await assertSearchPage('q=', expected.map(([name]) => name), '');
  await assertSearchPage('q=%20%20', expected.map(([name]) => name), '  ');
  await assertSearchPage('q=zz-no-holiday', [], 'zz-no-holiday');
  await assertSearchPage('q=.*', [], '.*');
  await assertSearchPage('q=Easter&q=Christmas', ['Easter'], 'Easter');
  const unsafePage = await assertSearchPage('q=%3Cscript%3E', [], '&lt;script&gt;');
  assert.doesNotMatch(unsafePage, /<script>\s*<\/script>/i);
});
