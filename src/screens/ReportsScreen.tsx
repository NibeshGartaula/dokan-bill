import { useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useTranslation } from 'react-i18next';
import { BarChart3, ChevronRight, Download, FileSpreadsheet, FileText, X } from 'lucide-react';
import { db } from '../db/database';
import { calculateEstimatedProfit, getSaleSign, isSaleCancelled } from '../lib/calc';
import {
  formatCurrency,
  formatDisplayDate,
  formatDisplayDateTime,
  formatNumber,
  round2,
  toLocalDateInputValue
} from '../lib/format';
import {
  buildMonthlyAccountingData,
  exportMonthlyAccountsExcel,
  exportMonthlyAccountsPdf
} from '../lib/monthlyAccounts';
import { reportElementToA4Pdf } from '../lib/pdf';
import { SimpleBarChart, type BarDatum } from '../components/SimpleBarChart';
import { BillView } from '../components/BillView';
import type { CreditEntry, Customer, Purchase, Sale, Settings } from '../types';

type PeriodKey = 'today' | 'week' | 'month' | 'custom';
type DrillKey =
  | 'totalSales'
  | 'billCount'
  | 'cashSales'
  | 'qrSales'
  | 'creditGiven'
  | 'creditReceived'
  | 'totalPurchases'
  | 'vatCollected'
  | 'estimatedProfit'
  | 'expenses'
  | 'actualProfit';

interface ReportsScreenProps {
  settings: Settings;
}

