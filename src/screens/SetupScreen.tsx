import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Store } from 'lucide-react';
import { saveSettings } from '../db/database';
import { setAppLanguage } from '../i18n';
import { isValidPan, isValidPhone, sanitizeDigits } from '../lib/validation';
import type { DateSystem, Language, Settings } from '../types';

interface SetupScreenProps {
  initialSettings: Settings;
  onComplete: (settings: Settings) => void;
}

export function SetupScreen({ initialSettings, onComplete }: SetupScreenProps) {
  const { t } = useTranslation();
  const [language, setLanguage] = useState<Language>(initialSettings.language || 'ne');
  const [shopName, setShopName] = useState(initialSettings.shopName);
  const [address, setAddress] = useState(initialSettings.address);
  const [phone, setPhone] = useState(initialSettings.phone);
  const [panNumber, setPanNumber] = useState(initialSettings.panNumber);
  const [vatRegistered, setVatRegistered] = useState(false);
  const [vatNumber, setVatNumber] = useState('');
  const [dateSystem, setDateSystem] = useState<DateSystem>(initialSettings.dateSystem || 'bs');
  const [error, setError] = useState('');

  const handleLangChange = (nextLang: Language) => {
    setLanguage(nextLang);
    setAppLanguage(nextLang);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shopName.trim()) {
      setError(t('setup.nameRequired'));
      return;
    }
    if (!isValidPhone(phone)) {
      setError(t('setup.invalidPhone'));
      return;
    }
    if (!isValidPan(panNumber)) {
      setError(t('setup.invalidPan'));
      return;
    }
    setError('');
    const saved = await saveSettings({
      setupComplete: true,
      language,
      shopName: shopName.trim(),
      address: address.trim(),
      phone: phone.trim(),
      panNumber: panNumber.trim(),
      vatRegistered,
      vatNumber: vatRegistered ? vatNumber.trim() : '',
      dateSystem,
      devanagariNumerals: language === 'ne' ? false : false
    });
    onComplete(saved);
  };

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-6">
      <div className="mx-auto max-w-lg">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-3 flex h-16 w-16 items-center justify-center rounded-2xl bg-teal-700 text-white shadow-md">
            <Store className="h-9 w-9" />
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900">{t('setup.title')}</h1>
          <p className="mt-1 text-base text-slate-600">{t('setup.subtitle')}</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          {/* 1. Language */}
          <div>
            <label className="mb-2 block text-sm font-bold text-slate-800">
              {t('setup.languageLabel')}
            </label>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => handleLangChange('ne')}
                className={`min-h-[48px] rounded-xl border-2 text-base font-bold transition-colors ${
                  language === 'ne'
                    ? 'border-teal-700 bg-teal-50 text-teal-800'
                    : 'border-slate-200 bg-white text-slate-700'
                }`}
              >
                नेपाली
              </button>
              <button
                type="button"
                onClick={() => handleLangChange('en')}
                className={`min-h-[48px] rounded-xl border-2 text-base font-bold transition-colors ${
                  language === 'en'
                    ? 'border-teal-700 bg-teal-50 text-teal-800'
                    : 'border-slate-200 bg-white text-slate-700'
                }`}
              >
                English
              </button>
              <button
                type="button"
                onClick={() => handleLangChange('hi')}
                className={`min-h-[48px] rounded-xl border-2 text-base font-bold transition-colors ${
                  language === 'hi'
                    ? 'border-teal-700 bg-teal-50 text-teal-800'
                    : 'border-slate-200 bg-white text-slate-700'
                }`}
              >
                हिन्दी
              </button>
            </div>
          </div>

          {/* 2. Shop name, address, phone */}
          <div>
            <label htmlFor="setup-shop-name" className="mb-1 block text-sm font-bold text-slate-800">
              {t('setup.shopName')} *
            </label>
            <input
              id="setup-shop-name"
              type="text"
              value={shopName}
              onChange={(e) => setShopName(e.target.value)}
              placeholder={t('setup.shopNamePlaceholder')}
              className="min-h-[48px] w-full rounded-xl border border-slate-300 px-3.5 text-base"
              autoFocus
            />
            {error && <p className="mt-1 text-sm font-medium text-red-600">{error}</p>}
          </div>

          <div>
            <label htmlFor="setup-address" className="mb-1 block text-sm font-bold text-slate-800">
              {t('setup.address')}
            </label>
            <input
              id="setup-address"
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder={t('setup.addressPlaceholder')}
              className="min-h-[48px] w-full rounded-xl border border-slate-300 px-3.5 text-base"
            />
          </div>

          <div>
            <label htmlFor="setup-phone" className="mb-1 block text-sm font-bold text-slate-800">
              {t('setup.phone')}
            </label>
            <input
              id="setup-phone"
              type="tel"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={15}
              value={phone}
              onChange={(e) => setPhone(sanitizeDigits(e.target.value, 15))}
              placeholder={t('setup.phonePlaceholder')}
              className="min-h-[48px] w-full rounded-xl border border-slate-300 px-3.5 text-base"
            />
          </div>

          {/* 3. PAN */}
          <div>
            <label htmlFor="setup-pan" className="mb-1 block text-sm font-bold text-slate-800">
              {t('setup.panNumber')}
            </label>
            <input
              id="setup-pan"
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={15}
              value={panNumber}
              onChange={(e) => setPanNumber(sanitizeDigits(e.target.value, 15))}
              placeholder={t('setup.panPlaceholder')}
              className="min-h-[48px] w-full rounded-xl border border-slate-300 px-3.5 text-base"
            />
          </div>

          {/* 4. VAT */}
          <div className="rounded-xl bg-slate-50 p-3.5">
            <label className="mb-2 block text-sm font-bold text-slate-800">
              {t('setup.vatQuestion')}
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setVatRegistered(false)}
                className={`min-h-[48px] rounded-xl border-2 text-base font-bold ${
                  !vatRegistered
                    ? 'border-teal-700 bg-teal-50 text-teal-800'
                    : 'border-slate-200 bg-white text-slate-700'
                }`}
              >
                {t('app.no')}
              </button>
              <button
                type="button"
                onClick={() => setVatRegistered(true)}
                className={`min-h-[48px] rounded-xl border-2 text-base font-bold ${
                  vatRegistered
                    ? 'border-teal-700 bg-teal-50 text-teal-800'
                    : 'border-slate-200 bg-white text-slate-700'
                }`}
              >
                {t('app.yes')}
              </button>
            </div>
            <p className="mt-2 text-xs text-slate-600">{t('setup.vatDefaultNote')}</p>

            {vatRegistered && (
              <div className="mt-3">
                <label htmlFor="setup-vat" className="mb-1 block text-sm font-bold text-slate-800">
                  {t('setup.vatNumber')}
                </label>
                <input
                  id="setup-vat"
                  type="text"
                  value={vatNumber}
                  onChange={(e) => setVatNumber(e.target.value)}
                  placeholder={t('setup.vatNumberPlaceholder')}
                  className="min-h-[48px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-base"
                />
              </div>
            )}
          </div>

          {/* 5. Date system */}
          <div>
            <label className="mb-2 block text-sm font-bold text-slate-800">
              {t('setup.dateSystem')}
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setDateSystem('bs')}
                className={`min-h-[48px] rounded-xl border-2 text-base font-bold ${
                  dateSystem === 'bs'
                    ? 'border-teal-700 bg-teal-50 text-teal-800'
                    : 'border-slate-200 bg-white text-slate-700'
                }`}
              >
                {t('setup.dateBS')}
              </button>
              <button
                type="button"
                onClick={() => setDateSystem('ad')}
                className={`min-h-[48px] rounded-xl border-2 text-base font-bold ${
                  dateSystem === 'ad'
                    ? 'border-teal-700 bg-teal-50 text-teal-800'
                    : 'border-slate-200 bg-white text-slate-700'
                }`}
              >
                {t('setup.dateAD')}
              </button>
            </div>
          </div>

          <button
            type="submit"
            className="mt-2 flex min-h-[56px] w-full items-center justify-center rounded-2xl bg-teal-700 text-lg font-extrabold text-white shadow-md active:bg-teal-800"
          >
            {t('setup.startButton')}
          </button>
        </form>
      </div>
    </div>
  );
}
