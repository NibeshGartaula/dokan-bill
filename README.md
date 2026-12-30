# dokan-bill

**नेपालीमा पढ्नुहोस्:** [README.ne.md](./README.ne.md)

**License:** MIT | **PWA:** Installable | **Storage:** 100% Offline (IndexedDB) | **PRs:** Welcome

> Free, offline billing and credit book for small shops in Nepal. Works on any phone. No account, no internet needed.

## Live Demo

Deploy this repository's `dist/` build for free on GitHub Pages (workflow included in `.github/workflows/deploy.yml`), Netlify, or Cloudflare Pages so shopkeepers can try and install it with one tap.

## Screenshots

| Setup (Nepali) | Setup (English) | Setup (Hindi) | Settings |
| :---: | :---: | :---: | :---: |
| <img src="./docs/screenshots/setup-ne.jpeg" width="200" alt="Setup screen in Nepali" /> | <img src="./docs/screenshots/setup-en.jpeg" width="200" alt="Setup screen in English" /> | <img src="./docs/screenshots/setup-hi.jpeg" width="200" alt="Setup screen in Hindi" /> | <img src="./docs/screenshots/settings-en.jpeg" width="200" alt="Settings screen with language, Google Sign-In, and backup options" /> |

| Payment Options | Bill Preview | Stock & Items | Credit (Udharo) List |
| :---: | :---: | :---: | :---: |
| <img src="./docs/screenshots/payment-en.jpeg" width="200" alt="Payment options modal" /> | <img src="./docs/screenshots/bill-preview-en.jpeg" width="200" alt="Generated bill preview" /> | <img src="./docs/screenshots/stock-en.jpeg" width="200" alt="Stock and items screen" /> | <img src="./docs/screenshots/credit-list-en.jpeg" width="200" alt="Credit list screen" /> |

| Credit Customer Details | Credit Empty State |
| :---: | :---: |
| <img src="./docs/screenshots/credit-detail-en.jpeg" width="200" alt="Credit customer details with WhatsApp and SMS reminders" /> | <img src="./docs/screenshots/credit-empty-en.jpeg" width="200" alt="Credit empty state" /> |

## Features

- **Billing in under 20 seconds** — Search items, scan barcodes, or tap the mic to speak (`ne-NP`, `en-US`, or `hi-IN`). Add unregistered items directly with a price and keep selling.
- **Bill list drill-down & bill detail actions** — Tap any summary card in Reports (or bill number in Udharo history) to open matching records and full bill details with Print again, Share PDF, Return items (credit note), Cancel bill (keeps number marked Cancelled), and Delete bill.
- **Discounts & optional customer details** — Apply per-item or whole-bill discounts (Rs or `%`) subtracted cleanly before tax and profit. Cash and QR sales include an optional *Add customer details* checkbox for buyer name, phone (saved, not printed), and buyer PAN.
- **Shop payment QR** — Upload your eSewa/Fonepay/UPI QR once in Settings and display it full-screen during QR sales with a one-tap *Next (Make Bill)* flow.
- **Nepal VAT or optional India GST** — Default is non-VAT (PAN only). Enable Nepal VAT with an editable rate (`13%` default), or enable optional India GST (GSTIN, 5/12/18/28/custom %, intra-state CGST+SGST or inter-state IGST).
- **Barcodes & printable labels** — Add, scan (camera via `html5-qrcode` or USB keyboard scanner), or auto-generate internal barcodes, and export A4 barcode sticker sheets as PDF (`jsbarcode` + `jsPDF`).
- **Bluetooth thermal printing (58mm/80mm)** — Print ESC/POS receipts over Web Bluetooth where supported, with a clear iOS Safari notice and fallback to system Print / Share PDF.
- **Expenses & losses + actual profit** — Track regular shop expenses (with monthly recurring auto-add) and stock losses at cost price, deducting them from estimated profit to show actual profit in Reports.
- **More reports & Monthly accounting package** — View item-wise profit and not-selling items by month. Export a complete **Monthly accounts** package (sales, purchases, daybook, cash book, P&L, customer udharo statement, and VAT/GST summary) as PDF or Excel (`.xlsx`).
- **Numeric Phone & PAN Validation** — Phone (`7–15` digits) and PAN (`6–15` digits) fields use numeric mobile keyboards and automatically reject invalid non-digit characters across Setup, Settings, and Credit customer forms.
- **Stock that never blocks a sale** — Selling before entering stock records a negative count labeled *Opening stock unknown*. Adding a purchase later reconciles it automatically (`-2 + 100 = 98`).
- **Purchases with bill photos** — Attach multiple supplier bill photos via camera or gallery, stored offline in IndexedDB with a pinch-to-zoom viewer.
- **Credit (Udharo) book** — Track pending balances per customer, record partial payments, sort by largest or oldest, and send polite reminders over WhatsApp or SMS in your app language (Nepal `977` and India `91` ready).
- **Bikram Sambat (BS) & English (AD) dates** — Switch anytime. Built-in zero-dependency BS 2070–2100 converter with Nepali, English, and Hindi month names.
- **Nepali, English & Hindi UI** — Instant toggle (`ने → EN → हि`) on every screen with optional Devanagari numerals (`०१२३४५६७८९`).
- **Optional Firebase Google Sign-In** — Sign in with Google from Settings when online (`src/lib/firebase.ts`). Your shop data remains offline-first on the device.
- **Google Analytics / Tag Manager** — Integrated via `index.html` (`GTM-W3GVVXLJ`) and optional Firebase Analytics.
- **Automated Maintenance Script** — `scripts/scheduled-check.mjs` checks locale key parity across `en.json`, `ne.json`, and `hi.json`, and runs automatically via GitHub Actions (`.github/workflows/scheduled-maintenance.yml`) every two days at 18:30 UTC (12:15 AM NPT, inside the 11:00 PM – 3:00 AM window) along with typecheck, lint, unit tests, and build.
- **100% offline & local** — All data stays on the phone in IndexedDB via Dexie.js (v2 schema with safe migration), with one-tap JSON backup & restore compatible with both v1 and v2 backup files.

