import type { CreditEntry, DiscountType, Sale, SaleItem } from '../types';
import { round2 } from './format';

export const VAT_RATE = 0.13;

export interface CartLineInput {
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

export interface BillDiscountInput {
  type: DiscountType;
  value: number;
}

export interface GstOptions {
  enabled: boolean;
  defaultRate: number; // e.g., 5, 12, 18, 28
  supplyType: 'intra' | 'inter';
}

export interface CalculatedBill {
  items: SaleItem[];
  grossSubtotal: number;
  itemDiscountTotal: number;
  billDiscountAmount: number;
  discountTotal: number;
  subtotal: number; // Net subtotal after all discounts (before tax)
  vatTotal: number; // Holds VAT total OR total GST when GST mode is active
  cgstTotal: number;
  sgstTotal: number;
  igstTotal: number;
  total: number;
}

function resolveDiscount(baseAmount: number, type?: DiscountType, value?: number): number {
  if (!type || !value || !Number.isFinite(value) || value <= 0 || baseAmount <= 0) {
    return 0;
  }
  if (type === 'percent') {
    const pct = Math.min(100, Math.max(0, value));
    return round2((baseAmount * pct) / 100);
  }
  return round2(Math.min(baseAmount, Math.max(0, value)));
}

/**
 * Calculate line items, per-item & whole-bill discounts, subtotal,
 * VAT (when vatRegistered) OR India GST (when gstOptions.enabled and !vatRegistered),
 * and grand total.
 */
export function calculateBill(
  lines: CartLineInput[],
  vatRegistered: boolean,
  billDiscount?: BillDiscountInput,
  vatRate: number = VAT_RATE,
  gstOptions?: GstOptions
): CalculatedBill {
  const validLines = lines.filter((line) => line.qty > 0);
  let grossSubtotal = 0;
  let itemDiscountTotal = 0;
  let afterItemDiscountTotal = 0;

  const prepared = validLines.map((line) => {
    const price = Math.max(0, line.price);
    const lineGross = round2(line.qty * price);
    const discountAmount = resolveDiscount(lineGross, line.discountType, line.discountValue);
    const lineNet = round2(Math.max(0, lineGross - discountAmount));

    grossSubtotal = round2(grossSubtotal + lineGross);
    itemDiscountTotal = round2(itemDiscountTotal + discountAmount);
    afterItemDiscountTotal = round2(afterItemDiscountTotal + lineNet);

    return { line, price, discountAmount, lineNet };
  });

  const billDiscountAmount = resolveDiscount(
    afterItemDiscountTotal,
    billDiscount?.type,
    billDiscount?.value
  );
  const netSubtotal = round2(Math.max(0, afterItemDiscountTotal - billDiscountAmount));
  const discountFactor =
    afterItemDiscountTotal > 0 ? netSubtotal / afterItemDiscountTotal : 1;

  const useGst = !vatRegistered && Boolean(gstOptions?.enabled);
  const safeVatRate = Number.isFinite(vatRate) && vatRate >= 0 ? vatRate : VAT_RATE;

  let vatTotal = 0;
  let cgstTotal = 0;
  let sgstTotal = 0;
  let igstTotal = 0;

  const items: SaleItem[] = prepared.map(({ line, price, discountAmount, lineNet }) => {
    const taxableBase = round2(lineNet * discountFactor);
    let vatAmount = 0;
    let cgstAmount = 0;
    let sgstAmount = 0;
    let igstAmount = 0;
    let effectiveGstRate: number | undefined;

    if (vatRegistered && line.vatApplicable) {
      vatAmount = round2(taxableBase * safeVatRate);
      vatTotal = round2(vatTotal + vatAmount);
    } else if (useGst && gstOptions) {
      const rate =
        typeof line.gstRate === 'number' && Number.isFinite(line.gstRate) && line.gstRate >= 0
          ? line.gstRate
          : Math.max(0, gstOptions.defaultRate);
      effectiveGstRate = rate;
      const lineTax = round2((taxableBase * rate) / 100);
      if (gstOptions.supplyType === 'inter') {
        igstAmount = lineTax;
        igstTotal = round2(igstTotal + igstAmount);
      } else {
        cgstAmount = round2(lineTax / 2);
        sgstAmount = round2(lineTax - cgstAmount);
        cgstTotal = round2(cgstTotal + cgstAmount);
        sgstTotal = round2(sgstTotal + sgstAmount);
      }
      vatAmount = lineTax;
      vatTotal = round2(vatTotal + lineTax);
    }

    return {
      productId: line.productId,
      name: line.name,
      qty: line.qty,
      price,
      vatApplicable: line.vatApplicable,
      vatAmount,
      costPrice: line.costPrice,
      ...(discountAmount > 0
        ? {
            discountType: line.discountType,
            discountValue: line.discountValue,
            discountAmount
          }
        : {}),
      ...(useGst
        ? {
            gstRate: effectiveGstRate,
            hsnCode: line.hsnCode,
            cgstAmount,
            sgstAmount,
            igstAmount
          }
        : {})
    };
  });

  return {
    items,
    grossSubtotal,
    itemDiscountTotal,
    billDiscountAmount,
    discountTotal: round2(itemDiscountTotal + billDiscountAmount),
    subtotal: netSubtotal,
    vatTotal,
    cgstTotal,
    sgstTotal,
    igstTotal,
    total: round2(netSubtotal + vatTotal)
  };
}

/**
 * Stock adjustments always allow going negative when opening stock is unknown.
 * Selling subtracts qty; purchasing or entering stock adds qty.
 */
export function applyStockDelta(currentStockQty: number, delta: number): number {
  return round2(currentStockQty + delta);
}

/**
 * Calculate pending balance for a single customer from credit entries.
 * Given adds to balance, paid subtracts from balance.
 */
export function calculateCustomerBalance(entries: CreditEntry[]): number {
  let balance = 0;
  for (const entry of entries) {
    if (entry.type === 'given') {
      balance = round2(balance + entry.amount);
    } else if (entry.type === 'paid') {
      balance = round2(balance - entry.amount);
    }
  }
  return balance;
}

/**
 * Build balance summary map across all customers.
 */
export function calculateAllCustomerBalances(
  entries: CreditEntry[]
): Map<string, { balance: number; lastDate: string }> {
  const map = new Map<string, { balance: number; lastDate: string }>();
  for (const entry of entries) {
    const prev = map.get(entry.customerId) ?? { balance: 0, lastDate: '' };
    const delta = entry.type === 'given' ? entry.amount : -entry.amount;
    const lastDate = !prev.lastDate || entry.date > prev.lastDate ? entry.date : prev.lastDate;
    map.set(entry.customerId, {
      balance: round2(prev.balance + delta),
      lastDate
    });
  }
  return map;
}

export function isSaleCancelled(sale: Sale): boolean {
  return sale.status === 'cancelled';
}

export function getSaleSign(sale: Sale): 1 | -1 {
  return sale.isReturn ? -1 : 1;
}

/**
 * Calculate how many units of a given item from an original sale can still be returned.
 */
export function getRemainingReturnableQty(
  originalSale: Sale,
  allSales: Sale[],
  productId: string,
  itemName: string
): number {
  const originalQty = originalSale.items
    .filter((i) => i.productId === productId && i.name === itemName)
    .reduce((sum, i) => sum + i.qty, 0);

  const alreadyReturnedQty = allSales
    .filter(
      (s) =>
        s.isReturn &&
        !isSaleCancelled(s) &&
        s.returnOfSaleId === originalSale.id
    )
    .reduce(
      (sum, s) =>
        sum +
        s.items
          .filter((i) => i.productId === productId && i.name === itemName)
          .reduce((iSum, i) => iSum + i.qty, 0),
      0
    );

  return Math.max(0, round2(originalQty - alreadyReturnedQty));
}

/**
 * Estimated profit for a list of sales.
 * Strictly counts only items that have a defined costPrice (including 0).
 * Subtracts per-item and proportional whole-bill discounts.
 * Skips cancelled sales and subtracts return/credit note sales.
 */
export function calculateEstimatedProfit(sales: Sale[]): number {
  let profit = 0;
  for (const sale of sales) {
    if (isSaleCancelled(sale)) continue;
    const sign = getSaleSign(sale);
    const totalLineNet = sale.items.reduce(
      (sum, item) => sum + Math.max(0, item.qty * item.price - (item.discountAmount ?? 0)),
      0
    );
    const billDisc = sale.billDiscountAmount ?? 0;

    for (const item of sale.items) {
      if (typeof item.costPrice === 'number' && Number.isFinite(item.costPrice)) {
        const lineNet = Math.max(0, item.qty * item.price - (item.discountAmount ?? 0));
        const billDiscShare =
          totalLineNet > 0 && billDisc > 0 ? (lineNet / totalLineNet) * billDisc : 0;
        const effectiveRevenue = lineNet - billDiscShare;
        const lineCost = item.costPrice * item.qty;
        profit = round2(profit + sign * (effectiveRevenue - lineCost));
      }
    }
  }
  return profit;
}
