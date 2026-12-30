import type { Sale, Settings } from '../types';
import { formatDisplayDateTime } from './format';

export type PaperWidth = 58 | 80;

// Common BLE GATT service UUIDs used by 58mm/80mm ESC/POS thermal printers
const PRINTER_SERVICE_UUIDS = [
  '000018f0-0000-1000-8000-00805f9b34fb',
  '0000ff00-0000-1000-8000-00805f9b34fb',
  '49535343-fe7d-4ae5-8fa9-9f96d2e5fe1d',
  'e7810a71-73ae-499d-8c15-faa9aef0c3f2'
];

interface MinimalBluetoothCharacteristic {
  properties: { write?: boolean; writeWithoutResponse?: boolean };
  writeValue: (data: BufferSource) => Promise<void>;
  writeValueWithoutResponse?: (data: BufferSource) => Promise<void>;
}

interface MinimalBluetoothService {
  getCharacteristics: () => Promise<MinimalBluetoothCharacteristic[]>;
}

interface MinimalBluetoothServer {
  getPrimaryServices: () => Promise<MinimalBluetoothService[]>;
}

interface MinimalBluetoothDevice {
  gatt?: {
    connect: () => Promise<MinimalBluetoothServer>;
    disconnect?: () => void;
    connected?: boolean;
  };
}

interface MinimalNavigatorBluetooth {
  requestDevice: (options: {
    acceptAllDevices?: boolean;
    optionalServices?: string[];
  }) => Promise<MinimalBluetoothDevice>;
}

export function isBluetoothPrintingSupported(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    'bluetooth' in navigator &&
    typeof (navigator as Navigator & { bluetooth?: MinimalNavigatorBluetooth }).bluetooth
      ?.requestDevice === 'function'
  );
}

function padLine(left: string, right: string, width: number): string {
  const maxLeft = Math.max(1, width - right.length - 1);
  const clippedLeft = left.length > maxLeft ? left.slice(0, maxLeft) : left;
  const spaces = Math.max(1, width - clippedLeft.length - right.length);
  return `${clippedLeft}${' '.repeat(spaces)}${right}`;
}

function centerLine(text: string, width: number): string {
  const clipped = text.length > width ? text.slice(0, width) : text;
  const pad = Math.max(0, Math.floor((width - clipped.length) / 2));
  return `${' '.repeat(pad)}${clipped}`;
}