export function ReportsScreen({ settings }: ReportsScreenProps) {
  const { t } = useTranslation();
  const reportRef = useRef<HTMLDivElement>(null);

  const sales = useLiveQuery(() => db.sales.toArray(), []) ?? [];
  const purchases = useLiveQuery(() => db.purchases.toArray(), []) ?? [];
  const creditEntries = useLiveQuery(() => db.creditEntries.toArray(), []) ?? [];
  const customers = useLiveQuery(() => db.customers.toArray(), []) ?? [];
  const expenses = useLiveQuery(() => db.expenses.toArray(), []) ?? [];
  const losses = useLiveQuery(() => db.losses.toArray(), []) ?? [];
  const products = useLiveQuery(() => db.products.toArray(), []) ?? [];

  const [period, setPeriod] = useState<PeriodKey>('today');
  const todayStr = toLocalDateInputValue(new Date().toISOString());
  const [customFrom, setCustomFrom] = useState(todayStr);
  const [customTo, setCustomTo] = useState(todayStr);
  const [notSellingMonth, setNotSellingMonth] = useState(todayStr.slice(0, 7));
  const [showMonthlyAccounts, setShowMonthlyAccounts] = useState(false);
  const [accountsMonth, setAccountsMonth] = useState(todayStr.slice(0, 7));
  const [activeDrill, setActiveDrill] = useState<DrillKey | null>(null);
  const [viewingSale, setViewingSale] = useState<Sale | null>(null);

  const lang = settings.language;
  const devanagari = lang === 'ne' && settings.devanagariNumerals;

  const customerMap = useMemo(() => {
    const map = new Map<string, Customer>();
    for (const c of customers) map.set(c.id, c);
    return map;
  }, [customers]);

  const { startMs, endMs } = useMemo(() => {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const endOfToday = startOfToday + 86_400_000 - 1;

    if (period === 'today') return { startMs: startOfToday, endMs: endOfToday };
    if (period === 'week') {
      return { startMs: startOfToday - 6 * 86_400_000, endMs: endOfToday };
    }
    if (period === 'month') {
      const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
      return { startMs: monthStart, endMs: endOfToday };
    }
    const f = new Date(`${customFrom}T00:00:00`).getTime();
    const to = new Date(`${customTo}T23:59:59`).getTime();
    return {
      startMs: Number.isNaN(f) ? startOfToday : f,
      endMs: Number.isNaN(to) ? endOfToday : to
    };
  }, [period, customFrom, customTo]);

  const stats = useMemo(() => {
    const inRange = (iso: string) => {
      const ms = new Date(iso).getTime();
      return ms >= startMs && ms <= endMs;
    };

    const periodSales = sales
      .filter((s) => inRange(s.date))
      .sort((a, b) => b.billNumber - a.billNumber);
    const activePeriodSales = periodSales.filter((s) => !isSaleCancelled(s));
    const periodPurchases = purchases
      .filter((p) => inRange(p.date))
      .sort((a, b) => b.date.localeCompare(a.date));
    const periodCredits = creditEntries
      .filter((c) => inRange(c.date))
      .sort((a, b) => b.date.localeCompare(a.date));

    const totalSales = round2(
      activePeriodSales.reduce((s, x) => s + getSaleSign(x) * x.total, 0)
    );
    const cashSales = round2(
      activePeriodSales
        .filter((s) => (s.isReturn ? s.refundMethod !== 'credit' : s.paymentMethod === 'cash'))
        .reduce((s, x) => s + getSaleSign(x) * x.total, 0)
    );
    const qrSales = round2(
      activePeriodSales
        .filter((s) => !s.isReturn && s.paymentMethod === 'qr')
        .reduce((s, x) => s + x.total, 0)
    );
    const creditGiven = round2(
      periodCredits.filter((c) => c.type === 'given').reduce((s, x) => s + x.amount, 0)
    );
    const creditReceived = round2(
      periodCredits.filter((c) => c.type === 'paid').reduce((s, x) => s + x.amount, 0)
    );
    const vatCollected = round2(
      activePeriodSales.reduce((s, x) => s + getSaleSign(x) * x.vatTotal, 0)
    );
    const totalPurchases = round2(periodPurchases.reduce((s, x) => s + x.total, 0));
    const estimatedProfit = calculateEstimatedProfit(activePeriodSales);
    const periodExpenses = expenses
      .filter((e) => inRange(e.date))
      .sort((a, b) => b.date.localeCompare(a.date));
    const periodLosses = losses
      .filter((l) => inRange(l.date))
      .sort((a, b) => b.date.localeCompare(a.date));
    const totalExpensesOnly = round2(periodExpenses.reduce((s, x) => s + x.amount, 0));
    const totalLosses = round2(periodLosses.reduce((s, x) => s + x.totalCost, 0));
    const totalExpensesAndLosses = round2(totalExpensesOnly + totalLosses);
    const actualProfit = round2(estimatedProfit - totalExpensesAndLosses);

    // Top 10 products
    const productMap = new Map<string, { name: string; qty: number; revenue: number }>();
    const dayMap = new Map<string, number>();

    for (const sale of activePeriodSales) {
      const sign = getSaleSign(sale);
      const dayKey = sale.date.slice(0, 10);
      dayMap.set(dayKey, round2((dayMap.get(dayKey) ?? 0) + sign * sale.total));

      for (const item of sale.items) {
        const prev = productMap.get(item.productId) ?? { name: item.name, qty: 0, revenue: 0 };
        prev.qty = round2(prev.qty + sign * item.qty);
        prev.revenue = round2(prev.revenue + sign * item.qty * item.price);
        productMap.set(item.productId, prev);
      }
    }

    const topProducts = Array.from(productMap.values())
      .filter((p) => p.qty > 0 || p.revenue > 0)
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 10);

    const chartData: BarDatum[] = Array.from(dayMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-7)
      .map(([iso, val]) => ({
        label: formatDisplayDate(`${iso}T12:00:00`, settings.dateSystem, lang, settings.devanagariNumerals)
          .split(' ')
          .slice(0, 2)
          .join(' '),
        value: Math.max(0, val)
      }));

    return {
      periodSales,
      activePeriodSales,
      periodPurchases,
      periodCredits,
      periodExpenses,
      periodLosses,
      totalSales,
      cashSales,
      qrSales,
      creditGiven,
      creditReceived,
      billCount: activePeriodSales.length,
      totalPurchases,
      vatCollected,
      estimatedProfit,
      totalExpensesOnly,
      totalLosses,
      totalExpensesAndLosses,
      actualProfit,
      topProducts,
      chartData
    };
  }, [sales, purchases, creditEntries, expenses, losses, startMs, endMs, settings.dateSystem, lang, settings.devanagariNumerals]);

  const itemProfitList = useMemo(() => {
    const map = new Map<string, { productId: string; name: string; qty: number; profit: number }>();
    for (const sale of stats.activePeriodSales) {
      const sign = getSaleSign(sale);
      const totalLineNet = sale.items.reduce(
        (sum, item) => sum + Math.max(0, item.qty * item.price - (item.discountAmount ?? 0)),
        0
      );
      const billDisc = sale.billDiscountAmount ?? 0;

      for (const item of sale.items) {
        if (typeof item.costPrice !== 'number' || !Number.isFinite(item.costPrice)) continue;
        const lineNet = Math.max(0, item.qty * item.price - (item.discountAmount ?? 0));
        const billDiscShare =
          totalLineNet > 0 && billDisc > 0 ? (lineNet / totalLineNet) * billDisc : 0;
        const lineProfit = sign * (lineNet - billDiscShare - item.costPrice * item.qty);
        const prev = map.get(item.productId) ?? {
          productId: item.productId,
          name: item.name,
          qty: 0,
          profit: 0
        };
        prev.qty = round2(prev.qty + sign * item.qty);
        prev.profit = round2(prev.profit + lineProfit);
        map.set(item.productId, prev);
      }
    }
    return Array.from(map.values()).sort((a, b) => b.profit - a.profit);
  }, [stats.activePeriodSales]);

  const notSellingProducts = useMemo(() => {
    const soldIds = new Set<string>();
    for (const sale of sales) {
      if (isSaleCancelled(sale) || sale.isReturn) continue;
      if (sale.date.slice(0, 7) !== notSellingMonth) continue;
      for (const item of sale.items) {
        soldIds.add(item.productId);
      }
    }
    return products
      .filter((p) => !soldIds.has(p.id))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [sales, products, notSellingMonth]);

  const handleExportCsv = () => {
    const header = ['Bill No', 'Date', 'Status', 'Type', 'Customer', 'Payment', 'Subtotal', 'VAT', 'Total'];
    const rows = stats.periodSales.map((s) => [
      s.billNumber,
      formatDisplayDate(s.date, settings.dateSystem, 'en', false),
      s.status ?? 'active',
      s.isReturn ? 'return' : 'sale',
      `"${(s.customerName ?? '').replace(/"/g, '""')}"`,
      s.paymentMethod,
      s.subtotal,
      s.vatTotal,
      s.total
    ]);
    const csv = [header, ...rows].map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dokan-bill-report-${period}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportPdf = async () => {
    if (!reportRef.current) return;
    await reportElementToA4Pdf(reportRef.current, `dokan-bill-report-${period}.pdf`);
  };

  const cards: Array<{ key: DrillKey; label: string; value: string; highlight?: boolean }> = [
    { key: 'totalSales', label: t('reports.totalSales'), value: formatCurrency(stats.totalSales, lang, settings.devanagariNumerals), highlight: true },
    { key: 'billCount', label: t('reports.billCount'), value: formatNumber(stats.billCount, { devanagari }) },
    { key: 'cashSales', label: t('reports.cashSales'), value: formatCurrency(stats.cashSales, lang, settings.devanagariNumerals) },
    { key: 'qrSales', label: t('reports.qrSales'), value: formatCurrency(stats.qrSales, lang, settings.devanagariNumerals) },
    { key: 'creditGiven', label: t('reports.creditGiven'), value: formatCurrency(stats.creditGiven, lang, settings.devanagariNumerals) },
    { key: 'creditReceived', label: t('reports.creditReceived'), value: formatCurrency(stats.creditReceived, lang, settings.devanagariNumerals) },
    { key: 'totalPurchases', label: t('reports.totalPurchases'), value: formatCurrency(stats.totalPurchases, lang, settings.devanagariNumerals) },
    ...(settings.vatRegistered
      ? [{ key: 'vatCollected' as DrillKey, label: t('reports.vatCollected'), value: formatCurrency(stats.vatCollected, lang, settings.devanagariNumerals) }]
      : []),
    { key: 'estimatedProfit', label: t('reports.estimatedProfit'), value: formatCurrency(stats.estimatedProfit, lang, settings.devanagariNumerals) },
    { key: 'expenses', label: t('reports.expenses'), value: formatCurrency(stats.totalExpensesAndLosses, lang, settings.devanagariNumerals) },
    { key: 'actualProfit', label: t('reports.actualProfit'), value: formatCurrency(stats.actualProfit, lang, settings.devanagariNumerals) }
  ];

  const drillTitle = activeDrill ? t(`reports.${activeDrill}`) : '';

  const drillSales: Sale[] = useMemo(() => {
    if (!activeDrill) return [];
    if (activeDrill === 'totalSales' || activeDrill === 'billCount') return stats.periodSales;
    if (activeDrill === 'cashSales') {
      return stats.periodSales.filter((s) =>
        s.isReturn ? s.refundMethod !== 'credit' : s.paymentMethod === 'cash'
      );
    }
    if (activeDrill === 'qrSales') {
      return stats.periodSales.filter((s) => !s.isReturn && s.paymentMethod === 'qr');
    }
    if (activeDrill === 'vatCollected') {
      return stats.periodSales.filter((s) => s.vatTotal > 0);
    }
    if (activeDrill === 'estimatedProfit') {
      return stats.periodSales.filter((s) =>
        s.items.some((i) => typeof i.costPrice === 'number' && Number.isFinite(i.costPrice))
      );
    }
    return [];
  }, [activeDrill, stats.periodSales]);

  const drillCredits: CreditEntry[] = useMemo(() => {
    if (activeDrill === 'creditGiven') return stats.periodCredits.filter((c) => c.type === 'given');
    if (activeDrill === 'creditReceived') return stats.periodCredits.filter((c) => c.type === 'paid');
    return [];
  }, [activeDrill, stats.periodCredits]);

  const drillPurchases: Purchase[] = activeDrill === 'totalPurchases' ? stats.periodPurchases : [];

  const openCreditSale = async (saleId?: string) => {
    if (!saleId) return;
    const found = sales.find((s) => s.id === saleId) ?? (await db.sales.get(saleId));
    if (found) setViewingSale(found);
  };

  const monthlyAccountsData = useMemo(() => {
    if (!showMonthlyAccounts) return null;
    return buildMonthlyAccountingData(accountsMonth, {
      sales,
      purchases,
      creditEntries,
      customers,
      expenses,
      losses,
      settings
    });
  }, [
    showMonthlyAccounts,
    accountsMonth,
    sales,
    purchases,
    creditEntries,
    customers,
    expenses,
    losses,
    settings
  ]);

  return (
    <div className="mx-auto max-w-lg p-3 pb-24">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-xl font-extrabold text-slate-900">{t('reports.title')}</h2>
        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={handleExportCsv}
            className="flex min-h-[40px] items-center gap-1 rounded-xl border border-slate-300 bg-white px-2.5 text-xs font-bold text-slate-800"
          >
            <FileSpreadsheet className="h-4 w-4 text-teal-700" />
            <span>CSV</span>
          </button>
          <button
            type="button"
            onClick={() => void handleExportPdf()}
            className="flex min-h-[40px] items-center gap-1 rounded-xl bg-teal-700 px-2.5 text-xs font-bold text-white"
          >
            <Download className="h-4 w-4" />
            <span>PDF</span>
          </button>
        </div>
      </div>

      {/* Period selector */}
      <div className="mb-2 grid grid-cols-4 gap-1.5">
        {(['today', 'week', 'month', 'custom'] as PeriodKey[]).map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => setPeriod(key)}
            className={`min-h-[44px] rounded-xl border text-xs font-bold ${
              period === key
                ? 'border-teal-700 bg-teal-700 text-white'
                : 'border-slate-200 bg-white text-slate-700'
            }`}
          >
            {t(`reports.${key}`)}
          </button>
        ))}
      </div>

      {/* Monthly accounting package trigger */}
      <button
        type="button"
        onClick={() => setShowMonthlyAccounts(true)}
        className="mb-3 flex min-h-[48px] w-full items-center justify-between rounded-xl border border-teal-200 bg-teal-50 px-3.5 text-sm font-bold text-teal-900 active:bg-teal-100"
      >
        <span className="flex items-center gap-2">
          <FileText className="h-4 w-4 text-teal-700" />
          {t('reports.monthlyAccounts')}
        </span>
        <ChevronRight className="h-4 w-4 text-teal-700" />
      </button>

      {period === 'custom' && (
        <div className="mb-3 grid grid-cols-2 gap-2 rounded-2xl border border-slate-200 bg-white p-3">
          <div>
            <label className="text-xs font-bold text-slate-600">{t('reports.from')}</label>
            <input
              type="date"
              value={customFrom}
              onChange={(e) => setCustomFrom(e.target.value)}
              className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-300 px-2 text-sm"
            />
          </div>
          <div>
            <label className="text-xs font-bold text-slate-600">{t('reports.to')}</label>
            <input
              type="date"
              value={customTo}
              onChange={(e) => setCustomTo(e.target.value)}
              className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-300 px-2 text-sm"
            />
          </div>
        </div>
      )}

      <div ref={reportRef} className="space-y-3">
        <div className="grid grid-cols-2 gap-2">
          {cards.map((card) => (
            <button
              key={card.key}
              type="button"
              onClick={() => setActiveDrill(card.key)}
              className={`rounded-2xl border p-3 text-left shadow-sm transition active:scale-[0.98] ${
                card.highlight
                  ? 'col-span-2 border-teal-700 bg-teal-700 text-white'
                  : 'border-slate-200 bg-white text-slate-900'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className={`text-xs font-semibold ${card.highlight ? 'text-teal-100' : 'text-slate-500'}`}>
                  {card.label}
                </span>
                <ChevronRight className={`h-4 w-4 ${card.highlight ? 'text-teal-200' : 'text-slate-400'}`} />
              </div>
              <div className={`mt-0.5 font-extrabold tabular-nums ${card.highlight ? 'text-3xl' : 'text-lg'}`}>
                {card.value}
              </div>
            </button>
          ))}
        </div>

        <p className="px-1 text-xs text-slate-500">
          {t('reports.tapToView')} • {t('reports.profitNote')}
        </p>

        {stats.chartData.length > 0 && (
          <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm">
            <h3 className="mb-2 text-sm font-bold text-slate-800">{t('reports.salesChart')}</h3>
            <SimpleBarChart data={stats.chartData} devanagari={devanagari} />
          </div>
        )}

        <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm">
          <h3 className="mb-2 text-sm font-bold text-slate-800">{t('reports.topProducts')}</h3>
          {stats.topProducts.length === 0 ? (
            <div className="flex flex-col items-center py-6 text-center text-slate-500">
              <BarChart3 className="mb-2 h-8 w-8 opacity-40" />
              <p className="text-sm">{t('reports.noData')}</p>
            </div>
          ) : (
            <div className="space-y-2">
              {stats.topProducts.map((p, idx) => (
                <div key={`${p.name}-${idx}`} className="flex items-center justify-between border-b border-slate-100 pb-2 last:border-0 last:pb-0">
                  <div className="min-w-0 pr-2">
                    <span className="mr-1.5 text-xs font-bold text-teal-700">
                      {formatNumber(idx + 1, { devanagari })}.
                    </span>
                    <span className="font-semibold text-slate-900">{p.name}</span>
                    <span className="ml-2 text-xs text-slate-500">
                      ({formatNumber(p.qty, { devanagari })})
                    </span>
                  </div>
                  <div className="shrink-0 font-bold text-slate-800 tabular-nums">
                    {formatCurrency(p.revenue, lang, settings.devanagariNumerals)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Item-wise Profit list */}
        <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm">
          <h3 className="mb-2 text-sm font-bold text-slate-800">{t('reports.itemProfit')}</h3>
          {itemProfitList.length === 0 ? (
            <p className="py-4 text-center text-sm text-slate-500">{t('reports.noData')}</p>
          ) : (
            <div className="space-y-2">
              {itemProfitList.map((item) => (
                <div
                  key={item.productId}
                  className="flex items-center justify-between border-b border-slate-100 pb-2 last:border-0 last:pb-0"
                >
                  <div className="min-w-0 pr-2">
                    <span className="font-semibold text-slate-900">{item.name}</span>
                    <span className="ml-2 text-xs text-slate-500">
                      ({formatNumber(item.qty, { devanagari })})
                    </span>
                  </div>
                  <div
                    className={`shrink-0 font-bold tabular-nums ${
                      item.profit < 0 ? 'text-red-600' : 'text-emerald-700'
                    }`}
                  >
                    {formatCurrency(item.profit, lang, settings.devanagariNumerals)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Not-Selling Items list */}
        <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-800">{t('reports.notSelling')}</h3>
            <input
              type="month"
              value={notSellingMonth}
              onChange={(e) => setNotSellingMonth(e.target.value)}
              aria-label={t('reports.chooseMonth')}
              className="min-h-[36px] rounded-lg border border-slate-300 px-2 text-xs font-bold text-slate-700"
            />
          </div>
          {notSellingProducts.length === 0 ? (
            <p className="py-4 text-center text-sm text-slate-500">{t('reports.noNotSelling')}</p>
          ) : (
            <div className="space-y-1.5">
              {notSellingProducts.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between border-b border-slate-100 pb-1.5 text-sm last:border-0 last:pb-0"
                >
                  <span className="truncate pr-2 font-medium text-slate-800">{p.name}</span>
                  <span className="shrink-0 text-xs font-semibold text-slate-500">
                    {t('reports.stockLeft')}: {formatNumber(p.stockQty, { devanagari })}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Drill-down records drawer */}
      {activeDrill && (
        <div className="fixed inset-0 z-40 flex flex-col bg-slate-50">
          <div className="flex items-center justify-between bg-teal-700 px-4 py-3 text-white">
            <h3 className="truncate pr-2 text-base font-extrabold">{drillTitle}</h3>
            <button
              type="button"
              onClick={() => setActiveDrill(null)}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-800"
              aria-label={t('app.close')}
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-3 pb-24">
            <div className="mx-auto max-w-lg space-y-2">
              {activeDrill === 'expenses' ? (
                stats.periodExpenses.length === 0 && stats.periodLosses.length === 0 ? (
                  <p className="py-10 text-center text-sm text-slate-500">{t('reports.noRecords')}</p>
                ) : (
                  <>
                    {stats.periodExpenses.map((e) => (
                      <div
                        key={e.id}
                        className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm"
                      >
                        <div className="min-w-0 pr-2">
                          <div className="truncate text-sm font-bold text-slate-900">
                            {e.category === 'custom' && e.customCategory
                              ? e.customCategory
                              : t(`expenses.categories.${e.category}`)}
                          </div>
                          <div className="text-xs text-slate-500">
                            {formatDisplayDateTime(e.date, settings.dateSystem, lang, settings.devanagariNumerals)}
                            {e.note ? ` • ${e.note}` : ''}
                          </div>
                        </div>
                        <div className="shrink-0 text-base font-extrabold text-slate-900 tabular-nums">
                          {formatCurrency(e.amount, lang, settings.devanagariNumerals)}
                        </div>
                      </div>
                    ))}
                    {stats.periodLosses.map((l) => (
                      <div
                        key={l.id}
                        className="flex items-center justify-between rounded-2xl border border-amber-200 bg-amber-50/50 p-3.5 shadow-sm"
                      >
                        <div className="min-w-0 pr-2">
                          <div className="truncate text-sm font-bold text-amber-900">
                            {t('expenses.tabLosses')}: {l.productName} × {formatNumber(l.qty, { devanagari })}
                          </div>
                          <div className="text-xs text-amber-800/80">
                            {formatDisplayDateTime(l.date, settings.dateSystem, lang, settings.devanagariNumerals)}
                            {l.reason ? ` • ${l.reason}` : ''}
                          </div>
                        </div>
                        <div className="shrink-0 text-base font-extrabold text-amber-800 tabular-nums">
                          {formatCurrency(l.totalCost, lang, settings.devanagariNumerals)}
                        </div>
                      </div>
                    ))}
                  </>
                )
              ) : activeDrill === 'totalPurchases' ? (
                drillPurchases.length === 0 ? (
                  <p className="py-10 text-center text-sm text-slate-500">{t('reports.noRecords')}</p>
                ) : (
                  drillPurchases.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm"
                    >
                      <div className="min-w-0 pr-2">
                        <div className="truncate text-sm font-bold text-slate-900">
                          {p.supplierName || t('purchase.title')}
                        </div>
                        <div className="text-xs text-slate-500">
                          {formatDisplayDateTime(p.date, settings.dateSystem, lang, settings.devanagariNumerals)}
                        </div>
                      </div>
                      <div className="shrink-0 text-base font-extrabold text-slate-900 tabular-nums">
                        {formatCurrency(p.total, lang, settings.devanagariNumerals)}
                      </div>
                    </div>
                  ))
                )
              ) : activeDrill === 'creditGiven' || activeDrill === 'creditReceived' ? (
                drillCredits.length === 0 ? (
                  <p className="py-10 text-center text-sm text-slate-500">{t('reports.noRecords')}</p>
                ) : (
                  drillCredits.map((c) => {
                    const cust = customerMap.get(c.customerId);
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => void openCreditSale(c.saleId)}
                        disabled={!c.saleId}
                        className="flex min-h-[60px] w-full items-center justify-between rounded-2xl border border-slate-200 bg-white p-3.5 text-left shadow-sm disabled:opacity-90"
                      >
                        <div className="min-w-0 pr-2">
                          <div className="truncate text-sm font-bold text-slate-900">
                            {cust?.name || t('bill.customer')}
                          </div>
                          <div className="text-xs text-slate-500">
                            {formatDisplayDateTime(c.date, settings.dateSystem, lang, settings.devanagariNumerals)}
                            {c.note ? ` • ${c.note}` : ''}
                          </div>
                        </div>
                        <div
                          className={`shrink-0 text-base font-extrabold tabular-nums ${
                            c.type === 'given' ? 'text-amber-700' : 'text-emerald-700'
                          }`}
                        >
                          {formatCurrency(c.amount, lang, settings.devanagariNumerals)}
                        </div>
                      </button>
                    );
                  })
                )
              ) : drillSales.length === 0 ? (
                <p className="py-10 text-center text-sm text-slate-500">{t('reports.noRecords')}</p>
              ) : (
                drillSales.map((s) => {
                  const cancelled = isSaleCancelled(s);
                  const isReturn = Boolean(s.isReturn);
                  const displayValue =
                    activeDrill === 'vatCollected'
                      ? s.vatTotal
                      : activeDrill === 'estimatedProfit'
                        ? calculateEstimatedProfit([s])
                        : s.total;
                  const signPrefix = isReturn && activeDrill !== 'estimatedProfit' ? '-' : '';
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setViewingSale(s)}
                      className="flex min-h-[64px] w-full items-center justify-between rounded-2xl border border-slate-200 bg-white p-3.5 text-left shadow-sm active:bg-slate-50"
                    >
                      <div className="min-w-0 pr-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-sm font-extrabold text-slate-900">
                            #{formatNumber(s.billNumber, { devanagari })}
                          </span>
                          {cancelled && (
                            <span className="rounded bg-red-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-red-700">
                              {t('bill.cancelled')}
                            </span>
                          )}
                          {isReturn && (
                            <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-amber-800">
                              {t('bill.returnBadge')}
                              {s.returnOfBillNumber ? ` #${formatNumber(s.returnOfBillNumber, { devanagari })}` : ''}
                            </span>
                          )}
                        </div>
                        <div className="truncate text-xs text-slate-600">
                          {s.customerName ? `${s.customerName} • ` : ''}
                          {formatDisplayDateTime(s.date, settings.dateSystem, lang, settings.devanagariNumerals)}
                        </div>
                      </div>
                      <div
                        className={`shrink-0 text-right text-base font-extrabold tabular-nums ${
                          cancelled ? 'text-slate-400 line-through' : isReturn ? 'text-amber-700' : 'text-slate-900'
                        }`}
                      >
                        {signPrefix}
                        {formatCurrency(displayValue, lang, settings.devanagariNumerals)}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {showMonthlyAccounts && monthlyAccountsData && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/60 sm:items-center">
          <div className="pb-safe max-h-[90vh] w-full max-w-lg space-y-3 overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold text-slate-900">
                {t('reports.monthlyAccounts')}
              </h3>
              <button
                type="button"
                onClick={() => setShowMonthlyAccounts(false)}
                className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100"
                aria-label={t('app.close')}
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="text-xs text-slate-600">{t('reports.monthlyAccountsDesc')}</p>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                {t('reports.chooseMonth')}
              </label>
              <input
                type="month"
                value={accountsMonth}
                onChange={(e) => setAccountsMonth(e.target.value)}
                className="min-h-[48px] w-full rounded-xl border border-slate-300 px-3 text-base font-bold text-slate-800"
              />
            </div>

            <div className="grid grid-cols-2 gap-2 rounded-2xl bg-slate-50 p-3 text-xs">
              <div>
                <div className="text-slate-500">{t('reports.totalSales')}</div>
                <div className="text-sm font-extrabold text-slate-900 tabular-nums">
                  {formatCurrency(
                    monthlyAccountsData.summary.netSales,
                    lang,
                    settings.devanagariNumerals
                  )}
                </div>
              </div>
              <div>
                <div className="text-slate-500">{t('reports.totalPurchases')}</div>
                <div className="text-sm font-extrabold text-slate-900 tabular-nums">
                  {formatCurrency(
                    monthlyAccountsData.summary.totalPurchases,
                    lang,
                    settings.devanagariNumerals
                  )}
                </div>
              </div>
              <div>
                <div className="text-slate-500">{t('reports.expenses')}</div>
                <div className="text-sm font-extrabold text-slate-900 tabular-nums">
                  {formatCurrency(
                    round2(
                      monthlyAccountsData.summary.totalExpenses +
                        monthlyAccountsData.summary.totalLosses
                    ),
                    lang,
                    settings.devanagariNumerals
                  )}
                </div>
              </div>
              <div>
                <div className="text-slate-500">{t('reports.actualProfit')}</div>
                <div className="text-sm font-extrabold text-teal-800 tabular-nums">
                  {formatCurrency(
                    monthlyAccountsData.summary.actualProfit,
                    lang,
                    settings.devanagariNumerals
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => exportMonthlyAccountsPdf(monthlyAccountsData, settings)}
                className="flex min-h-[52px] items-center justify-center gap-1.5 rounded-xl bg-teal-700 px-3 text-sm font-extrabold text-white active:bg-teal-800"
              >
                <Download className="h-4 w-4" />
                <span>{t('reports.exportPdf')}</span>
              </button>
              <button
                type="button"
                onClick={() => exportMonthlyAccountsExcel(monthlyAccountsData, settings)}
                className="flex min-h-[52px] items-center justify-center gap-1.5 rounded-xl border border-teal-700 bg-white px-3 text-sm font-extrabold text-teal-800 active:bg-teal-50"
              >
                <FileSpreadsheet className="h-4 w-4" />
                <span>{t('reports.exportExcel')}</span>
              </button>
            </div>
          </div>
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
