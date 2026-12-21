# Changelog

All notable changes to **dokan-bill** are documented in this file.

## [0.1.0] - 2026-12-21

First public open-source release of **dokan-bill** — a free, offline-first billing, stock, and credit (udharo) PWA for small shopkeepers in Nepal.

### Added
- Mobile-first, offline-first PWA built with React, TypeScript, Vite, Tailwind CSS, Dexie.js, and Workbox.
- First-run setup collecting language, shop details, PAN, optional VAT (default No), and date system (BS/AD).
- Fast Sell screen with product search, Web Speech API voice input (`ne-NP` / `en-US`), inline new-item creation, quantity steppers, editable prices, VAT calculation (only when enabled), Cash/QR/Credit payment, Undo last sale, and thermal/mobile bill view.
- Client-side PDF generation and Web Share API sharing (WhatsApp/Viber) preserving Devanagari script.
- Purchase screen with supplier bills, multiple IndexedDB-stored bill photos, pinch-to-zoom viewer, and OCR extension point.
- Inventory screen with quick `+/-` stock adjustments, orange negative stock indicator (*Opening stock unknown*), low-stock badges, optional bulk entry, and CSV/Excel import.
- Credit (Udharo) screen sorted by largest or oldest, customer history with linked bills, partial payments, and WhatsApp/SMS reminders.
- Reports screen with Today/Week/Month/Custom filters, KPI cards, simple SVG bar chart, top 10 products, estimated profit note, and PDF/CSV export.
- Settings screen with shop/tax info, language toggle, BS/AD date system, Devanagari numerals toggle, JSON backup & restore (including photos), and data reset.
- Built-in Bikram Sambat (BS) ↔ AD date converter for BS 2070–2100.
- Full English (`locales/en.json`) and everyday Nepali (`locales/ne.json`) translations.
- Unit tests for VAT, negative stock, credit balances, profit, and BS dates.
- GitHub Actions CI & GitHub Pages deployment workflows, issue/PR templates, and launch kit.
