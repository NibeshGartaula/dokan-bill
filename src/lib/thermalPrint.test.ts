import { describe, expect, it } from 'vitest';
import { buildThermalReceiptText } from './thermalPrint';
import type { Sale, Settings } from '../types';

const baseSettings: Settings = {
  id: 'main',
  setupComplete: true,
  shopName: 'Himalayan Kirana',
  address: 'Damak, Jhapa',
  phone: '9800000000',
  panNumber: '123456789',
  vatRegistered: true,
  vatNumber: '987654321',
  vatRate: 13,
  language: 'en',
  dateSystem: 'ad',
  devanagariNumerals: false,
  nextBillNumber: 2
};

const baseSale: Sale = {
  id: 's1',
  billNumber: 42,
  date: '2026-12-30T10:00:00.000Z',
  items: [
    {
      productId: 'p1',
      name: 'Rice 5kg',
      qty: 2,
      price: 500,
      vatApplicable: true,
      vatAmount: 117,
      discountAmount: 100
    }
  ],
  subtotal: 900,
  discountTotal: 100,
  vatTotal: 117,
  total: 1017,
  paymentMethod: 'cash',
  vatApplied: true,
  vatRate: 13
};

describe('buildThermalReceiptText', () => {
  it('formats 58mm receipt with 32-char separators', () => {
    const text = buildThermalReceiptText(baseSale, baseSettings, 58);
    expect(text).toContain('-'.repeat(32));
    expect(text).toContain('Himalayan Kirana');
    expect(text).toContain('Bill No: #42');
    expect(text).toContain('Discount');
    expect(text).toContain('VAT (13%)');
    expect(text).toContain('Rs 1017.00');
  });

  it('formats 80mm receipt with 48-char separators', () => {
    const text = buildThermalReceiptText(baseSale, baseSettings, 80);
    expect(text).toContain('-'.repeat(48));
    expect(text).toContain('TAX INVOICE');
  });

  it('includes India GST breakdown and buyer PAN without customer phone', () => {
    const gstSettings: Settings = {
      ...baseSettings,
      vatRegistered: false,
      gstRegistered: true,
      gstNumber: '27AABCU9603R1ZM',
      gstSupplyType: 'intra'
    };
    const gstSale: Sale = {
      ...baseSale,
      vatApplied: false,
      gstApplied: true,
      gstSupplyType: 'intra',
      cgstTotal: 81,
      sgstTotal: 81,
      vatTotal: 162,
      total: 1062,
      customerName: 'Sita',
      customerPhone: '9811111111',
      buyerPan: '555666777'
    };
    const text = buildThermalReceiptText(gstSale, gstSettings, 58);
    expect(text).toContain('GSTIN: 27AABCU9603R1ZM');
    expect(text).toContain('CGST');
    expect(text).toContain('SGST');
    expect(text).toContain('Buyer PAN: 555666777');
    expect(text).not.toContain('9811111111');
  });
});
