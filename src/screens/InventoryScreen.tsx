import { useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useTranslation } from 'react-i18next';
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  Barcode,
  Boxes,
  ListChecks,
  Minus,
  Plus,
  Printer,
  Search,
  Trash2,
  Upload,
  X
} from 'lucide-react';
import { db, makeId } from '../db/database';
import { exportBarcodeLabelsPdf, generateInternalBarcode } from '../lib/barcodeLabels';
import { applyStockDelta } from '../lib/calc';
import { formatCurrency, formatNumber } from '../lib/format';
import type { Product, Settings } from '../types';

interface InventoryScreenProps {
  settings: Settings;
}

export function InventoryScreen({ settings }: InventoryScreenProps) {
  const { t } = useTranslation();
  const products = useLiveQuery(() => db.products.orderBy('name').toArray(), []) ?? [];
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<Partial<Product> | null>(null);
  const [showBulk, setShowBulk] = useState(false);
  const [bulkValues, setBulkValues] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<string | null>(null);

  const lang = settings.language;
  const devanagari = lang === 'ne' && settings.devanagariNumerals;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.barcode ? p.barcode.toLowerCase().includes(q) : false)
    );
  }, [products, query]);

  const adjustStock = async (product: Product, delta: number) => {
    await db.products.update(product.id, {
      stockQty: applyStockDelta(product.stockQty, delta)
    });
  };

  const openNewProduct = () => {
    setEditing({
      name: '',
      defaultPrice: 0,
      costPrice: undefined,
      vatApplicable: true,
      trackStock: true,
      stockQty: 0,
      lowStockThreshold: undefined
    });
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing?.name?.trim()) return;

    const record: Product = {
      id: editing.id ?? makeId(),
      name: editing.name.trim(),
      defaultPrice: Number(editing.defaultPrice) || 0,
      costPrice:
        editing.costPrice !== undefined && !Number.isNaN(Number(editing.costPrice))
          ? Number(editing.costPrice)
          : undefined,
      vatApplicable: editing.vatApplicable ?? true,
      trackStock: editing.trackStock ?? true,
      stockQty: Number(editing.stockQty) || 0,
      lowStockThreshold:
        editing.lowStockThreshold !== undefined && !Number.isNaN(Number(editing.lowStockThreshold))
          ? Number(editing.lowStockThreshold)
          : undefined,
      barcode: editing.barcode?.trim() || undefined,
      createdAt: editing.createdAt ?? new Date().toISOString()
    };

    await db.products.put(record);
    setEditing(null);
  };

  const handleDeleteProduct = async (id: string) => {
    if (!window.confirm(t('inventory.deleteConfirm'))) return;
    await db.products.delete(id);
    setEditing(null);
  };

  const handleBulkSave = async () => {
    await db.transaction('rw', db.products, async () => {
      for (const [id, val] of Object.entries(bulkValues)) {
        const qty = Number(val);
        if (val !== '' && !Number.isNaN(qty)) {
          await db.products.update(id, { stockQty: qty });
        }
      }
    });
    setShowBulk(false);
    setBulkValues({});
    setNotice(t('inventory.saved'));
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: 'array' });
      const sheet = workbook.Sheets[workbook.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet);

      const newProducts: Product[] = [];
      for (const row of rows) {
        const keys = Object.keys(row);
        const nameKey = keys.find((k) => k.toLowerCase().includes('name'));
        const qtyKey = keys.find((k) => k.toLowerCase().includes('qty') || k.toLowerCase().includes('quantity'));
        const costKey = keys.find((k) => k.toLowerCase().includes('cost') || k.toLowerCase().includes('price'));

        const name = nameKey ? String(row[nameKey] ?? '').trim() : '';
        if (!name) continue;
        const qty = qtyKey ? Number(row[qtyKey]) || 0 : 0;
        const cost = costKey ? Number(row[costKey]) : undefined;

        newProducts.push({
          id: makeId(),
          name,
          defaultPrice: cost && !Number.isNaN(cost) ? cost : 0,
          costPrice: cost && !Number.isNaN(cost) ? cost : undefined,
          vatApplicable: true,
          trackStock: true,
          stockQty: qty,
          createdAt: new Date().toISOString()
        });
      }

      if (newProducts.length > 0) {
        await db.products.bulkAdd(newProducts);
        setNotice(`${t('inventory.importSuccess')} (${formatNumber(newProducts.length, { devanagari })})`);
      } else {
        setNotice(t('inventory.importError'));
      }
    } catch {
      setNotice(t('inventory.importError'));
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div className="mx-auto max-w-lg p-3 pb-24">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-xl font-extrabold text-slate-900">{t('inventory.title')}</h2>
        <button
          type="button"
          onClick={openNewProduct}
          className="flex min-h-[48px] items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 text-sm font-bold text-white shadow active:bg-teal-800"
        >
          <Plus className="h-5 w-5" />
          <span>{t('inventory.addProduct')}</span>
        </button>
      </div>

      {/* Optional onboarding / import / labels bar */}
      <div className="mb-3 grid grid-cols-3 gap-2">
        <button
          type="button"
          onClick={() => setShowBulk(true)}
          className="flex min-h-[44px] items-center justify-center gap-1 rounded-xl border border-slate-300 bg-white px-2 text-xs font-bold text-slate-800 active:bg-slate-100"
        >
          <ListChecks className="h-4 w-4 shrink-0 text-teal-700" />
          <span className="truncate">{t('inventory.bulkEntry')}</span>
        </button>
        <label className="flex min-h-[44px] cursor-pointer items-center justify-center gap-1 rounded-xl border border-slate-300 bg-white px-2 text-xs font-bold text-slate-800 active:bg-slate-100">
          <Upload className="h-4 w-4 shrink-0 text-teal-700" />
          <span className="truncate">{t('inventory.importFile')}</span>
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.xlsx,.xls"
            className="hidden"
            onChange={(e) => void handleImportFile(e)}
          />
        </label>
        <button
          type="button"
          onClick={() => {
            const ok = exportBarcodeLabelsPdf(products, t('app.currency'));
            if (!ok) setNotice(t('inventory.noBarcodesToPrint'));
          }}
          className="flex min-h-[44px] items-center justify-center gap-1 rounded-xl border border-slate-300 bg-white px-2 text-xs font-bold text-slate-800 active:bg-slate-100"
        >
          <Printer className="h-4 w-4 shrink-0 text-teal-700" />
          <span className="truncate">{t('inventory.printLabels')}</span>
        </button>
      </div>

      {notice && (
        <div className="mb-3 flex items-center justify-between rounded-xl bg-slate-900 px-3.5 py-2.5 text-sm text-white">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)}>
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Search */}
      <div className="relative mb-3">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('inventory.searchPlaceholder')}
          className="min-h-[48px] w-full rounded-xl border border-slate-300 bg-white pl-10 pr-3 text-base"
        />
      </div>

      {filtered.length === 0 ? (
        <div className="mt-8 flex flex-col items-center rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
          <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-teal-50 text-teal-700">
            <Boxes className="h-7 w-7" />
          </div>
          <h3 className="text-lg font-bold text-slate-800">{t('inventory.emptyTitle')}</h3>
          <p className="mt-1 text-sm text-slate-600">{t('inventory.emptyText')}</p>
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map((p) => {
            const isNegative = p.trackStock && p.stockQty < 0;
            const isLow =
              p.trackStock &&
              !isNegative &&
              typeof p.lowStockThreshold === 'number' &&
              p.stockQty <= p.lowStockThreshold;

            return (
              <div
                key={p.id}
                className="flex items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm"
              >
                <button
                  type="button"
                  onClick={() => setEditing(p)}
                  className="min-w-0 flex-1 text-left"
                >
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="truncate text-base font-bold text-slate-900">{p.name}</span>
                    {isLow && (
                      <span className="inline-flex items-center gap-0.5 rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-bold text-red-700">
                        <AlertTriangle className="h-3 w-3" />
                        {t('inventory.lowStock')}
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-2 text-sm font-semibold text-teal-800">
                    <span>{formatCurrency(p.defaultPrice, lang, settings.devanagariNumerals)}</span>
                    {p.barcode && (
                      <span className="inline-flex items-center gap-0.5 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-medium text-slate-600">
                        <Barcode className="h-3 w-3" />
                        {p.barcode}
                      </span>
                    )}
                  </div>
                  {isNegative && (
                    <div className="mt-0.5 text-xs font-semibold text-orange-600">
                      {t('inventory.openingUnknown')}
                    </div>
                  )}
                </button>

                {p.trackStock && (
                  <div className="flex shrink-0 items-center rounded-xl border border-slate-200 bg-slate-50">
                    <button
                      type="button"
                      onClick={() => void adjustStock(p, -1)}
                      className="flex h-12 w-11 items-center justify-center rounded-l-xl text-slate-700 active:bg-slate-200"
                      aria-label="Decrease stock"
                    >
                      <Minus className="h-4 w-4" />
                    </button>
                    <span
                      className={`min-w-[36px] text-center text-base font-extrabold tabular-nums ${
                        isNegative ? 'text-orange-600' : 'text-slate-900'
                      }`}
                    >
                      {formatNumber(p.stockQty, { devanagari })}
                    </span>
                    <button
                      type="button"
                      onClick={() => void adjustStock(p, 1)}
                      className="flex h-12 w-11 items-center justify-center rounded-r-xl text-slate-700 active:bg-slate-200"
                      aria-label="Increase stock"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Edit / New Item Modal */}
      {editing && (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-slate-900/60 sm:items-center">
          <form
            onSubmit={handleSaveProduct}
            className="pb-safe max-h-[92vh] w-full max-w-lg space-y-3.5 overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold text-slate-900">
                {editing.id ? t('inventory.editItem') : t('inventory.newItem')}
              </h3>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                {t('inventory.itemName')} *
              </label>
              <input
                type="text"
                required
                value={editing.name ?? ''}
                onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                className="min-h-[48px] w-full rounded-xl border border-slate-300 px-3 text-base"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  {t('inventory.price')}
                </label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={editing.defaultPrice ?? 0}
                  onChange={(e) => setEditing({ ...editing, defaultPrice: Number(e.target.value) })}
                  className="min-h-[48px] w-full rounded-xl border border-slate-300 px-3 text-base"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  {t('inventory.costPrice')} ({t('app.optional')})
                </label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={editing.costPrice ?? ''}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      costPrice: e.target.value === '' ? undefined : Number(e.target.value)
                    })
                  }
                  className="min-h-[48px] w-full rounded-xl border border-slate-300 px-3 text-base"
                />
              </div>
            </div>

            <label className="flex min-h-[48px] cursor-pointer items-center justify-between rounded-xl bg-slate-50 px-3">
              <span className="text-sm font-semibold text-slate-800">{t('inventory.trackStock')}</span>
              <input
                type="checkbox"
                checked={editing.trackStock ?? true}
                onChange={(e) => setEditing({ ...editing, trackStock: e.target.checked })}
                className="h-5 w-5 accent-teal-700"
              />
            </label>

            {(editing.trackStock ?? true) && (
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    {t('inventory.stockQty')}
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={editing.stockQty ?? 0}
                    onChange={(e) => setEditing({ ...editing, stockQty: Number(e.target.value) })}
                    className="min-h-[48px] w-full rounded-xl border border-slate-300 px-3 text-base"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    {t('inventory.lowStockThreshold')}
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={editing.lowStockThreshold ?? ''}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        lowStockThreshold: e.target.value === '' ? undefined : Number(e.target.value)
                      })
                    }
                    className="min-h-[48px] w-full rounded-xl border border-slate-300 px-3 text-base"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                {t('inventory.barcode')} ({t('app.optional')})
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={editing.barcode ?? ''}
                  onChange={(e) => setEditing({ ...editing, barcode: e.target.value })}
                  placeholder={t('inventory.barcodePlaceholder')}
                  className="min-h-[48px] flex-1 rounded-xl border border-slate-300 px-3 font-mono text-sm"
                />
                <button
                  type="button"
                  onClick={() => {
                    const existing = new Set(
                      products.map((p) => p.barcode).filter((b): b is string => Boolean(b))
                    );
                    setEditing({
                      ...editing,
                      barcode: generateInternalBarcode(existing)
                    });
                  }}
                  className="min-h-[48px] shrink-0 rounded-xl border border-teal-700 bg-teal-50 px-3 text-xs font-bold text-teal-800 active:bg-teal-100"
                >
                  {t('inventory.generateBarcode')}
                </button>
              </div>
            </div>

            {settings.vatRegistered && (
              <label className="flex min-h-[48px] cursor-pointer items-center justify-between rounded-xl bg-slate-50 px-3">
                <span className="text-sm font-semibold text-slate-800">{t('inventory.vatApplicable')}</span>
                <input
                  type="checkbox"
                  checked={editing.vatApplicable ?? true}
                  onChange={(e) => setEditing({ ...editing, vatApplicable: e.target.checked })}
                  className="h-5 w-5 accent-teal-700"
                />
              </label>
            )}

            <div className="flex gap-2 pt-2">
              {editing.id && (
                <button
                  type="button"
                  onClick={() => void handleDeleteProduct(editing.id!)}
                  className="flex min-h-[52px] items-center justify-center rounded-xl bg-red-50 px-4 text-red-700"
                  aria-label={t('app.delete')}
                >
                  <Trash2 className="h-5 w-5" />
                </button>
              )}
              <button
                type="submit"
                className="min-h-[52px] flex-1 rounded-xl bg-teal-700 text-base font-extrabold text-white active:bg-teal-800"
              >
                {t('app.save')}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Bulk Entry Modal */}
      {showBulk && (
        <div className="fixed inset-0 z-40 flex flex-col bg-slate-50">
          <div className="flex items-center justify-between bg-teal-700 px-4 py-3 text-white">
            <h3 className="text-lg font-bold">{t('inventory.bulkTitle')}</h3>
            <button
              type="button"
              onClick={() => setShowBulk(false)}
              className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-800"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          <p className="border-b border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-600">
            {t('inventory.bulkSubtitle')}
          </p>
          <div className="flex-1 space-y-2 overflow-y-auto p-3 pb-24">
            {products.map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3"
              >
                <div className="min-w-0">
                  <div className="truncate font-bold text-slate-900">{p.name}</div>
                  <div className="text-xs text-slate-500">
                    {t('sell.stock')}: {formatNumber(p.stockQty, { devanagari })}
                  </div>
                </div>
                <input
                  type="number"
                  step="any"
                  placeholder={String(p.stockQty)}
                  value={bulkValues[p.id] ?? ''}
                  onChange={(e) =>
                    setBulkValues((prev) => ({ ...prev, [p.id]: e.target.value }))
                  }
                  className="min-h-[48px] w-24 rounded-xl border border-slate-300 px-3 text-right text-base"
                />
              </div>
            ))}
          </div>
          <div className="fixed bottom-0 left-0 right-0 border-t border-slate-200 bg-white p-3">
            <button
              type="button"
              onClick={() => void handleBulkSave()}
              className="mx-auto flex min-h-[52px] w-full max-w-lg items-center justify-center rounded-xl bg-teal-700 text-base font-extrabold text-white"
            >
              {t('inventory.saveAll')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
