// Простые inline-SVG иконки (без внешних зависимостей)

interface IconProps {
  size?: number;
  className?: string;
}

const base = (size: number, className?: string) => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2.1,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  className,
});

export const HomeIcon = ({ size = 24, className }: IconProps) => (
  <svg {...base(size, className)}>
    <path d="M3 10.5 12 3l9 7.5" />
    <path d="M5 9.5V21h14V9.5" />
    <path d="M9.5 21v-6h5v6" />
  </svg>
);

export const CalendarIcon = ({ size = 24, className }: IconProps) => (
  <svg {...base(size, className)}>
    <rect x="3" y="5" width="18" height="16" rx="3" />
    <path d="M3 10h18M8 3v4M16 3v4" />
  </svg>
);

export const ChartIcon = ({ size = 24, className }: IconProps) => (
  <svg {...base(size, className)}>
    <path d="M4 20V10M10 20V4M16 20v-7M21 20H3" />
  </svg>
);

export const DotsIcon = ({ size = 24, className }: IconProps) => (
  <svg {...base(size, className)}>
    <circle cx="5" cy="12" r="1.6" fill="currentColor" stroke="none" />
    <circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none" />
    <circle cx="19" cy="12" r="1.6" fill="currentColor" stroke="none" />
  </svg>
);

export const PlusIcon = ({ size = 28, className }: IconProps) => (
  <svg {...base(size, className)} strokeWidth={2.6}>
    <path d="M12 5v14M5 12h14" />
  </svg>
);

export const CheckIcon = ({ size = 20, className }: IconProps) => (
  <svg {...base(size, className)} strokeWidth={2.6}>
    <path d="m4 12.5 5 5L20 6.5" />
  </svg>
);

export const EyeIcon = ({ size = 22, className }: IconProps) => (
  <svg {...base(size, className)}>
    <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);

export const EyeOffIcon = ({ size = 22, className }: IconProps) => (
  <svg {...base(size, className)}>
    <path d="M3 3l18 18" />
    <path d="M10.6 5.1A10.9 10.9 0 0 1 12 5c6.5 0 10 7 10 7a17.6 17.6 0 0 1-3.1 4.2M6.6 6.6C3.8 8.3 2 12 2 12s3.5 7 10 7a10.7 10.7 0 0 0 4.4-.9" />
    <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
  </svg>
);

export const BellIcon = ({ size = 22, className }: IconProps) => (
  <svg {...base(size, className)}>
    <path d="M6 9a6 6 0 0 1 12 0c0 5 2 6 2 6H4s2-1 2-6" />
    <path d="M10 20a2 2 0 0 0 4 0" />
  </svg>
);

export const BellOffIcon = ({ size = 22, className }: IconProps) => (
  <svg {...base(size, className)}>
    <path d="M3 3l18 18" />
    <path d="M8.7 4.6A6 6 0 0 1 18 9c0 3 .7 4.6 1.4 5.5M6 9c0 5-2 6-2 6h13" />
    <path d="M10 20a2 2 0 0 0 4 0" />
  </svg>
);

export const ChevronRight = ({ size = 20, className }: IconProps) => (
  <svg {...base(size, className)}>
    <path d="m9 6 6 6-6 6" />
  </svg>
);

export const ChevronLeft = ({ size = 20, className }: IconProps) => (
  <svg {...base(size, className)}>
    <path d="m15 6-6 6 6 6" />
  </svg>
);

export const SearchIcon = ({ size = 20, className }: IconProps) => (
  <svg {...base(size, className)}>
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-3.5-3.5" />
  </svg>
);

export const WalletIcon = ({ size = 22, className }: IconProps) => (
  <svg {...base(size, className)}>
    <path d="M3 7a3 3 0 0 1 3-3h11a2 2 0 0 1 2 2v2" />
    <rect x="3" y="7" width="18" height="13" rx="3" />
    <circle cx="16.5" cy="13.5" r="1.2" fill="currentColor" stroke="none" />
  </svg>
);

export const PiggyIcon = ({ size = 22, className }: IconProps) => (
  <svg {...base(size, className)}>
    <path d="M19 10c1.5.6 2.5 2 2.5 3.5 0 1.2-.7 2.3-1.8 3v2.5h-2.4l-.8-1.4A8.6 8.6 0 0 1 13 18a8.5 8.5 0 0 1-8-6.5C4.3 7.6 7.6 5 11.5 5c3 0 5.7 1.4 7.5 3.5Z" />
    <circle cx="8" cy="11" r="0.8" fill="currentColor" stroke="none" />
    <path d="M10 5c.5-1.2 1.7-2 3-2" />
  </svg>
);

export const TagIcon = ({ size = 22, className }: IconProps) => (
  <svg {...base(size, className)}>
    <path d="M3 11V5a2 2 0 0 1 2-2h6l10 10-8 8L3 11Z" />
    <circle cx="8" cy="8" r="1.4" />
  </svg>
);

export const HandshakeIcon = ({ size = 22, className }: IconProps) => (
  <svg {...base(size, className)}>
    <path d="m11 17 2 2 7-7-4-4-2 1-3-3-4 1-4 4 3 3-1 2z" />
    <path d="m9 13 2 2M12 10l2 2" />
  </svg>
);

export const ExchangeIcon = ({ size = 22, className }: IconProps) => (
  <svg {...base(size, className)}>
    <path d="M7 4 3 8l4 4" />
    <path d="M3 8h13a4 4 0 0 1 0 8h-1" />
    <path d="m17 20 4-4-4-4" opacity="0" />
  </svg>
);

export const GearIcon = ({ size = 22, className }: IconProps) => (
  <svg {...base(size, className)}>
    <circle cx="12" cy="12" r="3.2" />
    <path d="M12 2.5v2.6M12 18.9v2.6M2.5 12h2.6M18.9 12h2.6M5 5l1.9 1.9M17.1 17.1 19 19M19 5l-1.9 1.9M6.9 17.1 5 19" />
  </svg>
);

export const DownloadIcon = ({ size = 22, className }: IconProps) => (
  <svg {...base(size, className)}>
    <path d="M12 3v12m0 0 4.5-4.5M12 15l-4.5-4.5" />
    <path d="M4 19h16" />
  </svg>
);

export const InfoIcon = ({ size = 22, className }: IconProps) => (
  <svg {...base(size, className)}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 11v5" />
    <circle cx="12" cy="8" r="0.6" fill="currentColor" stroke="none" />
  </svg>
);

export const WifiOffIcon = ({ size = 16, className }: IconProps) => (
  <svg {...base(size, className)}>
    <path d="M3 3l18 18" />
    <path d="M8.5 15.5a5 5 0 0 1 7 0M5 12.5a10 10 0 0 1 3.5-2.3M19 12.5a10 10 0 0 0-6.6-2.9" />
    <circle cx="12" cy="19" r="0.8" fill="currentColor" stroke="none" />
  </svg>
);
