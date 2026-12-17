import React, { useEffect, useRef } from 'react';
export default function BottomSheet({ open, resetKey, onClose, children }: { open: boolean; resetKey: string; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { if (ref.current) ref.current.scrollTop = 0; }, [resetKey]);
  if (!open) return null;
  return (
    <div id="sheetRoot" className="open">
      <div className="scrim" onClick={onClose} />
      <div className="sheet" ref={ref}>{children}</div>
    </div>
  );
}
