# Holiday calendar

A Next.js landing page introducing American and Christian holidays and their traditions. The header links to each holiday section, and the layout adapts to smaller screens. The page and its navigation are rendered on the server, so they are available without JavaScript.

## Getting started

Use Node.js 20.19 or newer:

```sh
npm install
npm run dev
```

Visit <http://localhost:3000>. For a production server, run `npm run build` followed by `npm start`.

Edit the holiday records in `app/holidays.json`, using unique `id` values and `YYYY-MM-DD` dates. Each record includes a description and a traditions paragraph. The navigation and sections are generated from the same data.

Run the tests with `node --test` (or `npm test`).
