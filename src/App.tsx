import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getOrCreateSettings, processRecurringExpenses, saveSettings } from './db/database';
import { initFirebaseAnalytics } from './lib/firebase';
import { setAppLanguage } from './i18n';
import { TopBar } from './components/TopBar';
import { BottomNav, type TabId } from './components/BottomNav';
import { SetupScreen } from './screens/SetupScreen';
import { SellScreen } from './screens/SellScreen';
import { PurchaseScreen } from './screens/PurchaseScreen';
import { InventoryScreen } from './screens/InventoryScreen';
import { CreditScreen } from './screens/CreditScreen';
import { ReportsScreen } from './screens/ReportsScreen';
import { ExpensesScreen } from './screens/ExpensesScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import type { Settings } from './types';

export default function App() {
  const { t } = useTranslation();
  const [settings, setSettings] = useState<Settings | null>(null);
  const [activeTab, setActiveTab] = useState<TabId>('sell');
  const [isOffline, setIsOffline] = useState(!navigator.onLine);

  useEffect(() => {
    void getOrCreateSettings().then((s) => {
      setAppLanguage(s.language);
      setSettings(s);
    });
    void processRecurringExpenses();
    void initFirebaseAnalytics();
  }, []);

  useEffect(() => {
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  if (!settings) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-base font-semibold text-slate-600">
        {t('app.loading')}
      </div>
    );
  }

  if (!settings.setupComplete) {
    return (
      <SetupScreen
        initialSettings={settings}
        onComplete={(saved) => {
          setSettings(saved);
          setActiveTab('sell');
        }}
      />
    );
  }

  const handleToggleLanguage = async () => {
    const nextLang =
      settings.language === 'ne' ? 'en' : settings.language === 'en' ? 'hi' : 'ne';
    setAppLanguage(nextLang);
    const updated = await saveSettings({ language: nextLang });
    setSettings(updated);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <TopBar
        settings={settings}
        isOffline={isOffline}
        onToggleLanguage={() => void handleToggleLanguage()}
        onOpenSettings={() => setActiveTab('settings')}
      />

      <main className="min-h-[calc(100vh-56px)]">
        {activeTab === 'sell' && <SellScreen settings={settings} />}
        {activeTab === 'purchase' && <PurchaseScreen settings={settings} />}
        {activeTab === 'inventory' && <InventoryScreen settings={settings} />}
        {activeTab === 'credit' && <CreditScreen settings={settings} />}
        {activeTab === 'reports' && <ReportsScreen settings={settings} />}
        {activeTab === 'expenses' && <ExpensesScreen settings={settings} />}
        {activeTab === 'settings' && (
          <SettingsScreen
            settings={settings}
            onUpdated={(updated) => setSettings(updated)}
            onReset={() => {
              void getOrCreateSettings().then((s) => {
                setAppLanguage(s.language);
                setSettings(s);
                setActiveTab('sell');
              });
            }}
          />
        )}
      </main>

      <BottomNav activeTab={activeTab} onSelect={setActiveTab} />
    </div>
  );
}
