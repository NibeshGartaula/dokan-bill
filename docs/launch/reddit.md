# Reddit Launch Posts

## 1. r/opensource

**Title:** dokan-bill: MIT-licensed, offline-first billing & credit book PWA for small shops in Nepal

Small kirana and retail shops in Nepal rarely have laptops or reliable internet, and most billing apps require monthly fees or hours of inventory setup before the first sale.

I built **dokan-bill** to run completely offline on a phone (React + TypeScript + Vite + Dexie.js + Workbox). All data stays on the device with JSON backup/restore including attached bill photos.

Key features:
- Sub-20s billing with voice input (`ne-NP` / `en-US`) and inline new items
- Non-blocking negative stock tracking ("Opening stock unknown")
- PAN-only (no VAT) or 13% VAT Tax Invoice mode
- Credit (udharo) ledger with partial payments and WhatsApp/SMS reminders
- Built-in Bikram Sambat (BS 2070–2100) ↔ AD date converter
- Nepali & English UI with optional Devanagari numerals

MIT licensed. There's a starter issues list if anyone wants to help with Maithili/Newari translations, thermal printer width options, or tests.

---

## 2. r/selfhosted

**Title:** Zero-server, offline-first shop billing PWA (dokan-bill) — static files + IndexedDB

Not every small business wants to maintain a Docker stack just to track bills and credit. **dokan-bill** is an open-source static PWA where the entire database lives in the browser's IndexedDB (Dexie.js). You can host the `dist/` folder on any static server, Raspberry Pi, or GitHub Pages—and after the first load, it works with zero network.

Backups export everything (products, customers, sales, credit ledger, and supplier bill photos) into a single portable JSON file that round-trips cleanly.

MIT licensed. Would love feedback from anyone deploying lightweight offline tools for local shops or family businesses.

---

## 3. r/nepal

**Title:** Made a free, offline Nepali billing & udharo PWA for small kirana/retail shops (dokan-bill)

Namaste everyone,

I built **dokan-bill**, a free open-source mobile app (PWA) made specifically for small shopkeepers in Nepal who just use a phone.

Why I kept it super simple:
- Works fully **offline** after first load (no login, no monthly fee, data stays on the phone)
- Toggle between **Nepali and English** anytime, with **Bikram Sambat (BS)** or AD dates
- **PAN mode** (default) never adds or shows VAT; **VAT mode** adds 13% for taxable items
- Make a bill in under 20 seconds — search by typing or **voice (`ne-NP`)**, add new items right on the sell screen
- **Udharo (credit)** book with partial payments and polite WhatsApp/SMS reminders
- Save supplier bill photos right inside purchases with pinch-to-zoom

It's MIT open source, so developers are welcome to test, report bugs, or help translate it into Maithili/Newari. Would love honest feedback from anyone whose family runs a pasal!
