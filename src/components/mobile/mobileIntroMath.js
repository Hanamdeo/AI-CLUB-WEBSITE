/**
 * Pure timing & stage helpers for the mobile robot-eye spiral portal intro
 * and the layered post-portal website reveal sequence:
 *   Act 1 (0.00-1.35s): Desktop robot greets visitor in volumetric light & wakes optic iris
 *   Act 2 (1.35-2.65s): Smooth, deliberate zoom straight into the robot's right eye
 *   Act 3 (1.88-4.25s): Calm hypnotic flight through a clean volumetric spiral circuit portal
 *   Act 4 (4.25-5.15s): Soft volumetric god-ray bloom opening onto card shadows
 *   Act 5 (post-open):  Card Shadows -> Text Shadows -> ASCII Decode -> Live Text
 */

export const PORTAL_TIMELINE = {
  robotHoldEnd: 1.35,
  zoomStart: 1.35,
  zoomEnd: 2.65,
  portalFadeInStart: 1.88,
  portalFadeInEnd: 2.55,
  portalOpenAt: 4.25,
  exitStart: 4.25,
  exitEnd: 5.15,
};

export const REVEAL_DURATION_SEC = 2.65;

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

export function easeInOutSine(t) {
  const c = clamp01(t);
  return -(Math.cos(Math.PI * c) - 1) / 2;
}

/**
 * Compute continuous overlay animation metrics for elapsed time `t` (seconds).
 */
export function samplePortalIntro(t) {
  const time = Math.max(0, t);
  const {
    zoomStart,
    zoomEnd,
    portalFadeInStart,
    portalFadeInEnd,
    exitStart,
    exitEnd,
  } = PORTAL_TIMELINE;

  // Natural gentle eye blink around 0.52s -> 0.70s
  let blinkScale = 1;
  if (time >= 0.52 && time <= 0.70) {
    const u = (time - 0.52) / 0.18;
    blinkScale = u < 0.5 ? 1 - 0.90 * (u * 2) : 0.10 + 0.90 * ((u - 0.5) * 2);
  }

  // Deliberate optic iris awakening on the robot's right eye (0.76s -> 1.34s)
  const irisWake = easeInOutSine(clamp01((time - 0.76) / 0.58));

  // Volumetric optic beam intensifies from eye lock through mid-zoom
  const eyeBeam =
    easeOutCubic(clamp01((time - 0.85) / 0.65)) *
    (1 - clamp01((time - 2.15) / 0.42));

  // Slow, smooth exponential zoom straight into the eye lens
  const zoomRaw = clamp01((time - zoomStart) / (zoomEnd - zoomStart));
  const zoomPull = easeInOutCubic(clamp01(zoomRaw / 0.72));
  const zoomScale = 1 + Math.pow(zoomRaw, 2.55) * 32;

  // Robot dissolves gracefully right as the portal swallows the frame
  const robotOpacity = 1 - easeInOutSine(clamp01((time - 2.16) / 0.48));

  // Portal aperture expands softly from inside the eye center
  const portalIn = easeInOutCubic(
    clamp01((time - portalFadeInStart) / (portalFadeInEnd - portalFadeInStart))
  );

  // Soft, unhurried volumetric bloom & fade-out opening onto the card shadows
  const exitT = clamp01((time - exitStart) / (exitEnd - exitStart));
  const portalExit = easeInOutCubic(exitT);
  const overlayOpacity = 1 - easeInOutCubic(clamp01((exitT - 0.14) / 0.86));

  // Gentle cruise speed through the tunnel, easing subtly upward near exit
  const tunnelTime = Math.max(0, time - portalFadeInStart);
  const warpBoost = 1 + Math.pow(clamp01((time - portalFadeInStart) / 2.35), 1.8) * 1.15;

  return {
    time,
    blinkScale,
    irisWake,
    eyeBeam,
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
 *   - 'card-shadow' : 0.005 < p < 0.34 (dark floating card silhouettes backlit by portal haze)
 *   - 'text-shadow' : 0.34 <= p < 0.62 (soft luminous text shadows rise inside the cards)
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
 * Compute per-card reveal progress with gentle top-to-bottom stagger so
 * hero cards cascade calmly without rushing.
 */
export function computeStaggeredReveal(globalProgress, cardOrder = 0) {
  const delay = Math.min(0.14, Math.max(0, cardOrder) * 0.07);
  return clamp01((globalProgress - delay) / Math.max(0.2, 1 - delay));
}
