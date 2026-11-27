# Saved sellers search (eBay UK)

Searches all your saved sellers on ebay.co.uk in one go (eBay Browse API, `sellers` filter, up to 250 sellers),
sorted by price + postage, grouped so the same item from different sellers sits together with a "×cheapest" markup.

## Setup
1. Install Node 18+ (https://nodejs.org).
2. Get keys at https://developer.ebay.com (free). Create a **Production** keyset. It starts disabled:
   on the keyset page choose "Not persisting eBay data" to activate it.
3. Copy `.env.example` to `.env` and paste your App ID / Cert ID.
4. `node server.js` then open http://localhost:3001
5. Open "Sellers", paste your saved sellers' usernames once (My eBay > Saved > Sellers), Save.

Try it without keys first: `MOCK=1 node server.js` (PowerShell: `$env:MOCK=1; node server.js`).

## Notes
- Use seller *usernames*, not shop names (check the seller's profile URL).
- Postage shown as "see listing" means eBay didn't give a fixed cost; total then excludes it.
- Active listings only. Keep it personal: don't publish or store results long-term (eBay API licence).
- Limit: 5,000 API calls/day; each search uses 1-2 calls.
