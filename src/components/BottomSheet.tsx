import React, { useEffect, useRef } from 'react';

function Layer({ node, top, z, onClose }: { node: React.ReactNode; top: boolean; z: number; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { if (ref.current) ref.current.scrollTop = 0; }, []);
  return (
    <div className="sheetlayer" style={{ zIndex: z, pointerEvents: top ? 'auto' : 'none' }}>
      {top && <div className="scrim" onClick={onClose} />}
      <div className="sheet" ref={ref}>{node}</div>
    </div>
  );
}

export default function BottomSheet({ open, onClose, layers }: { open: boolean; onClose: () => void; layers: { key: string; node: React.ReactNode }[] }) {
  if (!open) return null;
  return (
    <div id="sheetRoot" className="open">
      {layers.map((l, i) => (
        <Layer key={l.key} node={l.node} top={i === layers.length - 1} z={i + 1} onClose={onClose} />
      ))}
    </div>
  );
}
