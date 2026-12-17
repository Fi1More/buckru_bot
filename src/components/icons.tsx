import React from 'react';
type P = { size?: number; className?: string };
const S = ({ size = 22, className = '', children }: P & { children: React.ReactNode }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className}>{children}</svg>
);
export const IHome = (p: P) => <S {...p}><path d="M3 11l9-8 9 8" /><path d="M5 10v10h14V10" /></S>;
export const ICal = (p: P) => <S {...p}><rect x="3" y="5" width="18" height="16" rx="3" /><path d="M3 10h18M8 3v4M16 3v4" /></S>;
export const IChart = (p: P) => <S {...p}><path d="M4 20V10M10 20V4M16 20v-7M21 20H3" /></S>;
export const IMore = (p: P) => <S {...p}><circle cx="5" cy="12" r="1.6" /><circle cx="12" cy="12" r="1.6" /><circle cx="19" cy="12" r="1.6" /></S>;
export const IEye = (p: P) => <S {...p}><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z" /><circle cx="12" cy="12" r="3" /></S>;
export const IEyeOff = (p: P) => <S {...p}><path d="M3 3l18 18M10.5 5.2A10.8 10.8 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3 3.9M6.6 6.6A16.8 16.8 0 0 0 2 12s3.5 7 10 7a10.7 10.7 0 0 0 4.4-.9" /></S>;
export const ISound = (p: P) => <S {...p}><path d="M11 5L6 9H2v6h4l5 4V5z" /><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" /></S>;
export const IMute = (p: P) => <S {...p}><path d="M11 5L6 9H2v6h4l5 4V5z" /><path d="M22 9l-6 6M16 9l6 6" /></S>;
export const ICheck = (p: P) => <S {...p}><path d="M20 6L9 17l-5-5" /></S>;
export const IBack = (p: P) => <S {...p}><path d="M15 18l-6-6 6-6" /></S>;
export const IX = (p: P) => <S {...p}><path d="M18 6L6 18M6 6l12 12" /></S>;
export const IEdit = (p: P) => <S {...p}><path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" /></S>;
export const ITrash = (p: P) => <S {...p}><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6" /></S>;
export const IPause = (p: P) => <S {...p}><path d="M10 4H6v16h4zM18 4h-4v16h4z" /></S>;
export const IPlay = (p: P) => <S {...p}><path d="M6 4l14 8-14 8z" /></S>;
export const ISkip = (p: P) => <S {...p}><path d="M5 4l10 8-10 8zM19 5v14" /></S>;
export const IDown = (p: P) => <S {...p}><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3" /></S>;
export const IRefresh = (p: P) => <S {...p}><path d="M23 4v6h-6M1 20v-6h6" /><path d="M3.5 9a9 9 0 0 1 14.9-3.4L23 10M1 14l4.6 4.4A9 9 0 0 0 20.5 15" /></S>;
