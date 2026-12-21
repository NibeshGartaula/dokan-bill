import { useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useTranslation } from 'react-i18next';
import { BarChart3, Download, FileSpreadsheet } from 'lucide-react';
import { db } from '../db/database';
import { calculateEstimatedProfit } from '../lib/calc';
import {
  formatCurrency,
  formatDisplayDate,
  formatNumber,
  round2,
  toLocalDateInputValue
} from '../lib/format';
import { reportElementToA4Pdf } from '../lib/pdf';
import { SimpleBarChart, type BarDatum } from '../components/SimpleBarChart';
import type { Settings } from '../types';

type PeriodKey = 'today' | 'week' | 'month' | 'custom';

interface ReportsScreenProps {
  settings: Settings;
}

export function ReportsScreen({ settings }: ReportsScreenProps) {
  const { t } = useTranslation();
  const reportRef = useRef<HTMLDivElement>(null);

  const sales = useLiveQuery(() => db.sales.toArray(), []) ?? [];
  const purchases = useLiveQuery(() => db.purchases.toArray(), []) ?? [];
  const creditEntries = useLiveQuery(() => db.creditEntries.toArray(), []) ?? [];

  const [period, setPeriod] = useState<PeriodKey>('today');
  const todayStr = toLocalDateInputValue(new Date().toISOString());
  const [customFrom, setCustomFrom] = useState(todayStr);
  const [customTo, setCustomTo] = useState(todayStr);

  const lang = settings.language;
  const devanagari = lang === 'ne' && settings.devanagariNumerals;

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

  const inRange = (iso: string) => {
    const ms = new Date(iso).getTime();
    return ms >= startMs && ms <= endMs;
  };

  const stats = useMemo(() => {
    const periodSales = sales.filter((s) => inRange(s.date));
    const periodPurchases = purchases.filter((p) => inRange(p.date));
    const periodCredits = creditEntries.filter((c) => inRange(c.date));

    const totalSales = round2(periodSales.reduce((s, x) => s + x.total, 0));
    const cashSales = round2(
      periodSales.filter((s) => s.paymentMethod === 'cash').reduce((s, x) => s + x.total, 0)
    );
    const qrSales = round2(
      periodSales.filter((s) => s.paymentMethod === 'qr').reduce((s, x) => s + x.total, 0)
    );
    const creditGiven = round2(
      periodCredits.filter((c) => c.type === 'given').reduce((s, x) => s + x.amount, 0)
    );
    const creditReceived = round2(
      periodCredits.filter((c) => c.type === 'paid').reduce((s, x) => s + x.amount, 0)
    );
    const vatCollected = round2(periodSales.reduce((s, x) => s + x.vatTotal, 0));
    const totalPurchases = round2(periodPurchases.reduce((s, x) => s + x.total, 0));
    const estimatedProfit = calculateEstimatedProfit(periodSales);

    // Top 10 products
    const productMap = new Map<string, { name: string; qty: number; revenue: number }>();
    const dayMap = new Map<string, number>();

    for (const sale of periodSales) {
      const dayKey = sale.date.slice(0, 10);
      dayMap.set(dayKey, round2((dayMap.get(dayKey) ?? 0) + sale.total));

      for (const item of sale.items) {
        const prev = productMap.get(item.productId) ?? { name: item.name, qty: 0, revenue: 0 };
        prev.qty = round2(prev.qty + item.qty);
        prev.revenue = round2(prev.revenue + item.qty * item.price);
        productMap.set(item.productId, prev);
      }
    }

    const topProducts = Array.from(productMap.values())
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
        value: val
      }));

    return {
      periodSales,
      totalSales,
      cashSales,
      qrSales,
      creditGiven,
      creditReceived,
      billCount: periodSales.length,
      totalPurchases,
      vatCollected,
      estimatedProfit,
      topProducts,
      chartData
    };
  }, [sales, purchases, creditEntries, startMs, endMs, settings.dateSystem, lang, settings.devanagariNumerals]);

  const handleExportCsv = () => {
    const header = ['Bill No', 'Date', 'Payment', 'Subtotal', 'VAT', 'Total'];
    const rows = stats.periodSales.map((s) => [
      s.billNumber,
      formatDisplayDate(s.date, settings.dateSystem, 'en', false),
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

  const cards = [
    { label: t('reports.totalSales'), value: formatCurrency(stats.totalSales, lang, settings.devanagariNumerals), highlight: true },
    { label: t('reports.billCount'), value: formatNumber(stats.billCount, { devanagari }) },
    { label: t('reports.cashSales'), value: formatCurrency(stats.cashSales, lang, settings.devanagariNumerals) },
    { label: t('reports.qrSales'), value: formatCurrency(stats.qrSales, lang, settings.devanagariNumerals) },
    { label: t('reports.creditGiven'), value: formatCurrency(stats.creditGiven, lang, settings.devanagariNumerals) },
    { label: t('reports.creditReceived'), value: formatCurrency(stats.creditReceived, lang, settings.devanagariNumerals) },
    { label: t('reports.totalPurchases'), value: formatCurrency(stats.totalPurchases, lang, settings.devanagariNumerals) },
    ...(settings.vatRegistered
      ? [{ label: t('reports.vatCollected'), value: formatCurrency(stats.vatCollected, lang, settings.devanagariNumerals) }]
      : []),
    { label: t('reports.estimatedProfit'), value: formatCurrency(stats.estimatedProfit, lang, settings.devanagariNumerals) }
  ];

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
      <div className="mb-3 grid grid-cols-4 gap-1.5">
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
            <div
              key={card.label}
              className={`rounded-2xl border p-3 shadow-sm ${
                card.highlight
                  ? 'col-span-2 border-teal-700 bg-teal-700 text-white'
                  : 'border-slate-200 bg-white text-slate-900'
              }`}
            >
              <div className={`text-xs font-semibold ${card.highlight ? 'text-teal-100' : 'text-slate-500'}`}>
                {card.label}
              </div>
              <div className={`mt-0.5 font-extrabold tabular-nums ${card.highlight ? 'text-3xl' : 'text-lg'}`}>
                {card.value}
              </div>
            </div>
          ))}
        </div>

        <p className="px-1 text-xs text-slate-500">{t('reports.profitNote')}</p>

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
      </div>
    </div>
  );
}
