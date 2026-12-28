import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Menu, Settings, WifiOff, X } from 'lucide-react';
import type { Settings as AppSettings } from '../types';

interface TopBarProps {
  settings: AppSettings;
  isOffline: boolean;
  onToggleLanguage: () => void;
  onOpenSettings: () => void;
}

export function TopBar({
  settings,
  isOffline,
  onToggleLanguage,
  onOpenSettings
}: TopBarProps) {
  const { t } = useTranslation();
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <header className="no-print sticky top-0 z-30 bg-teal-700 text-white shadow-sm">
      <div className="mx-auto flex h-14 max-w-lg items-center justify-between px-3">
        <div className="flex min-w-0 items-center gap-2">
          <h1 className="truncate text-lg font-bold tracking-tight">
            {settings.shopName || t('app.name')}
          </h1>
          {isOffline && (
            <span
              className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-400 px-2 py-0.5 text-xs font-semibold text-slate-900"
              title={t('app.offlineReady')}
            >
              <WifiOff className="h-3.5 w-3.5" />
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleLanguage}
            className="flex h-12 min-w-[68px] items-center justify-center rounded-xl bg-teal-800/80 px-3 text-sm font-bold text-white active:bg-teal-900"
            aria-label="Toggle language"
          >
            {settings.language === 'ne'
              ? `${t('app.langShortNe')} → ${t('app.langShortEn')}`
              : settings.language === 'en'
                ? `${t('app.langShortEn')} → ${t('app.langShortHi')}`
                : `${t('app.langShortHi')} → ${t('app.langShortNe')}`}
          </button>

          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            className="flex h-12 w-12 items-center justify-center rounded-xl bg-teal-800/60 text-white active:bg-teal-900"
            aria-label={t('app.menu')}
          >
            {menuOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
          </button>
        </div>
      </div>

      {menuOpen && (
        <div className="absolute right-3 top-14 z-40 w-56 rounded-2xl border border-slate-200 bg-white p-2 text-slate-900 shadow-xl">
          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              onOpenSettings();
            }}
            className="flex min-h-[48px] w-full items-center gap-3 rounded-xl px-3 text-left text-base font-medium hover:bg-slate-100 active:bg-slate-200"
          >
            <Settings className="h-5 w-5 text-teal-700" />
            <span>{t('nav.settings')}</span>
          </button>
          <div className="mt-1 border-t border-slate-100 px-3 py-2 text-xs text-slate-500">
            {t('settings.version')}
          </div>
        </div>
      )}
    </header>
  );
}
