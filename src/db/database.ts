import Dexie, { type Table } from 'dexie';
import type {
  BillImage,
  CreditEntry,
  Customer,
  Product,
  Purchase,
  Sale,
  Settings
} from '../types';
import { applyStockDelta, getRemainingReturnableQty, isSaleCancelled } from '../lib/calc';
import { round2 } from '../lib/format';

export const DEFAULT_SETTINGS: Settings = {
  id: 'main',
  setupComplete: false,
  shopName: '',
  address: '',
  phone: '',
  panNumber: '',
  vatRegistered: false,
  vatNumber: '',
  language: 'ne',
  dateSystem: 'bs',
  devanagariNumerals: false,
  nextBillNumber: 1
};

export class DokanBillDB extends Dexie {
  products!: Table<Product, string>;
  customers!: Table<Customer, string>;
  sales!: Table<Sale, string>;
  purchases!: Table<Purchase, string>;
  creditEntries!: Table<CreditEntry, string>;
  billImages!: Table<BillImage, string>;
  settings!: Table<Settings, string>;

  constructor() {
    super('dokan-bill-db');
    this.version(1).stores({
      products: 'id, name, trackStock, stockQty, createdAt',
      customers: 'id, name, phone',
      sales: 'id, billNumber, date, paymentMethod, customerId',
      purchases: 'id, date, supplierName',
      creditEntries: 'id, customerId, date, type, saleId',
      billImages: 'id, purchaseId, createdAt',
      settings: 'id'
    });
  }
}

export const db = new DokanBillDB();

export function makeId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export async function getOrCreateSettings(): Promise<Settings> {
  const existing = await db.settings.get('main');
  if (existing) return existing;
  await db.settings.put(DEFAULT_SETTINGS);
  return DEFAULT_SETTINGS;
}

export async function saveSettings(patch: Partial<Omit<Settings, 'id'>>): Promise<Settings> {
  const current = await getOrCreateSettings();
  const updated: Settings = { ...current, ...patch, id: 'main' };
  await db.settings.put(updated);
  return updated;
}

/**
 * Save a sale atomically:
 * 1. Allocates sequential billNumber
 * 2. Inserts Sale record
 * 3. Decrements stockQty for each sold product (always, even into negative)
 * 4. Creates a CreditEntry if paymentMethod === 'credit'
 *
 * Extension point: Future online sync / e-IRD queue hook can be triggered here.
 */
export async function recordSale(
  saleData: Omit<Sale, 'id' | 'billNumber'>
): Promise<Sale> {
  return db.transaction(
    'rw',
    [db.settings, db.sales, db.products, db.creditEntries],
    async () => {
      const settings = await getOrCreateSettings();
      const billNumber = settings.nextBillNumber || 1;
      const sale: Sale = {
        ...saleData,
        id: makeId(),
        billNumber
      };

      await db.sales.add(sale);
      await db.settings.put({ ...settings, nextBillNumber: billNumber + 1 });

      for (const item of sale.items) {
        const product = await db.products.get(item.productId);
        if (product) {
          await db.products.update(product.id, {
            stockQty: applyStockDelta(product.stockQty, -item.qty),
            defaultPrice: item.price
          });
        }
      }

      if (sale.paymentMethod === 'credit' && sale.customerId) {
        const entry: CreditEntry = {
          id: makeId(),
          customerId: sale.customerId,
          date: sale.date,
          type: 'given',
          amount: sale.total,
          saleId: sale.id,
          note: sale.note || `#${billNumber}`
        };
        await db.creditEntries.add(entry);
      }

      return sale;
    }
  );
}

/**
 * Undo / delete a sale atomically: removes sale, restores stock (if not already cancelled),
 * and removes linked credit entry.
 */
export async function undoSale(saleId: string): Promise<void> {
  await db.transaction(
    'rw',
    [db.sales, db.products, db.creditEntries],
    async () => {
      const sale = await db.sales.get(saleId);
      if (!sale) return;

      if (!isSaleCancelled(sale)) {
        const stockSign = sale.isReturn ? -1 : 1;
        for (const item of sale.items) {
          const product = await db.products.get(item.productId);
          if (product) {
            await db.products.update(product.id, {
              stockQty: applyStockDelta(product.stockQty, stockSign * item.qty)
            });
          }
        }
      }

      await db.creditEntries.where('saleId').equals(saleId).delete();
      await db.sales.delete(saleId);
    }
  );
}

export const deleteSale = undoSale;

/**
 * Cancel a bill while keeping its bill number and record in the list marked cancelled.
 * Restores stock and removes linked credit entries.
 */
export async function cancelSale(saleId: string): Promise<Sale | null> {
  return db.transaction(
    'rw',
    [db.sales, db.products, db.creditEntries],
    async () => {
      const sale = await db.sales.get(saleId);
      if (!sale || isSaleCancelled(sale)) return sale ?? null;

      const stockSign = sale.isReturn ? -1 : 1;
      for (const item of sale.items) {
        const product = await db.products.get(item.productId);
        if (product) {
          await db.products.update(product.id, {
            stockQty: applyStockDelta(product.stockQty, stockSign * item.qty)
          });
        }
      }

      await db.creditEntries.where('saleId').equals(saleId).delete();

      const updated: Sale = {
        ...sale,
        status: 'cancelled',
        cancelledAt: new Date().toISOString()
      };
      await db.sales.put(updated);
      return updated;
    }
  );
}

export interface ReturnItemRequest {
  productId: string;
  name: string;
  qty: number;
}

/**
 * Return selected items from a bill by creating a credit note (return Sale).
 * Adds stock back and records either cash refund or reduces customer's udharo.
 */
