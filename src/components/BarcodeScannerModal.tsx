import { useEffect, useId, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { useTranslation } from 'react-i18next';
import { CameraOff, X } from 'lucide-react';

interface BarcodeScannerModalProps {
  onScan: (code: string) => void;
  onClose: () => void;
}

export function BarcodeScannerModal({ onScan, onClose }: BarcodeScannerModalProps) {
  const { t } = useTranslation();
  const rawId = useId();
  const containerId = `barcode-reader-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const handledRef = useRef(false);
  const onScanRef = useRef(onScan);
  onScanRef.current = onScan;

  const [error, setError] = useState<'permission' | 'failed' | null>(null);

  useEffect(() => {
    let active = true;
    const html5Qr = new Html5Qrcode(containerId);
    scannerRef.current = html5Qr;

    const start = async () => {
      try {
        await html5Qr.start(
          { facingMode: 'environment' },
          {
            fps: 10,
            qrbox: { width: 260, height: 150 }
          },
          (decodedText) => {
            if (!active || handledRef.current) return;
            handledRef.current = true;
            const value = decodedText.trim();
            if (!value) return;
            void html5Qr
              .stop()
              .catch(() => {})
              .finally(() => {
                if (active) onScanRef.current(value);
              });
          },
          () => {
            // Ignore per-frame decode misses
          }
        );
      } catch (err) {
        if (!active) return;
        const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
        if (msg.includes('permission') || msg.includes('denied') || msg.includes('notallowed')) {
          setError('permission');
        } else {
          setError('failed');
        }
      }
    };

    void start();

    return () => {
      active = false;
      const instance = scannerRef.current;
      scannerRef.current = null;
      if (instance) {
        void instance
          .stop()
          .catch(() => {})
          .finally(() => {
            try {
              instance.clear();
            } catch {
              // Ignore clear errors if element already unmounted
            }
          });
      }
    };
  }, [containerId]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/80 p-4">
      <div className="w-full max-w-md overflow-hidden rounded-3xl bg-white shadow-2xl">
        <div className="flex items-center justify-between bg-teal-700 px-4 py-3 text-white">
          <h3 className="text-lg font-extrabold">{t('sell.scanBarcode')}</h3>
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-800"
            aria-label={t('app.close')}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-4">
          {error ? (
            <div className="flex flex-col items-center rounded-2xl border border-amber-200 bg-amber-50 p-6 text-center">
              <CameraOff className="mb-2 h-10 w-10 text-amber-600" />
              <p className="text-sm font-bold text-slate-900">
                {error === 'permission'
                  ? t('sell.cameraPermissionDenied')
                  : t('sell.cameraError')}
              </p>
              <button
                type="button"
                onClick={onClose}
                className="mt-4 min-h-[48px] rounded-xl bg-teal-700 px-5 text-sm font-bold text-white"
              >
                {t('app.close')}
              </button>
            </div>
          ) : (
            <>
              <div
                id={containerId}
                className="min-h-[260px] w-full overflow-hidden rounded-2xl bg-slate-900"
              />
              <p className="mt-3 text-center text-sm font-medium text-slate-600">
                {t('sell.scanBarcodeHint')}
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
