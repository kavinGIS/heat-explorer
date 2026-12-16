# Heat Explorer (React + Ant Design)

    npm install
    npm run dev

A sample file is bundled at `public/sample.json` (use `VITE_DATA_URL=/sample.json`).
Data source: a JSON file in S3. Not set up yet, so the app shows demo data.
When the file exists, copy `.env.example` to `.env` and set `VITE_DATA_URL` to its URL.

The bucket must allow the browser to read the file:
- public read on that object (or use a pre-signed / CloudFront URL), and
- a CORS rule allowing GET from your site's origin (http://localhost:5173 for dev).
