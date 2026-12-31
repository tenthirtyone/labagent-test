# Holiday calendar

A Next.js landing page introducing American and Christian holidays and their traditions. The header links to each holiday section, and the layout adapts to smaller screens.

## Getting started

Use Node.js 20.9 or later.

```sh
npm install
npm run dev
```

Visit <http://localhost:3000> to see the landing page. For a production server, run `npm run build` followed by `npm start`.

Edit the holiday data in `app/holidays.json`, using unique `id` values and `YYYY-MM-DD` for dates. Each record includes a description and a traditions paragraph. The navigation and holiday sections are rendered from the same data.

Run the tests with `node --test`.
