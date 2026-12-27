'use client';

import React, { useEffect, useState, useRef, useCallback } from 'react';
import { FolderKanban, X, Layers, ChevronRight } from 'lucide-react';

/**
 * MobileDeckFolder
 *
 * Docked side-edge folder widget for mobile stacked panels:
 *   - As the user scrolls UP, stacked panels fold visually into this side widget tab
 *     (compact glass tab docked cleanly on the right edge of the device)
 *   - Tapping the widget opens a phone-style "Recent Tabs" overlapping card deck view
 *     so users can browse and jump straight to any panel on the page
 */
export default function MobileDeckFolder({
  panels = [],
  activeIndex = 0,
  onSelectPanel,
  deckLabel = 'PANEL DECK',
  side = 'right',
  hidden = false,
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [isFolderActive, setIsFolderActive] = useState(false);
  const [foldPulseKey, setFoldPulseKey] = useState(0);
  const [lastFoldTime, setLastFoldTime] = useState(0);
  const lastScrollYRef = useRef(0);
  const upAccumRef = useRef(0);
  const activeCardRef = useRef(null);
  const foldTimerRef = useRef(null);

  // Detect upward scrolling to fold stacked panels into the side folder widget
  useEffect(() => {
    if (typeof window === 'undefined' || panels.length < 2) return undefined;

    lastScrollYRef.current = window.scrollY || 0;

    const onScroll = () => {
      const y = window.scrollY || document.documentElement.scrollTop || 0;
      const dy = y - lastScrollYRef.current;
      lastScrollYRef.current = y;

      if (dy < -2 && y > 90) {
        upAccumRef.current += Math.abs(dy);
        if (upAccumRef.current >= 22) {
          upAccumRef.current = 0;
          setIsFolderActive(true);
          const now = Date.now();
          if (now - lastFoldTime > 650) {
            setLastFoldTime(now);
            setFoldPulseKey((k) => k + 1);
          }
          if (foldTimerRef.current) window.clearTimeout(foldTimerRef.current);
          foldTimerRef.current = window.setTimeout(() => {
            setIsFolderActive(false);
          }, 2600);
        }
      } else if (dy > 14) {
        upAccumRef.current = 0;
      }
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (foldTimerRef.current) window.clearTimeout(foldTimerRef.current);
    };
  }, [panels.length, lastFoldTime]);

  // Lock body scroll & support Escape when the Recent Tabs deck view is open
  useEffect(() => {
    if (!isOpen) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKey = (e) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    window.addEventListener('keydown', onKey);

    // Center the active tab card inside the deck scroller
    const focusTimer = window.setTimeout(() => {
      activeCardRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }, 60);

    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen]);

  const handleOpen = useCallback(() => {
    setIsOpen(true);
    setIsFolderActive(false);
  }, []);

  const handleClose = useCallback(() => {
    setIsOpen(false);
  }, []);

  const handlePick = useCallback(
    (panel, idx) => {
      setIsOpen(false);
      onSelectPanel?.(panel, idx);
    },
    [onSelectPanel]
  );

  if (hidden || panels.length < 2) return null;

  const safeActive = Math.max(0, Math.min(panels.length - 1, activeIndex));
  const isLeft = side === 'left';

  return (
    <>
      {/* 1. Compact Side-Edge Folder Widget Tab */}
      {!isOpen && (
        <button
          key={foldPulseKey}
          type="button"
          onClick={handleOpen}
          aria-label={`Open ${deckLabel} recent panels switcher (${safeActive + 1} of ${panels.length})`}
          className={`mobile-folder-widget fixed z-40 top-[64%] -translate-y-1/2 flex flex-col items-center justify-center gap-1.5 py-3 px-2 min-w-[44px] min-h-[76px] bg-[#0B1015] border border-white/[0.18] text-white shadow-[0_12px_32px_rgba(0,0,0,0.78)] active:scale-95 transition-all cursor-pointer pointer-events-auto select-none ${
            isLeft
              ? 'left-0 rounded-r-2xl border-l-0'
              : 'right-0 rounded-l-2xl border-r-0'
          } ${isFolderActive ? 'is-folded-in' : 'is-docked'}`}
        >
          {/* Mini layered stacked folder icon */}
          <span className="relative flex items-center justify-center w-6 h-6">
            <span
              className="absolute -top-0.5 w-4 h-4 rounded-[4px] border border-white/25 bg-white/[0.06] -rotate-6"
              aria-hidden="true"
            />
            <span
              className="relative flex items-center justify-center w-5 h-5 rounded-[5px] border border-[#7DD3FC]/55 bg-[#0E1822]"
              aria-hidden="true"
            >
              <FolderKanban className="w-3 h-3 text-[#BAE6FD]" />
            </span>
          </span>

          {/* Active / total counter */}
          <span className="font-mono text-[9px] font-bold tracking-wider leading-none text-white/95 tnum">
            {safeActive + 1}/{panels.length}
          </span>

          {/* Micro accent rail showing fold cue */}
          <span
            aria-hidden="true"
            className={`w-3.5 h-[2px] rounded-full transition-colors ${
              isFolderActive
                ? 'bg-[#7DD3FC] shadow-[0_0_8px_#38BDF8]'
                : 'bg-white/30'
            }`}
          />
        </button>
      )}

      {/* 2. Phone-Style "Recent Tabs" Overlapping Deck Overlay */}
      {isOpen && (
        <div
          className="mobile-recents-overlay fixed inset-0 z-[85] flex flex-col bg-[#04070B]/95 pointer-events-auto select-none"
          role="dialog"
          aria-modal="true"
          aria-label="Stacked panels switcher"
          onClick={handleClose}
        >
          {/* Soft overhead atmospheric glow */}
          <div
            aria-hidden="true"
            className="absolute inset-x-0 top-0 h-56 pointer-events-none bg-[radial-gradient(ellipse_75%_65%_at_50%_0%,rgba(56,189,248,0.16),rgba(162,178,159,0.06)_48%,transparent_80%)]"
          />

          {/* Top Bar */}
          <div
            className="relative z-10 flex items-center justify-between px-5 pt-5 pb-3 border-b border-white/[0.08]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-white/[0.06] border border-white/[0.14] flex items-center justify-center">
                <Layers className="w-4 h-4 text-[#BAE6FD]" />
              </div>
              <div className="flex flex-col">
                <span className="font-mono text-[10px] tracking-[0.20em] uppercase text-[#BAE6FD] font-semibold leading-tight">
                  {deckLabel}
                </span>
                <span className="font-mono text-[10px] text-slate-400 tnum">
                  {panels.length} stacked panels · recent view
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={handleClose}
              aria-label="Close panel switcher"
              className="w-11 h-11 rounded-xl bg-white/[0.06] border border-white/[0.14] flex items-center justify-center text-white active:scale-95 transition-transform cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Scrollable Overlapping Phone-Recents Card Stack */}
          <div
            className="relative z-10 flex-1 overflow-y-auto px-5 pt-6 pb-28 no-scrollbar"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-col max-w-[400px] mx-auto">
              {panels.map((panel, idx) => {
                const isActive = idx === safeActive;
                const offsetX = idx % 2 === 0 ? -4 : 4;
                const overlapClass = idx === 0 ? '' : '-mt-7';
                const delayMs = Math.min(idx * 45, 360);

                return (
                  <button
                    key={panel.id || idx}
                    ref={isActive ? activeCardRef : null}
                    type="button"
                    onClick={() => handlePick(panel, idx)}
                    style={{
                      zIndex: 10 + idx,
                      animationDelay: `${delayMs}ms`,
                      transform: `translate3d(${offsetX}px, 0, 0)`,
                    }}
                    className={`mobile-recents-card ${overlapClass} group relative w-full text-left rounded-2xl p-4 min-h-[118px] flex flex-col justify-between transition-transform active:scale-[0.98] cursor-pointer ${
                      isActive
                        ? 'bg-[#101922] border border-[#7DD3FC]/55 shadow-[0_-10px_28px_rgba(0,0,0,0.68),0_0_24px_rgba(56,189,248,0.16)]'
                        : 'bg-[#0B1015] border border-white/[0.14] shadow-[0_-10px_26px_rgba(0,0,0,0.72)]'
                    }`}
                  >
                    {/* Card Header Chrome (looks like an app card in phone Recents) */}
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ${
                            isActive
                              ? 'bg-[#7DD3FC] shadow-[0_0_8px_#38BDF8]'
                              : 'bg-white/30'
                          }`}
                        />
                        <span className="font-mono text-[10px] tracking-[0.16em] uppercase text-slate-300 truncate">
                          {panel.tag || `PANEL ${String(idx + 1).padStart(2, '0')}`}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {isActive && (
                          <span className="px-1.5 py-0.5 rounded bg-[#7DD3FC]/15 border border-[#7DD3FC]/35 font-mono text-[8px] tracking-widest uppercase text-[#BAE6FD]">
                            ACTIVE
                          </span>
                        )}
                        <span className="font-mono text-[10px] font-bold text-white/55 tnum">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                      </div>
                    </div>

                    {/* Preview Title & Snippet */}
                    <div className="flex items-end justify-between gap-3">
                      <div className="min-w-0">
                        <div className="font-display font-bold text-base text-white leading-snug line-clamp-1">
                          {panel.title || `Section ${idx + 1}`}
                        </div>
                        {panel.subtitle && (
                          <div className="text-xs text-slate-400 leading-relaxed line-clamp-1 mt-0.5">
                            {panel.subtitle}
                          </div>
                        )}
                      </div>

                      <ChevronRight
                        className={`w-4 h-4 shrink-0 transition-transform group-active:translate-x-0.5 ${
                          isActive ? 'text-[#BAE6FD]' : 'text-white/40'
                        }`}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Bottom Action Bar */}
          <div
            className="relative z-20 flex items-center justify-center px-5 py-4 border-t border-white/[0.08] bg-[#04070B]/95"
            style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom, 1rem))' }}
            onClick={(e) => e.stopPropagation()}
          >
            <span className="font-mono text-[10px] tracking-[0.20em] uppercase text-slate-400">
              TAP ANY CARD TO JUMP · {panels.length} STACKED
            </span>
          </div>
        </div>
      )}
    </>
  );
}
