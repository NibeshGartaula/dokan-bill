import { db, getOrCreateSettings } from '../db/database';
import type { BackupData } from '../types';

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read blob'));
    reader.readAsDataURL(blob);
  });
}

async function dataUrlToBlob(dataUrl: string): Promise<Blob> {
  const res = await fetch(dataUrl);
  return res.blob();
}

export async function exportBackup(): Promise<BackupData> {
  const [settings, products, customers, sales, purchases, creditEntries, rawImages, expenses, losses] =
    await Promise.all([
      getOrCreateSettings(),
      db.products.toArray(),
      db.customers.toArray(),
      db.sales.toArray(),
      db.purchases.toArray(),
      db.creditEntries.toArray(),
      db.billImages.toArray(),
      db.expenses.toArray(),
      db.losses.toArray()
    ]);

  const billImages = await Promise.all(
    rawImages.map(async (img) => ({
      id: img.id,
      dataUrl: await blobToDataUrl(img.blob),
      createdAt: img.createdAt,
      purchaseId: img.purchaseId
    }))
  );

  return {
    version: 2,
    exportedAt: new Date().toISOString(),
    settings,
    products,
    customers,
    sales,
    purchases,
    creditEntries,
    billImages,
    expenses,
    losses
  };
}

export async function downloadBackupJson(): Promise<void> {
  const data = await exportBackup();
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const datePart = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `dokan-bill-backup-${datePart}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export async function restoreBackup(data: BackupData): Promise<void> {
  if (!data || typeof data !== 'object' || !data.settings || !Array.isArray(data.products)) {
    throw new Error('Invalid backup format');
  }

  const hydratedImages = await Promise.all(
    (data.billImages ?? []).map(async (img) => ({
      id: img.id,
      blob: await dataUrlToBlob(img.dataUrl),
      createdAt: img.createdAt,
      purchaseId: img.purchaseId
    }))
  );

  await db.transaction(
    'rw',
    [
      db.settings,
      db.products,
      db.customers,
      db.sales,
      db.purchases,
      db.creditEntries,
      db.billImages,
      db.expenses,
      db.losses
    ],
    async () => {
      await Promise.all([
        db.settings.clear(),
        db.products.clear(),
        db.customers.clear(),
        db.sales.clear(),
        db.purchases.clear(),
        db.creditEntries.clear(),
        db.billImages.clear(),
        db.expenses.clear(),
        db.losses.clear()
      ]);

      await db.settings.put({ ...data.settings, id: 'main' });
      if (data.products.length) await db.products.bulkPut(data.products);
      if (data.customers?.length) await db.customers.bulkPut(data.customers);
      if (data.sales?.length) await db.sales.bulkPut(data.sales);
      if (data.purchases?.length) await db.purchases.bulkPut(data.purchases);
      if (data.creditEntries?.length) await db.creditEntries.bulkPut(data.creditEntries);
      if (hydratedImages.length) await db.billImages.bulkPut(hydratedImages);
      if (data.expenses?.length) await db.expenses.bulkPut(data.expenses);
      if (data.losses?.length) await db.losses.bulkPut(data.losses);
    }
  );
}
