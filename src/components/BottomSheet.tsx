import type { ReactNode } from 'react';
import { useEffect } from 'react';

interface Props {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
}

/** Универсальная нижняя шторка: scrim + grab-handle + entrance-анимация */
export default function BottomSheet({ open, onClose, title, children }: Props) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-ink/40 backdrop-blur-[2px] animate-fadeIn" onClick={onClose} />
      <div className="relative w-full max-w-[430px] max-h-[86vh] overflow-y-auto rounded-t-[26px] bg-surface shadow-sheet animate-sheetUp pb-[calc(16px+env(safe-area-inset-bottom))] buckly-scroll">
        <div className="sticky top-0 z-10 bg-surface/95 backdrop-blur pt-3 pb-2 px-5 rounded-t-[26px]">
          <div className="mx-auto mb-3 h-1.5 w-11 rounded-full bg-line" />
          {title && <h2 className="text-lg font-extrabold text-ink">{title}</h2>}
        </div>
        <div className="px-5">{children}</div>
      </div>
    </div>
  );
}
