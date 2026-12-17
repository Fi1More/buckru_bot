import React from 'react';
export type Mood = 'happy' | 'worried' | 'broke';
export default function Mascot({ mood = 'happy', size = 76 }: { mood?: Mood; size?: number }) {
  const gid = 'mg' + mood + size;
  const eyes = mood === 'happy'
    ? <path d="M38 46q5-7 10 0M62 46q5-7 10 0" stroke="#2A1B4A" strokeWidth="3.5" fill="none" strokeLinecap="round" />
    : mood === 'worried'
      ? <g><circle cx="43" cy="47" r="4" fill="#2A1B4A" /><circle cx="67" cy="47" r="4" fill="#2A1B4A" /><path d="M36 38l12 4M74 38l-12 4" stroke="#2A1B4A" strokeWidth="3" strokeLinecap="round" /></g>
      : <g><path d="M38 48l10 4M72 48l-10 4" stroke="#2A1B4A" strokeWidth="3.5" strokeLinecap="round" /><circle cx="45" cy="55" r="3" fill="#2A1B4A" /><circle cx="65" cy="55" r="3" fill="#2A1B4A" /><path d="M74 58q4 6 0 9q-4-3 0-9" fill="#7DD3FC" /></g>;
  const mouth = mood === 'happy'
    ? <path d="M46 62q9 8 18 0" stroke="#2A1B4A" strokeWidth="3.5" fill="none" strokeLinecap="round" />
    : mood === 'worried' ? <circle cx="55" cy="66" r="4.5" fill="#2A1B4A" />
      : <path d="M46 68q9-7 18 0" stroke="#2A1B4A" strokeWidth="3.5" fill="none" strokeLinecap="round" />;
  return (
    <svg width={size} height={size} viewBox="0 0 110 110" aria-hidden="true">
      <defs><linearGradient id={gid} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#C084FC" /><stop offset="1" stopColor="#7C3AED" /></linearGradient></defs>
      <path d="M28 62C18 34 32 12 55 12C82 12 94 34 90 60C87 82 72 96 55 96C38 96 34 82 28 62Z" fill={`url(#${gid})`} />
      <ellipse cx="42" cy="26" rx="12" ry="7" fill="#fff" opacity=".28" transform="rotate(-18 42 26)" />
      {eyes}{mouth}
      <circle cx="88" cy="88" r="14" fill="#FBBF24" stroke="#F59E0B" strokeWidth="3" />
      <text x="88" y="94" textAnchor="middle" fontSize="15" fontWeight="900" fill="#92400E">$</text>
    </svg>
  );
}
