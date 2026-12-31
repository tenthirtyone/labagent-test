# Holiday calendar

A Next.js landing page introducing American and Christian holidays and their traditions. The header links to each holiday section, and the layout adapts to smaller screens. Holiday content is rendered on the server, so it is available without JavaScript.

## Development

Use Node.js 20.9 or later, then install dependencies and start the development server:

```sh
npm ci
npm run dev
```

Open <http://localhost:3000>. Edit `data/holidays.json` to update the calendar, using unique `id` values and `YYYY-MM-DD` dates. Each record includes a description and a traditions paragraph. The navigation and holiday sections are generated from the same data.

## Production

```sh
npm run build
npm start
```

The production server listens on port 3000 by default; set `PORT` to change it. The app can also be deployed to a Next.js-compatible hosting platform.

Run the tests with `node --test` (or `npm test`). The tests start a local Next.js development server and require dependencies to be installed.
