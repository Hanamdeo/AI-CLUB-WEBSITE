'use client';

import React, { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';

/**
 * MobileTriangleTransition
 *
 * Mobile-only navbar tab transition that loads the next page using two sleek
 * full-screen right triangles sweeping inward from opposite diagonal corners:
 *   - Top-Left triangle:     polygon(0 0, 100% 0, 0 100%)
 *   - Bottom-Right triangle: polygon(100% 100%, 100% 0, 0 100%)
 *
 * Meets at a crisp luminous diagonal seam while Next.js swaps the route, then
 * parts smoothly back open to reveal the newly loaded page.
 */
export default function MobileTriangleTransition() {
  const pathname = usePathname();
  // phase: 'idle' | 'closing' | 'hold' | 'opening'
  const [phase, setPhase] = useState('idle');
  const [targetLabel, setTargetLabel] = useState('');
  const [seamStyle, setSeamStyle] = useState({ angle: -45, len: 1000 });
  const pendingPathRef = useRef(null);
  const timersRef = useRef([]);
  const lastPathRef = useRef(pathname);

  const clearTimers = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  };

  const schedule = (fn, ms) => {
    const id = window.setTimeout(fn, ms);
    timersRef.current.push(id);
    return id;
  };

  const beginReveal = () => {
    clearTimers();
    pendingPathRef.current = null;
    setPhase('opening');
    schedule(() => {
      setPhase('idle');
      setTargetLabel('');
    }, 780);
  };

  useEffect(() => {
    const onNavigate = (e) => {
      if (typeof window === 'undefined') return;
      if (window.innerWidth >= 768) return;
      if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

      const { href, label } = e.detail || {};
      if (!href || href === lastPathRef.current) return;

      clearTimers();
      pendingPathRef.current = href;
      setSeamStyle({
        angle: -(Math.atan2(window.innerHeight, window.innerWidth) * 180) / Math.PI,
        len: Math.hypot(window.innerWidth, window.innerHeight) + 20,
      });
      setTargetLabel(label || '');
      setPhase('closing');

      // Once triangles lock together, hold briefly while route renders
      schedule(() => {
        setPhase((prev) => (prev === 'closing' ? 'hold' : prev));
      }, 580);

      // Guaranteed failsafe reveal so triangles never stay stuck over the page
      schedule(() => {
        if (pendingPathRef.current) {
          beginReveal();
        }
      }, 1900);
    };

    window.addEventListener('mobile-triangle-navigate', onNavigate);
    return () => {
      window.removeEventListener('mobile-triangle-navigate', onNavigate);
      clearTimers();
    };
  }, []);

  // When Next.js finishes switching pathname, part the two triangles smoothly open
  useEffect(() => {
    if (pathname === lastPathRef.current) return;
    lastPathRef.current = pathname;

    if (phase === 'closing' || phase === 'hold') {
      // Wait long enough for both triangles to kiss and display the route badge before parting
      const waitMs = phase === 'closing' ? 460 : 260;
      clearTimers();
      schedule(() => {
        beginReveal();
      }, waitMs);
    }
  }, [pathname, phase]);

  if (phase === 'idle') return null;

  const isClosed = phase === 'closing' || phase === 'hold';
  const showSeam = phase === 'closing' || phase === 'hold';

  return (
    <div
      aria-hidden="true"
      className="mobile-tri-transition fixed inset-0 z-[90] md:hidden pointer-events-none overflow-hidden"
      data-phase={phase}
    >
      {/* Triangle 1 — Top-Left Diagonal Panel */}
      <div
        className={`mobile-tri-panel mobile-tri-panel--tl ${
          isClosed ? 'is-closed' : 'is-opening'
        }`}
      >
        <div className="mobile-tri-grid" />
        <div className="mobile-tri-glow mobile-tri-glow--tl" />
      </div>

      {/* Triangle 2 — Bottom-Right Diagonal Panel */}
      <div
        className={`mobile-tri-panel mobile-tri-panel--br ${
          isClosed ? 'is-closed' : 'is-opening'
        }`}
      >
        <div className="mobile-tri-grid" />
        <div className="mobile-tri-glow mobile-tri-glow--br" />
      </div>

      {/* Luminous Diagonal Seam Line running exactly from bottom-left to top-right */}
      <div
        className={`mobile-tri-seam ${showSeam ? 'is-lit' : ''}`}
        style={{
          width: `${seamStyle.len.toFixed(0)}px`,
          transform: `translate(-50%, -50%) rotate(${seamStyle.angle.toFixed(2)}deg) scaleX(${showSeam ? 1 : 0})`,
        }}
      />

      {/* Minimal Centered Target Route Badge during seam lock */}
      {targetLabel && (
        <div className={`mobile-tri-badge ${showSeam ? 'is-visible' : ''}`}>
          <span className="w-1.5 h-1.5 rounded-full bg-[#7DD3FC] shadow-[0_0_8px_#38BDF8]" />
          <span>{targetLabel}</span>
        </div>
      )}
    </div>
  );
}
