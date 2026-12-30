import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Download, LogIn, LogOut, QrCode, Trash2, Upload } from 'lucide-react';
import { clearAllData, saveSettings } from '../db/database';
import { downloadBackupJson, restoreBackup } from '../lib/backup';
import {
  isFirebaseConfigured,
  signInWithGoogle,
  signOutUser,
  subscribeToAuth,
  type FirebaseUser
} from '../lib/firebase';
import { setAppLanguage } from '../i18n';
import { isValidPan, isValidPhone, sanitizeDigits } from '../lib/validation';
import type { BackupData, DateSystem, Language, Settings } from '../types';

interface SettingsScreenProps {
  settings: Settings;
  onUpdated: (settings: Settings) => void;
  onReset: () => void;
}

export function SettingsScreen({ settings, onUpdated, onReset }: SettingsScreenProps) {
  const { t } = useTranslation();
  const restoreInputRef = useRef<HTMLInputElement>(null);
  const qrInputRef = useRef<HTMLInputElement>(null);

  const [shopName, setShopName] = useState(settings.shopName);
  const [address, setAddress] = useState(settings.address);
  const [phone, setPhone] = useState(settings.phone);
  const [panNumber, setPanNumber] = useState(settings.panNumber);
  const [vatRegistered, setVatRegistered] = useState(settings.vatRegistered);
  const [vatNumber, setVatNumber] = useState(settings.vatNumber ?? '');
  const [vatRate, setVatRate] = useState(String(settings.vatRate ?? 13));
  const [gstRegistered, setGstRegistered] = useState(Boolean(settings.gstRegistered));
  const [gstNumber, setGstNumber] = useState(settings.gstNumber ?? '');
  const [defaultGstRate, setDefaultGstRate] = useState(String(settings.defaultGstRate ?? 18));
  const [gstSupplyType, setGstSupplyType] = useState<'intra' | 'inter'>(
    settings.gstSupplyType ?? 'intra'
  );
  const [language, setLanguage] = useState<Language>(settings.language);
  const [dateSystem, setDateSystem] = useState<DateSystem>(settings.dateSystem);
  const [devanagariNumerals, setDevanagariNumerals] = useState(settings.devanagariNumerals);
  const [paymentQrDataUrl, setPaymentQrDataUrl] = useState(settings.paymentQrDataUrl ?? '');
  const [message, setMessage] = useState<string | null>(null);
  const [authUser, setAuthUser] = useState<FirebaseUser | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  useEffect(() => {
    return subscribeToAuth((user) => setAuthUser(user));
  }, []);

  const handleGoogleSignIn = async () => {
    if (!isFirebaseConfigured()) {
      setMessage(t('settings.authNotConfigured'));
      return;
    }
    setAuthBusy(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg === 'OFFLINE') {
        setMessage(t('settings.authOffline'));
      } else if (msg === 'FIREBASE_NOT_CONFIGURED') {
        setMessage(t('settings.authNotConfigured'));
      } else {
        setMessage(t('settings.authFailed'));
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    setAuthBusy(true);
    try {
      await signOutUser();
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidPhone(phone)) {
      setMessage(t('setup.invalidPhone'));
      return;
    }
    if (!isValidPan(panNumber)) {
      setMessage(t('setup.invalidPan'));
      return;
    }
    const parsedVatRate = Number(vatRate);
    const parsedGstRate = Number(defaultGstRate);
    const updated = await saveSettings({
      shopName: shopName.trim(),
      address: address.trim(),
      phone: phone.trim(),
      panNumber: panNumber.trim(),
      vatRegistered,
      vatNumber: vatRegistered ? vatNumber.trim() : '',
      vatRate: Number.isFinite(parsedVatRate) && parsedVatRate >= 0 && parsedVatRate <= 100 ? parsedVatRate : 13,
      gstRegistered: !vatRegistered && gstRegistered,
      gstNumber: !vatRegistered && gstRegistered ? gstNumber.trim().toUpperCase() : '',
      defaultGstRate: Number.isFinite(parsedGstRate) && parsedGstRate >= 0 && parsedGstRate <= 100 ? parsedGstRate : 18,
      gstSupplyType,
      language,
      dateSystem,
      devanagariNumerals,
      paymentQrDataUrl: paymentQrDataUrl || undefined
    });
    setAppLanguage(language);
    onUpdated(updated);
    setMessage(t('settings.saved'));
  };

  const handleQrUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setMessage(t('settings.qrInvalidImage'));
      if (qrInputRef.current) qrInputRef.current.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 900;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
        setPaymentQrDataUrl(dataUrl);
        void saveSettings({ paymentQrDataUrl: dataUrl }).then((updated) => {
          onUpdated(updated);
          setMessage(t('settings.qrSaved'));
        });
      };
      img.onerror = () => setMessage(t('settings.qrInvalidImage'));
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
    if (qrInputRef.current) qrInputRef.current.value = '';
  };

  const handleRemoveQr = async () => {
    setPaymentQrDataUrl('');
    const updated = await saveSettings({ paymentQrDataUrl: undefined });
    onUpdated(updated);
  };

  const handleExport = async () => {
    await downloadBackupJson();
    setMessage(t('settings.backupSuccess'));
  };

  const handleRestore = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!window.confirm(t('settings.restoreConfirm'))) {
      if (restoreInputRef.current) restoreInputRef.current.value = '';
      return;
    }

    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as BackupData;
      await restoreBackup(parsed);
      setAppLanguage(parsed.settings.language);
      onUpdated(parsed.settings);
      setMessage(t('settings.restoreSuccess'));
    } catch {
      setMessage(t('settings.restoreError'));
    } finally {
      if (restoreInputRef.current) restoreInputRef.current.value = '';
    }
  };

  const handleReset = async () => {
    if (!window.confirm(t('settings.resetConfirm'))) return;
    await clearAllData();
    onReset();
  };

  return (
    <div className="mx-auto max-w-lg p-3 pb-24">
      <h2 className="mb-3 text-xl font-extrabold text-slate-900">{t('settings.title')}</h2>

      {message && (
        <div className="mb-3 rounded-xl bg-teal-900 px-3.5 py-2.5 text-sm font-medium text-white">
          {message}
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-4">
        <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h3 className="text-sm font-bold uppercase text-slate-500">{t('settings.shopSection')}</h3>
          <input
            type="text"
            value={shopName}
            onChange={(e) => setShopName(e.target.value)}
            placeholder={t('setup.shopName')}
            className="min-h-[48px] w-full rounded-xl border border-slate-300 px-3 text-base"
          />
          <input
            type="text"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder={t('setup.address')}
            className="min-h-[48px] w-full rounded-xl border border-slate-300 px-3 text-base"
          />
          <input
            type="tel"
            inputMode="numeric"
            pattern="[0-9]*"
            maxLength={15}
            value={phone}
            onChange={(e) => setPhone(sanitizeDigits(e.target.value, 15))}
            placeholder={t('setup.phone')}
            className="min-h-[48px] w-full rounded-xl border border-slate-300 px-3 text-base"
          />
        </div>

        <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h3 className="text-sm font-bold uppercase text-slate-500">{t('settings.taxSection')}</h3>
          <input
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            maxLength={15}
            value={panNumber}
            onChange={(e) => setPanNumber(sanitizeDigits(e.target.value, 15))}
            placeholder={t('setup.panNumber')}
            className="min-h-[48px] w-full rounded-xl border border-slate-300 px-3 text-base"
          />
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setVatRegistered(false)}
              className={`min-h-[48px] rounded-xl border-2 font-bold ${
                !vatRegistered ? 'border-teal-700 bg-teal-50 text-teal-800' : 'border-slate-200'
              }`}
            >
              VAT: {t('app.no')}
            </button>
            <button
              type="button"
              onClick={() => setVatRegistered(true)}
              className={`min-h-[48px] rounded-xl border-2 font-bold ${
                vatRegistered ? 'border-teal-700 bg-teal-50 text-teal-800' : 'border-slate-200'
              }`}
            >
              VAT: {t('app.yes')}
            </button>
          </div>
          {vatRegistered && (
            <div className="grid grid-cols-3 gap-2">
              <input
                type="text"
                value={vatNumber}
                onChange={(e) => setVatNumber(e.target.value)}
                placeholder={t('setup.vatNumber')}
                className="col-span-2 min-h-[48px] w-full rounded-xl border border-slate-300 px-3 text-base"
              />
              <div className="relative">
                <input
                  type="number"
                  step="any"
                  min="0"
                  max="100"
                  value={vatRate}
                  onChange={(e) => setVatRate(e.target.value)}
                  aria-label={t('settings.vatRate')}
                  placeholder="13"
                  className="min-h-[48px] w-full rounded-xl border border-slate-300 px-2.5 pr-6 text-right text-base font-bold tabular-nums"
                />
                <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-sm font-bold text-slate-500">
                  %
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Optional India GST */}
        <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h3 className="text-sm font-bold uppercase text-slate-500">{t('settings.gstSection')}</h3>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setGstRegistered(false)}
              className={`min-h-[48px] rounded-xl border-2 font-bold ${
                !gstRegistered ? 'border-teal-700 bg-teal-50 text-teal-800' : 'border-slate-200'
              }`}
            >
              GST: {t('app.no')}
            </button>
            <button
              type="button"
              onClick={() => {
                setVatRegistered(false);
                setGstRegistered(true);
              }}
              className={`min-h-[48px] rounded-xl border-2 font-bold ${
                gstRegistered && !vatRegistered ? 'border-teal-700 bg-teal-50 text-teal-800' : 'border-slate-200'
              }`}
            >
              GST: {t('app.yes')}
            </button>
          </div>
          {gstRegistered && !vatRegistered && (
            <>
              <input
                type="text"
                maxLength={15}
                value={gstNumber}
                onChange={(e) => setGstNumber(e.target.value.toUpperCase())}
                placeholder={t('settings.gstNumber')}
                className="min-h-[48px] w-full rounded-xl border border-slate-300 px-3 text-base uppercase"
              />
              <div>
                <div className="mb-1.5 text-xs font-bold text-slate-600">
                  {t('settings.gstDefaultRate')}
                </div>
                <div className="grid grid-cols-5 gap-1.5">
                  {['5', '12', '18', '28'].map((rate) => (
                    <button
                      key={rate}
                      type="button"
                      onClick={() => setDefaultGstRate(rate)}
                      className={`min-h-[42px] rounded-xl border text-sm font-bold ${
                        defaultGstRate === rate
                          ? 'border-teal-700 bg-teal-50 text-teal-800'
                          : 'border-slate-200 bg-white text-slate-700'
                      }`}
                    >
                      {rate}%
                    </button>
                  ))}
                  <input
                    type="number"
                    step="any"
                    min="0"
                    max="100"
                    value={defaultGstRate}
                    onChange={(e) => setDefaultGstRate(e.target.value)}
                    aria-label={t('settings.gstDefaultRate')}
                    className="min-h-[42px] w-full rounded-xl border border-slate-300 px-1 text-center text-sm font-bold"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setGstSupplyType('intra')}
                  className={`min-h-[46px] rounded-xl border text-xs font-bold ${
                    gstSupplyType === 'intra'
                      ? 'border-teal-700 bg-teal-50 text-teal-800'
                      : 'border-slate-200 bg-white text-slate-700'
                  }`}
                >
                  {t('settings.gstSupplyIntra')}
                </button>
                <button
                  type="button"
                  onClick={() => setGstSupplyType('inter')}
                  className={`min-h-[46px] rounded-xl border text-xs font-bold ${
                    gstSupplyType === 'inter'
                      ? 'border-teal-700 bg-teal-50 text-teal-800'
                      : 'border-slate-200 bg-white text-slate-700'
                  }`}
                >
                  {t('settings.gstSupplyInter')}
                </button>
              </div>
            </>
          )}
        </div>

        <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h3 className="text-sm font-bold uppercase text-slate-500">{t('settings.preferencesSection')}</h3>
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => setLanguage('ne')}
              className={`min-h-[48px] rounded-xl border-2 font-bold ${
                language === 'ne' ? 'border-teal-700 bg-teal-50 text-teal-800' : 'border-slate-200'
              }`}
            >
              नेपाली
            </button>
            <button
              type="button"
              onClick={() => setLanguage('en')}
              className={`min-h-[48px] rounded-xl border-2 font-bold ${
                language === 'en' ? 'border-teal-700 bg-teal-50 text-teal-800' : 'border-slate-200'
              }`}
            >
              English
            </button>
            <button
              type="button"
              onClick={() => setLanguage('hi')}
              className={`min-h-[48px] rounded-xl border-2 font-bold ${
                language === 'hi' ? 'border-teal-700 bg-teal-50 text-teal-800' : 'border-slate-200'
              }`}
            >
              हिन्दी
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setDateSystem('bs')}
              className={`min-h-[48px] rounded-xl border-2 font-bold ${
                dateSystem === 'bs' ? 'border-teal-700 bg-teal-50 text-teal-800' : 'border-slate-200'
              }`}
            >
              {t('setup.dateBS')}
            </button>
            <button
              type="button"
              onClick={() => setDateSystem('ad')}
              className={`min-h-[48px] rounded-xl border-2 font-bold ${
                dateSystem === 'ad' ? 'border-teal-700 bg-teal-50 text-teal-800' : 'border-slate-200'
              }`}
            >
              {t('setup.dateAD')}
            </button>
          </div>

          <label className="flex min-h-[48px] cursor-pointer items-center justify-between rounded-xl bg-slate-50 px-3">
            <span className="text-sm font-semibold text-slate-800">{t('settings.devanagariNumerals')}</span>
            <input
              type="checkbox"
              checked={devanagariNumerals}
              onChange={(e) => setDevanagariNumerals(e.target.checked)}
              className="h-5 w-5 accent-teal-700"
            />
          </label>
        </div>

        <button
          type="submit"
          className="flex min-h-[52px] w-full items-center justify-center rounded-2xl bg-teal-700 text-base font-extrabold text-white shadow active:bg-teal-800"
        >
          {t('app.save')}
        </button>
      </form>

      {/* Shop payment QR */}
      <div className="mt-4 space-y-2.5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <h3 className="text-sm font-bold uppercase text-slate-500">{t('settings.paymentQrSection')}</h3>
        <p className="text-xs text-slate-600">{t('settings.paymentQrNote')}</p>
        {paymentQrDataUrl && (
          <div className="flex flex-col items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
            <img
              src={paymentQrDataUrl}
              alt={t('settings.paymentQrSection')}
              className="max-h-52 w-auto rounded-lg bg-white object-contain p-1 shadow-sm"
            />
            <button
              type="button"
              onClick={() => void handleRemoveQr()}
              className="text-xs font-bold text-red-600 underline"
            >
              {t('settings.removeQr')}
            </button>
          </div>
        )}
        <label className="flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-teal-700 bg-white text-sm font-bold text-teal-800 active:bg-teal-50">
          <QrCode className="h-4 w-4" />
          <span>{t('settings.uploadQr')}</span>
          <input
            ref={qrInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => void handleQrUpload(e)}
          />
        </label>
      </div>

      {/* Optional Google Sign-In */}
      <div className="mt-4 space-y-2.5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <h3 className="text-sm font-bold uppercase text-slate-500">{t('settings.accountSection')}</h3>
        <p className="text-xs text-slate-600">{t('settings.accountNote')}</p>
        {authUser ? (
          <div className="space-y-2.5">
            <div className="flex items-center gap-3 rounded-xl bg-teal-50 p-3">
              {authUser.photoURL && (
                <img
                  src={authUser.photoURL}
                  alt={authUser.displayName ?? 'User'}
                  className="h-10 w-10 rounded-full border border-teal-200"
                  referrerPolicy="no-referrer"
                />
              )}
              <div className="min-w-0">
                <div className="text-xs font-medium text-teal-800">{t('settings.signedInAs')}</div>
                <div className="truncate text-sm font-bold text-slate-900">
                  {authUser.displayName || authUser.email}
                </div>
                {authUser.email && authUser.displayName && (
                  <div className="truncate text-xs text-slate-600">{authUser.email}</div>
                )}
              </div>
            </div>
            <button
              type="button"
              disabled={authBusy}
              onClick={() => void handleSignOut()}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white text-sm font-bold text-slate-800 disabled:opacity-60"
            >
              <LogOut className="h-4 w-4" />
              <span>{t('settings.signOut')}</span>
            </button>
          </div>
        ) : (
          <button
            type="button"
            disabled={authBusy}
            onClick={() => void handleGoogleSignIn()}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-teal-700 bg-white text-sm font-bold text-teal-800 active:bg-teal-50 disabled:opacity-60"
          >
            <LogIn className="h-4 w-4" />
            <span>{t('settings.signInGoogle')}</span>
          </button>
        )}
      </div>

      {/* Backup & Restore */}
      <div className="mt-4 space-y-2.5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <h3 className="text-sm font-bold uppercase text-slate-500">{t('settings.backupSection')}</h3>
        <p className="text-xs text-slate-600">{t('settings.backupNote')}</p>
        <button
          type="button"
          onClick={() => void handleExport()}
          className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-slate-900 text-sm font-bold text-white"
        >
          <Download className="h-4 w-4" />
          <span>{t('settings.exportBackup')}</span>
        </button>
        <label className="flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white text-sm font-bold text-slate-800">
          <Upload className="h-4 w-4" />
          <span>{t('settings.importBackup')}</span>
          <input
            ref={restoreInputRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => void handleRestore(e)}
          />
        </label>
      </div>

      {/* Danger zone */}
      <div className="mt-4 rounded-2xl border border-red-200 bg-red-50 p-4">
        <button
          type="button"
          onClick={() => void handleReset()}
          className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-red-600 text-sm font-bold text-white"
        >
          <Trash2 className="h-4 w-4" />
          <span>{t('settings.resetApp')}</span>
        </button>
      </div>

      <div className="mt-4 space-y-1 text-center text-xs text-slate-500">
        <p className="font-medium">{t('settings.appVersion')}</p>
        <p className="font-medium">{t('settings.developer')}</p>
        <a
          href="https://nibeshgartaula.com.np"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-block font-semibold text-teal-700 underline"
        >
          nibeshgartaula.com.np
        </a>
      </div>
    </div>
  );
}