export async function returnSaleItems(params: {
  originalSaleId: string;
  items: ReturnItemRequest[];
  refundMethod: 'cash' | 'credit';
  note?: string;
}): Promise<Sale> {
  return db.transaction(
    'rw',
    [db.settings, db.sales, db.products, db.creditEntries],
    async () => {
      const original = await db.sales.get(params.originalSaleId);
      if (!original) {
        throw new Error('Original bill not found');
      }
      if (isSaleCancelled(original) || original.isReturn) {
        throw new Error('Cannot return items from this bill');
      }

      const allSales = await db.sales.toArray();
      const returnItems: Sale['items'] = [];
      let subtotal = 0;
      let vatTotal = 0;

      for (const req of params.items) {
        if (!req.qty || req.qty <= 0) continue;
        const maxQty = getRemainingReturnableQty(original, allSales, req.productId, req.name);
        if (req.qty > maxQty) {
          throw new Error(`Return quantity exceeds remaining quantity for ${req.name}`);
        }
        const origItem = original.items.find(
          (i) => i.productId === req.productId && i.name === req.name
        );
        if (!origItem) continue;

        const unitVat = origItem.qty > 0 ? origItem.vatAmount / origItem.qty : 0;
        const lineSubtotal = round2(req.qty * origItem.price);
        const lineVat = round2(req.qty * unitVat);
        subtotal = round2(subtotal + lineSubtotal);
        vatTotal = round2(vatTotal + lineVat);

        returnItems.push({
          ...origItem,
          qty: round2(req.qty),
          vatAmount: lineVat
        });
      }

      if (returnItems.length === 0) {
        throw new Error('Select at least one item to return');
      }

      const settings = await getOrCreateSettings();
      const billNumber = settings.nextBillNumber || 1;
      const effectiveRefundMethod: 'cash' | 'credit' =
        params.refundMethod === 'credit' && original.customerId ? 'credit' : 'cash';

      const returnSale: Sale = {
        id: makeId(),
        billNumber,
        date: new Date().toISOString(),
        items: returnItems,
        subtotal,
        vatTotal,
        total: round2(subtotal + vatTotal),
        paymentMethod: effectiveRefundMethod === 'credit' ? 'credit' : 'cash',
        customerId: original.customerId,
        customerName: original.customerName,
        vatApplied: original.vatApplied,
        status: 'active',
        isReturn: true,
        returnOfSaleId: original.id,
        returnOfBillNumber: original.billNumber,
        refundMethod: effectiveRefundMethod,
        note: params.note?.trim() || undefined
      };

      await db.sales.add(returnSale);
      await db.settings.put({ ...settings, nextBillNumber: billNumber + 1 });

      for (const item of returnItems) {
        const product = await db.products.get(item.productId);
        if (product) {
          await db.products.update(product.id, {
            stockQty: applyStockDelta(product.stockQty, item.qty)
          });
        }
      }

      if (effectiveRefundMethod === 'credit' && original.customerId) {
        await db.creditEntries.add({
          id: makeId(),
          customerId: original.customerId,
          date: returnSale.date,
          type: 'paid',
          amount: returnSale.total,
          saleId: returnSale.id,
          note: `Return #${original.billNumber}`
        });
      }

      return returnSale;
    }
  );
}

/**
 * Save a purchase and its attached bill photos atomically.
 * Adds purchased quantities to stockQty and updates each product's costPrice.
 *
 * Extension point: Automatic bill OCR could run before calling this function
 * to pre-fill Purchase.items from attached BillImage blobs.
 */
export async function recordPurchase(
  purchaseData: Omit<Purchase, 'id' | 'billImageIds'>,
  imageBlobs: Blob[]
): Promise<Purchase> {
  return db.transaction(
    'rw',
    [db.purchases, db.billImages, db.products],
    async () => {
      const purchaseId = makeId();
      const billImageIds: string[] = [];

      for (const blob of imageBlobs) {
        const imgId = makeId();
        billImageIds.push(imgId);
        await db.billImages.add({
          id: imgId,
          blob,
          createdAt: new Date().toISOString(),
          purchaseId
        });
      }

      const purchase: Purchase = {
        ...purchaseData,
        id: purchaseId,
        billImageIds
      };
      await db.purchases.add(purchase);

      for (const item of purchase.items) {
        const product = await db.products.get(item.productId);
        if (product) {
          await db.products.update(product.id, {
            stockQty: applyStockDelta(product.stockQty, item.qty),
            costPrice: item.costPrice
          });
        }
      }

      return purchase;
    }
  );
}

/**
 * Delete a purchase and reverse its stock additions.
 */
export async function deletePurchase(purchaseId: string): Promise<void> {
  await db.transaction(
    'rw',
    [db.purchases, db.billImages, db.products],
    async () => {
      const purchase = await db.purchases.get(purchaseId);
      if (!purchase) return;

      for (const item of purchase.items) {
        const product = await db.products.get(item.productId);
        if (product) {
          await db.products.update(product.id, {
            stockQty: applyStockDelta(product.stockQty, -item.qty)
          });
        }
      }

      await db.billImages.where('purchaseId').equals(purchaseId).delete();
      await db.purchases.delete(purchaseId);
    }
  );
}

export async function clearAllData(): Promise<void> {
  await db.transaction(
    'rw',
    [db.products, db.customers, db.sales, db.purchases, db.creditEntries, db.billImages, db.settings],
    async () => {
      await Promise.all([
        db.products.clear(),
        db.customers.clear(),
        db.sales.clear(),
        db.purchases.clear(),
        db.creditEntries.clear(),
        db.billImages.clear(),
        db.settings.put(DEFAULT_SETTINGS)
      ]);
    }
  );
}
