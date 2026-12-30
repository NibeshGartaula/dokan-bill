import { useTranslation } from 'react-i18next';
import { BarChart3, Boxes, HandCoins, ShoppingBag, ShoppingCart, Wallet } from 'lucide-react';

export type TabId = 'sell' | 'purchase' | 'inventory' | 'credit' | 'reports' | 'expenses' | 'settings';

interface BottomNavProps {
  activeTab: TabId;
  onSelect: (tab: TabId) => void;
}

export function BottomNav({ activeTab, onSelect }: BottomNavProps) {
  const { t } = useTranslation();

  const items: Array<{ id: TabId; label: string; icon: typeof ShoppingCart }> = [
    { id: 'sell', label: t('nav.sell'), icon: ShoppingCart },
    { id: 'purchase', label: t('nav.purchase'), icon: ShoppingBag },
    { id: 'inventory', label: t('nav.inventory'), icon: Boxes },
    { id: 'credit', label: t('nav.credit'), icon: HandCoins },
    { id: 'reports', label: t('nav.reports'), icon: BarChart3 },
    { id: 'expenses', label: t('nav.expenses'), icon: Wallet }
  ];

  return (
    <nav className="no-print pb-safe fixed bottom-0 left-0 right-0 z-30 border-t border-slate-200 bg-white shadow-[0_-2px_10px_rgba(0,0,0,0.05)]">
      <div className="mx-auto grid max-w-lg grid-cols-6">
        {items.map(({ id, label, icon: Icon }) => {
          const isActive = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelect(id)}
              className={`flex min-h-[60px] flex-col items-center justify-center gap-0.5 px-0.5 py-1.5 transition-colors ${
                isActive
                  ? 'text-teal-700'
                  : 'text-slate-500 active:bg-slate-100'
              }`}
              aria-current={isActive ? 'page' : undefined}
            >
              <div
                className={`flex h-7 w-10 items-center justify-center rounded-full ${
                  isActive ? 'bg-teal-100' : ''
                }`}
              >
                <Icon className="h-5 w-5" strokeWidth={isActive ? 2.5 : 2} />
              </div>
              <span className={`max-w-full truncate text-[10px] sm:text-xs ${isActive ? 'font-bold' : 'font-medium'}`}>
                {label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
