import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RotateCcw, X, ZoomIn, ZoomOut } from 'lucide-react';

interface PhotoViewerModalProps {
  imageUrls: string[];
  initialIndex?: number;
  onClose: () => void;
}

export function PhotoViewerModal({
  imageUrls,
  initialIndex = 0,
  onClose
}: PhotoViewerModalProps) {
  const { t } = useTranslation();
  const [index, setIndex] = useState(initialIndex);
  const [scale, setScale] = useState(1);
  const pinchDistRef = useRef<number | null>(null);

  useEffect(() => {
    setScale(1);
  }, [index]);

  const handleTouchMove = (e: React.TouchEvent) => {
    if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.hypot(dx, dy);
      if (pinchDistRef.current !== null) {
        const ratio = dist / pinchDistRef.current;
        setScale((s) => Math.max(1, Math.min(4, s * ratio)));
      }
      pinchDistRef.current = dist;
    }
  };

  const handleTouchEnd = () => {
    pinchDistRef.current = null;
  };

  const currentUrl = imageUrls[index];
  if (!currentUrl) return null;

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black text-white">
      <div className="flex items-center justify-between px-3 py-2.5">
        <span className="text-sm font-medium">
          {index + 1} / {imageUrls.length}
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setScale((s) => Math.max(1, s - 0.5))}
            className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/15"
            aria-label={t('purchase.zoomOut')}
          >
            <ZoomOut className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={() => setScale((s) => Math.min(4, s + 0.5))}
            className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/15"
            aria-label={t('purchase.zoomIn')}
          >
            <ZoomIn className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={() => setScale(1)}
            className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/15"
            aria-label={t('purchase.resetZoom')}
          >
            <RotateCcw className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="ml-1 flex h-11 w-11 items-center justify-center rounded-xl bg-white/20"
            aria-label={t('app.close')}
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      <div
        className="flex flex-1 items-center justify-center overflow-auto touch-pan-x touch-pan-y"
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
      >
        <img
          src={currentUrl}
          alt={`Bill ${index + 1}`}
          className="max-h-full max-w-full object-contain transition-transform duration-100"
          style={{ transform: `scale(${scale})` }}
        />
      </div>

      {imageUrls.length > 1 && (
        <div className="flex justify-center gap-2 overflow-x-auto bg-black/90 p-3">
          {imageUrls.map((url, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => setIndex(idx)}
              className={`h-14 w-14 overflow-hidden rounded-lg border-2 ${
                idx === index ? 'border-teal-400' : 'border-transparent opacity-60'
              }`}
            >
              <img src={url} alt={`Thumb ${idx + 1}`} className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
