import { describe, expect, it } from 'vitest';
import { buildMonthlyAccountingData } from './monthlyAccounts';
import type { Settings } from '../types';

const settings: Settings = {
  id: 'main',
  setupComplete: true,
  shopName: 'Test Shop',
  address: 'Damak',
  phone: '9800000000',
  panNumber: '123456789',
  vatRegistered: true,
  vatNumber: '987654321',
  vatRate: 13,
  language: 'en',
  dateSystem: 'ad',
  devanagariNumerals: false,
  nextBillNumber: 5
};

describe('buildMonthlyAccountingData', () => {
  it('computes P&L, cash book, udharo opening/closing, and VAT for a month', () => {
    const data = buildMonthlyAccountingData('2026-12', {
      settings,
      customers: [{ id: 'c1', name: 'Ram' }],
      sales: [
        {
          id: 's1',
          billNumber: 1,
          date: '2026-12-05T10:00:00.000Z',
          items: [
            {
              productId: 'p1',
              name: 'Oil',
              qty: 2,
              price: 200,
              costPrice: 150,
              vatApplicable: true,
              vatAmount: 52
            }
          ],
          subtotal: 400,
          vatTotal: 52,
          total: 452,
          paymentMethod: 'cash',
          vatApplied: true
        },
        {
          id: 's2',
          billNumber: 2,
          date: '2026-12-10T10:00:00.000Z',
          items: [],
          subtotal: 500,
          vatTotal: 65,
          total: 565,
          paymentMethod: 'qr',
          vatApplied: true,
          status: 'cancelled'
        }
      ],
      purchases: [
        {
          id: 'pu1',
          date: '2026-12-02T10:00:00.000Z',
          supplierName: 'Wholesale',
          items: [{ productId: 'p1', name: 'Oil', qty: 5, costPrice: 150 }],
          total: 750,
          billImageIds: []
        }
      ],
      creditEntries: [
        {
          id: 'ce0',
          customerId: 'c1',
          date: '2026-11-20T10:00:00.000Z',
          type: 'given',
          amount: 1000
        },
        {
          id: 'ce1',
          customerId: 'c1',
          date: '2026-12-12T10:00:00.000Z',
          type: 'paid',
          amount: 400
        }
      ],
      expenses: [
        {
          id: 'e1',
          date: '2026-12-01T10:00:00.000Z',
          category: 'rent',
          amount: 50
        }
      ],
      losses: [
        {
          id: 'l1',
          date: '2026-12-03T10:00:00.000Z',
          productId: 'p1',
          productName: 'Oil',
          qty: 1,
          unitCost: 20,
          totalCost: 20
        }
      ]
    });

    expect(data.summary.billCount).toBe(1);
    expect(data.summary.netSales).toBe(452);
    expect(data.summary.vatTotal).toBe(52);
    expect(data.summary.estimatedProfit).toBe(100);
    expect(data.summary.totalExpenses).toBe(50);
    expect(data.summary.totalLosses).toBe(20);
    expect(data.summary.actualProfit).toBe(30);
    expect(data.udharo[0]).toEqual({
      customerName: 'Ram',
      openingPending: 1000,
      creditGiven: 0,
      creditReceived: 400,
      closingPending: 600
    });
    expect(data.cashBook[data.cashBook.length - 1].balance).toBe(802); // 452 + 400 - 50
  });
});
