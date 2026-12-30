export type Language = 'ne' | 'en' | 'hi';
export type DateSystem = 'bs' | 'ad';
export type PaymentMethod = 'cash' | 'qr' | 'credit';
export type CreditEntryType = 'given' | 'paid';

export interface Product {
  id: string;
  name: string;
  defaultPrice: number;
  costPrice?: number;
  vatApplicable: boolean;
  trackStock: boolean;
  stockQty: number; // May be negative when sold before opening stock is entered
  lowStockThreshold?: number;
  createdAt: string; // AD ISO string
  gstRate?: number;
  hsnCode?: string;
  barcode?: string;
}

export interface Customer {
  id: string;
  name: string;
  phone?: string;
}

export type DiscountType = 'amount' | 'percent';

export interface SaleItem {
  productId: string;
  name: string;
  qty: number;
  price: number;
  vatApplicable: boolean;
  vatAmount: number;
  costPrice?: number; // Snapshot for profit reporting
  discountType?: DiscountType;
  discountValue?: number;
  discountAmount?: number; // Resolved currency discount on this line
  gstRate?: number;
  hsnCode?: string;
  cgstAmount?: number;
  sgstAmount?: number;
  igstAmount?: number;
}

export type SaleStatus = 'active' | 'cancelled';

export interface Sale {
  id: string;
  billNumber: number;
  date: string; // AD ISO string
  items: SaleItem[];
  subtotal: number;
  vatTotal: number;
  total: number;
  paymentMethod: PaymentMethod;
  customerId?: string;
  customerName?: string;
  customerPhone?: string;
  buyerPan?: string;
  note?: string;
  vatApplied: boolean; // Snapshot of whether shop was VAT-registered at sale time
  status?: SaleStatus; // undefined treated as 'active' for v1 compatibility
  cancelledAt?: string;
  isReturn?: boolean; // true for credit note / return bills
  returnOfSaleId?: string;
  returnOfBillNumber?: number;
  refundMethod?: 'cash' | 'credit';
  grossSubtotal?: number; // Before item & bill discounts
  discountTotal?: number; // Sum of item discounts + bill discount
  billDiscountType?: DiscountType;
  billDiscountValue?: number;
  billDiscountAmount?: number;
  vatRate?: number; // Snapshot of VAT % (e.g., 13, 10, 5, 0)
  gstApplied?: boolean;
  gstSupplyType?: 'intra' | 'inter';
  cgstTotal?: number;
  sgstTotal?: number;
  igstTotal?: number;
}

export interface PurchaseItem {
  productId: string;
  name: string;
  qty: number;
  costPrice: number;
}

export interface Purchase {
  id: string;
  date: string; // AD ISO string
  supplierName?: string;
  items: PurchaseItem[];
  total: number;
  billImageIds: string[];
  note?: string;
}

export interface CreditEntry {
  id: string;
  customerId: string;
  date: string; // AD ISO string
  type: CreditEntryType;
  amount: number;
  saleId?: string;
  note?: string;
}

export interface BillImage {
  id: string;
  blob: Blob;
  createdAt: string; // AD ISO string
  purchaseId: string;
}

export interface Settings {
  id: 'main';
  setupComplete: boolean;
  shopName: string;
  address: string;
  phone: string;
  panNumber: string;
  vatRegistered: boolean;
  vatNumber?: string;
  vatRate?: number; // Default 13 when undefined
  gstRegistered?: boolean;
  gstNumber?: string;
  defaultGstRate?: number; // Default 18 when undefined
  gstSupplyType?: 'intra' | 'inter';
  language: Language;
  dateSystem: DateSystem;
  devanagariNumerals: boolean;
  nextBillNumber: number;
  paymentQrDataUrl?: string;
}

export type ExpenseCategory =
  | 'rent'
  | 'electricity'
  | 'water'
  | 'internet'
  | 'salary'
  | 'fuel'
  | 'other'
  | 'custom';

export interface Expense {
  id: string;
  date: string; // AD ISO string
  category: ExpenseCategory;
  customCategory?: string;
  amount: number;
  note?: string;
  recurringDay?: number; // 1..28 if monthly recurring template
  recurringParentId?: string; // Set on auto-added monthly instances
  recurringMonth?: string; // YYYY-MM for idempotency
}

export interface Loss {
  id: string;
  date: string; // AD ISO string
  productId: string;
  productName: string;
  qty: number;
  unitCost: number;
  totalCost: number;
  reason?: string;
}

export interface BackupData {
  version: number;
  exportedAt: string;
  settings: Settings;
  products: Product[];
  customers: Customer[];
  sales: Sale[];
  purchases: Purchase[];
  creditEntries: CreditEntry[];
  billImages: Array<{
    id: string;
    dataUrl: string;
    createdAt: string;
    purchaseId: string;
  }>;
  expenses?: Expense[];
  losses?: Loss[];
}
