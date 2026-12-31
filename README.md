# Holiday calendar

A Next.js landing page introducing American and Christian holidays and their traditions. The header links to each holiday section, and the layout adapts to smaller screens.

## Getting started

Use Node.js 20.19 or later. Install dependencies with `npm ci`, then start the development server with `npm run dev`. Visit <http://localhost:3000> to see the landing page. For a production server, run `npm run build` followed by `npm start`.

## Editing and testing

Edit the holiday records in `data/holidays.json`, using unique `id` values and `YYYY-MM-DD` dates. Each record includes a description and a traditions paragraph. The navigation and holiday sections are rendered from the same data.

Stop any development server running in this checkout before running `npm test`. The tests start their own Next.js development server.
