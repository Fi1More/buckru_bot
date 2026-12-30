import React, { useEffect, useRef, useState } from 'react';
import type { State, EventItem } from '../types';
import { cat, acc, isOut, pISO, MONS, TODAY } from '../lib/finance';
import { money } from '../lib/money';
import { pay } from '../store';
import { haptic } from '../lib/feedback';

function statusPillNode(e: EventItem, showDate: boolean): React.ReactNode {
  if (e.status === 'paid') return <span className="pill grn">оплачено</span>;
  if (e.status === 'skipped') return <span className="pill gry">пропущено</span>;
  if (e.date < TODAY) return <span className="pill red">просрочено</span>;
  if (e.date === TODAY) return <span className="pill amb">сегодня</span>;
  if (!showDate) return null;
  return <span className="pill pur">{pISO(e.date).getDate()} {MONS[pISO(e.date).getMonth()]}</span>;
}

export function StatusPill({ e, showDate = true }: { e: EventItem; showDate?: boolean }) {
  return <>{statusPillNode(e, showDate)}</>;
}

const SWIPE_W = 90;
const SWIPE_SLOP = 8;        // порог начала жеста, px
const SWIPE_VEL = 0.4;       // px/ms — быстрый флик
const SWIPE_FLICK_MIN = 24;  // минимальный сдвиг для флика, px
const SWIPE_CLICK_GUARD = 350; // ms — подавление клика после свайпа

let currentSwipe: string | null = null;
let currentSwipeScrollTop = 0;
const swipeListeners = new Set<(id: string | null) => void>();
let swipeGlobalsBound = false;

function scrollContainer(): HTMLElement | null {
  return typeof document !== 'undefined' ? document.getElementById('main') : null;
}

function setCurrentSwipe(id: string | null) {
  if (currentSwipe === id) return;
  if (id !== null) {
    const sc = scrollContainer();
    currentSwipeScrollTop = sc ? sc.scrollTop : 0;
  }
  currentSwipe = id;
  swipeListeners.forEach(fn => fn(currentSwipe));
}

function bindSwipeGlobals() {
  if (swipeGlobalsBound || typeof document === 'undefined') return;
  swipeGlobalsBound = true;
  // Тап по пустому месту/другой строке закрывает открытую строку.
  document.addEventListener('pointerdown', (e) => {
    if (!currentSwipe) return;
    const target = e.target as Element | null;
    const row = target && typeof target.closest === 'function' ? target.closest('[data-swipe-key]') : null;
    if (!row || row.getAttribute('data-swipe-key') !== currentSwipe) setCurrentSwipe(null);
  }, true);
  // Реальный вертикальный скролл списка закрывает открытую строку; bounce и
  // остаточные scroll-события без сдвига main#main строку не трогают.
  window.addEventListener('scroll', (ev) => {
    if (!currentSwipe) return;
    const sc = scrollContainer();
    if (sc && ev.target === sc && Math.abs(sc.scrollTop - currentSwipeScrollTop) <= 1) return;
    setCurrentSwipe(null);
  }, true);
}

function compactSeries(label: string): string {
  if (label === 'разово' || label === 'серия удалена') return label;
  return '🔁 ' + label
    .replace(/^ежемесячно · /, 'ежемес. ')
    .replace(/^каждые (\d+) мес · /, 'кажд. $1 мес · ')
    .replace(/^ежегодно · /, 'ежегодно ');
}

function normName(s: string): string {
  return s.trim().toLowerCase().replace(/ё/g, 'е').replace(/[^a-zа-я0-9]/g, '');
}

function RowContent({ S, e, withBtn, seriesLabel, showDate = true, metaPrefix }: {
  S: State; e: EventItem; withBtn?: boolean; seriesLabel?: string | null; showDate?: boolean; metaPrefix?: string;
}) {
  const c = cat(S, e.cat), out = isOut(e), trf = e.kind === 'trf';
  const amt = (trf ? '' : out ? '−' : '+') + money(e.amt, e.cur, S.settings.privacy).replace('−', '');
  const cr = e.credit ? S.credits.find(x => x.id === e.credit) || null : null;
  const title = cr ? `${cr.bank}${cr.name ? ` «${cr.name}»` : ''}` : e.name;
  const accName = acc(S, e.acc)?.name || '';
  let showAcc = !!accName;
  if (showAcc && cr) {
    const a = normName(accName), b = normName(cr.bank);
    // Банк уже в заголовке — не дублируем его названием счёта в мете.
    if (b && (a === b || a.includes(b) || b.includes(a))) showAcc = false;
  }
  const statusNode = statusPillNode(e, showDate);
  const metaParts: string[] = [];
  if (metaPrefix) metaParts.push(metaPrefix);
  if (cr) metaParts.push('кредит');
  if (showAcc) metaParts.push(accName);
  if (seriesLabel) metaParts.push(compactSeries(seriesLabel));
  const metaText = metaParts.join(' · ');
  return (
    <>
      <div className="catic" style={{ background: c.color + '1A' }}>{c.icon}</div>
      <div className="pr-main">
        <div className="nm" title={title}>{title}</div>
        {(statusNode || metaText) && (
          <div className="sb">
            {statusNode && <span className="sb-pill">{statusNode}</span>}
            {metaText && <span className="pr-txt" title={metaText}>{metaText}</span>}
          </div>
        )}
      </div>
      <div className="pr-right">
        <div className="amt" style={{ color: out || trf ? '#1B1430' : '#16A34A' }}>{amt}</div>
        {withBtn && e.status === 'pending' && <button type="button" className="paybtn" title="оплатил" onClick={ev => { ev.stopPropagation(); pay(e.id); }}>✓</button>}
      </div>
    </>
  );
}

