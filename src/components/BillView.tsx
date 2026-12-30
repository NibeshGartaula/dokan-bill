import { useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Ban, Bluetooth, Plus, Printer, RotateCcw, Share2, Trash2, X } from 'lucide-react';
import type { Sale, Settings } from '../types';
import { cancelSale, deleteSale, returnSaleItems } from '../db/database';
import { getRemainingReturnableQty, isSaleCancelled } from '../lib/calc';
import { formatCurrency, formatDisplayDateTime, formatNumber } from '../lib/format';
import { elementToPdfBlob, shareOrDownloadPdf } from '../lib/pdf';
import {
  isBluetoothPrintingSupported,
  printThermalReceipt,
  type PaperWidth
} from '../lib/thermalPrint';

interface BillViewProps {
  sale: Sale;
  settings: Settings;
  onNewSale: () => void;
  onClose?: () => void;
  mode?: 'sale' | 'detail';
  allSales?: Sale[];
  onSaleChanged?: (updated?: Sale) => void;
}

export function BillView({
  sale,
  settings,
  onNewSale,
  onClose,
  mode = 'sale',
  allSales = [],
  onSaleChanged
}: BillViewProps) {
  const { t } = useTranslation();
  const billRef = useRef<HTMLDivElement>(null);
  const [sharing, setSharing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [showReturnModal, setShowReturnModal] = useState(false);
  const [returnQtys, setReturnQtys] = useState<Record<string, string>>({});
  const [refundMethod, setRefundMethod] = useState<'cash' | 'credit'>(
    sale.customerId && sale.paymentMethod === 'credit' ? 'credit' : 'cash'
  );
  const [returnNote, setReturnNote] = useState('');
  const [returnError, setReturnError] = useState('');
  const [paperWidth, setPaperWidth] = useState<PaperWidth>(58);
  const [thermalBusy, setThermalBusy] = useState(false);
  const [thermalMessage, setThermalMessage] = useState<string | null>(null);
  const btSupported = useMemo(() => isBluetoothPrintingSupported(), []);

  const showVat = sale.vatApplied;
  const cancelled = isSaleCancelled(sale);
  const isReturn = Boolean(sale.isReturn);
  const lang = settings.language;
  const devanagari = lang === 'ne' && settings.devanagariNumerals;

  const returnableItems = useMemo(() => {
    if (cancelled || isReturn) return [];
    const salesList = allSales.length > 0 ? allSales : [sale];
    return sale.items
      .map((item, idx) => {
        const key = `${item.productId}::${item.name}::${idx}`;
        const maxQty = getRemainingReturnableQty(sale, salesList, item.productId, item.name);
        return { item, key, maxQty };
      })
      .filter((entry) => entry.maxQty > 0);
  }, [sale, allSales, cancelled, isReturn]);

  const headerTitle = isReturn
    ? t('bill.returnTitle')
    : showVat
      ? t('bill.titleTaxInvoice')
      : t('bill.titleBill');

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

  const handleThermalPrint = async () => {
    if (thermalBusy) return;
    setThermalMessage(null);
    if (!btSupported) {
      setThermalMessage(t('bill.thermalUnsupported'));
      return;
    }
    setThermalBusy(true);
    try {
      await printThermalReceipt(sale, settings, paperWidth);
      setThermalMessage(t('bill.thermalSuccess'));
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg === 'BLUETOOTH_UNSUPPORTED') {
        setThermalMessage(t('bill.thermalUnsupported'));
      } else {
        setThermalMessage(t('bill.thermalError'));
      }
    } finally {
      setThermalBusy(false);
    }
  };

  const handleCancelBill = async () => {
    if (busy || cancelled) return;
    if (!window.confirm(t('bill.cancelConfirm'))) return;
    setBusy(true);
    try {
      const updated = await cancelSale(sale.id);
      if (onSaleChanged) {
        onSaleChanged(updated ?? undefined);
      }
      if (onClose && !onSaleChanged) onClose();
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteBill = async () => {
    if (busy) return;
    if (!window.confirm(t('bill.deleteConfirm'))) return;
    setBusy(true);
    try {
      await deleteSale(sale.id);
      if (onSaleChanged) onSaleChanged(undefined);
      if (onClose) onClose();
      else onNewSale();
    } finally {
      setBusy(false);
    }
  };

  const openReturnModal = () => {
    setReturnError('');
    setReturnNote('');
    setReturnQtys({});
    setRefundMethod(sale.customerId && sale.paymentMethod === 'credit' ? 'credit' : 'cash');
    setShowReturnModal(true);
  };

  const handleSubmitReturn = async (e: React.FormEvent) => {
    e.preventDefault();
    setReturnError('');

    const itemsToReturn = returnableItems
      .map(({ item, key, maxQty }) => {
        const raw = Number(returnQtys[key] ?? 0);
        const qty = Number.isFinite(raw) ? Math.min(maxQty, Math.max(0, raw)) : 0;
        return {
          productId: item.productId,
          name: item.name,
          qty
        };
      })
      .filter((i) => i.qty > 0);

    if (itemsToReturn.length === 0) {
      setReturnError(t('bill.returnSelectOne'));
      return;
    }

    setBusy(true);
    try {
      const creditNote = await returnSaleItems({
        originalSaleId: sale.id,
        items: itemsToReturn,
        refundMethod: sale.customerId ? refundMethod : 'cash',
        note: returnNote
      });
      setShowReturnModal(false);
      if (onSaleChanged) {
        onSaleChanged(creditNote);
      }
    } catch (err) {
      setReturnError(err instanceof Error ? err.message : t('app.error'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-slate-900/60 backdrop-blur-[1px]">
      <div className="no-print flex items-center justify-between bg-teal-700 px-4 py-3 text-white">
        <span className="truncate pr-2 text-base font-bold">
          {headerTitle} #{formatNumber(sale.billNumber, { devanagari })}
        </span>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-teal-800"
            aria-label={t('app.close')}
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-4">
        <div
          ref={billRef}
          className="bill-sheet relative mx-auto max-w-sm rounded-xl border border-slate-200 bg-white p-5 text-slate-900 shadow-md"
        >
          {cancelled && (
            <div className="mb-3 rounded-lg border-2 border-red-600 bg-red-50 py-1.5 text-center text-sm font-extrabold uppercase tracking-wider text-red-700">
              {t('bill.cancelled')}
            </div>
          )}

          {isReturn && (
            <div className="mb-3 rounded-lg border border-amber-500 bg-amber-50 py-1.5 text-center text-xs font-extrabold uppercase tracking-wide text-amber-800">
              {t('bill.returnTitle')}
              {sale.returnOfBillNumber
                ? ` • ${t('bill.returnOfBill')} #${formatNumber(sale.returnOfBillNumber, { devanagari })}`
                : ''}
            </div>
          )}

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
              {headerTitle}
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
            {sale.buyerPan && (
              <div className="flex justify-between">
                <span className="text-slate-600">{t('bill.buyerPan')}:</span>
                <span className="font-semibold">{sale.buyerPan}</span>
              </div>
            )}
            {isReturn && sale.returnOfBillNumber && (
              <div className="flex justify-between text-xs text-amber-800">
                <span>{t('bill.returnOfBill')}:</span>
                <span className="font-bold">#{formatNumber(sale.returnOfBillNumber, { devanagari })}</span>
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
                    {item.discountAmount && item.discountAmount > 0 ? (
                      <div className="text-[10px] text-amber-700">
                        {t('bill.discount')}:{' '}
                        {item.discountType === 'percent' && item.discountValue
                          ? `${formatNumber(item.discountValue, { devanagari })}% `
                          : ''}
                        (-{formatCurrency(item.discountAmount, lang, settings.devanagariNumerals)})
                      </div>
                    ) : null}
                  </td>
                  <td className="py-1.5 px-1 text-right tabular-nums">
                    {formatNumber(item.qty, { devanagari })}
                  </td>
                  <td className="py-1.5 px-1 text-right tabular-nums">
                    {formatNumber(item.price, { devanagari })}
                  </td>
                  <td className="py-1.5 pl-1 text-right font-semibold tabular-nums">
                    {formatNumber(
                      Math.max(0, item.qty * item.price - (item.discountAmount ?? 0)),
                      { devanagari }
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="space-y-1.5 border-b border-dashed border-slate-400 py-3 text-sm">
            {(showVat || sale.gstApplied || (sale.discountTotal && sale.discountTotal > 0)) && (
              <>
                <div className="flex justify-between">
                  <span className="text-slate-700">{t('bill.subtotal')}</span>
                  <span className="tabular-nums">
                    {formatCurrency(
                      sale.grossSubtotal ?? sale.subtotal,
                      lang,
                      settings.devanagariNumerals
                    )}
                  </span>
                </div>
                {sale.discountTotal && sale.discountTotal > 0 ? (
                  <div className="flex justify-between text-amber-800">
                    <span>
                      {t('bill.discount')}
                      {sale.billDiscountType === 'percent' && sale.billDiscountValue
                        ? ` (${formatNumber(sale.billDiscountValue, { devanagari })}%)`
                        : ''}
                    </span>
                    <span className="tabular-nums">
                      -{formatCurrency(sale.discountTotal, lang, settings.devanagariNumerals)}
                    </span>
                  </div>
                ) : null}
                {showVat && (
                  <div className="flex justify-between">
                    <span className="text-slate-700">
                      {t('bill.vat')} ({formatNumber(sale.vatRate ?? 13, { devanagari })}%)
                    </span>
                    <span className="tabular-nums">{formatCurrency(sale.vatTotal, lang, settings.devanagariNumerals)}</span>
                  </div>
                )}
                {!showVat && sale.gstApplied && sale.gstSupplyType === 'inter' && (
                  <div className="flex justify-between">
                    <span className="text-slate-700">{t('bill.igst')}</span>
                    <span className="tabular-nums">
                      {formatCurrency(sale.igstTotal ?? sale.vatTotal, lang, settings.devanagariNumerals)}
                    </span>
                  </div>
                )}
                {!showVat && sale.gstApplied && sale.gstSupplyType !== 'inter' && (
                  <>
                    <div className="flex justify-between">
                      <span className="text-slate-700">{t('bill.cgst')}</span>
                      <span className="tabular-nums">
                        {formatCurrency(sale.cgstTotal ?? 0, lang, settings.devanagariNumerals)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-700">{t('bill.sgst')}</span>
                      <span className="tabular-nums">
                        {formatCurrency(sale.sgstTotal ?? 0, lang, settings.devanagariNumerals)}
                      </span>
                    </div>
                  </>
                )}
              </>
            )}
            <div className={`flex justify-between text-lg font-extrabold ${cancelled ? 'line-through text-slate-400' : ''}`}>
              <span>{t('bill.grandTotal')}</span>
              <span className="tabular-nums">
                {isReturn ? '-' : ''}
                {formatCurrency(sale.total, lang, settings.devanagariNumerals)}
              </span>
            </div>
            <div className="flex justify-between text-xs text-slate-600">
              <span>{t('bill.payment')}:</span>
              <span className="font-semibold uppercase">
                {isReturn
                  ? sale.refundMethod === 'credit'
                    ? t('bill.refundCredit')
                    : t('bill.refundCash')
                  : t(`paymentMethods.${sale.paymentMethod}`)}
              </span>
            </div>
            {sale.note && (
              <p className="pt-1 text-xs text-slate-600">{sale.note}</p>
            )}
          </div>

          <p className="pt-3 text-center text-sm font-medium text-slate-700">
            {t('bill.thankYou')}
          </p>
        </div>
      </div>

      <div className="no-print pb-safe border-t border-slate-200 bg-white p-3">
        <div className="mx-auto mb-2 max-w-lg">
          {btSupported ? (
            <div className="flex items-center gap-2">
              <div className="flex overflow-hidden rounded-xl border border-slate-300">
                <button
                  type="button"
                  onClick={() => setPaperWidth(58)}
                  className={`min-h-[40px] px-2.5 text-xs font-bold ${
                    paperWidth === 58 ? 'bg-slate-800 text-white' : 'bg-white text-slate-600'
                  }`}
                >
                  {t('bill.paper58')}
                </button>
                <button
                  type="button"
                  onClick={() => setPaperWidth(80)}
                  className={`min-h-[40px] px-2.5 text-xs font-bold ${
                    paperWidth === 80 ? 'bg-slate-800 text-white' : 'bg-white text-slate-600'
                  }`}
                >
                  {t('bill.paper80')}
                </button>
              </div>
              <button
                type="button"
                onClick={() => void handleThermalPrint()}
                disabled={thermalBusy}
                className="flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-blue-300 bg-blue-50 px-3 text-xs font-bold text-blue-800 active:bg-blue-100 disabled:opacity-60"
              >
                <Bluetooth className="h-4 w-4" />
                <span>{thermalBusy ? t('bill.thermalPrinting') : t('bill.thermalPrint')}</span>
              </button>
            </div>
          ) : (
            <p className="rounded-lg bg-slate-50 px-2.5 py-1.5 text-center text-[11px] font-medium text-slate-600">
              {t('bill.thermalUnsupported')}
            </p>
          )}
          {thermalMessage && (
            <p className="mt-1 text-center text-xs font-semibold text-slate-700">{thermalMessage}</p>
          )}
        </div>
        {mode === 'detail' ? (
          <div className="mx-auto max-w-lg space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleSharePdf}
                disabled={sharing}
                className="flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 text-sm font-bold text-white active:bg-emerald-700 disabled:opacity-60"
              >
                <Share2 className="h-4 w-4" />
                <span>{sharing ? t('bill.generatingPdf') : t('bill.sharePdf')}</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl bg-slate-800 px-3 text-sm font-bold text-white active:bg-slate-900"
              >
                <Printer className="h-4 w-4" />
                <span>{t('bill.printAgain')}</span>
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={openReturnModal}
                disabled={busy || cancelled || isReturn || returnableItems.length === 0}
                className="flex min-h-[46px] flex-col items-center justify-center gap-0.5 rounded-xl border border-amber-300 bg-amber-50 px-1 text-[11px] font-bold text-amber-800 disabled:opacity-40"
              >
                <RotateCcw className="h-4 w-4" />
                <span>{t('bill.returnItems')}</span>
              </button>
              <button
                type="button"
                onClick={() => void handleCancelBill()}
                disabled={busy || cancelled}
                className="flex min-h-[46px] flex-col items-center justify-center gap-0.5 rounded-xl border border-orange-300 bg-orange-50 px-1 text-[11px] font-bold text-orange-800 disabled:opacity-40"
              >
                <Ban className="h-4 w-4" />
                <span>{t('bill.cancelBill')}</span>
              </button>
              <button
                type="button"
                onClick={() => void handleDeleteBill()}
                disabled={busy}
                className="flex min-h-[46px] flex-col items-center justify-center gap-0.5 rounded-xl border border-red-300 bg-red-50 px-1 text-[11px] font-bold text-red-700 disabled:opacity-40"
              >
                <Trash2 className="h-4 w-4" />
                <span>{t('bill.deleteBill')}</span>
              </button>
            </div>
          </div>
        ) : (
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
        )}
      </div>

      {showReturnModal && (
        <div className="fixed inset-0 z-[60] flex items-end justify-center bg-slate-900/70 sm:items-center">
          <form
            onSubmit={handleSubmitReturn}
            className="pb-safe max-h-[85vh] w-full max-w-lg space-y-3 overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold text-slate-900">
                {t('bill.returnModalTitle')} #{formatNumber(sale.billNumber, { devanagari })}
              </h3>
              <button
                type="button"
                onClick={() => setShowReturnModal(false)}
                className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {returnableItems.length === 0 ? (
              <p className="text-sm text-slate-600">{t('bill.noReturnableItems')}</p>
            ) : (
              <>
                <div className="space-y-2">
                  {returnableItems.map(({ item, key, maxQty }) => (
                    <div
                      key={key}
                      className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 p-3"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-bold text-slate-900">{item.name}</div>
                        <div className="text-xs text-slate-500">
                          {formatCurrency(item.price, lang, settings.devanagariNumerals)} • {t('bill.returnMax')}:{' '}
                          {formatNumber(maxQty, { devanagari })}
                        </div>
                      </div>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        max={maxQty}
                        value={returnQtys[key] ?? ''}
                        onChange={(e) =>
                          setReturnQtys((prev) => ({ ...prev, [key]: e.target.value }))
                        }
                        placeholder="0"
                        aria-label={t('bill.returnQtyLabel')}
                        className="min-h-[44px] w-20 rounded-xl border border-slate-300 px-2 text-center text-base font-bold"
                      />
                    </div>
                  ))}
                </div>

                {sale.customerId && (
                  <div className="space-y-2">
                    <div className="text-xs font-bold text-slate-600">{t('bill.refundMethod')}</div>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setRefundMethod('cash')}
                        className={`min-h-[46px] rounded-xl border text-xs font-bold ${
                          refundMethod === 'cash'
                            ? 'border-teal-700 bg-teal-50 text-teal-800'
                            : 'border-slate-200 bg-white text-slate-700'
                        }`}
                      >
                        {t('bill.refundCash')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setRefundMethod('credit')}
                        className={`min-h-[46px] rounded-xl border text-xs font-bold ${
                          refundMethod === 'credit'
                            ? 'border-teal-700 bg-teal-50 text-teal-800'
                            : 'border-slate-200 bg-white text-slate-700'
                        }`}
                      >
                        {t('bill.refundCredit')}
                      </button>
                    </div>
                  </div>
                )}

                <input
                  type="text"
                  value={returnNote}
                  onChange={(e) => setReturnNote(e.target.value)}
                  placeholder={t('bill.returnNotePlaceholder')}
                  className="min-h-[46px] w-full rounded-xl border border-slate-300 px-3 text-sm"
                />

                {returnError && <p className="text-sm font-semibold text-red-600">{returnError}</p>}

                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[50px] w-full rounded-xl bg-amber-600 text-sm font-extrabold text-white active:bg-amber-700 disabled:opacity-60"
                >
                  {t('bill.saveReturn')}
                </button>
              </>
            )}
          </form>
        </div>
      )}
    </div>
  );
}
