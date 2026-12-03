# Trip Planner

Plan a trip from a JSON itinerary, look up transit routes with NAVITIME, record what you spend at each place, and split costs between travelers.

- **Frontend and backend:** Next.js 16 (App Router). API routes run on the Node.js runtime and do all the calculations (split rounding, balances, import mapping, NAVITIME calls).
- **Database and logins:** Supabase (Postgres + Auth). Row-level security means a user only sees trips they are a member of.
- **Hosting:** Vercel.

## Setup

1. **Supabase project:** create one at supabase.com.
2. **Create the tables:** open the SQL editor and run [`supabase/migrations/0001_init.sql`](supabase/migrations/0001_init.sql).
3. **Auth settings:** Authentication > Providers > Email is on by default. If "Confirm email" is on, new users must click the email link before signing in. Under Authentication > URL Configuration, set **Site URL** to your Vercel domain and add `http://localhost:3000` to **Redirect URLs**; otherwise confirmation emails link to the wrong place.
4. **Environment variables:** copy `.env.example` to `.env.local` and fill in:
   - `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (Project Settings > API).
   - `RAPIDAPI_KEY` and `RAPIDAPI_HOST` (see below). Keep these server-side: never prefix them with `NEXT_PUBLIC_`.
   - `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` (Google Cloud, Maps JavaScript API; restrict it to your domains).
   - `NAVITIME_MOCK=true` returns a sample route without calling the API (no quota used). Set it to `false` for real lookups.
5. **Run:** `npm install`, then `npm run dev`, then open http://localhost:3000.
6. **Deploy:** import the GitHub repo in Vercel and add the same environment variables in Project > Settings > Environment Variables. `NEXT_PUBLIC_*` values are baked in at build time, so redeploy after changing them. Itinerary files are uploaded by a signed-in user in the browser; none is bundled or served publicly.

### RapidAPI

Subscribe to the NAVITIME Route (Totalnavi) API on RapidAPI (the free Basic plan is 500 requests a month, 50 a minute). Copy your key into `RAPIDAPI_KEY`. Confirm the host in the playground's Code snippet tab (`x-rapidapi-host`) and set `RAPIDAPI_HOST` if it differs from the default in `.env.example`.

## Using it

1. **Sign up / sign in** at `/login`.
2. **Create a trip:** on the dashboard, upload a JSON itinerary (hubs, hotels, sites, restaurants, days with stops, and expenses; the accepted shape is the `itinerarySchema` in `lib/import.ts`). Personal itinerary files in `data/` are git-ignored. You become Traveler 1.
3. **Itinerary tab:** view each day, reorder or remove stops, set times, add places by latitude/longitude, add spending (food, shopping, ...) against a place, and check a route between two stops.
4. **Finances tab:** see who owes whom, record the payment with "Mark as paid", add transactions (equal split or custom amounts), see budget against spending, and link Traveler 2's account by email (they must sign up first).

## Smart add (AI)

The **Smart add** tab uses an [OpenCode Go](https://opencode.ai) key (`OPENCODE_GO_API_KEY`, server-side only; `AI_MOCK=true` returns sample results without a key).

- **Scan a booking:** upload a screenshot/photo of a flight, hotel or train confirmation (or paste the email text). The model extracts the booking, you review it, and it is added to the day with that date, with the time and confirmation number in the stop note. Images only: screenshot a PDF first.
- **Find places from a short video:** paste a TikTok or YouTube Shorts link. The caption/description (via oEmbed) and thumbnail are analysed, optionally with pasted caption or screenshots when a link yields little. Pick the day and where you start (default: that day's hotel). Each recommendation shows what it is, a rough price, how to get there, Google rating/price and a Google Maps directions link, and can be added to the day.
- Model is `OPENCODE_GO_MODEL` (default `deepseek-v4.1-flash`; it must accept images).
- Limits: the app never downloads the video itself, so it only sees the caption, description, thumbnail and any screenshots you give it. Travel times and prices from the model are estimates. NAVITIME only covers Japan, so outside Japan use the Google Maps link for real directions.

## Route lookups and the 500-call limit

- Routes are **timetable searches** for the planned departure time, not live delay data.
- Opening the page never calls the API. "Check route" shows a saved result when there is one; only a first lookup or "Refresh" calls NAVITIME.
- Results are saved per trip and reused for similar departure times (15-minute window).
- Every real call is counted across all users. New calls are refused once 450 of 500 are used in a month.
- Places imported without coordinates must be given latitude/longitude (Edit location/time) before routes work. There is no address search.

## Money

- Amounts are stored per transaction in the currency paid, plus the converted amount in the trip's base currency (SGD in the sample). Splits are computed in whole cents so they always add up exactly; leftover cents go to the first people listed.
- A settlement is a normal transaction (the payer pays the recipient), so balances update without special cases.
- The yen rate in the sample file is approximate (about 0.00803 SGD per JPY). Enter your own rate when adding a transaction in another currency.

## Development

```powershell
npm test          # unit tests for splitting, settlement, import and the NAVITIME helpers
npm run typecheck
npm run lint
npm run build
```

## Known limits

- Transactions can be deleted and re-added but not edited in place.
- There is no address search; places need coordinates. The map is Google Maps and needs `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`.
- Members are invited by linking an existing account's email (no email invitations are sent).
- The database policies were exercised against an in-process Postgres with a stand-in for Supabase Auth, not a live Supabase project.

### How video analysis works

The video tab looks at the title and caption, the video's own frames (YouTube: cover plus three thumbnails; or frames you take from an uploaded clip in the browser) and, when YouTube allows it, the auto captions. The "What we looked at" panel shows which of these were available. YouTube often withholds captions from servers, and TikTok only shares a title and cover image, so for TikTok save the video and use "Or upload the video itself" (frames are picked in your browser; the file is not uploaded and audio is not analysed). Set `OPENCODE_GO_REASONING` to `high` for slower, more careful answers.
