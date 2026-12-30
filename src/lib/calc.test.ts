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

  it('subtracts per-item and whole-bill discounts from estimated profit', () => {
    const bill = calculateBill(
      [
        {
          productId: 'p1',
          name: 'Jacket',
          qty: 1,
          price: 1000,
          costPrice: 700,
          vatApplicable: false,
          discountType: 'percent',
          discountValue: 10 // 100 off -> 900
        }
      ],
      false,
      { type: 'amount', value: 50 } // 50 off -> 850
    );
    expect(bill.grossSubtotal).toBe(1000);
    expect(bill.itemDiscountTotal).toBe(100);
    expect(bill.billDiscountAmount).toBe(50);
    expect(bill.discountTotal).toBe(150);
    expect(bill.subtotal).toBe(850);
    expect(bill.total).toBe(850);

    const sale: Sale = {
      id: 'd1',
      billNumber: 1,
      date: '2026-01-01T00:00:00.000Z',
      items: bill.items,
      grossSubtotal: bill.grossSubtotal,
      discountTotal: bill.discountTotal,
      billDiscountAmount: bill.billDiscountAmount,
      subtotal: bill.subtotal,
      vatTotal: bill.vatTotal,
      total: bill.total,
      paymentMethod: 'cash',
      vatApplied: false
    };
    // 850 revenue - 700 cost = 150 profit
    expect(calculateEstimatedProfit([sale])).toBe(150);
  });
});

describe('discount + VAT calculations', () => {
  it('applies VAT after per-item and proportional bill discounts', () => {
    const result = calculateBill(
      [
        { productId: '1', name: 'Taxable', qty: 1, price: 200, vatApplicable: true, discountType: 'amount', discountValue: 50 }, // net 150
        { productId: '2', name: 'Exempt', qty: 1, price: 150, vatApplicable: false } // net 150
      ],
      true,
      { type: 'percent', value: 10 } // 30 off total 300 -> 270; taxable share = 135; VAT = 135*0.13 = 17.55
    );
    expect(result.grossSubtotal).toBe(350);
    expect(result.discountTotal).toBe(80);
    expect(result.subtotal).toBe(270);
    expect(result.vatTotal).toBe(17.55);
    expect(result.total).toBe(287.55);
  });
});

describe('custom VAT rate and India GST calculations', () => {
  it('applies custom VAT rate (e.g. 5%) instead of fixed 13%', () => {
    const result = calculateBill(
      [{ productId: '1', name: 'Tea', qty: 2, price: 100, vatApplicable: true }],
      true,
      undefined,
      0.05
    );
    expect(result.subtotal).toBe(200);
    expect(result.vatTotal).toBe(10);
    expect(result.total).toBe(210);
  });

  it('splits India GST into CGST + SGST for intra-state supply', () => {
    const result = calculateBill(
      [{ productId: '1', name: 'Shirt', qty: 1, price: 1000, vatApplicable: false, gstRate: 12 }],
      false,
      undefined,
      0.13,
      { enabled: true, defaultRate: 18, supplyType: 'intra' }
    );
    expect(result.cgstTotal).toBe(60);
    expect(result.sgstTotal).toBe(60);
    expect(result.igstTotal).toBe(0);
    expect(result.vatTotal).toBe(120);
    expect(result.total).toBe(1120);
  });

  it('applies India GST as IGST for inter-state supply', () => {
    const result = calculateBill(
      [{ productId: '1', name: 'Device', qty: 1, price: 1000, vatApplicable: false }],
      false,
      undefined,
      0.13,
      { enabled: true, defaultRate: 18, supplyType: 'inter' }
    );
    expect(result.cgstTotal).toBe(0);
    expect(result.sgstTotal).toBe(0);
    expect(result.igstTotal).toBe(180);
    expect(result.vatTotal).toBe(180);
    expect(result.total).toBe(1180);
  });
});
