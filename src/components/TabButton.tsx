import type { ReactNode } from 'react';

interface Props {
  active: boolean;
  label: string;
  icon: ReactNode;
  onClick: () => void;
}

export default function TabButton({ active, label, icon, onClick }: Props) {
  return (
    <button
      onClick={onClick}
      className={`flex flex-col items-center gap-0.5 py-1.5 min-w-[56px] rounded-btn transition-colors ${
        active ? 'text-primary' : 'text-muted hover:text-ink/70'
      }`}
      aria-label={label}
      aria-current={active ? 'page' : undefined}
    >
      <span className={`transition-transform ${active ? 'scale-110' : ''}`}>{icon}</span>
      <span className="text-[11px] font-bold leading-none">{label}</span>
    </button>
  );
}