export function buildThermalReceiptText(
  sale: Sale,
  settings: Settings,
  paperWidth: PaperWidth = 58
): string {
  const width = paperWidth === 80 ? 48 : 32;
  const sep = '-'.repeat(width);
  const lines: string[] = [];

  lines.push(centerLine(settings.shopName || 'dokan-bill', width));
  if (settings.address) lines.push(centerLine(settings.address, width));
  if (settings.phone) lines.push(centerLine(`Tel: ${settings.phone}`, width));
  if (settings.panNumber) lines.push(centerLine(`PAN: ${settings.panNumber}`, width));
  if (settings.vatRegistered && settings.vatNumber) {
    lines.push(centerLine(`VAT: ${settings.vatNumber}`, width));
  }
  if (!settings.vatRegistered && settings.gstRegistered && settings.gstNumber) {
    lines.push(centerLine(`GSTIN: ${settings.gstNumber}`, width));
  }

  lines.push(sep);
  const docTitle = sale.isReturn
    ? 'RETURN / CREDIT NOTE'
    : sale.vatApplied
      ? 'TAX INVOICE'
      : 'BILL';
  lines.push(centerLine(docTitle, width));
  if (sale.status === 'cancelled') lines.push(centerLine('*** CANCELLED ***', width));
  lines.push(sep);

  lines.push(padLine(`Bill No: #${sale.billNumber}`, sale.paymentMethod.toUpperCase(), width));
  lines.push(formatDisplayDateTime(sale.date, settings.dateSystem, 'en', false));
  if (sale.customerName) lines.push(`Customer: ${sale.customerName}`);
  if (sale.buyerPan) lines.push(`Buyer PAN: ${sale.buyerPan}`);
  if (sale.isReturn && sale.returnOfBillNumber) {
    lines.push(`Return of Bill: #${sale.returnOfBillNumber}`);
  }

  lines.push(sep);
  for (const item of sale.items) {
    lines.push(item.name.slice(0, width));
    const left = `${item.qty} x ${item.price}`;
    const lineNet = Math.max(0, item.qty * item.price - (item.discountAmount ?? 0));
    lines.push(padLine(left, lineNet.toFixed(2), width));
  }

  lines.push(sep);
  lines.push(padLine('Subtotal', sale.subtotal.toFixed(2), width));
  if (sale.discountTotal && sale.discountTotal > 0) {
    lines.push(padLine('Discount', `-${sale.discountTotal.toFixed(2)}`, width));
  }
  if (sale.vatApplied) {
    lines.push(padLine(`VAT (${sale.vatRate ?? 13}%)`, sale.vatTotal.toFixed(2), width));
  } else if (sale.gstApplied) {
    if (sale.gstSupplyType === 'inter') {
      lines.push(padLine('IGST', (sale.igstTotal ?? sale.vatTotal).toFixed(2), width));
    } else {
      lines.push(padLine('CGST', (sale.cgstTotal ?? 0).toFixed(2), width));
      lines.push(padLine('SGST', (sale.sgstTotal ?? 0).toFixed(2), width));
    }
  }
  lines.push(sep);
  const totalPrefix = sale.isReturn ? '-' : '';
  lines.push(padLine('GRAND TOTAL', `${totalPrefix}Rs ${sale.total.toFixed(2)}`, width));
  lines.push(sep);
  lines.push(centerLine('Thank you! Visit again.', width));
  lines.push('');
  lines.push('');

  return lines.join('\n');
}

export function encodeEscPos(text: string): Uint8Array {
  const encoder = new TextEncoder();
  const init = [0x1b, 0x40]; // ESC @ initialize
  const body = Array.from(encoder.encode(`${text}\n\n`));
  const cut = [0x1d, 0x56, 0x41, 0x03]; // GS V A 3 partial cut
  return new Uint8Array([...init, ...body, ...cut]);
}

export async function printThermalReceipt(
  sale: Sale,
  settings: Settings,
  paperWidth: PaperWidth = 58
): Promise<void> {
  if (!isBluetoothPrintingSupported()) {
    throw new Error('BLUETOOTH_UNSUPPORTED');
  }

  const bt = (navigator as Navigator & { bluetooth: MinimalNavigatorBluetooth }).bluetooth;
  const device = await bt.requestDevice({
    acceptAllDevices: true,
    optionalServices: PRINTER_SERVICE_UUIDS
  });

  if (!device.gatt) {
    throw new Error('NO_GATT');
  }

  const server = await device.gatt.connect();
  try {
    const services = await server.getPrimaryServices();
    let writable: MinimalBluetoothCharacteristic | null = null;

    for (const service of services) {
      const chars = await service.getCharacteristics();
      const found = chars.find((c) => c.properties.write || c.properties.writeWithoutResponse);
      if (found) {
        writable = found;
        break;
      }
    }

    if (!writable) {
      throw new Error('NO_WRITABLE_CHAR');
    }

    const payload = encodeEscPos(buildThermalReceiptText(sale, settings, paperWidth));
    const chunkSize = 100;
    for (let i = 0; i < payload.length; i += chunkSize) {
      const chunk = payload.slice(i, i + chunkSize);
      if (writable.properties.writeWithoutResponse && writable.writeValueWithoutResponse) {
        await writable.writeValueWithoutResponse(chunk);
      } else {
        await writable.writeValue(chunk);
      }
    }
  } finally {
    if (device.gatt.connected && device.gatt.disconnect) {
      device.gatt.disconnect();
    }
  }
}
