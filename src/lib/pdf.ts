import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';

/**
 * Renders a DOM element to PDF using html2canvas so Devanagari (Nepali) script
 * ligatures render accurately with zero missing font glyphs.
 */
export async function elementToPdfBlob(element: HTMLElement): Promise<Blob> {
  const canvas = await html2canvas(element, {
    scale: 2,
    backgroundColor: '#ffffff',
    useCORS: true,
    logging: false
  });

  const imgData = canvas.toDataURL('image/png');
  // Convert pixels to mm at 96dpi scaled for crisp thermal/mobile bill proportions
  const pxToMm = 25.4 / 96;
  const pdfWidth = 80; // thermal-friendly 80mm width
  const imgHeightMm = ((canvas.height / canvas.width) * pdfWidth) || 120;
  const pdfHeight = Math.max(imgHeightMm + 8, 90);

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: [pdfWidth, pdfHeight]
  });

  doc.addImage(imgData, 'PNG', 3, 4, pdfWidth - 6, imgHeightMm * ((pdfWidth - 6) / pdfWidth));
  void pxToMm;
  return doc.output('blob');
}

export async function reportElementToA4Pdf(element: HTMLElement, filename: string): Promise<void> {
  const canvas = await html2canvas(element, {
    scale: 2,
    backgroundColor: '#ffffff',
    useCORS: true,
    logging: false
  });

  const imgData = canvas.toDataURL('image/png');
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 10;
  const usableWidth = pageWidth - margin * 2;
  const imgHeight = (canvas.height * usableWidth) / canvas.width;

  let heightLeft = imgHeight;
  let position = margin;
  doc.addImage(imgData, 'PNG', margin, position, usableWidth, imgHeight);
  heightLeft -= pageHeight - margin * 2;

  while (heightLeft > 0) {
    doc.addPage();
    position = margin - (imgHeight - heightLeft);
    doc.addImage(imgData, 'PNG', margin, position, usableWidth, imgHeight);
    heightLeft -= pageHeight - margin * 2;
  }

  doc.save(filename);
}

/**
 * Share a PDF blob via the native share sheet (WhatsApp, Viber, etc.) on mobile,
 * falling back to direct file download on desktop browsers.
 */
export async function shareOrDownloadPdf(blob: Blob, filename: string, title: string): Promise<void> {
  const file = new File([blob], filename, { type: 'application/pdf' });
  if (
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function' &&
    navigator.canShare({ files: [file] })
  ) {
    try {
      await navigator.share({
        title,
        files: [file]
      });
      return;
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') return;
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
