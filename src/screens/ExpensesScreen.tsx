import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, Plus, Repeat, Trash2, Wallet, X } from 'lucide-react';
import { db, deleteLoss, makeId, recordLoss } from '../db/database';
import {
  formatCurrency,
  formatDisplayDate,
  formatNumber,
  round2,
  toLocalDateInputValue
} from '../lib/format';
import type { ExpenseCategory, Settings } from '../types';

const CATEGORIES: ExpenseCategory[] = [
  'rent',
  'electricity',
  'water',
  'internet',
  'salary',
  'fuel',
  'other',
  'custom'
];

interface ExpensesScreenProps {
  settings: Settings;
}

export function ExpensesScreen({ settings }: ExpensesScreenProps) {
  const { t } = useTranslation();
  const expenses = useLiveQuery(() => db.expenses.orderBy('date').reverse().toArray(), []) ?? [];
  const losses = useLiveQuery(() => db.losses.orderBy('date').reverse().toArray(), []) ?? [];
  const products = useLiveQuery(() => db.products.orderBy('name').toArray(), []) ?? [];

  const [tab, setTab] = useState<'regular' | 'losses'>('regular');
  const [showExpenseModal, setShowExpenseModal] = useState(false);
  const [showLossModal, setShowLossModal] = useState(false);

  // Regular expense form
  const [category, setCategory] = useState<ExpenseCategory>('rent');
  const [customCategory, setCustomCategory] = useState('');
  const [amount, setAmount] = useState('');
  const [expDate, setExpDate] = useState(toLocalDateInputValue(new Date().toISOString()));
  const [expNote, setExpNote] = useState('');
  const [recurring, setRecurring] = useState(false);
  const [recurringDay, setRecurringDay] = useState(String(Math.min(28, new Date().getDate())));
  const [expError, setExpError] = useState('');

  // Loss form
  const [lossProductId, setLossProductId] = useState('');
  const [lossQty, setLossQty] = useState('1');
  const [lossUnitCost, setLossUnitCost] = useState('');
  const [lossDate, setLossDate] = useState(toLocalDateInputValue(new Date().toISOString()));
  const [lossReason, setLossReason] = useState('');
  const [lossError, setLossError] = useState('');

  const lang = settings.language;
  const devanagari = lang === 'ne' && settings.devanagariNumerals;

  const totalExpenses = useMemo(
    () => round2(expenses.reduce((sum, e) => sum + e.amount, 0)),
    [expenses]
  );
  const totalLosses = useMemo(
    () => round2(losses.reduce((sum, l) => sum + l.totalCost, 0)),
    [losses]
  );

  const selectedLossProduct = products.find((p) => p.id === lossProductId);

  const handleSaveExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    setExpError('');
    const numAmount = Number(amount);
    if (!numAmount || Number.isNaN(numAmount) || numAmount <= 0) {
      setExpError(t('expenses.invalidAmount'));
      return;
    }
    const dayNum = Math.min(28, Math.max(1, Math.round(Number(recurringDay) || 1)));
    const isoDate = new Date(`${expDate}T12:00:00`).toISOString();

    await db.expenses.add({
      id: makeId(),
      date: isoDate,
      category,
      customCategory: category === 'custom' ? customCategory.trim() || undefined : undefined,
      amount: round2(numAmount),
      note: expNote.trim() || undefined,
      recurringDay: recurring ? dayNum : undefined
    });

    setShowExpenseModal(false);
    setAmount('');
    setCustomCategory('');
    setExpNote('');
    setRecurring(false);
  };

  const handleDeleteExpense = async (id: string) => {
    if (!window.confirm(t('expenses.deleteConfirm'))) return;
    await db.expenses.delete(id);
  };

  const handleSaveLoss = async (e: React.FormEvent) => {
    e.preventDefault();
    setLossError('');
    if (!selectedLossProduct) {
      setLossError(t('expenses.productRequired'));
      return;
    }
    const qty = Number(lossQty);
    if (!qty || Number.isNaN(qty) || qty <= 0) {
      setLossError(t('expenses.invalidQty'));
      return;
    }
    const unitCostRaw = lossUnitCost === '' ? (selectedLossProduct.costPrice ?? 0) : Number(lossUnitCost);
    const unitCost = Number.isFinite(unitCostRaw) && unitCostRaw >= 0 ? unitCostRaw : 0;

    await recordLoss({
      date: new Date(`${lossDate}T12:00:00`).toISOString(),
      productId: selectedLossProduct.id,
      productName: selectedLossProduct.name,
      qty,
      unitCost,
      reason: lossReason.trim() || undefined
    });

    setShowLossModal(false);
    setLossProductId('');
    setLossQty('1');
    setLossUnitCost('');
    setLossReason('');
  };

  const handleDeleteLoss = async (id: string) => {
    if (!window.confirm(t('expenses.deleteLossConfirm'))) return;
    await deleteLoss(id);
  };

  return (
    <div className="mx-auto max-w-lg p-3 pb-24">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-xl font-extrabold text-slate-900">{t('expenses.title')}</h2>
        <button
          type="button"
          onClick={() => (tab === 'regular' ? setShowExpenseModal(true) : setShowLossModal(true))}
          className="flex min-h-[44px] items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 text-sm font-bold text-white shadow active:bg-teal-800"
        >
          <Plus className="h-4 w-4" />
          <span>{tab === 'regular' ? t('expenses.addExpense') : t('expenses.addLoss')}</span>
        </button>
      </div>

      {/* Inner tabs */}
      <div className="mb-3 grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => setTab('regular')}
          className={`min-h-[46px] rounded-xl border text-sm font-bold ${
            tab === 'regular'
              ? 'border-teal-700 bg-teal-700 text-white'
              : 'border-slate-200 bg-white text-slate-700'
          }`}
        >
          {t('expenses.tabRegular')}
        </button>
        <button
          type="button"
          onClick={() => setTab('losses')}
          className={`min-h-[46px] rounded-xl border text-sm font-bold ${
            tab === 'losses'
              ? 'border-amber-600 bg-amber-600 text-white'
              : 'border-slate-200 bg-white text-slate-700'
          }`}
        >
          {t('expenses.tabLosses')}
        </button>
      </div>

      {/* Summary card */}
      <div
        className={`mb-3 rounded-2xl p-4 text-white shadow-sm ${
          tab === 'regular' ? 'bg-teal-700' : 'bg-amber-600'
        }`}
      >
        <div className="text-xs font-bold uppercase opacity-90">
          {tab === 'regular' ? t('expenses.totalExpenses') : t('expenses.totalLosses')}
        </div>
        <div className="text-3xl font-extrabold tabular-nums">
          {formatCurrency(
            tab === 'regular' ? totalExpenses : totalLosses,
            lang,
            settings.devanagariNumerals
          )}
        </div>
      </div>

      {tab === 'regular' ? (
        expenses.length === 0 ? (
          <div className="mt-6 flex flex-col items-center rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
            <Wallet className="mb-2 h-8 w-8 text-teal-700 opacity-60" />
            <p className="text-sm font-medium text-slate-600">{t('expenses.emptyExpenses')}</p>
          </div>
        ) : (
          <div className="space-y-2">
            {expenses.map((exp) => (
              <div
                key={exp.id}
                className="flex items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-sm font-bold text-slate-900">
                      {exp.category === 'custom' && exp.customCategory
                        ? exp.customCategory
                        : t(`expenses.categories.${exp.category}`)}
                    </span>
                    {exp.recurringDay && (
                      <span className="inline-flex items-center gap-0.5 rounded bg-teal-50 px-1.5 py-0.5 text-[10px] font-bold text-teal-800">
                        <Repeat className="h-3 w-3" />
                        {t('expenses.recurringBadge')}
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-500">
                    {formatDisplayDate(exp.date, settings.dateSystem, lang, settings.devanagariNumerals)}
                    {exp.note ? ` • ${exp.note}` : ''}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span className="text-base font-extrabold text-slate-900 tabular-nums">
                    {formatCurrency(exp.amount, lang, settings.devanagariNumerals)}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleDeleteExpense(exp.id)}
                    className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-400 hover:bg-red-50 hover:text-red-600"
                    aria-label={t('app.delete')}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      ) : losses.length === 0 ? (
        <div className="mt-6 flex flex-col items-center rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
          <AlertTriangle className="mb-2 h-8 w-8 text-amber-600 opacity-60" />
          <p className="text-sm font-medium text-slate-600">{t('expenses.emptyLosses')}</p>
        </div>
      ) : (
        <div className="space-y-2">
          {losses.map((loss) => (
            <div
              key={loss.id}
              className="flex items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm"
            >
              <div className="min-w-0">
                <div className="truncate text-sm font-bold text-slate-900">
                  {loss.productName}{' '}
                  <span className="text-xs font-semibold text-slate-500">
                    × {formatNumber(loss.qty, { devanagari })}
                  </span>
                </div>
                <div className="text-xs text-slate-500">
                  {formatDisplayDate(loss.date, settings.dateSystem, lang, settings.devanagariNumerals)}
                  {loss.reason ? ` • ${loss.reason}` : ''}
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <span className="text-base font-extrabold text-amber-700 tabular-nums">
                  {formatCurrency(loss.totalCost, lang, settings.devanagariNumerals)}
                </span>
                <button
                  type="button"
                  onClick={() => void handleDeleteLoss(loss.id)}
                  className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-400 hover:bg-red-50 hover:text-red-600"
                  aria-label={t('app.delete')}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add Expense Modal */}
      {showExpenseModal && (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-slate-900/60 sm:items-center">
          <form
            onSubmit={handleSaveExpense}
            className="pb-safe max-h-[90vh] w-full max-w-lg space-y-3 overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold text-slate-900">{t('expenses.addExpense')}</h3>
              <button
                type="button"
                onClick={() => setShowExpenseModal(false)}
                className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`min-h-[40px] rounded-xl border px-2 text-xs font-bold ${
                    category === cat
                      ? 'border-teal-700 bg-teal-50 text-teal-800'
                      : 'border-slate-200 bg-white text-slate-700'
                  }`}
                >
                  {t(`expenses.categories.${cat}`)}
                </button>
              ))}
            </div>

            {category === 'custom' && (
              <input
                type="text"
                value={customCategory}
                onChange={(e) => setCustomCategory(e.target.value)}
                placeholder={t('expenses.customCategoryPlaceholder')}
                className="min-h-[48px] w-full rounded-xl border border-slate-300 px-3 text-base"
              />
            )}

            <input
              type="number"
              step="any"
              min="0"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder={t('expenses.amount')}
              className="min-h-[52px] w-full rounded-xl border border-slate-300 px-3.5 text-lg font-bold"
              autoFocus
            />

            <input
              type="date"
              value={expDate}
              onChange={(e) => setExpDate(e.target.value)}
              aria-label={t('expenses.date')}
              className="min-h-[48px] w-full rounded-xl border border-slate-300 px-3 text-base"
            />

            <input
              type="text"
              value={expNote}
              onChange={(e) => setExpNote(e.target.value)}
              placeholder={t('expenses.notePlaceholder')}
              className="min-h-[48px] w-full rounded-xl border border-slate-300 px-3 text-base"
            />

            <label className="flex min-h-[46px] cursor-pointer items-center justify-between rounded-xl bg-slate-50 px-3 text-sm font-semibold text-slate-800">
              <span>{t('expenses.recurringLabel')}</span>
              <input
                type="checkbox"
                checked={recurring}
                onChange={(e) => setRecurring(e.target.checked)}
                className="h-5 w-5 accent-teal-700"
              />
            </label>

            {recurring && (
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  {t('expenses.recurringDay')}
                </label>
                <input
                  type="number"
                  min="1"
                  max="28"
                  value={recurringDay}
                  onChange={(e) => setRecurringDay(e.target.value)}
                  className="min-h-[46px] w-full rounded-xl border border-slate-300 px-3 text-base font-bold"
                />
              </div>
            )}

            {expError && <p className="text-sm font-semibold text-red-600">{expError}</p>}

            <button
              type="submit"
              className="min-h-[52px] w-full rounded-xl bg-teal-700 text-base font-extrabold text-white active:bg-teal-800"
            >
              {t('expenses.saveExpense')}
            </button>
          </form>
        </div>
      )}

      {/* Add Loss Modal */}
      {showLossModal && (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-slate-900/60 sm:items-center">
          <form
            onSubmit={handleSaveLoss}
            className="pb-safe max-h-[90vh] w-full max-w-lg space-y-3 overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold text-slate-900">{t('expenses.addLoss')}</h3>
              <button
                type="button"
                onClick={() => setShowLossModal(false)}
                className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <select
              value={lossProductId}
              onChange={(e) => {
                const pid = e.target.value;
                setLossProductId(pid);
                const found = products.find((p) => p.id === pid);
                setLossUnitCost(found?.costPrice !== undefined ? String(found.costPrice) : '');
              }}
              className="min-h-[48px] w-full rounded-xl border border-slate-300 bg-white px-3 text-base"
            >
              <option value="">-- {t('expenses.selectProduct')} --</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({formatNumber(p.stockQty, { devanagari })})
                </option>
              ))}
            </select>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  {t('expenses.qty')}
                </label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={lossQty}
                  onChange={(e) => setLossQty(e.target.value)}
                  className="min-h-[48px] w-full rounded-xl border border-slate-300 px-3 text-base font-bold"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  {t('expenses.unitCost')}
                </label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={lossUnitCost}
                  onChange={(e) => setLossUnitCost(e.target.value)}
                  placeholder="0"
                  className="min-h-[48px] w-full rounded-xl border border-slate-300 px-3 text-base font-bold"
                />
              </div>
            </div>

            <input
              type="date"
              value={lossDate}
              onChange={(e) => setLossDate(e.target.value)}
              aria-label={t('expenses.date')}
              className="min-h-[48px] w-full rounded-xl border border-slate-300 px-3 text-base"
            />

            <input
              type="text"
              value={lossReason}
              onChange={(e) => setLossReason(e.target.value)}
              placeholder={t('expenses.lossReasonPlaceholder')}
              className="min-h-[48px] w-full rounded-xl border border-slate-300 px-3 text-base"
            />

            {lossError && <p className="text-sm font-semibold text-red-600">{lossError}</p>}

            <button
              type="submit"
              className="min-h-[52px] w-full rounded-xl bg-amber-600 text-base font-extrabold text-white active:bg-amber-700"
            >
              {t('expenses.saveLoss')}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
