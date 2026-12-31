# labagent-test

A test repository for an agent harness that implements GitHub issues and opens pull requests.

The first issue is to build a static holiday page that loads five holiday objects from a JSON file and displays them as cards in a two-column grid. Each object has an `id`, `name`, `description`, and `date`; Halloween is one of the holidays.

See [issue #1](https://github.com/tenthirtyone/labagent-test/issues/1) for the requested work.

## Preview and edit

Run `python3 -m http.server 8000` from this directory and visit
http://localhost:8000/ (the page fetches JSON over HTTP). Edit `holidays.json`
using `YYYY-MM-DD` for dates. The open page checks for changes every five
seconds and updates the cards in file order without a manual refresh.

Run the tests with `node --test tests/*.test.*`.
