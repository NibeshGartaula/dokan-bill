import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const localesDir = path.join(root, 'locales');
const localeFiles = ['en.json', 'ne.json', 'hi.json'];

function flattenKeys(obj, prefix = '') {
  const keys = [];
  for (const [k, v] of Object.entries(obj)) {
    const full = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      keys.push(...flattenKeys(v, full));
    } else {
      keys.push(full);
    }
  }
  return keys.sort();
}

function main() {
  const timestamp = new Date().toISOString();
  console.log(`[scheduled-check] Running dokan-bill health check at ${timestamp}`);

  const keySets = new Map();
  for (const file of localeFiles) {
    const filePath = path.join(localesDir, file);
    if (!fs.existsSync(filePath)) {
      console.error(`[scheduled-check] Missing locale file: ${file}`);
      process.exit(1);
    }
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    keySets.set(file, new Set(flattenKeys(parsed)));
  }

  const baseKeys = keySets.get('en.json');
  let hasMismatch = false;

  for (const file of localeFiles) {
    if (file === 'en.json') continue;
    const current = keySets.get(file);
    const missing = [...baseKeys].filter((k) => !current.has(k));
    const extra = [...current].filter((k) => !baseKeys.has(k));

    if (missing.length > 0 || extra.length > 0) {
      hasMismatch = true;
      console.error(`[scheduled-check] Locale mismatch in ${file}:`);
      if (missing.length > 0) console.error(`  Missing (${missing.length}): ${missing.join(', ')}`);
      if (extra.length > 0) console.error(`  Extra (${extra.length}): ${extra.join(', ')}`);
    } else {
      console.log(`[scheduled-check] OK: ${file} matches all ${baseKeys.size} keys.`);
    }
  }

  if (hasMismatch) {
    process.exit(1);
  }

  console.log('[scheduled-check] All automated checks passed.');
}

main();
