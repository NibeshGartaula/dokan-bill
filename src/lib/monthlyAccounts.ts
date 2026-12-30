import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import { calculateEstimatedProfit, getSaleSign, isSaleCancelled } from './calc';
import { formatDisplayDate, round2, toLocalDateInputValue } from './format';
import type { CreditEntry, Customer, Expense, Loss, Purchase, Sale, Settings } from '../types';

export interface MonthlyAccountsInput {
  sales: Sale[];
  purchases: Purchase[];
  creditEntries: CreditEntry[];
  customers: Customer[];
  expenses: Expense[];
  losses: Loss[];
  settings: Settings;
}

export interface DaybookRow {
  date: string;
  type: 'sale' | 'return' | 'purchase' | 'credit_received' | 'expense' | 'loss';
  ref: string;
  party: string;
  inAmount: number;
  outAmount: number;
  note: string;
}

export interface CashBookRow {
  date: string;
  description: string;
  cashIn: number;
  cashOut: number;
  balance: number;
}

export interface UdharoRow {
  customerName: string;
  openingPending: number;
  creditGiven: number;
  creditReceived: number;
  closingPending: number;
}

export interface MonthlyAccountsData {
  monthKey: string;
  sales: Sale[];
  purchases: Purchase[];
  expenses: Expense[];
  losses: Loss[];
  daybook: DaybookRow[];
  cashBook: CashBookRow[];
  udharo: UdharoRow[];
  summary: {
    billCount: number;
    grossSales: number;
    discounts: number;
    netSales: number;
    cashSales: number;
    qrSales: number;
    creditGiven: number;
    creditReceived: number;
    totalPurchases: number;
    estimatedProfit: number;
    totalExpenses: number;
    totalLosses: number;
    actualProfit: number;
    vatTotal: number;
    cgstTotal: number;
    sgstTotal: number;
    igstTotal: number;
  };
}

function getMonthKey(iso: string): string {
  return toLocalDateInputValue(iso).slice(0, 7);
}

