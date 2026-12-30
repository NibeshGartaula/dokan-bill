import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useTranslation } from 'react-i18next';
import {
  ArrowLeft,
  HandCoins,
  MessageCircle,
  Phone,
  Plus,
  Receipt,
  X
} from 'lucide-react';
import { db, makeId } from '../db/database';
import { calculateAllCustomerBalances, calculateCustomerBalance } from '../lib/calc';
import { formatCurrency, formatDisplayDate, formatNumber } from '../lib/format';
import { BillView } from '../components/BillView';
import type { Customer, Sale, Settings } from '../types';

interface CreditScreenProps {
  settings: Settings;
}

export function CreditScreen({ settings }: CreditScreenProps) {
  const { t } = useTranslation();
  const customers = useLiveQuery(() => db.customers.orderBy('name').toArray(), []) ?? [];
  const entries = useLiveQuery(() => db.creditEntries.orderBy('date').reverse().toArray(), []) ?? [];
  const sales = useLiveQuery(() => db.sales.toArray(), []) ?? [];

  const [sortBy, setSortBy] = useState<'largest' | 'oldest'>('largest');
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [showPayModal, setShowPayModal] = useState(false);
  const [payAmount, setPayAmount] = useState('');
  const [payNote, setPayNote] = useState('');
  const [payError, setPayError] = useState('');
  const [viewingSale, setViewingSale] = useState<Sale | null>(null);

  const lang = settings.language;
  const salesById = useMemo(() => {
    const map = new Map<string, Sale>();
    for (const s of sales) map.set(s.id, s);
    return map;
  }, [sales]);

  const balancesMap = useMemo(() => calculateAllCustomerBalances(entries), [entries]);

  const customerSummaries = useMemo(() => {
    const list = customers
      .map((c) => {
        const info = balancesMap.get(c.id) ?? { balance: 0, lastDate: '' };
        return { customer: c, balance: info.balance, lastDate: info.lastDate };
      })
      .filter((row) => row.balance > 0);

    if (sortBy === 'largest') {
      list.sort((a, b) => b.balance - a.balance);
    } else {
      list.sort((a, b) => (a.lastDate || '9999').localeCompare(b.lastDate || '9999'));
    }
    return list;
  }, [customers, balancesMap, sortBy]);

  const totalPending = customerSummaries.reduce((sum, r) => sum + r.balance, 0);

  const selectedEntries = useMemo(() => {
    if (!selectedCustomer) return [];
    return entries.filter((e) => e.customerId === selectedCustomer.id);
  }, [entries, selectedCustomer]);

  const selectedBalance = useMemo(
    () => calculateCustomerBalance(selectedEntries),
    [selectedEntries]
  );

  const handleReceivePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCustomer) return;
    const amount = Number(payAmount);
    if (!amount || Number.isNaN(amount) || amount <= 0) {
      setPayError(t('credit.invalidAmount'));
      return;
    }

    await db.creditEntries.add({
      id: makeId(),
      customerId: selectedCustomer.id,
      date: new Date().toISOString(),
      type: 'paid',
      amount,
      note: payNote.trim() || undefined
    });

    setShowPayModal(false);
    setPayAmount('');
    setPayNote('');
    setPayError('');
  };

  const buildRemindMessage = (customer: Customer, amount: number) => {
    const useDevanagari = settings.language === 'ne' && settings.devanagariNumerals;
    return t('credit.remindMessage', {
      lng: settings.language,
      name: customer.name,
      shop: settings.shopName,
      amount: formatNumber(Math.round(amount), { devanagari: useDevanagari })
    });
  };

  const openWhatsApp = (customer: Customer, amount: number) => {
    const text = encodeURIComponent(buildRemindMessage(customer, amount));
    const cleaned = (customer.phone ?? '').replace(/\D/g, '');
    let phone = '';
    if (cleaned) {
      if (cleaned.length > 10 || cleaned.startsWith('977') || cleaned.startsWith('91')) {
        phone = cleaned;
      } else if (cleaned.startsWith('98') || cleaned.startsWith('97')) {
        phone = `977${cleaned}`;
      } else {
        phone = cleaned;
      }
    }
    const url = phone ? `https://wa.me/${phone}?text=${text}` : `https://wa.me/?text=${text}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const openSms = (customer: Customer, amount: number) => {
    const text = encodeURIComponent(buildRemindMessage(customer, amount));
    const phone = (customer.phone ?? '').replace(/\s+/g, '');
    window.location.href = `sms:${phone}?body=${text}`;
  };

  const openLinkedBill = async (saleId: string) => {
    const sale = await db.sales.get(saleId);
    if (sale) setViewingSale(sale);
  };

  if (selectedCustomer) {
    return (
      <div className="mx-auto max-w-lg p-3 pb-24">
        <button
          type="button"
          onClick={() => setSelectedCustomer(null)}
          className="mb-3 inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-white px-3 text-sm font-bold text-slate-700 shadow-sm"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{t('app.back')}</span>
        </button>

        <div className="mb-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h2 className="text-xl font-extrabold text-slate-900">{selectedCustomer.name}</h2>
          {selectedCustomer.phone && (
            <p className="text-sm text-slate-600">{selectedCustomer.phone}</p>
          )}
          <div className="mt-3 flex items-end justify-between">
            <div>
              <div className="text-xs font-semibold uppercase text-slate-500">
                {t('credit.pending')}
              </div>
              <div className="text-2xl font-extrabold text-amber-700 tabular-nums">
                {formatCurrency(Math.max(0, selectedBalance), lang, settings.devanagariNumerals)}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowPayModal(true)}
              className="flex min-h-[48px] items-center gap-1.5 rounded-xl bg-teal-700 px-4 text-sm font-bold text-white shadow active:bg-teal-800"
            >
              <Plus className="h-4 w-4" />
              <span>{t('credit.receivePayment')}</span>
            </button>
          </div>

          {selectedBalance > 0 && (
            <div className="mt-3 grid grid-cols-2 gap-2 border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={() => openWhatsApp(selectedCustomer, selectedBalance)}
                className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-emerald-600 text-sm font-bold text-white"
              >
                <MessageCircle className="h-4 w-4" />
                <span>{t('credit.remindWhatsApp')}</span>
              </button>
              <button
                type="button"
                onClick={() => openSms(selectedCustomer, selectedBalance)}
                className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-slate-800 text-sm font-bold text-white"
              >
                <Phone className="h-4 w-4" />
                <span>{t('credit.remindSMS')}</span>
              </button>
            </div>
          )}
        </div>

        <h3 className="mb-2 text-sm font-bold uppercase text-slate-500">{t('credit.history')}</h3>
        <div className="space-y-2">
          {selectedEntries.map((entry) => {
            const isGiven = entry.type === 'given';
            return (
              <div
                key={entry.id}
                className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-3"
              >
                <div>
                  <div className={`text-sm font-bold ${isGiven ? 'text-amber-700' : 'text-emerald-700'}`}>
                    {isGiven ? t('credit.creditGiven') : t('credit.paymentReceived')}
                  </div>
                  <div className="text-xs text-slate-500">
                    {formatDisplayDate(entry.date, settings.dateSystem, lang, settings.devanagariNumerals)}
                    {entry.note ? ` • ${entry.note}` : ''}
                  </div>
                  {entry.saleId && (
                    <button
                      type="button"
                      onClick={() => void openLinkedBill(entry.saleId!)}
                      className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-teal-700 underline"
                    >
                      <Receipt className="h-3.5 w-3.5" />
                      {t('credit.viewBill')}
                      {salesById.get(entry.saleId)
                        ? ` #${formatNumber(salesById.get(entry.saleId)!.billNumber, {
                            devanagari: lang === 'ne' && settings.devanagariNumerals
                          })}`
                        : ''}
                    </button>
                  )}
                </div>
                <div
                  className={`text-base font-extrabold tabular-nums ${
                    isGiven ? 'text-amber-700' : 'text-emerald-700'
                  }`}
                >
                  {isGiven ? '+' : '-'}
                  {formatCurrency(entry.amount, lang, settings.devanagariNumerals)}
                </div>
              </div>
            );
          })}
        </div>

        {showPayModal && (
          <div className="fixed inset-0 z-40 flex items-end justify-center bg-slate-900/60 sm:items-center">
            <form
              onSubmit={handleReceivePayment}
              className="pb-safe w-full max-w-lg space-y-3 rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-extrabold text-slate-900">{t('credit.receivePayment')}</h3>
                <button
                  type="button"
                  onClick={() => setShowPayModal(false)}
                  className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <input
                type="number"
                step="any"
                min="0"
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
                placeholder={t('credit.paymentAmount')}
                className="min-h-[52px] w-full rounded-xl border border-slate-300 px-3.5 text-lg font-bold"
                autoFocus
              />
              <input
                type="text"
                value={payNote}
                onChange={(e) => setPayNote(e.target.value)}
                placeholder={t('credit.paymentNote')}
                className="min-h-[48px] w-full rounded-xl border border-slate-300 px-3.5 text-base"
              />
              {payError && <p className="text-sm font-medium text-red-600">{payError}</p>}
              <button
                type="submit"
                className="min-h-[52px] w-full rounded-xl bg-teal-700 text-base font-extrabold text-white active:bg-teal-800"
              >
                {t('credit.savePayment')}
              </button>
            </form>
          </div>
        )}

        {viewingSale && (
          <BillView
            sale={viewingSale}
            settings={settings}
            mode="detail"
            allSales={sales}
            onNewSale={() => setViewingSale(null)}
            onClose={() => setViewingSale(null)}
            onSaleChanged={(updated) => {
              if (!updated) {
                setViewingSale(null);
              } else {
                setViewingSale(updated);
              }
            }}
          />
        )}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-lg p-3 pb-24">
      <h2 className="mb-3 text-xl font-extrabold text-slate-900">{t('credit.title')}</h2>

      <div className="mb-3 rounded-2xl bg-amber-500 p-4 text-slate-900 shadow-sm">
        <div className="text-xs font-bold uppercase tracking-wide opacity-80">
          {t('credit.totalPending')}
        </div>
        <div className="text-3xl font-extrabold tabular-nums">
          {formatCurrency(totalPending, lang, settings.devanagariNumerals)}
        </div>
      </div>

      {customerSummaries.length > 0 && (
        <div className="mb-3 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setSortBy('largest')}
            className={`min-h-[44px] rounded-xl border text-sm font-bold ${
              sortBy === 'largest'
                ? 'border-teal-700 bg-teal-50 text-teal-800'
                : 'border-slate-200 bg-white text-slate-600'
            }`}
          >
            {t('credit.sortLargest')}
          </button>
          <button
            type="button"
            onClick={() => setSortBy('oldest')}
            className={`min-h-[44px] rounded-xl border text-sm font-bold ${
              sortBy === 'oldest'
                ? 'border-teal-700 bg-teal-50 text-teal-800'
                : 'border-slate-200 bg-white text-slate-600'
            }`}
          >
            {t('credit.sortOldest')}
          </button>
        </div>
      )}

      {customerSummaries.length === 0 ? (
        <div className="mt-8 flex flex-col items-center rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
          <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
            <HandCoins className="h-7 w-7" />
          </div>
          <h3 className="text-lg font-bold text-slate-800">{t('credit.emptyTitle')}</h3>
          <p className="mt-1 text-sm text-slate-600">{t('credit.emptyText')}</p>
        </div>
      ) : (
        <div className="space-y-2">
          {customerSummaries.map(({ customer, balance, lastDate }) => (
            <button
              key={customer.id}
              type="button"
              onClick={() => setSelectedCustomer(customer)}
              className="flex min-h-[68px] w-full items-center justify-between rounded-2xl border border-slate-200 bg-white p-3.5 text-left shadow-sm active:bg-slate-50"
            >
              <div className="min-w-0 pr-2">
                <div className="truncate text-base font-bold text-slate-900">{customer.name}</div>
                <div className="text-xs text-slate-500">
                  {t('credit.lastTxn')}:{' '}
                  {lastDate
                    ? formatDisplayDate(lastDate, settings.dateSystem, lang, settings.devanagariNumerals)
                    : '-'}
                </div>
              </div>
              <div className="shrink-0 text-right">
                <div className="text-lg font-extrabold text-amber-700 tabular-nums">
                  {formatCurrency(balance, lang, settings.devanagariNumerals)}
                </div>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
