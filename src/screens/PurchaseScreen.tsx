import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useTranslation } from 'react-i18next';
import { Camera, Image as ImageIcon, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { db, deletePurchase, makeId, recordPurchase } from '../db/database';
import { formatCurrency, formatDisplayDate, formatNumber, toLocalDateInputValue } from '../lib/format';
import { PhotoViewerModal } from '../components/PhotoViewerModal';
import type { Product, Purchase, PurchaseItem, Settings } from '../types';

interface PurchaseScreenProps {
  settings: Settings;
}

export function PurchaseScreen({ settings }: PurchaseScreenProps) {
  const { t } = useTranslation();
  const purchases = useLiveQuery(() => db.purchases.orderBy('date').reverse().toArray(), []) ?? [];
  const products = useLiveQuery(() => db.products.orderBy('name').toArray(), []) ?? [];

  const [showForm, setShowForm] = useState(false);
  const [dateInput, setDateInput] = useState(toLocalDateInputValue(new Date().toISOString()));
  const [supplierName, setSupplierName] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [items, setItems] = useState<PurchaseItem[]>([]);
  const [imageBlobs, setImageBlobs] = useState<Blob[]>([]);
  const [previewUrls, setPreviewUrls] = useState<string[]>([]);
  const [error, setError] = useState('');
  const [viewerUrls, setViewerUrls] = useState<string[] | null>(null);

  const lang = settings.language;
  const devanagari = lang === 'ne' && settings.devanagariNumerals;

  useEffect(() => {
    const urls = imageBlobs.map((b) => URL.createObjectURL(b));
    setPreviewUrls(urls);
    return () => {
      urls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [imageBlobs]);

  const matchingProducts = searchTerm.trim()
    ? products
        .filter((p) => p.name.toLowerCase().includes(searchTerm.trim().toLowerCase()))
        .slice(0, 6)
    : [];

  const addItem = (product: Product) => {
    setItems((prev) => [
      ...prev,
      {
        productId: product.id,
        name: product.name,
        qty: 1,
        costPrice: product.costPrice ?? product.defaultPrice
      }
    ]);
    setSearchTerm('');
  };

  const addNewProductAndItem = async () => {
    const name = searchTerm.trim();
    if (!name) return;
    const newProduct: Product = {
      id: makeId(),
      name,
      defaultPrice: 0,
      costPrice: 0,
      vatApplicable: true,
      trackStock: true,
      stockQty: 0,
      createdAt: new Date().toISOString()
    };
    await db.products.add(newProduct);
    addItem(newProduct);
  };

  const handleFiles = (files: FileList | null) => {
    if (!files) return;
    const blobs: Blob[] = [];
    for (let i = 0; i < files.length; i++) {
      blobs.push(files[i]);
    }
    setImageBlobs((prev) => [...prev, ...blobs]);
  };

  const totalPurchase = items.reduce((sum, i) => sum + i.qty * i.costPrice, 0);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (items.length === 0) {
      setError(t('purchase.itemsRequired'));
      return;
    }
    setError('');

    const isoDate = new Date(`${dateInput}T12:00:00`).toISOString();
    // Future extension point: OCR can extract line items from `imageBlobs` before saving.
    await recordPurchase(
      {
        date: isoDate,
        supplierName: supplierName.trim() || undefined,
        items,
        total: totalPurchase
      },
      imageBlobs
    );

    setShowForm(false);
    setSupplierName('');
    setItems([]);
    setImageBlobs([]);
  };

  const openPurchasePhotos = async (purchase: Purchase) => {
    if (!purchase.billImageIds.length) return;
    const imgs = await db.billImages.bulkGet(purchase.billImageIds);
    const urls = imgs
      .filter((img): img is NonNullable<typeof img> => Boolean(img))
      .map((img) => URL.createObjectURL(img.blob));
    if (urls.length) setViewerUrls(urls);
  };

  const closeViewer = () => {
    if (viewerUrls) viewerUrls.forEach((u) => URL.revokeObjectURL(u));
    setViewerUrls(null);
  };

  return (
    <div className="mx-auto max-w-lg p-3 pb-24">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-xl font-extrabold text-slate-900">{t('purchase.title')}</h2>
        <button
          type="button"
          onClick={() => setShowForm(true)}
          className="flex min-h-[48px] items-center gap-1.5 rounded-xl bg-teal-700 px-4 text-sm font-bold text-white shadow active:bg-teal-800"
        >
          <Plus className="h-5 w-5" />
          <span>{t('purchase.addPurchase')}</span>
        </button>
      </div>

      {purchases.length === 0 ? (
        <div className="mt-8 flex flex-col items-center rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
          <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-teal-50 text-teal-700">
            <ShoppingBag className="h-7 w-7" />
          </div>
          <h3 className="text-lg font-bold text-slate-800">{t('purchase.emptyTitle')}</h3>
          <p className="mt-1 text-sm text-slate-600">{t('purchase.emptyText')}</p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {purchases.map((p) => (
            <div key={p.id} className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-base font-bold text-slate-900">
                    {p.supplierName || t('purchase.title')}
                  </div>
                  <div className="text-xs text-slate-500">
                    {formatDisplayDate(p.date, settings.dateSystem, lang, settings.devanagariNumerals)}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-lg font-extrabold text-teal-800 tabular-nums">
                    {formatCurrency(p.total, lang, settings.devanagariNumerals)}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm(t('purchase.deleteConfirm'))) void deletePurchase(p.id);
                    }}
                    className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-red-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    {t('app.delete')}
                  </button>
                </div>
              </div>

              <div className="mt-2 space-y-1 border-t border-slate-100 pt-2 text-sm text-slate-700">
                {p.items.map((item, idx) => (
                  <div key={`${item.productId}-${idx}`} className="flex justify-between">
                    <span className="truncate pr-2">
                      {item.name} × {formatNumber(item.qty, { devanagari })}
                    </span>
                    <span className="shrink-0 tabular-nums">
                      {formatCurrency(item.qty * item.costPrice, lang, settings.devanagariNumerals)}
                    </span>
                  </div>
                ))}
              </div>

              {p.billImageIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => void openPurchasePhotos(p)}
                  className="mt-2.5 inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-slate-100 px-3 text-sm font-semibold text-teal-800 active:bg-slate-200"
                >
                  <ImageIcon className="h-4 w-4" />
                  <span>
                    {formatNumber(p.billImageIds.length, { devanagari })} {t('purchase.photosCount')}
                  </span>
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Add Purchase Modal */}
      {showForm && (
        <div className="fixed inset-0 z-40 flex flex-col bg-slate-50">
          <div className="flex items-center justify-between bg-teal-700 px-4 py-3 text-white">
            <h2 className="text-lg font-bold">{t('purchase.addPurchase')}</h2>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-800"
              aria-label={t('app.close')}
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <form onSubmit={handleSave} className="flex-1 space-y-4 overflow-y-auto p-4 pb-28">
            {!settings.vatRegistered && (
              <div className="rounded-xl bg-amber-50 p-3 text-xs font-medium text-amber-900">
                {t('purchase.vatNonRegisteredNote')}
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  {t('purchase.date')}
                </label>
                <input
                  type="date"
                  value={dateInput}
                  onChange={(e) => setDateInput(e.target.value)}
                  className="min-h-[48px] w-full rounded-xl border border-slate-300 bg-white px-2.5 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  {t('purchase.supplier')}
                </label>
                <input
                  type="text"
                  value={supplierName}
                  onChange={(e) => setSupplierName(e.target.value)}
                  placeholder={t('purchase.supplierPlaceholder')}
                  className="min-h-[48px] w-full rounded-xl border border-slate-300 bg-white px-2.5 text-sm"
                />
              </div>
            </div>

            {/* Product search */}
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                {t('purchase.searchProduct')}
              </label>
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder={t('purchase.searchProduct')}
                className="min-h-[48px] w-full rounded-xl border border-slate-300 bg-white px-3 text-base"
              />
              {searchTerm.trim() && (
                <div className="mt-1.5 overflow-hidden rounded-xl border border-slate-200 bg-white shadow">
                  {matchingProducts.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => addItem(p)}
                      className="flex min-h-[48px] w-full items-center justify-between border-b border-slate-100 px-3 text-left text-sm font-medium last:border-0"
                    >
                      <span>{p.name}</span>
                      <Plus className="h-4 w-4 text-teal-700" />
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => void addNewProductAndItem()}
                    className="flex min-h-[48px] w-full items-center gap-2 bg-amber-50 px-3 text-sm font-bold text-amber-900"
                  >
                    <Plus className="h-4 w-4" />
                    <span>
                      {t('sell.addNewItem')}: “{searchTerm.trim()}”
                    </span>
                  </button>
                </div>
              )}
            </div>

            {/* Line items */}
            <div className="space-y-2">
              {items.map((item, idx) => (
                <div key={`${item.productId}-${idx}`} className="rounded-xl border border-slate-200 bg-white p-3">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900">{item.name}</span>
                    <button
                      type="button"
                      onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                      className="text-red-500"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-xs text-slate-500">{t('purchase.qty')}</label>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        value={item.qty}
                        onChange={(e) => {
                          const qty = Number(e.target.value);
                          setItems((prev) =>
                            prev.map((row, i) => (i === idx ? { ...row, qty } : row))
                          );
                        }}
                        className="min-h-[44px] w-full rounded-lg border border-slate-300 px-2.5 text-base"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-slate-500">{t('purchase.costPrice')}</label>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        value={item.costPrice}
                        onChange={(e) => {
                          const costPrice = Number(e.target.value);
                          setItems((prev) =>
                            prev.map((row, i) => (i === idx ? { ...row, costPrice } : row))
                          );
                        }}
                        className="min-h-[44px] w-full rounded-lg border border-slate-300 px-2.5 text-base"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Bill photos */}
            <div>
              <label className="mb-1.5 block text-sm font-bold text-slate-800">
                {t('purchase.billPhotos')}
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label className="flex min-h-[48px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-teal-700 bg-white text-sm font-bold text-teal-700">
                  <Camera className="h-5 w-5" />
                  <span>{t('purchase.takePhoto')}</span>
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    multiple
                    className="hidden"
                    onChange={(e) => handleFiles(e.target.files)}
                  />
                </label>
                <label className="flex min-h-[48px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white text-sm font-bold text-slate-700">
                  <ImageIcon className="h-5 w-5" />
                  <span>{t('purchase.chooseGallery')}</span>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    className="hidden"
                    onChange={(e) => handleFiles(e.target.files)}
                  />
                </label>
              </div>

              {previewUrls.length > 0 && (
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {previewUrls.map((url, idx) => (
                    <div key={url} className="relative h-20 w-20 overflow-hidden rounded-xl border border-slate-200">
                      <img src={url} alt={`Preview ${idx + 1}`} className="h-full w-full object-cover" />
                      <button
                        type="button"
                        onClick={() => setImageBlobs((prev) => prev.filter((_, i) => i !== idx))}
                        className="absolute right-0.5 top-0.5 rounded-full bg-black/70 p-1 text-white"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {error && <p className="text-sm font-medium text-red-600">{error}</p>}

            <div className="fixed bottom-0 left-0 right-0 border-t border-slate-200 bg-white p-3">
              <div className="mx-auto flex max-w-lg items-center justify-between gap-3">
                <div>
                  <div className="text-xs text-slate-500">{t('purchase.total')}</div>
                  <div className="text-xl font-extrabold text-slate-900">
                    {formatCurrency(totalPurchase, lang, settings.devanagariNumerals)}
                  </div>
                </div>
                <button
                  type="submit"
                  className="min-h-[52px] rounded-xl bg-teal-700 px-6 text-base font-extrabold text-white active:bg-teal-800"
                >
                  {t('purchase.savePurchase')}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {viewerUrls && <PhotoViewerModal imageUrls={viewerUrls} onClose={closeViewer} />}
    </div>
  );
}
