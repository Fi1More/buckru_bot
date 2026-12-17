import type { Currency } from './types';

export const CURRENCY_SYMBOL: Record<Currency, string> = {
  BYN: 'Br',
  USD: '$',
  RUB: '₽',
};

/** Копейки -> число в основной единице */
export const major = (minor: number) => minor / 100;

const nf = (min: number, max: number) =>
  new Intl.NumberFormat('ru-RU', { minimumFractionDigits: min, maximumFractionDigits: max });

/** Форматирование суммы из копеек. hide -> «••••» для privacy-режима */
export function fmtMoney(minor: number, currency: Currency, opts?: { hide?: boolean; sign?: boolean; compact?: boolean }): string {
  if (opts?.hide) return '••••';
  const v = minor / 100;
  const abs = Math.abs(v);
  let s: string;
  if (opts?.compact && abs >= 1000) {
    s = abs >= 1_000_000 ? nf(0, 1).format(abs / 1_000_000) + ' млн' : nf(0, 0).format(abs / 1000) + ' тыс';
  } else {
    // копейки показываем только если они есть
    s = Number.isInteger(v) || opts?.compact ? nf(0, 0).format(abs) : nf(2, 2).format(abs);
  }
  const sign = v < 0 ? '−' : opts?.sign ? '+' : '';
  const sym = CURRENCY_SYMBOL[currency];
  return currency === 'USD' || currency === 'RUB' ? `${sign}${sym}${s}` : `${sign}${s} ${sym}`;
}

/** Парсинг ввода пользователя ("1 234,56") -> копейки; null при ошибке */
export function parseMoneyToMinor(input: string): number | null {
  const cleaned = input.replace(/\s|\u00A0/g, '').replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  return Math.round(parseFloat(cleaned) * 100);
}
