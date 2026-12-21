# Starter Issues (Good First Issues & Help Wanted)

Copy these into GitHub Issues right after publishing the repository:

1. **feat: add Maithili translation (`locales/mai.json`)** — Labels: `good first issue`, `help wanted`, `i18n`
   Translate `locales/en.json` into everyday Maithili and wire it into `src/i18n.ts`.
2. **feat: add Newari (Nepal Bhasa) translation (`locales/new.json`)** — Labels: `good first issue`, `help wanted`, `i18n`
   Translate `locales/en.json` into everyday Nepal Bhasa.
3. **feat: add 58mm vs 80mm thermal printer width toggle** — Labels: `good first issue`, `enhancement`
   Let shopkeepers switch bill PDF/print width between 58mm and 80mm in Settings.
4. **feat: add dark mode / high-contrast outdoor mode** — Labels: `good first issue`, `enhancement`
   Add a theme toggle in Settings while preserving bright-shop readability.
5. **test: expand VAT calculation edge-case tests** — Labels: `good first issue`, `testing`
   Add tests for mixed taxable/exempt carts, zero-price items, and large bill rounding in `src/lib/calc.test.ts`.
6. **feat: improve bill PDF layout with shop logo upload** — Labels: `help wanted`, `enhancement`
   Allow storing an optional small shop logo in IndexedDB and displaying it on bills.
7. **feat: export PNG icons (192x192 & 512x512) for older Android browsers** — Labels: `good first issue`, `pwa`
   Render PNG variants of `public/icons/icon.svg` and reference them in `vite.config.ts`.
8. **feat: add Nepali Bikram Sambat date picker for Purchases & Reports** — Labels: `help wanted`, `enhancement`
   Allow selecting BS year/month/day natively when `dateSystem === 'bs'`.
9. **feat: add keyboard shortcuts for desktop/tablet users** — Labels: `good first issue`, `ux`
   Add quick Enter-to-add and shortcut keys on the Sell screen.
10. **docs: add mobile screenshots in Nepali and English** — Labels: `good first issue`, `documentation`
    Capture and commit clean screenshots into `docs/screenshots/` for `README.md`.
