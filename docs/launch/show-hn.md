# Show HN Draft

**Title:** Show HN: dokan-bill – Offline-first billing and credit book PWA for small shops in Nepal

**First comment:**

Hi HN,

I built **dokan-bill**, a free, MIT-licensed, offline-first PWA for small kirana and retail shops in Nepal.

Most shopkeepers here use an Android phone (not a laptop), deal with patchy internet, and sell thousands of items without remembering every price. Existing billing apps usually require accounts, monthly fees, or days of entering opening stock before making a single sale.

What dokan-bill does differently:
- **100% local & offline:** Everything lives in IndexedDB via Dexie.js. No server, no login, plus one-tap JSON backup/restore (including bill photos).
- **Never blocks a sale:** If an item isn't registered or has no stock entered yet, you can still sell it immediately. Stock goes negative with an "Opening stock unknown" label, and future purchases reconcile it (`-2 + 100 = 98`).
- **PAN or VAT (13%):** Default is PAN-only (non-VAT), so VAT never shows up on bills. VAT-registered shops can turn it on for 13% tax invoices.
- **Built for Nepal:** Instant Nepali/English UI toggle, Web Speech API voice input (`ne-NP` / `en-US`), built-in Bikram Sambat (2070–2100) date converter, optional Devanagari numerals, and WhatsApp/SMS reminders for credit (udharo) customers.

Tech stack: React, TypeScript, Vite, Tailwind CSS, Dexie.js, `i18next`, `vite-plugin-pwa`, `html2canvas` + `jsPDF` (for proper Devanagari PDF rendering).

Where I'd love help:
1. Translations into other Nepali languages (Maithili, Newari, Tharu).
2. Direct Bluetooth thermal printer support (58mm/80mm ESC/POS).
3. Better PDF formatting and automated Lighthouse/Playwright checks.

Feedback and critique are very welcome!