export function buildMonthlyAccountingData(
  monthKey: string,
  input: MonthlyAccountsInput
): MonthlyAccountsData {
  const { sales, purchases, creditEntries, customers, expenses, losses } = input;
  const customerMap = new Map<string, Customer>();
  for (const c of customers) customerMap.set(c.id, c);

  const monthSales = sales
    .filter((s) => getMonthKey(s.date) === monthKey)
    .sort((a, b) => a.date.localeCompare(b.date));
  const activeSales = monthSales.filter((s) => !isSaleCancelled(s));
  const monthPurchases = purchases
    .filter((p) => getMonthKey(p.date) === monthKey)
    .sort((a, b) => a.date.localeCompare(b.date));
  const monthExpenses = expenses
    .filter((e) => !e.recurringDay && getMonthKey(e.date) === monthKey)
    .sort((a, b) => a.date.localeCompare(b.date));
  const monthLosses = losses
    .filter((l) => getMonthKey(l.date) === monthKey)
    .sort((a, b) => a.date.localeCompare(b.date));
  const monthCreditEntries = creditEntries
    .filter((c) => getMonthKey(c.date) === monthKey)
    .sort((a, b) => a.date.localeCompare(b.date));

  let netSales = 0;
  let discounts = 0;
  let cashSales = 0;
  let qrSales = 0;
  let vatTotal = 0;
  let cgstTotal = 0;
  let sgstTotal = 0;
  let igstTotal = 0;

  for (const s of activeSales) {
    const sign = getSaleSign(s);
    netSales += sign * s.total;
    discounts += sign * (s.discountTotal ?? 0);
    if (s.paymentMethod === 'cash') cashSales += sign * s.total;
    if (s.paymentMethod === 'qr') qrSales += sign * s.total;
    if (s.vatApplied) {
      vatTotal += sign * s.vatTotal;
    } else if (s.gstApplied) {
      cgstTotal += sign * (s.cgstTotal ?? 0);
      sgstTotal += sign * (s.sgstTotal ?? 0);
      igstTotal += sign * (s.igstTotal ?? 0);
    }
  }

  const billCount = activeSales.filter((s) => !s.isReturn).length;
  const creditGiven = round2(
    monthCreditEntries.filter((c) => c.type === 'given').reduce((acc, c) => acc + c.amount, 0)
  );
  const creditReceived = round2(
    monthCreditEntries.filter((c) => c.type === 'paid').reduce((acc, c) => acc + c.amount, 0)
  );
  const totalPurchases = round2(monthPurchases.reduce((acc, p) => acc + p.total, 0));
  const estimatedProfit = calculateEstimatedProfit(activeSales);
  const totalExpenses = round2(monthExpenses.reduce((acc, e) => acc + e.amount, 0));
  const totalLosses = round2(monthLosses.reduce((acc, l) => acc + l.totalCost, 0));
  const actualProfit = round2(estimatedProfit - totalExpenses - totalLosses);
  const grossSales = round2(netSales + discounts);

  // Daybook
  const daybook: DaybookRow[] = [];
  for (const s of activeSales) {
    daybook.push({
      date: s.date,
      type: s.isReturn ? 'return' : 'sale',
      ref: `#${s.billNumber}`,
      party: s.customerName || 'Walk-in',
      inAmount: s.isReturn ? 0 : round2(s.total),
      outAmount: s.isReturn ? round2(s.total) : 0,
      note: s.note || s.paymentMethod.toUpperCase()
    });
  }
  for (const p of monthPurchases) {
    daybook.push({
      date: p.date,
      type: 'purchase',
      ref: 'PUR',
      party: p.supplierName || '-',
      inAmount: 0,
      outAmount: round2(p.total),
      note: `${p.items.length} items`
    });
  }
  for (const c of monthCreditEntries) {
    if (c.type === 'paid') {
      daybook.push({
        date: c.date,
        type: 'credit_received',
        ref: 'RCV',
        party: customerMap.get(c.customerId)?.name || '-',
        inAmount: round2(c.amount),
        outAmount: 0,
        note: c.note || ''
      });
    }
  }
  for (const e of monthExpenses) {
    daybook.push({
      date: e.date,
      type: 'expense',
      ref: e.customCategory || e.category,
      party: '-',
      inAmount: 0,
      outAmount: round2(e.amount),
      note: e.note || ''
    });
  }
  for (const l of monthLosses) {
    daybook.push({
      date: l.date,
      type: 'loss',
      ref: 'LOSS',
      party: l.productName,
      inAmount: 0,
      outAmount: round2(l.totalCost),
      note: l.reason || ''
    });
  }
  daybook.sort((a, b) => a.date.localeCompare(b.date));

  // Cash book
  const cashEvents: Array<{ date: string; description: string; cashIn: number; cashOut: number }> =
    [];
  for (const s of activeSales) {
    if (s.paymentMethod === 'cash' && !s.isReturn) {
      cashEvents.push({
        date: s.date,
        description: `Cash Sale #${s.billNumber}`,
        cashIn: round2(s.total),
        cashOut: 0
      });
    } else if (s.isReturn && s.refundMethod === 'cash') {
      cashEvents.push({
        date: s.date,
        description: `Cash Return #${s.billNumber}`,
        cashIn: 0,
        cashOut: round2(s.total)
      });
    }
  }
  for (const c of monthCreditEntries) {
    if (c.type === 'paid') {
      cashEvents.push({
        date: c.date,
        description: `Udharo Received (${customerMap.get(c.customerId)?.name || '-'})`,
        cashIn: round2(c.amount),
        cashOut: 0
      });
    }
  }
  for (const e of monthExpenses) {
    cashEvents.push({
      date: e.date,
      description: `Expense: ${e.customCategory || e.category}`,
      cashIn: 0,
      cashOut: round2(e.amount)
    });
  }
  cashEvents.sort((a, b) => a.date.localeCompare(b.date));

  let runningBalance = 0;
  const cashBook: CashBookRow[] = cashEvents.map((ev) => {
    runningBalance = round2(runningBalance + ev.cashIn - ev.cashOut);
    return { ...ev, balance: runningBalance };
  });

  // Customer Udharo statement
  const udharoMap = new Map<string, UdharoRow>();
  for (const entry of creditEntries) {
    const entryMonth = getMonthKey(entry.date);
    if (entryMonth > monthKey) continue;
    const customerName = customerMap.get(entry.customerId)?.name || 'Customer';
    const row = udharoMap.get(entry.customerId) ?? {
      customerName,
      openingPending: 0,
      creditGiven: 0,
      creditReceived: 0,
      closingPending: 0
    };
    const delta = entry.type === 'given' ? entry.amount : -entry.amount;
    if (entryMonth < monthKey) {
      row.openingPending = round2(row.openingPending + delta);
    } else {
      if (entry.type === 'given') row.creditGiven = round2(row.creditGiven + entry.amount);
      else row.creditReceived = round2(row.creditReceived + entry.amount);
    }
    row.closingPending = round2(row.openingPending + row.creditGiven - row.creditReceived);
    udharoMap.set(entry.customerId, row);
  }
  const udharo = Array.from(udharoMap.values())
    .filter((r) => r.openingPending !== 0 || r.creditGiven !== 0 || r.creditReceived !== 0)
    .sort((a, b) => b.closingPending - a.closingPending);

  return {
    monthKey,
    sales: monthSales,
    purchases: monthPurchases,
    expenses: monthExpenses,
    losses: monthLosses,
    daybook,
    cashBook,
    udharo,
    summary: {
      billCount,
      grossSales,
      discounts: round2(discounts),
      netSales: round2(netSales),
      cashSales: round2(cashSales),
      qrSales: round2(qrSales),
      creditGiven,
      creditReceived,
      totalPurchases,
      estimatedProfit,
      totalExpenses,
      totalLosses,
      actualProfit,
      vatTotal: round2(vatTotal),
      cgstTotal: round2(cgstTotal),
      sgstTotal: round2(sgstTotal),
      igstTotal: round2(igstTotal)
    }
  };
}

