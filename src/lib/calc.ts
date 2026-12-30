import type { CreditEntry, Sale, SaleItem } from '../types';
import { round2 } from './format';

export const VAT_RATE = 0.13;

export interface CartLineInput {
  productId: string;
  name: string;
  qty: number;
  price: number;
  vatApplicable: boolean;
  costPrice?: number;
}

export interface CalculatedBill {
  items: SaleItem[];
  subtotal: number;
  vatTotal: number;
  total: number;
}

/**
 * Calculate line items, subtotal, 13% VAT (only when shop is VAT-registered
 * and product is marked vatApplicable), and grand total.
 */
export function calculateBill(
  lines: CartLineInput[],
  vatRegistered: boolean
): CalculatedBill {
  let subtotal = 0;
  let vatTotal = 0;

  const items: SaleItem[] = lines
    .filter((line) => line.qty > 0)
    .map((line) => {
      const lineSubtotal = round2(line.qty * Math.max(0, line.price));
      const vatAmount = vatRegistered && line.vatApplicable ? round2(lineSubtotal * VAT_RATE) : 0;
      subtotal = round2(subtotal + lineSubtotal);
      vatTotal = round2(vatTotal + vatAmount);

      return {
        productId: line.productId,
        name: line.name,
        qty: line.qty,
        price: Math.max(0, line.price),
        vatApplicable: line.vatApplicable,
        vatAmount,
        costPrice: line.costPrice
      };
    });

  return {
    items,
    subtotal,
    vatTotal,
    total: round2(subtotal + vatTotal)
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
 * Skips cancelled sales and subtracts return/credit note sales.
 */
export function calculateEstimatedProfit(sales: Sale[]): number {
  let profit = 0;
  for (const sale of sales) {
    if (isSaleCancelled(sale)) continue;
    const sign = getSaleSign(sale);
    for (const item of sale.items) {
      if (typeof item.costPrice === 'number' && Number.isFinite(item.costPrice)) {
        profit = round2(profit + sign * (item.price - item.costPrice) * item.qty);
      }
    }
  }
  return profit;
}
