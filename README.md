# Holiday calendar

A Next.js landing page introducing American and Christian holidays and their traditions in individual sections. The header links to each holiday section, and the layout adapts to smaller screens.

## Getting started

Use Node.js 20.9 or later, then install dependencies and start the development server:

```sh
npm install
npm run dev
```

Open http://localhost:3000. Edit the holiday data in `app/holidays.js`, using unique `id` values and `YYYY-MM-DD` for dates. Each record includes a description, a traditions paragraph, and seasonal theme and gathering-idea content. Theme names correspond to palette rules in `app/globals.css`. Navigation and holiday sections are rendered from the same data.

For a production server, run `npm run build` followed by `npm start`.
Run the tests with `node --test`.
