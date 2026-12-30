import { describe, expect, it } from 'vitest';
import {
  applyStockDelta,
  calculateAllCustomerBalances,
  calculateBill,
  calculateCustomerBalance,
  calculateEstimatedProfit,
  getRemainingReturnableQty
} from './calc';
import type { CreditEntry, Sale } from '../types';

describe('calculateBill & VAT rules', () => {
  it('never adds VAT when shop is not VAT-registered', () => {
    const result = calculateBill(
      [
        { productId: '1', name: 'Rice', qty: 2, price: 100, vatApplicable: true },
        { productId: '2', name: 'Salt', qty: 1, price: 30, vatApplicable: true }
      ],
      false
    );
    expect(result.subtotal).toBe(230);
    expect(result.vatTotal).toBe(0);
    expect(result.total).toBe(230);
    expect(result.items.every((i) => i.vatAmount === 0)).toBe(true);
  });

  it('adds 13% VAT only to vatApplicable items when shop is VAT-registered', () => {
    const result = calculateBill(
      [
        { productId: '1', name: 'Soap', qty: 2, price: 50, vatApplicable: true }, // 100 -> VAT 13
        { productId: '2', name: 'Fresh Veg', qty: 1, price: 100, vatApplicable: false } // 100 -> VAT 0
      ],
      true
    );
    expect(result.subtotal).toBe(200);
    expect(result.vatTotal).toBe(13);
    expect(result.total).toBe(213);
    expect(result.items[0].vatAmount).toBe(13);
    expect(result.items[1].vatAmount).toBe(0);
  });

  it('handles fractional prices and rounds to 2 decimal places', () => {
    const result = calculateBill(
      [{ productId: '1', name: 'Oil', qty: 3, price: 123.33, vatApplicable: true }],
      true
    );
    expect(result.subtotal).toBe(369.99);
    expect(result.vatTotal).toBe(48.1);
    expect(result.total).toBe(418.09);
  });
});

describe('applyStockDelta (negative stock rules)', () => {
  it('allows stock to go negative when sold with unknown opening stock', () => {
    expect(applyStockDelta(0, -2)).toBe(-2);
  });

  it('adds later purchases cleanly to negative stock (-2 + 100 = 98)', () => {
    expect(applyStockDelta(-2, 100)).toBe(98);
  });

  it('supports decimal quantities', () => {
    expect(applyStockDelta(1.5, -0.75)).toBe(0.75);
  });
});

describe('credit balance calculations', () => {
  const entries: CreditEntry[] = [
    { id: 'e1', customerId: 'c1', date: '2026-01-01T00:00:00.000Z', type: 'given', amount: 500 },
    { id: 'e2', customerId: 'c1', date: '2026-01-05T00:00:00.000Z', type: 'paid', amount: 200 },
    { id: 'e3', customerId: 'c1', date: '2026-01-10T00:00:00.000Z', type: 'given', amount: 150 },
    { id: 'e4', customerId: 'c2', date: '2026-01-03T00:00:00.000Z', type: 'given', amount: 1000 }
  ];

  it('calculates a single customer balance with partial payments', () => {
    expect(calculateCustomerBalance(entries.filter((e) => e.customerId === 'c1'))).toBe(450);
  });

  it('builds a summary map with latest dates', () => {
    const map = calculateAllCustomerBalances(entries);
    expect(map.get('c1')).toEqual({ balance: 450, lastDate: '2026-01-10T00:00:00.000Z' });
    expect(map.get('c2')).toEqual({ balance: 1000, lastDate: '2026-01-03T00:00:00.000Z' });
  });
});

describe('calculateEstimatedProfit', () => {
  it('only includes items with a defined costPrice', () => {
    const sales: Sale[] = [
      {
        id: 's1',
        billNumber: 1,
        date: '2026-01-01T00:00:00.000Z',
        items: [
          { productId: 'p1', name: 'Noodles', qty: 5, price: 25, vatApplicable: false, vatAmount: 0, costPrice: 20 },
          { productId: 'p2', name: 'Unknown Cost Item', qty: 3, price: 100, vatApplicable: false, vatAmount: 0 }
        ],
        subtotal: 425,
        vatTotal: 0,
        total: 425,
        paymentMethod: 'cash',
        vatApplied: false
      }
    ];
    expect(calculateEstimatedProfit(sales)).toBe(25);
  });

  it('skips cancelled sales and subtracts return/credit note sales', () => {
    const baseSale: Sale = {
      id: 's1',
      billNumber: 1,
      date: '2026-01-01T00:00:00.000Z',
      items: [
        { productId: 'p1', name: 'Noodles', qty: 4, price: 25, vatApplicable: false, vatAmount: 0, costPrice: 20 }
      ],
      subtotal: 100,
      vatTotal: 0,
      total: 100,
      paymentMethod: 'cash',
      vatApplied: false
    };
    const cancelledSale: Sale = {
      ...baseSale,
      id: 's2',
      billNumber: 2,
      status: 'cancelled'
    };
    const returnSale: Sale = {
      ...baseSale,
      id: 's3',
      billNumber: 3,
      isReturn: true,
      returnOfSaleId: 's1',
      returnOfBillNumber: 1,
      items: [
        { productId: 'p1', name: 'Noodles', qty: 1, price: 25, vatApplicable: false, vatAmount: 0, costPrice: 20 }
      ],
      subtotal: 25,
      total: 25
    };
    // baseSale profit = 4 * (25 - 20) = 20; cancelled = 0; return = -1 * (25 - 20) = -5
    expect(calculateEstimatedProfit([baseSale, cancelledSale, returnSale])).toBe(15);
    expect(getRemainingReturnableQty(baseSale, [baseSale, cancelledSale, returnSale], 'p1', 'Noodles')).toBe(3);
  });
});