export function exportMonthlyAccountsExcel(data: MonthlyAccountsData, settings: Settings): void {
  const wb = XLSX.utils.book_new();
  const s = data.summary;

  const summaryRows = [
    ['Shop', settings.shopName],
    ['Month', data.monthKey],
    ['PAN', settings.panNumber || ''],
    ['VAT Number', settings.vatRegistered ? settings.vatNumber || '' : ''],
    ['GSTIN', settings.gstRegistered ? settings.gstNumber || '' : ''],
    [],
    ['Metric', 'Amount (Rs)'],
    ['Bills', s.billCount],
    ['Gross Sales', s.grossSales],
    ['Discounts', s.discounts],
    ['Net Sales', s.netSales],
    ['Cash Sales', s.cashSales],
    ['QR Sales', s.qrSales],
    ['Credit Given', s.creditGiven],
    ['Credit Received', s.creditReceived],
    ['Total Purchases', s.totalPurchases],
    ['Estimated Profit', s.estimatedProfit],
    ['Total Expenses', s.totalExpenses],
    ['Total Losses', s.totalLosses],
    ['Actual Profit', s.actualProfit]
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(summaryRows), 'Summary P&L');

  const salesRows = data.sales.map((sale) => ({
    BillNo: sale.billNumber,
    Date: formatDisplayDate(sale.date, settings.dateSystem, 'en', false),
    Status: isSaleCancelled(sale) ? 'Cancelled' : sale.isReturn ? 'Return' : 'Active',
    Customer: sale.customerName || '',
    BuyerPAN: sale.buyerPan || '',
    Payment: sale.paymentMethod,
    Subtotal: sale.subtotal,
    Discount: sale.discountTotal ?? 0,
    VAT: sale.vatApplied ? sale.vatTotal : 0,
    CGST: sale.gstApplied ? (sale.cgstTotal ?? 0) : 0,
    SGST: sale.gstApplied ? (sale.sgstTotal ?? 0) : 0,
    IGST: sale.gstApplied ? (sale.igstTotal ?? 0) : 0,
    Total: sale.total
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(salesRows), 'Sales');

  const purchaseRows = data.purchases.map((p) => ({
    Date: formatDisplayDate(p.date, settings.dateSystem, 'en', false),
    Supplier: p.supplierName || '',
    Items: p.items.map((i) => `${i.name} x${i.qty}`).join(', '),
    Total: p.total,
    Note: p.note || ''
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(purchaseRows), 'Purchases');

  const daybookRows = data.daybook.map((r) => ({
    Date: formatDisplayDate(r.date, settings.dateSystem, 'en', false),
    Type: r.type,
    Ref: r.ref,
    Party: r.party,
    In: r.inAmount,
    Out: r.outAmount,
    Note: r.note
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(daybookRows), 'Daybook');

  const cashBookRows = data.cashBook.map((r) => ({
    Date: formatDisplayDate(r.date, settings.dateSystem, 'en', false),
    Description: r.description,
    CashIn: r.cashIn,
    CashOut: r.cashOut,
    Balance: r.balance
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(cashBookRows), 'Cash Book');

  const udharoRows = data.udharo.map((r) => ({
    Customer: r.customerName,
    OpeningPending: r.openingPending,
    CreditGiven: r.creditGiven,
    CreditReceived: r.creditReceived,
    ClosingPending: r.closingPending
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(udharoRows), 'Udharo');

  const taxRows = settings.vatRegistered
    ? [
        ['Tax System', 'Nepal VAT'],
        ['VAT Number', settings.vatNumber || ''],
        ['Total VAT Collected (Net of Returns)', s.vatTotal]
      ]
    : settings.gstRegistered
      ? [
          ['Tax System', 'India GST'],
          ['GSTIN', settings.gstNumber || ''],
          ['CGST Total', s.cgstTotal],
          ['SGST Total', s.sgstTotal],
          ['IGST Total', s.igstTotal],
          ['Total GST', round2(s.cgstTotal + s.sgstTotal + s.igstTotal)]
        ]
      : [
          ['Tax System', 'PAN only (no VAT/GST)'],
          ['PAN', settings.panNumber || '']
        ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(taxRows), 'Tax Summary');

  XLSX.writeFile(wb, `dokan-bill-accounts-${data.monthKey}.xlsx`);
}

export function exportMonthlyAccountsPdf(data: MonthlyAccountsData, settings: Settings): void {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const pageHeight = doc.internal.pageSize.getHeight();
  let y = 14;

  const ensureSpace = (needed = 8) => {
    if (y + needed > pageHeight - 12) {
      doc.addPage();
      y = 14;
    }
  };

  const heading = (title: string) => {
    ensureSpace(12);
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.text(title, 12, y);
    y += 5;
    doc.setDrawColor(200, 200, 200);
    doc.line(12, y, 198, y);
    y += 4;
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
  };

  const kvLine = (k: string, v: string) => {
    ensureSpace(6);
    doc.text(k, 14, y);
    doc.text(v, 195, y, { align: 'right' });
    y += 5;
  };

  doc.setFontSize(16);
  doc.setFont('helvetica', 'bold');
  doc.text(settings.shopName || 'dokan-bill', 12, y);
  y += 6;
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text(`Monthly Accounting Package - ${data.monthKey}`, 12, y);
  y += 8;

  const s = data.summary;
  heading('Profit & Loss Summary');
  kvLine('Bills (active)', String(s.billCount));
  kvLine('Gross Sales', `Rs ${s.grossSales.toFixed(2)}`);
  kvLine('Discounts', `Rs ${s.discounts.toFixed(2)}`);
  kvLine('Net Sales', `Rs ${s.netSales.toFixed(2)}`);
  kvLine('Cash Sales', `Rs ${s.cashSales.toFixed(2)}`);
  kvLine('QR Sales', `Rs ${s.qrSales.toFixed(2)}`);
  kvLine('Credit Given', `Rs ${s.creditGiven.toFixed(2)}`);
  kvLine('Credit Received', `Rs ${s.creditReceived.toFixed(2)}`);
  kvLine('Purchases', `Rs ${s.totalPurchases.toFixed(2)}`);
  kvLine('Estimated Profit', `Rs ${s.estimatedProfit.toFixed(2)}`);
  kvLine('Expenses', `Rs ${s.totalExpenses.toFixed(2)}`);
  kvLine('Losses', `Rs ${s.totalLosses.toFixed(2)}`);
  doc.setFont('helvetica', 'bold');
  kvLine('Actual Profit', `Rs ${s.actualProfit.toFixed(2)}`);
  doc.setFont('helvetica', 'normal');
  y += 3;

  heading('Tax Summary');
  if (settings.vatRegistered) {
    kvLine(`VAT Collected (${settings.vatNumber || 'VAT'})`, `Rs ${s.vatTotal.toFixed(2)}`);
  } else if (settings.gstRegistered) {
    kvLine(`CGST (${settings.gstNumber || 'GSTIN'})`, `Rs ${s.cgstTotal.toFixed(2)}`);
    kvLine('SGST', `Rs ${s.sgstTotal.toFixed(2)}`);
    kvLine('IGST', `Rs ${s.igstTotal.toFixed(2)}`);
    kvLine('Total GST', `Rs ${round2(s.cgstTotal + s.sgstTotal + s.igstTotal).toFixed(2)}`);
  } else {
    kvLine(`PAN Only (${settings.panNumber || '-'})`, 'No VAT/GST charged');
  }
  y += 3;

  heading('Customer Udharo Statement');
  if (data.udharo.length === 0) {
    kvLine('No credit activity', '');
  } else {
    for (const row of data.udharo) {
      kvLine(
        `${row.customerName} (Open: ${row.openingPending} | +${row.creditGiven} | -${row.creditReceived})`,
        `Close: Rs ${row.closingPending.toFixed(2)}`
      );
    }
  }
  y += 3;

  heading(`Sales Report (${data.sales.length})`);
  for (const sale of data.sales.slice(0, 200)) {
    const label = `#${sale.billNumber} ${formatDisplayDate(sale.date, settings.dateSystem, 'en', false)} ${sale.customerName || 'Walk-in'}${isSaleCancelled(sale) ? ' [CANCELLED]' : sale.isReturn ? ' [RETURN]' : ''}`;
    kvLine(label.slice(0, 72), `Rs ${sale.total.toFixed(2)}`);
  }
  y += 3;

  heading(`Purchases (${data.purchases.length})`);
  for (const p of data.purchases.slice(0, 200)) {
    const label = `${formatDisplayDate(p.date, settings.dateSystem, 'en', false)} ${p.supplierName || '-'}`;
    kvLine(label.slice(0, 72), `Rs ${p.total.toFixed(2)}`);
  }
  y += 3;

  heading(`Cash Book (${data.cashBook.length})`);
  for (const r of data.cashBook.slice(0, 200)) {
    const label = `${formatDisplayDate(r.date, settings.dateSystem, 'en', false)} ${r.description} (+${r.cashIn}/-${r.cashOut})`;
    kvLine(label.slice(0, 72), `Bal: Rs ${r.balance.toFixed(2)}`);
  }

  doc.save(`dokan-bill-accounts-${data.monthKey}.pdf`);
}
