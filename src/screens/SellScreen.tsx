import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useTranslation } from 'react-i18next';
import {
  Banknote,
  HandCoins,
  Mic,
  MicOff,
  Minus,
  Plus,
  QrCode,
  RotateCcw,
  ScanBarcode,
  Search,
  ShoppingCart,
  Trash2,
  X
} from 'lucide-react';
import { db, makeId, recordSale, undoSale } from '../db/database';
import { calculateBill } from '../lib/calc';
import { formatCurrency, formatNumber } from '../lib/format';
import { isValidPan, isValidPhone, sanitizeDigits } from '../lib/validation';
import { useVoiceInput } from '../hooks/useVoiceInput';
import { BarcodeScannerModal } from '../components/BarcodeScannerModal';
import { BillView } from '../components/BillView';
import type { Customer, DiscountType, Product, Sale, Settings } from '../types';

interface CartItem {
  productId: string;
  name: string;
  qty: number;
  price: number;
  vatApplicable: boolean;
  costPrice?: number;
  discountType?: DiscountType;
  discountValue?: number;
  gstRate?: number;
  hsnCode?: string;
}

interface SellScreenProps {
  settings: Settings;
}

export function SellScreen({ settings }: SellScreenProps) {
  const { t } = useTranslation();
  const products = useLiveQuery(() => db.products.orderBy('name').toArray(), []) ?? [];
  const customers = useLiveQuery(() => db.customers.orderBy('name').toArray(), []) ?? [];

  const [query, setQuery] = useState('');
  const [newItemPrice, setNewItemPrice] = useState('');
  const [showNewItemPrompt, setShowNewItemPrompt] = useState(false);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [showPayment, setShowPayment] = useState(false);
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [newCustomerName, setNewCustomerName] = useState('');
  const [newCustomerPhone, setNewCustomerPhone] = useState('');
  const [saleNote, setSaleNote] = useState('');
  const [creditMode, setCreditMode] = useState(false);
  const [creditError, setCreditError] = useState('');
  const [savedSale, setSavedSale] = useState<Sale | null>(null);
  const [lastSaleId, setLastSaleId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [billDiscountType, setBillDiscountType] = useState<DiscountType>('amount');
  const [billDiscountValue, setBillDiscountValue] = useState('');
  const [showBillDiscount, setShowBillDiscount] = useState(false);
  const [addCustomerDetails, setAddCustomerDetails] = useState(false);
  const [buyerName, setBuyerName] = useState('');
  const [buyerPhone, setBuyerPhone] = useState('');
  const [buyerPan, setBuyerPan] = useState('');
  const [paymentError, setPaymentError] = useState('');
  const [showQrScreen, setShowQrScreen] = useState(false);
  const [showScanner, setShowScanner] = useState(false);

  const lang = settings.language;
  const devanagari = lang === 'ne' && settings.devanagariNumerals;

  const voice = useVoiceInput(lang, (spoken) => {
    setQuery(spoken);
    setShowNewItemPrompt(false);
  });

  const filteredProducts = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return products
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          (p.barcode ? p.barcode.toLowerCase().includes(q) : false)
      )
      .slice(0, 8);
  }, [products, query]);

  const exactMatchExists = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return products.some((p) => p.name.trim().toLowerCase() === q);
  }, [products, query]);

  const effectiveVatRatePct = settings.vatRate ?? 13;
  const parsedBillDiscountVal = Number(billDiscountValue);
  const bill = useMemo(
    () =>
      calculateBill(
        cart,
        settings.vatRegistered,
        parsedBillDiscountVal > 0 && Number.isFinite(parsedBillDiscountVal)
          ? { type: billDiscountType, value: parsedBillDiscountVal }
          : undefined,
        effectiveVatRatePct / 100,
        !settings.vatRegistered && settings.gstRegistered
          ? {
              enabled: true,
              defaultRate: settings.defaultGstRate ?? 18,
              supplyType: settings.gstSupplyType ?? 'intra'
            }
          : undefined
      ),
    [
      cart,
      settings.vatRegistered,
      settings.gstRegistered,
      settings.defaultGstRate,
      settings.gstSupplyType,
      effectiveVatRatePct,
      billDiscountType,
      parsedBillDiscountVal
    ]
  );

  const addProductToCart = (product: Product) => {
    setCart((prev) => {
      const existing = prev.find((i) => i.productId === product.id);
      if (existing) {
        return prev.map((i) =>
          i.productId === product.id ? { ...i, qty: i.qty + 1 } : i
        );
      }
      return [
        ...prev,
        {
          productId: product.id,
          name: product.name,
          qty: 1,
          price: product.defaultPrice,
          vatApplicable: product.vatApplicable,
          costPrice: product.costPrice,
          gstRate: product.gstRate,
          hsnCode: product.hsnCode
        }
      ];
    });
    setQuery('');
    setShowNewItemPrompt(false);
    setNewItemPrice('');
  };

  const handleAddNewItem = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = query.trim();
    const price = Number(newItemPrice);
    if (!trimmedName || Number.isNaN(price) || price < 0) {
      setToast(t('sell.priceMustBePositive'));
      return;
    }

    const newProduct: Product = {
      id: makeId(),
      name: trimmedName,
      defaultPrice: price,
      vatApplicable: true,
      trackStock: true,
      stockQty: 0, // Never ask for opening stock on Sell screen
      createdAt: new Date().toISOString()
    };

    await db.products.add(newProduct);
    addProductToCart(newProduct);
  };

  const updateCartQty = (productId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((i) => (i.productId === productId ? { ...i, qty: i.qty + delta } : i))
        .filter((i) => i.qty > 0)
    );
  };

  const updateCartPrice = (productId: string, priceStr: string) => {
    const val = Number(priceStr);
    if (Number.isNaN(val) || val < 0) return;
    setCart((prev) =>
      prev.map((i) => (i.productId === productId ? { ...i, price: val } : i))
    );
  };

  const updateCartDiscount = (
    productId: string,
    discountType: DiscountType,
    discountValStr: string
  ) => {
    const val = discountValStr === '' ? 0 : Number(discountValStr);
    if (Number.isNaN(val) || val < 0) return;
    setCart((prev) =>
      prev.map((i) =>
        i.productId === productId
          ? {
              ...i,
              discountType,
              discountValue: val > 0 ? val : undefined
            }
          : i
      )
    );
  };

  const removeCartItem = (productId: string) => {
    setCart((prev) => prev.filter((i) => i.productId !== productId));
  };

  const completeSale = async (
    paymentMethod: 'cash' | 'qr' | 'credit',
    customer?: { id: string; name: string }
  ) => {
    setPaymentError('');
    if (paymentMethod !== 'credit' && addCustomerDetails) {
      if (!isValidPhone(buyerPhone)) {
        setPaymentError(t('setup.invalidPhone'));
        return;
      }
      if (!isValidPan(buyerPan)) {
        setPaymentError(t('setup.invalidPan'));
        return;
      }
    }

    const useBuyerDetails = paymentMethod !== 'credit' && addCustomerDetails;
    const sale = await recordSale({
      date: new Date().toISOString(),
      items: bill.items,
      grossSubtotal: bill.discountTotal > 0 ? bill.grossSubtotal : undefined,
      discountTotal: bill.discountTotal > 0 ? bill.discountTotal : undefined,
      billDiscountType: bill.billDiscountAmount > 0 ? billDiscountType : undefined,
      billDiscountValue: bill.billDiscountAmount > 0 ? parsedBillDiscountVal : undefined,
      billDiscountAmount: bill.billDiscountAmount > 0 ? bill.billDiscountAmount : undefined,
      subtotal: bill.subtotal,
      vatTotal: bill.vatTotal,
      total: bill.total,
      paymentMethod,
      customerId: customer?.id,
      customerName: customer?.name ?? (useBuyerDetails ? buyerName.trim() || undefined : undefined),
      customerPhone: useBuyerDetails ? buyerPhone.trim() || undefined : undefined,
      buyerPan: useBuyerDetails ? buyerPan.trim() || undefined : undefined,
      note: saleNote.trim() || undefined,
      vatApplied: settings.vatRegistered,
      vatRate: settings.vatRegistered ? effectiveVatRatePct : undefined,
      gstApplied: !settings.vatRegistered && Boolean(settings.gstRegistered),
      gstSupplyType:
        !settings.vatRegistered && settings.gstRegistered
          ? (settings.gstSupplyType ?? 'intra')
          : undefined,
      cgstTotal: bill.cgstTotal > 0 ? bill.cgstTotal : undefined,
      sgstTotal: bill.sgstTotal > 0 ? bill.sgstTotal : undefined,
      igstTotal: bill.igstTotal > 0 ? bill.igstTotal : undefined
    });

    setSavedSale(sale);
    setLastSaleId(sale.id);
    setCart([]);
    setShowPayment(false);
    setCreditMode(false);
    setSelectedCustomerId('');
    setNewCustomerName('');
    setNewCustomerPhone('');
    setSaleNote('');
    setCreditError('');
    setBillDiscountValue('');
    setShowBillDiscount(false);
    setAddCustomerDetails(false);
    setBuyerName('');
    setBuyerPhone('');
    setBuyerPan('');
    setPaymentError('');
    setToast(t('sell.saleSaved'));
  };

  const handleCreditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    let customerId = selectedCustomerId;
    let customerName = '';

    if (customerId) {
      const existing = customers.find((c) => c.id === customerId);
      customerName = existing?.name ?? '';
    } else if (newCustomerName.trim()) {
      if (!isValidPhone(newCustomerPhone)) {
        setCreditError(t('setup.invalidPhone'));
        return;
      }
      const newCustomer: Customer = {
        id: makeId(),
        name: newCustomerName.trim(),
        phone: newCustomerPhone.trim() || undefined
      };
      await db.customers.add(newCustomer);
      customerId = newCustomer.id;
      customerName = newCustomer.name;
    } else {
      setCreditError(t('sell.customerRequired'));
      return;
    }

    await completeSale('credit', { id: customerId, name: customerName });
  };

  const handleUndoLast = async () => {
    if (!lastSaleId) return;
    await undoSale(lastSaleId);
    setLastSaleId(null);
    setToast(t('sell.saleUndone'));
  };

  return (
    <div className="mx-auto max-w-lg pb-44">
      {/* Search + Voice Bar */}
      <div className="sticky top-14 z-20 border-b border-slate-200 bg-slate-50 p-3">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setShowNewItemPrompt(false);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  const code = query.trim().toLowerCase();
                  if (!code) return;
                  const match = products.find(
                    (p) => p.barcode && p.barcode.trim().toLowerCase() === code
                  );
                  if (match) {
                    e.preventDefault();
                    addProductToCart(match);
                  }
                }
              }}
              placeholder={t('sell.searchPlaceholder')}
              className="min-h-[48px] w-full rounded-xl border border-slate-300 bg-white pl-10 pr-9 text-base shadow-sm"
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setShowNewItemPrompt(false);
                }}
                className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100"
                aria-label={t('app.close')}
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowScanner(true)}
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-teal-700 bg-white text-teal-700 shadow-sm active:bg-teal-50"
            aria-label={t('sell.scanBarcode')}
          >
            <ScanBarcode className="h-6 w-6" />
          </button>

          <button
            type="button"
            onClick={voice.toggle}
            className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border font-bold shadow-sm transition-colors ${
              voice.listening
                ? 'animate-pulse border-red-500 bg-red-600 text-white'
                : 'border-teal-700 bg-white text-teal-700 active:bg-teal-50'
            }`}
            aria-label="Voice search"
          >
            {voice.listening ? <MicOff className="h-6 w-6" /> : <Mic className="h-6 w-6" />}
          </button>
        </div>

        {voice.listening && (
          <p className="mt-1.5 text-sm font-medium text-teal-700">{t('sell.voiceListening')}</p>
        )}
        {voice.error === 'unsupported' && (
          <p className="mt-1.5 text-sm text-amber-700">{t('sell.voiceUnsupported')}</p>
        )}
        {voice.error === 'failed' && (
          <p className="mt-1.5 text-sm text-red-600">{t('sell.voiceError')}</p>
        )}

        {/* Suggestions dropdown */}
        {query.trim().length > 0 && (
          <div className="mt-2 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-lg">
            {filteredProducts.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => addProductToCart(p)}
                className="flex min-h-[52px] w-full items-center justify-between border-b border-slate-100 px-3.5 py-2 text-left last:border-0 active:bg-teal-50"
              >
                <div className="min-w-0 pr-2">
                  <div className="truncate text-base font-semibold text-slate-900">{p.name}</div>
                  {p.trackStock && (
                    <div className={`text-xs ${p.stockQty < 0 ? 'font-medium text-orange-600' : 'text-slate-500'}`}>
                      {t('sell.stock')}: {formatNumber(p.stockQty, { devanagari })}
                    </div>
                  )}
                </div>
                <div className="shrink-0 rounded-lg bg-teal-50 px-2.5 py-1 text-base font-bold text-teal-800">
                  {formatCurrency(p.defaultPrice, lang, settings.devanagariNumerals)}
                </div>
              </button>
            ))}

            {!exactMatchExists && (
              <div className="border-t border-slate-200 bg-amber-50/70 p-3">
                {!showNewItemPrompt ? (
                  <button
                    type="button"
                    onClick={() => setShowNewItemPrompt(true)}
                    className="flex min-h-[48px] w-full items-center gap-2 rounded-xl bg-amber-500 px-3.5 text-base font-bold text-white active:bg-amber-600"
                  >
                    <Plus className="h-5 w-5" />
                    <span className="truncate">
                      {t('sell.addNewItem')}: “{query.trim()}”
                    </span>
                  </button>
                ) : (
                  <form onSubmit={handleAddNewItem} className="flex items-center gap-2">
                    <input
                      type="number"
                      step="any"
                      min="0"
                      value={newItemPrice}
                      onChange={(e) => setNewItemPrice(e.target.value)}
                      placeholder={`${t('sell.newItemPricePrompt')} ${query.trim()}`}
                      className="min-h-[48px] flex-1 rounded-xl border border-amber-400 bg-white px-3 text-base"
                      autoFocus
                    />
                    <button
                      type="submit"
                      className="min-h-[48px] rounded-xl bg-teal-700 px-4 text-base font-bold text-white active:bg-teal-800"
                    >
                      {t('sell.addToBill')}
                    </button>
                  </form>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Undo last sale banner */}
      {toast && (
        <div className="mx-3 mt-3 flex items-center justify-between rounded-xl bg-slate-900 px-3.5 py-2.5 text-sm text-white shadow">
          <span>{toast}</span>
          <div className="flex items-center gap-2">
            {lastSaleId && toast === t('sell.saleSaved') && (
              <button
                type="button"
                onClick={handleUndoLast}
                className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-amber-400 px-2.5 font-bold text-slate-900"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                {t('sell.undoLastSale')}
              </button>
            )}
            <button
              type="button"
              onClick={() => setToast(null)}
              className="p-1 text-slate-300"
              aria-label={t('app.close')}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Cart items */}
      <div className="space-y-2.5 p-3">
        {cart.length === 0 ? (
          <div className="mt-8 flex flex-col items-center rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
            <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-teal-50 text-teal-700">
              <ShoppingCart className="h-7 w-7" />
            </div>
            <h2 className="text-lg font-bold text-slate-800">{t('sell.emptyTitle')}</h2>
            <p className="mt-1 text-sm text-slate-600">{t('sell.emptyText')}</p>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-end">
              <button
                type="button"
                onClick={() => {
                  if (window.confirm(t('sell.clearConfirm'))) setCart([]);
                }}
                className="text-sm font-semibold text-red-600"
              >
                {t('sell.clearCart')}
              </button>
            </div>

            {cart.map((item) => {
              const lineTotal = item.qty * item.price;
              return (
                <div
                  key={item.productId}
                  className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-base font-bold text-slate-900">{item.name}</h3>
                      {settings.vatRegistered && !item.vatApplicable && (
                        <span className="text-xs text-slate-500">{t('sell.vatExempt')}</span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => removeCartItem(item.productId)}
                      className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-400 hover:bg-red-50 hover:text-red-600"
                      aria-label={t('sell.removeItem')}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                    {/* Quantity Stepper */}
                    <div className="flex items-center rounded-xl border border-slate-300 bg-slate-50">
                      <button
                        type="button"
                        onClick={() => updateCartQty(item.productId, -1)}
                        className="flex h-12 w-12 items-center justify-center rounded-l-xl text-slate-700 active:bg-slate-200"
                        aria-label="Decrease quantity"
                      >
                        <Minus className="h-5 w-5" />
                      </button>
                      <span className="min-w-[36px] text-center text-base font-bold tabular-nums">
                        {formatNumber(item.qty, { devanagari })}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateCartQty(item.productId, 1)}
                        className="flex h-12 w-12 items-center justify-center rounded-r-xl text-slate-700 active:bg-slate-200"
                        aria-label="Increase quantity"
                      >
                        <Plus className="h-5 w-5" />
                      </button>
                    </div>

                    {/* Editable Price */}
                    <div className="flex items-center gap-1.5">
                      <span className="text-sm text-slate-500">{t('app.currency')}</span>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        value={item.price}
                        onChange={(e) => updateCartPrice(item.productId, e.target.value)}
                        className="min-h-[48px] w-24 rounded-xl border border-slate-300 px-2.5 text-right text-base font-semibold tabular-nums"
                        aria-label={t('sell.rate')}
                      />
                    </div>

                    {/* Line Total */}
                    <div className="min-w-[84px] text-right text-base font-extrabold text-teal-800 tabular-nums">
                      {formatCurrency(
                        Math.max(
                          0,
                          lineTotal -
                            (bill.items.find((bi) => bi.productId === item.productId)?.discountAmount ?? 0)
                        ),
                        lang,
                        settings.devanagariNumerals
                      )}
                    </div>
                  </div>

                  {/* Per-item discount */}
                  <div className="mt-2 flex items-center justify-end gap-1.5 border-t border-slate-100 pt-2">
                    <span className="text-xs font-medium text-slate-500">{t('sell.itemDiscount')}:</span>
                    <div className="flex overflow-hidden rounded-lg border border-slate-300">
                      <button
                        type="button"
                        onClick={() => updateCartDiscount(item.productId, 'amount', String(item.discountValue ?? ''))}
                        className={`min-h-[36px] px-2 text-xs font-bold ${
                          (item.discountType ?? 'amount') === 'amount'
                            ? 'bg-teal-700 text-white'
                            : 'bg-white text-slate-600'
                        }`}
                      >
                        {t('sell.discountAmount')}
                      </button>
                      <button
                        type="button"
                        onClick={() => updateCartDiscount(item.productId, 'percent', String(item.discountValue ?? ''))}
                        className={`min-h-[36px] px-2 text-xs font-bold ${
                          item.discountType === 'percent'
                            ? 'bg-teal-700 text-white'
                            : 'bg-white text-slate-600'
                        }`}
                      >
                        {t('sell.discountPercent')}
                      </button>
                    </div>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      max={item.discountType === 'percent' ? 100 : lineTotal}
                      value={item.discountValue ?? ''}
                      onChange={(e) =>
                        updateCartDiscount(item.productId, item.discountType ?? 'amount', e.target.value)
                      }
                      placeholder="0"
                      aria-label={t('sell.itemDiscount')}
                      className="min-h-[36px] w-20 rounded-lg border border-slate-300 px-2 text-right text-sm font-semibold tabular-nums"
                    />
                  </div>
                </div>
              );
            })}

            {/* Whole-bill discount */}
            <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setShowBillDiscount((prev) => !prev)}
                  className="text-sm font-bold text-teal-700"
                >
                  {showBillDiscount || bill.billDiscountAmount > 0
                    ? t('sell.billDiscount')
                    : `+ ${t('sell.billDiscount')}`}
                </button>
                {bill.billDiscountAmount > 0 && (
                  <span className="text-sm font-bold text-amber-700 tabular-nums">
                    -{formatCurrency(bill.billDiscountAmount, lang, settings.devanagariNumerals)}
                  </span>
                )}
              </div>
              {(showBillDiscount || bill.billDiscountAmount > 0) && (
                <div className="mt-2 flex items-center gap-2">
                  <div className="flex overflow-hidden rounded-xl border border-slate-300">
                    <button
                      type="button"
                      onClick={() => setBillDiscountType('amount')}
                      className={`min-h-[44px] px-3 text-xs font-bold ${
                        billDiscountType === 'amount'
                          ? 'bg-teal-700 text-white'
                          : 'bg-white text-slate-600'
                      }`}
                    >
                      {t('sell.discountAmount')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setBillDiscountType('percent')}
                      className={`min-h-[44px] px-3 text-xs font-bold ${
                        billDiscountType === 'percent'
                          ? 'bg-teal-700 text-white'
                          : 'bg-white text-slate-600'
                      }`}
                    >
                      {t('sell.discountPercent')}
                    </button>
                  </div>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    max={billDiscountType === 'percent' ? 100 : undefined}
                    value={billDiscountValue}
                    onChange={(e) => setBillDiscountValue(e.target.value)}
                    placeholder="0"
                    aria-label={t('sell.billDiscount')}
                    className="min-h-[44px] flex-1 rounded-xl border border-slate-300 px-3 text-right text-base font-bold tabular-nums"
                  />
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {/* Bottom Total & Make Bill Bar */}
      {cart.length > 0 && (
        <div className="fixed bottom-[62px] left-0 right-0 z-20 border-t border-slate-200 bg-white px-4 py-3 shadow-[0_-4px_12px_rgba(0,0,0,0.06)]">
          <div className="mx-auto max-w-lg">
            {(settings.vatRegistered || bill.discountTotal > 0) && (
              <div className="mb-1.5 flex flex-wrap justify-between gap-2 text-xs font-medium text-slate-600">
                <span>
                  {t('sell.subtotal')}: {formatCurrency(bill.subtotal, lang, settings.devanagariNumerals)}
                </span>
                {bill.discountTotal > 0 && (
                  <span className="font-semibold text-amber-700">
                    {t('sell.discount')}: -{formatCurrency(bill.discountTotal, lang, settings.devanagariNumerals)}
                  </span>
                )}
                {settings.vatRegistered && (
                  <span>
                    {t('sell.vat13')}: {formatCurrency(bill.vatTotal, lang, settings.devanagariNumerals)}
                  </span>
                )}
              </div>
            )}
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-semibold uppercase text-slate-500">
                  {t('sell.grandTotal')}
                </div>
                <div className="text-2xl font-extrabold text-slate-900 tabular-nums">
                  {formatCurrency(bill.total, lang, settings.devanagariNumerals)}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setCreditMode(false);
                  setShowPayment(true);
                }}
                className="flex min-h-[56px] min-w-[160px] items-center justify-center rounded-2xl bg-teal-700 px-6 text-lg font-extrabold text-white shadow-md active:bg-teal-800"
              >
                {t('sell.makeBill')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Payment Modal */}
      {showPayment && (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-slate-900/60 sm:items-center">
          <div className="pb-safe w-full max-w-lg rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-xl font-extrabold text-slate-900">{t('sell.paymentTitle')}</h2>
              <button
                type="button"
                onClick={() => setShowPayment(false)}
                className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100"
                aria-label={t('app.close')}
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mb-4 rounded-2xl bg-teal-50 p-3 text-center">
              <span className="text-sm font-medium text-teal-800">{t('sell.grandTotal')}</span>
              <div className="text-3xl font-extrabold text-teal-900 tabular-nums">
                {formatCurrency(bill.total, lang, settings.devanagariNumerals)}
              </div>
            </div>

            {!creditMode ? (
              <div className="space-y-3">
                <label className="flex min-h-[48px] cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-bold text-slate-800">
                  <input
                    type="checkbox"
                    checked={addCustomerDetails}
                    onChange={(e) => {
                      setAddCustomerDetails(e.target.checked);
                      setPaymentError('');
                    }}
                    className="h-5 w-5 rounded border-slate-300 text-teal-700 accent-teal-700"
                  />
                  <span>{t('sell.addCustomerDetails')}</span>
                </label>

                {addCustomerDetails && (
                  <div className="space-y-2 rounded-2xl border border-slate-200 bg-white p-3">
                    <input
                      type="text"
                      value={buyerName}
                      onChange={(e) => setBuyerName(e.target.value)}
                      placeholder={t('sell.customerNamePlaceholder')}
                      className="min-h-[46px] w-full rounded-xl border border-slate-300 px-3 text-sm"
                    />
                    <input
                      type="tel"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      maxLength={15}
                      value={buyerPhone}
                      onChange={(e) => setBuyerPhone(sanitizeDigits(e.target.value, 15))}
                      placeholder={t('sell.customerPhonePlaceholder')}
                      className="min-h-[46px] w-full rounded-xl border border-slate-300 px-3 text-sm"
                    />
                    <input
                      type="tel"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      maxLength={15}
                      value={buyerPan}
                      onChange={(e) => setBuyerPan(sanitizeDigits(e.target.value, 15))}
                      placeholder={t('sell.buyerPanPlaceholder')}
                      className="min-h-[46px] w-full rounded-xl border border-slate-300 px-3 text-sm"
                    />
                    {paymentError && (
                      <p className="text-xs font-semibold text-red-600">{paymentError}</p>
                    )}
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => void completeSale('cash')}
                  className="flex min-h-[60px] w-full items-center justify-center gap-3 rounded-2xl bg-emerald-600 text-lg font-extrabold text-white shadow active:bg-emerald-700"
                >
                  <Banknote className="h-6 w-6" />
                  <span>{t('sell.payCash')}</span>
                </button>

                <div>
                  <button
                    type="button"
                    onClick={() => {
                      if (addCustomerDetails) {
                        if (!isValidPhone(buyerPhone)) {
                          setPaymentError(t('setup.invalidPhone'));
                          return;
                        }
                        if (!isValidPan(buyerPan)) {
                          setPaymentError(t('setup.invalidPan'));
                          return;
                        }
                      }
                      if (settings.paymentQrDataUrl) {
                        setShowQrScreen(true);
                      } else {
                        void completeSale('qr');
                      }
                    }}
                    className="flex min-h-[60px] w-full items-center justify-center gap-3 rounded-2xl bg-blue-600 text-lg font-extrabold text-white shadow active:bg-blue-700"
                  >
                    <QrCode className="h-6 w-6" />
                    <span>{t('sell.payQR')}</span>
                  </button>
                  <p className="mt-1 text-center text-xs text-slate-500">{t('sell.payQRNote')}</p>
                </div>

                <button
                  type="button"
                  onClick={() => setCreditMode(true)}
                  className="flex min-h-[60px] w-full items-center justify-center gap-3 rounded-2xl bg-amber-500 text-lg font-extrabold text-slate-900 shadow active:bg-amber-600"
                >
                  <HandCoins className="h-6 w-6" />
                  <span>{t('sell.payCredit')}</span>
                </button>
              </div>
            ) : (
              <form onSubmit={handleCreditSubmit} className="space-y-3">
                {customers.length > 0 && (
                  <div>
                    <label className="mb-1 block text-sm font-bold text-slate-700">
                      {t('sell.selectCustomer')}
                    </label>
                    <select
                      value={selectedCustomerId}
                      onChange={(e) => {
                        setSelectedCustomerId(e.target.value);
                        if (e.target.value) setNewCustomerName('');
                      }}
                      className="min-h-[48px] w-full rounded-xl border border-slate-300 bg-white px-3 text-base"
                    >
                      <option value="">-- {t('sell.selectCustomer')} --</option>
                      {customers.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} {c.phone ? `(${c.phone})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <input
                  type="text"
                  value={newCustomerName}
                  onChange={(e) => {
                    setNewCustomerName(e.target.value);
                    if (e.target.value) setSelectedCustomerId('');
                  }}
                  placeholder={t('sell.newCustomerPlaceholder')}
                  className="min-h-[48px] w-full rounded-xl border border-slate-300 px-3.5 text-base"
                />

                {!selectedCustomerId && (
                  <input
                    type="tel"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    maxLength={15}
                    value={newCustomerPhone}
                    onChange={(e) => setNewCustomerPhone(sanitizeDigits(e.target.value, 15))}
                    placeholder={t('sell.customerPhonePlaceholder')}
                    className="min-h-[48px] w-full rounded-xl border border-slate-300 px-3.5 text-base"
                  />
                )}

                <input
                  type="text"
                  value={saleNote}
                  onChange={(e) => setSaleNote(e.target.value)}
                  placeholder={t('sell.notePlaceholder')}
                  className="min-h-[48px] w-full rounded-xl border border-slate-300 px-3.5 text-base"
                />

                {creditError && <p className="text-sm font-medium text-red-600">{creditError}</p>}

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setCreditMode(false)}
                    className="min-h-[52px] rounded-xl border border-slate-300 text-base font-bold text-slate-700"
                  >
                    {t('app.back')}
                  </button>
                  <button
                    type="submit"
                    className="min-h-[52px] rounded-xl bg-amber-500 text-base font-extrabold text-slate-900 active:bg-amber-600"
                  >
                    {t('sell.saveCreditSale')}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {showScanner && (
        <BarcodeScannerModal
          onScan={(code) => {
            setShowScanner(false);
            const match = products.find(
              (p) => p.barcode && p.barcode.trim().toLowerCase() === code.toLowerCase()
            );
            if (match) {
              addProductToCart(match);
            } else {
              setQuery(code);
              setToast(`${t('sell.barcodeNotFound')}: ${code}`);
            }
          }}
          onClose={() => setShowScanner(false)}
        />
      )}

      {/* Full-screen Shop Payment QR Modal */}
      {showQrScreen && settings.paymentQrDataUrl && (
        <div className="fixed inset-0 z-50 flex flex-col bg-white">
          <div className="flex items-center justify-between bg-blue-700 px-4 py-3 text-white">
            <span className="text-base font-extrabold">{t('sell.scanQrToPay')}</span>
            <button
              type="button"
              onClick={() => setShowQrScreen(false)}
              className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-800"
              aria-label={t('app.close')}
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          <div className="flex flex-1 flex-col items-center justify-center gap-4 p-5 text-center">
            <div className="text-lg font-extrabold text-slate-900">{settings.shopName}</div>
            <div className="rounded-2xl bg-blue-50 px-6 py-2">
              <div className="text-xs font-bold uppercase text-blue-700">{t('sell.grandTotal')}</div>
              <div className="text-3xl font-extrabold text-blue-900 tabular-nums">
                {formatCurrency(bill.total, lang, settings.devanagariNumerals)}
              </div>
            </div>
            <img
              src={settings.paymentQrDataUrl}
              alt={t('settings.paymentQrSection')}
              className="max-h-[55vh] w-full max-w-sm rounded-2xl border border-slate-200 bg-white object-contain p-2 shadow-lg"
            />
          </div>
          <div className="pb-safe grid grid-cols-2 gap-3 border-t border-slate-200 bg-white p-4">
            <button
              type="button"
              onClick={() => setShowQrScreen(false)}
              className="min-h-[56px] rounded-2xl border border-slate-300 text-base font-bold text-slate-700"
            >
              {t('app.back')}
            </button>
            <button
              type="button"
              onClick={() => {
                setShowQrScreen(false);
                void completeSale('qr');
              }}
              className="min-h-[56px] rounded-2xl bg-blue-600 text-base font-extrabold text-white shadow active:bg-blue-700"
            >
              {t('sell.qrNext')}
            </button>
          </div>
        </div>
      )}

      {/* Bill View Modal */}
      {savedSale && (
        <BillView
          sale={savedSale}
          settings={settings}
          onNewSale={() => setSavedSale(null)}
          onClose={() => setSavedSale(null)}
        />
      )}
    </div>
  );
}
