import JsBarcode from 'jsbarcode';
import { jsPDF } from 'jspdf';
import type { Product } from '../types';

export function generateInternalBarcode(existingBarcodes: Set<string>): string {
  for (let attempt = 0; attempt < 25; attempt++) {
    const suffix = Math.floor(100000000 + Math.random() * 900000000).toString();
    const candidate = `200${suffix}`;
    if (!existingBarcodes.has(candidate)) {
      return candidate;
    }
  }
  return `200${Date.now().toString().slice(-9)}`;
}

export function exportBarcodeLabelsPdf(
  products: Product[],
  currencyLabel: string
): boolean {
  const items = products.filter((p) => p.barcode && p.barcode.trim().length > 0);
  if (items.length === 0) return false;

  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 10;
  const marginY = 12;
  const cols = 3;
  const gapX = 4;
  const gapY = 4;
  const cellW = (pageWidth - marginX * 2 - gapX * (cols - 1)) / cols;
  const cellH = 34;

  let x = marginX;
  let y = marginY;

  items.forEach((product, idx) => {
    if (idx > 0 && idx % cols === 0) {
      x = marginX;
      y += cellH + gapY;
    }
    if (y + cellH > pageHeight - marginY) {
      doc.addPage();
      x = marginX;
      y = marginY;
    }

    doc.setDrawColor(200, 200, 200);
    doc.setLineWidth(0.2);
    doc.roundedRect(x, y, cellW, cellH, 1.5, 1.5);

    doc.setFontSize(9);
    doc.setFont('helvetica', 'bold');
    const shortName =
      product.name.length > 26 ? `${product.name.slice(0, 25)}…` : product.name;
    doc.text(shortName, x + cellW / 2, y + 6, { align: 'center' });

    doc.setFontSize(8.5);
    doc.setFont('helvetica', 'normal');
    doc.text(`${currencyLabel} ${product.defaultPrice}`, x + cellW / 2, y + 10.5, {
      align: 'center'
    });

    const canvas = document.createElement('canvas');
    try {
      JsBarcode(canvas, product.barcode!.trim(), {
        format: 'CODE128',
        displayValue: true,
        fontSize: 14,
        height: 44,
        width: 1.8,
        margin: 4
      });
      const imgData = canvas.toDataURL('image/png');
      doc.addImage(imgData, 'PNG', x + 3, y + 12.5, cellW - 6, 19);
    } catch {
      doc.setFontSize(8);
      doc.text(product.barcode!.trim(), x + cellW / 2, y + 23, { align: 'center' });
    }

    x += cellW + gapX;
  });

  doc.save('dokan-bill-barcodes.pdf');
  return true;
}
