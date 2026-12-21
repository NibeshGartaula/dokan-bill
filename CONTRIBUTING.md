# Contributing to dokan-bill

Thank you for helping make simple, offline billing free for small shopkeepers in Nepal!

## Local Setup

1. Fork and clone the repository.
2. Install dependencies:
   ```bash
   npm install
   ```
3. Start the dev server:
   ```bash
   npm run dev
   ```
4. Before opening a pull request, run:
   ```bash
   npm run typecheck
   npm run lint
   npm test
   npm run build
   ```

## Adding a New Language

All user-facing text lives in `locales/` (`en.json`, `ne.json`). Never hard-code visible strings in components.

1. Copy `locales/en.json` to `locales/<code>.json` (for example `mai.json` for Maithili or `new.json` for Newari).
2. Translate every value using simple, everyday words a shopkeeper would use.
3. Register the new resource in `src/i18n.ts` and add the language option in `SetupScreen.tsx` and `SettingsScreen.tsx`.
4. Submit a pull request with a screenshot showing at least the Sell screen in the new language.

## Reporting Bugs

Please use the Bug Report issue template and include:
- Phone model and browser (e.g., Android Chrome)
- Language and date system (Nepali/English, BS/AD)
- VAT registered setting (Yes/No)
- Steps to reproduce

## Pull Request Style

- Keep PRs focused on one issue or feature.
- Use conventional commit messages (e.g. `feat: add thermal printer width toggle`, `fix: negative stock display`).
- Add unit tests in `src/lib/` when changing VAT, stock, credit, or BS date logic.
