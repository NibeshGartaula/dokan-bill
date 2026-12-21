import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus, Printer, Share2, X } from 'lucide-react';
import type { Sale, Settings } from '../types';
import { formatCurrency, formatDisplayDateTime, formatNumber } from '../lib/format';
import { elementToPdfBlob, shareOrDownloadPdf } from '../lib/pdf';

interface BillViewProps {
  sale: Sale;
  settings: Settings;
  onNewSale: () => void;
  onClose?: () => void;
}

export function BillView({ sale, settings, onNewSale, onClose }: BillViewProps) {
  const { t } = useTranslation();
  const billRef = useRef<HTMLDivElement>(null);
  const [sharing, setSharing] = useState(false);

  const showVat = sale.vatApplied;
  const lang = settings.language;
  const devanagari = lang === 'ne' && settings.devanagariNumerals;

  const handleSharePdf = async () => {
    if (!billRef.current || sharing) return;
    setSharing(true);
    try {
      const blob = await elementToPdfBlob(billRef.current);
      await shareOrDownloadPdf(
        blob,
        `bill-${sale.billNumber}.pdf`,
        `${settings.shopName} - ${t('bill.billNo')} #${sale.billNumber}`
      );
    } finally {
      setSharing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-slate-900/60 backdrop-blur-[1px]">
      <div className="no-print flex items-center justify-between bg-teal-700 px-4 py-3 text-white">
        <span className="text-base font-bold">
          {showVat ? t('bill.titleTaxInvoice') : t('bill.titleBill')} #{formatNumber(sale.billNumber, { devanagari })}
        </span>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-800"
            aria-label={t('app.close')}
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-4">
        <div
          ref={billRef}
          className="bill-sheet mx-auto max-w-sm rounded-xl border border-slate-200 bg-white p-5 text-slate-900 shadow-md"
        >
          <div className="border-b border-dashed border-slate-400 pb-3 text-center">
            <h2 className="text-xl font-extrabold leading-tight">{settings.shopName}</h2>
            {settings.address && <p className="mt-0.5 text-sm text-slate-700">{settings.address}</p>}
            {settings.phone && (
              <p className="text-sm text-slate-700">
                {devanagari ? formatNumber(Number(settings.phone) || 0, { devanagari }) : settings.phone}
              </p>
            )}
            <div className="mt-1.5 flex flex-wrap justify-center gap-x-3 text-xs font-semibold text-slate-800">
              {settings.panNumber && (
                <span>
                  {t('bill.pan')}: {settings.panNumber}
                </span>
              )}
              {showVat && settings.vatNumber && (
                <span>
                  {t('bill.vat')}: {settings.vatNumber}
                </span>
              )}
            </div>
            <div className="mt-2 inline-block rounded border border-slate-800 px-2.5 py-0.5 text-xs font-bold uppercase tracking-wide">
              {showVat ? t('bill.titleTaxInvoice') : t('bill.titleBill')}
            </div>
          </div>

          <div className="space-y-1 border-b border-dashed border-slate-400 py-2.5 text-sm">
            <div className="flex justify-between">
              <span className="text-slate-600">{t('bill.billNo')}:</span>
              <span className="font-bold">#{formatNumber(sale.billNumber, { devanagari })}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">{t('bill.date')}:</span>
              <span>{formatDisplayDateTime(sale.date, settings.dateSystem, lang, settings.devanagariNumerals)}</span>
            </div>
            {sale.customerName && (
              <div className="flex justify-between">
                <span className="text-slate-600">{t('bill.customer')}:</span>
                <span className="font-semibold">{sale.customerName}</span>
              </div>
            )}
          </div>

          <table className="w-full border-b border-dashed border-slate-400 py-2 text-sm">
            <thead>
              <tr className="border-b border-slate-300 text-left text-xs font-bold text-slate-700">
                <th className="py-1.5 pr-1">{t('bill.item')}</th>
                <th className="py-1.5 px-1 text-right">{t('bill.qty')}</th>
                <th className="py-1.5 px-1 text-right">{t('bill.rate')}</th>
                <th className="py-1.5 pl-1 text-right">{t('bill.amount')}</th>
              </tr>
            </thead>
            <tbody>
              {sale.items.map((item, idx) => (
                <tr key={`${item.productId}-${idx}`} className="border-b border-slate-100 last:border-0">
                  <td className="py-1.5 pr-1 font-medium leading-snug">
                    {item.name}
                    {showVat && !item.vatApplicable && (
                      <span className="ml-1 text-[10px] text-slate-500">({t('sell.vatExempt')})</span>
                    )}
                  </td>
                  <td className="py-1.5 px-1 text-right tabular-nums">
                    {formatNumber(item.qty, { devanagari })}
                  </td>
                  <td className="py-1.5 px-1 text-right tabular-nums">
                    {formatNumber(item.price, { devanagari })}
                  </td>
                  <td className="py-1.5 pl-1 text-right font-semibold tabular-nums">
                    {formatNumber(item.qty * item.price, { devanagari })}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="space-y-1.5 border-b border-dashed border-slate-400 py-3 text-sm">
            {showVat && (
              <>
                <div className="flex justify-between">
                  <span className="text-slate-700">{t('bill.subtotal')}</span>
                  <span className="tabular-nums">{formatCurrency(sale.subtotal, lang, settings.devanagariNumerals)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-700">{t('bill.vat13')}</span>
                  <span className="tabular-nums">{formatCurrency(sale.vatTotal, lang, settings.devanagariNumerals)}</span>
                </div>
              </>
            )}
            <div className="flex justify-between text-lg font-extrabold">
              <span>{t('bill.grandTotal')}</span>
              <span className="tabular-nums">{formatCurrency(sale.total, lang, settings.devanagariNumerals)}</span>
            </div>
            <div className="flex justify-between text-xs text-slate-600">
              <span>{t('bill.payment')}:</span>
              <span className="font-semibold uppercase">{t(`paymentMethods.${sale.paymentMethod}`)}</span>
            </div>
          </div>

          <p className="pt-3 text-center text-sm font-medium text-slate-700">
            {t('bill.thankYou')}
          </p>
        </div>
      </div>

      <div className="no-print pb-safe border-t border-slate-200 bg-white p-3">
        <div className="mx-auto grid max-w-lg grid-cols-3 gap-2">
          <button
            type="button"
            onClick={handleSharePdf}
            disabled={sharing}
            className="flex min-h-[52px] flex-col items-center justify-center gap-1 rounded-xl bg-emerald-600 px-2 py-2 text-xs font-bold text-white active:bg-emerald-700 disabled:opacity-60"
          >
            <Share2 className="h-5 w-5" />
            <span>{sharing ? t('bill.generatingPdf') : t('bill.sharePdf')}</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="flex min-h-[52px] flex-col items-center justify-center gap-1 rounded-xl bg-slate-800 px-2 py-2 text-xs font-bold text-white active:bg-slate-900"
          >
            <Printer className="h-5 w-5" />
            <span>{t('bill.print')}</span>
          </button>

          <button
            type="button"
            onClick={onNewSale}
            className="flex min-h-[52px] flex-col items-center justify-center gap-1 rounded-xl bg-teal-700 px-2 py-2 text-xs font-bold text-white active:bg-teal-800"
          >
            <Plus className="h-5 w-5" />
            <span>{t('bill.newSale')}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