interface DragState {
  pointerId: number;
  startX: number;
  startY: number;
  startOffset: number;
  axis: 'x' | 'y' | null;
  lastX: number;
  lastT: number;
  lastDx: number;
  vx: number;
}

function SwipeRow({ S, e, withBtn, onOpen, seriesLabel, showDate, metaPrefix, swipeKey, onDelete }: {
  S: State; e: EventItem; withBtn?: boolean; onOpen?: (id: string) => void;
  seriesLabel?: string | null; showDate?: boolean; metaPrefix?: string; swipeKey: string; onDelete: () => void;
}) {
  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  const offsetRef = useRef(0);
  const openRef = useRef(false);
  const dragRef = useRef<DragState | null>(null);
  const suppressClickUntil = useRef(0);

  const setOff = (v: number) => { offsetRef.current = v; setOffset(v); };

  useEffect(() => {
    bindSwipeGlobals();
    const onChange = (id: string | null) => {
      if (id !== swipeKey && openRef.current) {
        openRef.current = false;
        dragRef.current = null;
        setDragging(false);
        setOff(0);
      }
    };
    swipeListeners.add(onChange);
    onChange(currentSwipe);
    return () => {
      swipeListeners.delete(onChange);
      if (currentSwipe === swipeKey) setCurrentSwipe(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [swipeKey]);

  const releaseCapture = (el: HTMLElement, pointerId: number) => {
    try {
      if (el.hasPointerCapture?.(pointerId)) el.releasePointerCapture(pointerId);
    } catch (err) {
      console.info('[buckru swipe] releasePointerCapture:', err);
    }
  };

  const finishDrag = (e: React.PointerEvent<HTMLDivElement>, canceled: boolean) => {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    dragRef.current = null;
    releaseCapture(e.currentTarget, e.pointerId);
    if (d.axis === 'x') {
      const wasOpen = d.startOffset < 0;
      // Короткий быстрый флик засчитываем как свайп даже до половины ширины.
      const idle = performance.now() - d.lastT > 100;
      const vx = canceled || idle ? 0 : d.vx;
      const flickLeft = vx <= -SWIPE_VEL && d.lastDx <= -SWIPE_FLICK_MIN;
      const flickRight = vx >= SWIPE_VEL && d.lastDx >= SWIPE_FLICK_MIN;
      const shouldOpen = !canceled && !flickRight && (flickLeft || offsetRef.current <= -SWIPE_W / 2);
      suppressClickUntil.current = Date.now() + SWIPE_CLICK_GUARD;
      setDragging(false);
      if (shouldOpen) {
        openRef.current = true;
        setOff(-SWIPE_W);
        setCurrentSwipe(swipeKey);
        if (!wasOpen) haptic('light');
      } else {
        openRef.current = false;
        setOff(0);
        if (currentSwipe === swipeKey) setCurrentSwipe(null);
      }
    } else if (canceled || d.axis === 'y') {
      // Вертикальный скролл или отмена жеста: закрываем открытую строку, скролл не перехватываем.
      suppressClickUntil.current = Date.now() + SWIPE_CLICK_GUARD;
      if (openRef.current) {
        openRef.current = false;
        setDragging(false);
        setOff(0);
        if (currentSwipe === swipeKey) setCurrentSwipe(null);
      }
    }
  };

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (!e.isPrimary) return;
    // Прошлый жест мог потерять pointerup/pointercancel (потеря фокуса,
    // уход указателя за пределы WebView) — сбрасываем хвост, иначе строка
    // перестанет свайпаться до перемонтирования.
    const stale = dragRef.current;
    if (stale) {
      releaseCapture(e.currentTarget, stale.pointerId);
      dragRef.current = null;
      openRef.current = false;
      setDragging(false);
      setOff(0);
      if (currentSwipe === swipeKey) setCurrentSwipe(null);
    }
    const target = e.target as Element | null;
    if (target && typeof target.closest === 'function' && target.closest('button')) return;
    suppressClickUntil.current = 0;
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startOffset: openRef.current ? -SWIPE_W : offsetRef.current,
      axis: null,
      lastX: e.clientX,
      lastT: performance.now(),
      lastDx: 0,
      vx: 0,
    };
    // Мышь/перо захватываем сразу, чтобы pointerup не потерялся за пределами строки.
    // У touch уже есть неявный захват на элементе под пальцем, события всплывают
    // до строки; лишний setPointerCapture не нужен (и именно он раньше ронял жест:
    // перенос захвата с ребёнка на строку рассылал всплывающий lostpointercapture).
    if (e.pointerType !== 'touch') {
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch (err) {
        console.info('[buckru swipe] setPointerCapture:', err);
      }
    }
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;
    if (d.axis === null) {
      if (Math.abs(dx) < SWIPE_SLOP && Math.abs(dy) < SWIPE_SLOP) return;
      if (Math.abs(dy) > Math.abs(dx)) {
        // Вертикальный жест: отменяем свайп, список скроллится нативно.
        d.axis = 'y';
        if (openRef.current) {
          openRef.current = false;
          setDragging(false);
          setOff(0);
          if (currentSwipe === swipeKey) setCurrentSwipe(null);
        }
        return;
      }
      d.axis = 'x';
      setDragging(true);
    }
    if (d.axis !== 'x') return;
    if (currentSwipe && currentSwipe !== swipeKey) setCurrentSwipe(null);
    const now = performance.now();
    const dt = now - d.lastT;
    if (dt > 0) d.vx = (e.clientX - d.lastX) / dt;
    d.lastX = e.clientX;
    d.lastT = now;
    d.lastDx = dx;
    const next = Math.max(-SWIPE_W, Math.min(0, d.startOffset + dx));
    setOff(next);
    if (next < 0 && e.cancelable) e.preventDefault();
  };

  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => finishDrag(e, false);
  const onPointerCancel = (e: React.PointerEvent<HTMLDivElement>) => finishDrag(e, true);
  const onLostPointerCapture = (e: React.PointerEvent<HTMLDivElement>) => {
    // lostpointercapture всплывает: при переносе неявного захвата с дочернего
    // узла на строку событие прилетает от ребёнка — это не потеря жеста.
    if (e.target !== e.currentTarget) return;
    if (dragRef.current?.pointerId === e.pointerId) finishDrag(e, true);
  };

  const onRowClick = (ev: React.MouseEvent<HTMLDivElement>) => {
    if (Date.now() < suppressClickUntil.current) {
      ev.preventDefault();
      ev.stopPropagation();
      return;
    }
    // Тап по открытой строке закрывает свайп, не открывая шторку.
    if (openRef.current || currentSwipe === swipeKey) {
      openRef.current = false;
      dragRef.current = null;
      setDragging(false);
      setOff(0);
      if (currentSwipe === swipeKey) setCurrentSwipe(null);
      return;
    }
    onOpen?.(e.id);
  };

  const onDeleteClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    openRef.current = false;
    dragRef.current = null;
    setDragging(false);
    setOff(0);
    setCurrentSwipe(null);
    onDelete();
  };

  return (
    <div className="swipe-wrap" data-swipe-key={swipeKey}>
      <button
        type="button"
        className={'swipe-del' + (offset < 0 ? ' open' : '')}
        aria-label="Удалить"
        aria-hidden={offset === 0}
        tabIndex={offset === 0 ? -1 : 0}
        onClick={onDeleteClick}
      >Удалить</button>
      <div className={'swipe-content' + (dragging ? ' dragging' : '')} style={{ transform: `translateX(${offset}px)` }}>
        <div
          className="payrow"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerCancel}
          onLostPointerCapture={onLostPointerCapture}
          onClick={onRowClick}
        >
          <RowContent S={S} e={e} withBtn={withBtn} seriesLabel={seriesLabel} showDate={showDate} metaPrefix={metaPrefix} />
        </div>
      </div>
    </div>
  );
}

export default function EvRow({ S, e, withBtn, onOpen, seriesLabel, showDate = true, metaPrefix, swipeKey, onDelete }: {
  S: State; e: EventItem; withBtn?: boolean; onOpen?: (id: string) => void;
  seriesLabel?: string | null; showDate?: boolean; metaPrefix?: string; swipeKey?: string; onDelete?: () => void;
}) {
  if (swipeKey && onDelete) {
    return <SwipeRow S={S} e={e} withBtn={withBtn} onOpen={onOpen} seriesLabel={seriesLabel} showDate={showDate} metaPrefix={metaPrefix} swipeKey={swipeKey} onDelete={onDelete} />;
  }
  return (
    <div className="payrow" onClick={() => onOpen?.(e.id)}>
      <RowContent S={S} e={e} withBtn={withBtn} seriesLabel={seriesLabel} showDate={showDate} metaPrefix={metaPrefix} />
    </div>
  );
}
