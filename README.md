# Saved sellers search (eBay UK)

eBay has no way to search only the sellers you've saved. This app does it: type one search, and it is sent to
every saved seller on ebay.co.uk, sorted cheapest first with postage included.

It is a small local web page. Node 18+, no dependencies, nothing to install.

## How it works: eBay search links, no API needed

The app builds normal ebay.co.uk search URLs using eBay's own advanced-search seller filter
(`_fss=1&_saslop=1&_sasl=seller1,seller2,…`, sorted with `_sop=15` for price + postage, lowest first).
eBay accepts up to 25 sellers per search, so the app splits your list into batches of 25 and opens one tab
per batch. 138 sellers means 6 tabs.

### Why this method

The original plan was to use the official eBay Browse API, and that code is still here (see
[API mode](#optional-api-mode)). But the API needs an approved eBay developer account, and approval is
unreliable: it can take a long time, and developers report being rejected with no reason given. An app that
only works once eBay says yes isn't much use.

The other options were weighed and set aside:

| Option | Why not |
| --- | --- |
| Wait for API approval | It might never come, and you can't use the app in the meantime. |
| Scrape eBay's search pages | It breaks eBay's user agreement, gets blocked by bot detection, breaks whenever eBay changes its pages, and could put your eBay account at risk. |
| Paid scraping services | They cost money per search, they're still scraping, and support for filtering by seller varies. |

Search links avoid all of that. They work today, need no keys or approval, and are fully within eBay's
terms, because the app only opens eBay's own search pages in your browser. To eBay it looks the same as
using Advanced Search by hand. The app never logs in, never fetches eBay pages itself, and never touches
your account.

The trade-off: results stay on eBay's site, one tab per batch, so you don't get the cross-seller
"same item, cheapest first" comparison. That comes back automatically if API keys are added later.

## Run it

```
node server.js
```

Then open http://localhost:3001. Stop it with Ctrl+C in the terminal.

The default port is 3001. To use another one, in PowerShell: `$env:PORT=3002; node server.js`.

## Use it

1. Type what you're looking for. You can also set a condition (new or used) and a maximum price.
2. Press Enter or click **Open all on eBay**. One tab opens per batch of sellers.
3. If your browser only opens one tab, allow pop-ups for localhost, or click each batch's **Open** button.
   Opened batches are highlighted, so you can see which ones you've done.

### Import your saved sellers from eBay

You don't need to type your sellers out. Copy them straight from eBay:

1. Open [My eBay → Saved sellers](https://www.ebay.co.uk/mye/myebay/savedsellers) in a new tab, signed in.
   Scroll to the bottom so every seller has loaded.
2. Select the whole page (Ctrl+A) and copy it (Ctrl+C).
3. In the app, click **Edit as text**, replace what's in the box with your paste (Ctrl+A, Ctrl+V), and click **Save list**.

The app recognises a paste from that page and cleans it up. It keeps only the usernames, drops page text
like "Visit Shop" and menu items, and turns any note you've written on a seller into a `#` note beside it.
It then checks the count against the "138 saved sellers" line on the page and tells you whether it found
all of them. The cleaned list stays in the box for you to check, and **Undo** puts your previous list back.

Saving a paste replaces your whole list. To add only a few sellers, use **Add seller** instead.

### Managing sellers

Your sellers are listed on the page, grouped into their batches.

- **Add**: type a username into **Add seller**. You can paste several at once, separated by commas or spaces.
- **Remove**: hover over a name and click ×. You can undo straight away.
- **Bulk edit**: **Edit as text** lets you edit the whole list at once, or paste it from eBay as described above.
- **Batch size**: change **Sellers per eBay search** if eBay starts ignoring sellers. 25 is tested and works.

The list is saved in [sellers.txt](sellers.txt), one username per line. Anything after `#` is a note
that's shown beside the name:

```
helixcom20  # sff deals + laptops
```

Use seller **usernames**, not shop names. If you're unsure, the username is in the seller's profile URL.

## Optional: API mode

If an eBay developer account does get approved, the app can also show results on the page itself, with the
same item from different sellers grouped together and marked "Cheapest" or "1.6× cheapest".

1. At https://developer.ebay.com, create a **Production** keyset. It starts disabled: on the keyset page,
   choose "Not persisting eBay data" to activate it.
2. Copy `.env.example` to `.env` and paste in your App ID and Cert ID.
3. Restart the app. A **Compare here** button appears next to **Open all on eBay**, and both work.

To try API mode with fake data and no keys: `$env:MOCK=1; node server.js` (PowerShell) or
`MOCK=1 node server.js` (bash).

API mode notes:
- Postage shown as "See listing" means eBay didn't give a fixed cost, so the total leaves it out.
- It covers active listings only, up to 250 sellers per API call and 5,000 calls a day. Each search uses 1–2 calls.
- Keep it personal: eBay's API licence doesn't allow publishing or storing the results long-term.

## Files

| File | What it is |
| --- | --- |
| [server.js](server.js) | Local web server: serves the page, saves the seller list, and calls the eBay API in API mode. |
| [public/index.html](public/index.html) | The page: search, batches, seller list and API results. |
| [sellers.txt](sellers.txt) | Your saved sellers. |
| `.env` | eBay API keys, only for API mode. Not committed. |
