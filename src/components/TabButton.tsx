import React from 'react';
export default function TabButton({ on, label, onClick, children }: { on: boolean; label: string; onClick: () => void; children: React.ReactNode }) {
  return <button className={'tb' + (on ? ' on' : '')} onClick={onClick}>{children}<span>{label}</span></button>;
}
