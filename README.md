# perdoor.com

Free AI X-Rays for multifamily documents: drop in an OM, rent roll or T12 and get the deal snapshot in about 90 seconds. No login.

## What's here

| Path | What it is |
| --- | --- |
| `src/` | The website (React + Vite). Home page, the three X-Ray pages, results, print and share. |
| `api/xray.js` | The one server function. Sends the uploaded document to Claude and returns the numbers it reads. Nothing is stored. |
| `api/_xray-schema.js` | The instructions and the exact fields the AI is asked to read for each document type. |
| `src/xray/metrics.js` | All the math (cap rates, loss to lease, NOI, expense ratio…), done in plain code from the numbers the AI read. |
| `src/xray/samples.js` | The made-up "Sample Gardens" results behind "See a full sample". |

Pages: `/` (home), `/om-xray`, `/rent-roll-xray`, `/t12-xray`, and `/x-ray` (where a file dropped on the home page is processed). Add `?sample=1` to any X-Ray page to see its sample.

## How uploads work

- **PDFs up to 3 MB** are sent to Claude as-is, so it can see tables and layout.
- **Larger PDFs** (up to 40 MB) have their text pulled out in the visitor's browser first, then only the text is sent. Scanned PDFs with no text get a friendly error.
- **Excel (.xlsx) and CSV** are turned into text in the browser and sent as text. Old `.xls` files get a "save as .xlsx" message.
- The AI chooses the document type itself. If someone drops a T12 on the Rent Roll page, they get the T12 X-Ray with a note.
- The AI only **reads** numbers. Every result is calculated by the site's own code from those numbers.

## Launch it (about 20 minutes)

### 1. Get an Anthropic API key
1. Go to **console.anthropic.com**, sign in and add a payment method.
2. **Settings → Limits**: set a monthly spend limit you're comfortable with (for example $100). This is your cost safety net.
3. **API Keys → Create key**. Copy it; you'll paste it into Vercel.

Rough cost: a few cents for a short T12 or rent roll, up to roughly $0.50 for a long OM.

### 2. Put the code on GitHub
Push this folder to the `perdoor` repository (Claude can do this once GitHub is connected).

### 3. Deploy on Vercel
1. Go to **vercel.com**, sign up with your GitHub account.
2. **Add New → Project →** import the `perdoor` repo. Vercel detects Vite; leave the settings as they are.
3. Under **Environment Variables**, add:
   - `ANTHROPIC_API_KEY` = your key
   - (optional) `ANTHROPIC_MODEL` = `claude-sonnet-5-5` (the default)
4. Click **Deploy**. You'll get a test address like `perdoor.vercel.app`. Try a real OM, rent roll and T12 there.

### 4. Connect perdoor.com
1. In the Vercel project: **Settings → Domains → Add** `perdoor.com` (and `www.perdoor.com`).
2. Vercel shows one or two DNS records. Add them at the company where you bought the domain (GoDaddy, Namecheap, Squarespace, etc.).
3. Wait a few minutes to an hour. Vercel adds the security certificate (https) by itself.

### 5. After launch
- Every push to GitHub redeploys the site automatically.
- **Vercel → Logs** shows X-Ray errors (never the documents themselves).
- If X-Rays time out on very long OMs, check **Settings → Functions**: this project asks for up to 300 seconds per X-Ray.

## Run it on your own computer
```
npm install
npm run dev        # the site, without the AI function
npx vercel dev     # the site plus /api/xray (needs ANTHROPIC_API_KEY in .env.local)
```
