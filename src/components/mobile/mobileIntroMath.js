/**
 * Pure timing & stage helpers for the mobile robot-eye spiral portal intro
 * and the layered post-portal website reveal sequence:
 *   Act 1: Desktop robot greets visitor & opens optic iris
 *   Act 2: Exponential zoom straight into the robot's right eye
 *   Act 3: Flight through a twisting spiral portal of lit-up circuits
 *   Act 4: Website reveal -> Card Shadows -> Text Shadows -> ASCII Decode -> Live Text
 */

export const PORTAL_TIMELINE = {
  robotHoldEnd: 0.78,
  zoomStart: 0.78,
  zoomEnd: 1.48,
  portalFadeInStart: 1.02,
  portalFadeInEnd: 1.38,
  portalOpenAt: 2.28,
  exitStart: 2.28,
  exitEnd: 2.76,
};

export const REVEAL_DURATION_SEC = 1.65;

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

export function easeInCubic(t) {
  const c = clamp01(t);
  return c * c * c;
}

export function easeOutCubic(t) {
  const c = clamp01(t);
  return 1 - Math.pow(1 - c, 3);
}

export function easeInOutCubic(t) {
  const c = clamp01(t);
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
}

/**
 * Compute continuous overlay animation metrics for elapsed time `t` (seconds).
 */
export function samplePortalIntro(t) {
  const time = Math.max(0, t);
  const {
    robotHoldEnd,
    zoomStart,
    zoomEnd,
    portalFadeInStart,
    portalFadeInEnd,
    exitStart,
    exitEnd,
  } = PORTAL_TIMELINE;

  // Eye blink pulse around 0.34s -> 0.44s
  let blinkScale = 1;
  if (time >= 0.34 && time <= 0.44) {
    const u = (time - 0.34) / 0.10;
    blinkScale = u < 0.5 ? 1 - 0.92 * (u * 2) : 0.08 + 0.92 * ((u - 0.5) * 2);
  }

  // Optic iris awakening on the robot's right eye (0.44s -> 0.78s)
  const irisWake = clamp01((time - 0.44) / 0.32);

  // Zoom progress (0 -> 1 across zoomStart..zoomEnd)
  const zoomRaw = clamp01((time - zoomStart) / (zoomEnd - zoomStart));
  const zoomPull = easeInOutCubic(clamp01(zoomRaw / 0.75));
  // Smooth exponential scale surge diving straight through the eye lens
  const zoomScale = 1 + Math.pow(zoomRaw, 2.7) * 34;

  // Robot layer fades away smoothly right after the portal aperture swallows the screen
  const robotOpacity = 1 - clamp01((time - 1.24) / 0.24);

  // Portal visibility ramps in clipped to an expanding circle centered on the eye
  const portalIn = easeOutCubic(
    clamp01((time - portalFadeInStart) / (portalFadeInEnd - portalFadeInStart))
  );

  // Exit bloom & fade-out opening onto the card shadows
  const exitT = clamp01((time - exitStart) / (exitEnd - exitStart));
  const portalExit = easeInCubic(exitT);
  const overlayOpacity = 1 - easeOutCubic(clamp01((exitT - 0.10) / 0.90));

  // Tunnel rush speed accelerates smoothly into the climax
  const tunnelTime = Math.max(0, time - portalFadeInStart);
  const warpBoost = 1 + Math.pow(clamp01((time - portalFadeInStart) / 1.25), 2) * 2.4;

  return {
    time,
    blinkScale,
    irisWake,
    zoomRaw,
    zoomPull,
    zoomScale,
    robotOpacity,
    portalIn,
    portalExit,
    overlayOpacity,
    tunnelTime,
    warpBoost,
    shouldOpenWebsite: time >= exitStart,
    isDone: time >= exitEnd,
  };
}

/**
 * Map normalized post-portal reveal progress [0..1] into the discrete layered
 * website materialization stage requested for mobile:
 *   - 'hidden'      : p <= 0.005 (waiting behind the spiral portal)
 *   - 'card-shadow' : 0.005 < p < 0.34 (only dark floating card silhouettes/shadows)
 *   - 'text-shadow' : 0.34 <= p < 0.62 (ghostly text shadows emerge inside the cards)
 *   - 'ascii'       : 0.62 <= p < 0.90 (lit ASCII code scrambles & decodes left-to-right)
 *   - 'settling'    : 0.90 <= p < 0.995 (decoded copy cross-fades cleanly to final colors)
 *   - 'done'        : p >= 0.995 (normal interactive state restored)
 */
export function computeRevealStage(progress) {
  const p = clamp01(progress);
  if (p <= 0.005) return 'hidden';
  if (p < 0.34) return 'card-shadow';
  if (p < 0.62) return 'text-shadow';
  if (p < 0.90) return 'ascii';
  if (p < 0.995) return 'settling';
  return 'done';
}

/**
 * Compute per-card reveal progress with subtle top-to-bottom stagger so
 * hero cards cascade cleanly without dragging out the sequence.
 */
export function computeStaggeredReveal(globalProgress, cardOrder = 0) {
  const delay = Math.min(0.14, Math.max(0, cardOrder) * 0.065);
  return clamp01((globalProgress - delay) / Math.max(0.2, 1 - delay));
}
