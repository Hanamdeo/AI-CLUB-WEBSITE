'use client';

import React, { useEffect, useState, useCallback, useRef } from 'react';
import { clamp, lerp, easeOutCubic } from './mobileMath';
import MobileDeckFolder from './MobileDeckFolder';

const STACK_CONTAINER_SELECTOR = 'main div, main section';
const SKIP_TAG_SET = new Set(['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON', 'LABEL', 'IMG', 'SVG', 'HEADER', 'FOOTER', 'NAV']);

function isInsideExcludedChrome(el) {
  let node = el;
  while (node && node !== document.body) {
    const tag = node.tagName;
    if (tag === 'HEADER' || tag === 'FOOTER' || tag === 'NAV' || tag === 'FORM') {
      return true;
    }
    const cls = typeof node.className === 'string' ? node.className : '';
    if (cls.includes('fixed') || cls.includes('overflow-x-auto') || cls.includes('modal')) {
      return true;
    }
    if (node.getAttribute?.('role') === 'dialog' || node.getAttribute?.('role') === 'tablist') {
      return true;
    }
    node = node.parentElement;
  }
  return false;
}

function isCandidateCard(el, parentWidth) {
  if (!el || SKIP_TAG_SET.has(el.tagName)) return false;
  if (el.getAttribute?.('aria-hidden') === 'true') return false;

  const rect = el.getBoundingClientRect();
  if (rect.width < Math.max(170, parentWidth * 0.64) || rect.height < 78) return false;
  // Avoid wrapping gigantic full-page sections as single cards
  if (rect.height > window.innerHeight * 2.6) return false;

  const cls = typeof el.className === 'string' ? el.className : '';
  const hasRoundedBox = /rounded-(lg|xl|2xl|3xl)/.test(cls);
  const hasCardBgOrBorder =
    /bg-\[#|bg-black|bg-gradient|bg-white\/\[0\.0|glass-card|glass-panel|solo-leveling-card/.test(cls) ||
    /\bborder\b/.test(cls);

  if (hasRoundedBox && hasCardBgOrBorder) return true;

  // Support editorial portrait cards (e.g., CadreOrganicCard on /team)
  if (el.querySelector?.('img') && rect.height >= 160 && /flex-col/.test(cls)) {
    return true;
  }

  return false;
}

function hasAncestorInSet(el, set) {
  let p = el.parentElement;
  while (p && p !== document.body) {
    if (set.has(p)) return true;
    p = p.parentElement;
  }
  return false;
}

function discoverStackGroups(mainEl) {
  const containers = mainEl.querySelectorAll(STACK_CONTAINER_SELECTOR);
  const usedCards = new Set();
  const groups = [];

  for (let i = 0; i < containers.length; i++) {
    const container = containers[i];
    if (isInsideExcludedChrome(container)) continue;

    const cCls = typeof container.className === 'string' ? container.className : '';
    const isVerticalStack =
      /\bspace-y-/.test(cCls) ||
      (/\bgrid\b/.test(cCls) && /\bgrid-cols-1\b/.test(cCls)) ||
      (/\bflex\b/.test(cCls) && /\bflex-col\b/.test(cCls));

    if (!isVerticalStack) continue;

    const cRect = container.getBoundingClientRect();
    if (cRect.width < 200) continue;

    const children = Array.from(container.children).filter(
      (child) =>
        !usedCards.has(child) &&
        !hasAncestorInSet(child, usedCards) &&
        isCandidateCard(child, cRect.width)
    );

    if (children.length < 2) continue;

    // Confirm children truly flow in a single vertical column (not side-by-side)
    let isSingleColumn = true;
    for (let k = 1; k < children.length; k++) {
      const prevR = children[k - 1].getBoundingClientRect();
      const curR = children[k].getBoundingClientRect();
      if (Math.abs(curR.top - prevR.top) < 16) {
        isSingleColumn = false;
        break;
      }
    }
    if (!isSingleColumn) continue;

    children.forEach((child) => usedCards.add(child));
    groups.push({ container, cards: children });
  }

  // Also capture standalone panel cards across the page (single cards per section)
  const mainWidth = mainEl.getBoundingClientRect().width || window.innerWidth;
  const standalone = [];
  const allCandidates = mainEl.querySelectorAll('section, div');
  for (let i = 0; i < allCandidates.length; i++) {
    const el = allCandidates[i];
    if (usedCards.has(el) || hasAncestorInSet(el, usedCards)) continue;
    if (isInsideExcludedChrome(el)) continue;
    if (!isCandidateCard(el, mainWidth * 0.85)) continue;
    // Skip wrappers that already contain multiple discovered cards
    const containsUsed = Array.from(usedCards).some((c) => el.contains(c));
    if (containsUsed) continue;
    usedCards.add(el);
    standalone.push(el);
  }

  if (standalone.length >= 2) {
    groups.push({ container: mainEl, cards: standalone, isVirtual: true });
  }

  return groups;
}

function extractPanelMeta(el, idx, pathname) {
  const heading = el.querySelector?.('h1, h2, h3, h4');
  const titleText = heading?.textContent?.replace(/\s+/g, ' ').trim();

  const para = el.querySelector?.('p');
  const subText = para?.textContent?.replace(/\s+/g, ' ').trim();

  const fallbackPage =
    pathname && pathname !== '/'
      ? pathname.replace(/^\//, '').split('/')[0].toUpperCase()
      : 'PANEL';

  return {
    id: `panel-${idx}-${(titleText || fallbackPage).slice(0, 18).replace(/\W+/g, '-').toLowerCase()}`,
    tag: `${String(idx + 1).padStart(2, '0')} · ${fallbackPage}`,
    title: titleText ? titleText.slice(0, 48) : `Panel ${idx + 1}`,
    subtitle: subText ? subText.slice(0, 78) : '',
    el,
  };
}

/**
 * MobileCardStack
 *
 * Applies buttery, GPU-composited sticky card stacking across every mobile subpage
 * (/about, /events, /projects, /research, /gallery, /team, /blog, /news, /join, etc.):
 *   - Zero tilt — strictly flat, crisp stacked deck layers
 *   - Every panel slides in cleanly from alternating Left / Right on first load
 *   - Scrolling UP gently tucks the deck toward the side-edge folder widget (MobileDeckFolder)
 *   - Tapping the folder widget opens a phone-style Recent Tabs switcher for the page
 */
export default function MobileCardStack({ pathname }) {
  const [deckPanels, setDeckPanels] = useState([]);
  const [activePanelIndex, setActivePanelIndex] = useState(0);
  const managedElsRef = useRef([]);

  const handleSelectPanel = useCallback((panel, idx) => {
    const el = panel?.el || managedElsRef.current[idx];
    if (!el) return;
    // Measure document top cleanly even if currently sticky/transformed
    const curTop = el.getBoundingClientRect().top + window.scrollY;
    window.scrollTo({
      top: Math.max(0, curTop - 88),
      behavior: 'smooth',
    });
    setActivePanelIndex(idx);
  }, []);

  useEffect(() => {
    const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;
    const mqReduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (!isMobile) return undefined;

    const mainEl = document.querySelector('main');
    if (!mainEl) return undefined;

    document.body.classList.add('has-mobile-stack');

    let groups = [];
    let managedCards = [];
    let rafId = 0;
    let measureRaf = 0;
    let reducedMotion = mqReduced.matches;
    let foldClearTimer = 0;
    let lastScrollY = window.scrollY || 0;
    let isFoldingUp = false;
    const enteredSet = new WeakSet();
    let slideObserver = null;

    const onReducedChange = (e) => {
      reducedMotion = e.matches;
      scheduleScrollUpdate();
    };
    mqReduced.addEventListener('change', onReducedChange);

    const clearCardStyles = (el) => {
      if (!el) return;
      el.classList.remove(
        'mobile-stack-card',
        'mobile-stack-card--solid',
        'is-folding-edge'
      );
      el.style.position = '';
      el.style.top = '';
      el.style.zIndex = '';
      el.style.transform = '';
      el.style.opacity = '';
      el.style.transformOrigin = '';
      el.style.willChange = '';
    };

    const clearGroupStyles = (group) => {
      if (!group.isVirtual) {
        group.container.classList.remove('mobile-stack-group');
      }
      group.cards.forEach((c) => clearCardStyles(c.el));
    };

    const markEntered = (el, delayMs = 0) => {
      if (!el || enteredSet.has(el)) return;
      enteredSet.add(el);
      if (delayMs > 0 && !reducedMotion) {
        el.style.transitionDelay = `${delayMs}ms`;
        window.setTimeout(() => {
          el.style.transitionDelay = '';
        }, delayMs + 600);
      }
      el.setAttribute('data-panel-entered', 'true');
    };

    const setupSlideObserver = (allEntries) => {
      if (slideObserver) slideObserver.disconnect();
      if (reducedMotion || typeof IntersectionObserver === 'undefined') {
        allEntries.forEach((item) => markEntered(item.el));
        return;
      }

      slideObserver = new IntersectionObserver(
        (observerEntries) => {
          observerEntries.forEach((entry) => {
            if (entry.isIntersecting) {
              markEntered(entry.target);
              slideObserver?.unobserve(entry.target);
            }
          });
        },
        { threshold: 0.06, rootMargin: '0px 0px -18px 0px' }
      );

      const vpH = window.visualViewport?.height || window.innerHeight;
      let initialStagger = 0;

      allEntries.forEach((item) => {
        if (enteredSet.has(item.el)) {
          item.el.setAttribute('data-panel-entered', 'true');
          return;
        }
        const rect = item.el.getBoundingClientRect();
        if (rect.top < vpH * 0.96 && rect.bottom > 0) {
          // Stagger panels already on-screen cleanly from alternating left/right
          const delay = Math.min(280, initialStagger * 75);
          initialStagger += 1;
          window.requestAnimationFrame(() => markEntered(item.el, delay));
        } else {
          slideObserver.observe(item.el);
        }
      });
    };

    const setupGroups = () => {
      groups.forEach(clearGroupStyles);
      groups = [];
      managedCards = [];

      const vpH = window.visualViewport?.height || window.innerHeight;
      const found = discoverStackGroups(mainEl);

      // Sort panels globally top-to-bottom for consistent left/right alternation and deck order
      let globalIdx = 0;
      const allMeta = [];

      found.forEach(({ container, cards, isVirtual }) => {
        if (!isVirtual) {
          container.classList.add('mobile-stack-group');
        }
        const entries = cards.map((el, idx) => {
          const rect = el.getBoundingClientRect();
          const maxReadableH = vpH - 112;
          const cascade = Math.min(idx, 4) * 10;
          const pinTop =
            rect.height <= maxReadableH
              ? Math.round(82 + cascade)
              : Math.round(vpH - rect.height - 20);

          const cls = typeof el.className === 'string' ? el.className : '';
          const needsBacking = !/bg-\[#|bg-black|bg-gradient|glass-card|glass-panel/.test(cls);

          el.classList.add('mobile-stack-card');
          if (needsBacking) el.classList.add('mobile-stack-card--solid');
          el.style.position = 'sticky';
          el.style.top = `${pinTop}px`;
          el.style.zIndex = String(2 + idx);
          el.style.transformOrigin = '50% 0%';

          // First-load alternating Left / Right slide direction
          const dir = globalIdx % 2 === 0 ? 'left' : 'right';
          el.setAttribute('data-panel-slide', dir);
          if (!enteredSet.has(el)) {
            el.setAttribute('data-panel-entered', 'false');
          }

          allMeta.push(extractPanelMeta(el, globalIdx, pathname));
          globalIdx += 1;

          return {
            el,
            pinTop,
            height: rect.height,
            globalIdx: globalIdx - 1,
            lastKey: '',
          };
        });

        groups.push({ container, cards: entries, isVirtual });
        managedCards.push(...entries);
      });

      managedElsRef.current = managedCards.map((c) => c.el);
      setDeckPanels(allMeta);
      setupSlideObserver(managedCards);
      updateStackVisuals();
    };

    const updateStackVisuals = () => {
      rafId = 0;
      const vpH = window.visualViewport?.height || window.innerHeight;
      const focusY = vpH * 0.42;

      let closestIdx = 0;
      let closestDist = Infinity;

      for (let g = 0; g < groups.length; g++) {
        const list = groups[g].cards;
        for (let i = 0; i < list.length; i++) {
          const item = list[i];
          const next = list[i + 1];
          const rect = item.el.getBoundingClientRect();
          const dist = Math.abs(rect.top + rect.height * 0.35 - focusY);
          if (dist < closestDist) {
            closestDist = dist;
            closestIdx = item.globalIdx;
          }

          // Subtle fold nudge toward side folder widget when scrolling up
          if (isFoldingUp && rect.top < vpH * 0.72 && rect.bottom > 60) {
            item.el.classList.add('is-folding-edge');
          } else {
            item.el.classList.remove('is-folding-edge');
          }

          if (!next || reducedMotion || !enteredSet.has(item.el)) {
            if (item.lastKey !== 'rest' && enteredSet.has(item.el)) {
              item.lastKey = 'rest';
              item.el.style.transform = '';
              item.el.style.opacity = '';
            }
            continue;
          }

          const nextTop = next.el.getBoundingClientRect().top;
          const startOverlap = Math.min(vpH * 0.92, item.pinTop + Math.min(item.height, vpH * 0.65));
          const endOverlap = Math.max(next.pinTop, item.pinTop + 16);
          const span = Math.max(120, startOverlap - endOverlap);
          const raw = clamp((startOverlap - nextTop) / span, 0, 1);
          const ease = easeOutCubic(raw);

          const scale = lerp(1, 0.94, ease);
          const isBuried = i < closestIdx - 1;
          const op = isBuried ? 0 : lerp(1, 0.60, ease);
          const lift = lerp(0, -6, ease);

          const qScale = Math.round(scale * 1000) / 1000;
          const qOp = Math.round(op * 100) / 100;
          const key = `${qScale}|${qOp}`;

          if (item.lastKey !== key) {
            item.lastKey = key;
            if (raw <= 0.005) {
              item.el.style.transform = '';
              item.el.style.opacity = '';
              item.el.style.willChange = '';
            } else {
              item.el.style.willChange = 'transform, opacity';
              item.el.style.transform = `translate3d(0, ${lift.toFixed(1)}px, 0) scale3d(${qScale}, ${qScale}, 1)`;
              item.el.style.opacity = qOp.toFixed(2);
            }
          }
        }
      }

      setActivePanelIndex((prev) => (prev !== closestIdx ? closestIdx : prev));
    };

    const scheduleScrollUpdate = () => {
      const y = window.scrollY || document.documentElement.scrollTop || 0;
      const dy = y - lastScrollY;
      lastScrollY = y;

      if (dy < -3 && y > 100) {
        isFoldingUp = true;
        if (foldClearTimer) window.clearTimeout(foldClearTimer);
        foldClearTimer = window.setTimeout(() => {
          isFoldingUp = false;
          if (!rafId) rafId = requestAnimationFrame(updateStackVisuals);
        }, 260);
      } else if (dy > 8) {
        isFoldingUp = false;
      }

      if (rafId) return;
      rafId = requestAnimationFrame(updateStackVisuals);
    };

    const scheduleSetup = () => {
      if (measureRaf) return;
      measureRaf = requestAnimationFrame(() => {
        measureRaf = 0;
        if (window.innerWidth >= 768) {
          groups.forEach(clearGroupStyles);
          groups = [];
          managedCards = [];
          setDeckPanels([]);
          document.body.classList.remove('has-mobile-stack');
          return;
        }
        document.body.classList.add('has-mobile-stack');
        setupGroups();
      });
    };

    // Wait briefly for client-hydrated data & diagonal triangle reveal to start
    const initTimer = window.setTimeout(setupGroups, 90);

    window.addEventListener('scroll', scheduleScrollUpdate, { passive: true });
    window.addEventListener('resize', scheduleSetup, { passive: true });
    window.visualViewport?.addEventListener('resize', scheduleSetup);

    const observer = new MutationObserver((mutations) => {
      const structural = mutations.some(
        (m) => m.type === 'childList' && (m.addedNodes.length > 0 || m.removedNodes.length > 0)
      );
      if (structural) {
        scheduleSetup();
      }
    });
    observer.observe(mainEl, { childList: true, subtree: true });

    return () => {
      window.clearTimeout(initTimer);
      if (foldClearTimer) window.clearTimeout(foldClearTimer);
      if (rafId) cancelAnimationFrame(rafId);
      if (measureRaf) cancelAnimationFrame(measureRaf);
      window.removeEventListener('scroll', scheduleScrollUpdate);
      window.removeEventListener('resize', scheduleSetup);
      window.visualViewport?.removeEventListener('resize', scheduleSetup);
      mqReduced.removeEventListener('change', onReducedChange);
      if (slideObserver) slideObserver.disconnect();
      observer.disconnect();
      groups.forEach(clearGroupStyles);
      document.body.classList.remove('has-mobile-stack');
    };
  }, [pathname]);

  const deckLabel =
    pathname && pathname !== '/'
      ? `${pathname.replace(/^\//, '').split('/')[0].toUpperCase()} DECK`
      : 'PANEL DECK';

  return (
    <MobileDeckFolder
      panels={deckPanels}
      activeIndex={activePanelIndex}
      onSelectPanel={handleSelectPanel}
      deckLabel={deckLabel}
      side="right"
    />
  );
}