## Why This Exists

Most billing tools are built for laptops, demand monthly subscriptions, break when the internet drops, and force shopkeepers to spend days entering opening stock before making a single sale. A small kirana or retail shopkeeper in Nepal only needs a phone, a fast bill, an honest credit book, and the confidence that their data is theirs.

## Install on Your Phone

1. Open the hosted app link in **Chrome** (Android) or **Safari** (iPhone).
2. Wait 2–3 seconds for it to finish loading once.
3. On Android Chrome, tap the **three dots menu (⋮)** → **Add to Home screen** / **Install app**.
4. On iPhone Safari, tap **Share** → **Add to Home Screen**.
5. Open **dokan-bill** from your home screen — it now works without internet.

## Run Locally (Developers)

```bash
git clone <your-repo-url>/dokan-bill.git
cd dokan-bill
npm install
npm run dev
```

### Optional Firebase Configuration

Firebase Google Sign-In and Firebase Analytics read from Vite environment variables so keys are never hard-coded in git. Create a local `.env` file (gitignored) and add matching secrets in your deployment platform:

```env
VITE_FIREBASE_API_KEY=your_api_key
VITE_FIREBASE_AUTH_DOMAIN=your_project.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=your_project_id
VITE_FIREBASE_STORAGE_BUCKET=your_project.firebasestorage.app
VITE_FIREBASE_MESSAGING_SENDER_ID=your_sender_id
VITE_FIREBASE_APP_ID=your_app_id
VITE_FIREBASE_MEASUREMENT_ID=your_measurement_id
```

### Useful Scripts

```bash
npm run typecheck       # TypeScript strict check
npm run lint            # ESLint
npm test                # Vitest unit tests (VAT, stock, credit, BS dates, validation)
npm run check:scheduled # Locale parity & health check (runs every 2 days in GitHub Actions)
npm run build           # Production build + service worker + manifest
npm run preview         # Preview built dist/ locally
```

## Tech Stack & Architecture

- **UI**: React 18 + TypeScript + Tailwind CSS (48px minimum touch targets, 16px floor)
- **Bundler & PWA**: Vite + `vite-plugin-pwa` (Workbox offline precaching)
- **Database**: IndexedDB via Dexie.js (`src/db/database.ts`) — zero backend required
- **Auth & Analytics**: Firebase Auth (Google Sign-In) + Firebase Analytics + Google Tag Manager
- **i18n**: `i18next` + `react-i18next` (`locales/en.json`, `locales/ne.json`, `locales/hi.json`)
- **Validation**: Pure numeric sanitization & validation (`src/lib/validation.ts`)
- **Dates**: Pure BS ↔ AD lookup table (`src/lib/bsDate.ts`) for BS 2070–2100
- **PDF & Share**: `html2canvas` + `jsPDF` (preserves Devanagari shaping) + Web Share API
- **Spreadsheet Import**: SheetJS (`xlsx`) for CSV/Excel inventory import
- **Voice**: Browser Web Speech API (`src/hooks/useVoiceInput.ts`)
- **Tests**: Vitest (`src/lib/calc.test.ts`, `src/lib/bsDate.test.ts`, `src/lib/validation.test.ts`)

## Roadmap

- Automatic supplier bill reading (OCR) — extension point marked in `src/screens/PurchaseScreen.tsx`
- Optional encrypted cloud backup & sync
- Multi-shop and staff account support
- Direct Bluetooth thermal printer support (58mm / 80mm ESC/POS)
- Additional Nepali languages (Maithili, Newari, Tharu, Tamang)

## Contributing

Contributions are welcome! Please read [CONTRIBUTING.md](./CONTRIBUTING.md) and [CODE_OF_CONDUCT.md](./CODE_OF_CONDUCT.md). Starter issues ready for first-time contributors are listed in [.github/STARTER_ISSUES.md](./.github/STARTER_ISSUES.md).

## Thank You

Built for small shopkeepers across Nepal who keep local communities running every day. Licensed under the [MIT License](./LICENSE).
