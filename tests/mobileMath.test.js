import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PERSPECTIVE_PX,
  ORIGIN_Y_RATIO,
  projectPoint,
  projectRectQuad,
  sampleQuadPerimeter,
  computeTargetTiltDeg,
  stepSpring,
} from '../src/components/mobile/mobileMath.js';
import { scrambleText } from '../src/components/mobile/asciiScramble.js';
import {
  PORTAL_TIMELINE,
  samplePortalIntro,
  computeRevealStage,
  computeStaggeredReveal,
} from '../src/components/mobile/mobileIntroMath.js';

test('projectPoint returns exact untransformed coordinates when tilt is 0', () => {
  const p = projectPoint(120, 480, 200, 0, 390, 844);
  assert.ok(p);
  assert.equal(Math.round(p.x), 120);
  assert.equal(Math.round(p.y), 280);
  assert.equal(p.scale, 1);
});

test('projectPoint tilts top away (smaller scale) and bottom closer (larger scale) under positive rotateX', () => {
  const vpW = 390;
  const vpH = 844;
  const tiltRad = (20 * Math.PI) / 180;
  const oy = vpH * ORIGIN_Y_RATIO;

  const top = projectPoint(vpW * 0.5 + 100, oy - 220, 0, tiltRad, vpW, vpH);
  const bot = projectPoint(vpW * 0.5 + 100, oy + 220, 0, tiltRad, vpW, vpH);

  assert.ok(top && bot);
  assert.ok(top.scale < 1, `expected top scale < 1, got ${top.scale}`);
  assert.ok(bot.scale > 1, `expected bot scale > 1, got ${bot.scale}`);
  assert.ok(top.x - vpW * 0.5 < 100, 'top right edge should narrow toward vanishing point');
  assert.ok(bot.x - vpW * 0.5 > 100, 'bottom right edge should widen toward camera');
  assert.ok(top.z < 0 && bot.z > 0);
});

test('projectRectQuad returns valid clockwise quad and clamps near-camera bottom edge', () => {
  const rect = { x: 20, y: 100, w: 350, h: 1800 };
  const quad = projectRectQuad(rect, 0, (24 * Math.PI) / 180, 390, 844, 0, PERSPECTIVE_PX, ORIGIN_Y_RATIO);
  assert.ok(quad);
  assert.ok(quad.tl.x < quad.tr.x);
  assert.ok(quad.bl.x < quad.br.x);
  assert.ok(quad.bl.y > quad.tl.y);
});

test('sampleQuadPerimeter wraps cleanly and interpolates corners', () => {
  const quad = {
    tl: { x: 0, y: 0, scale: 1 },
    tr: { x: 100, y: 0, scale: 1 },
    br: { x: 100, y: 200, scale: 1 },
    bl: { x: 0, y: 200, scale: 1 },
  };
  const midTop = sampleQuadPerimeter(quad, 0.125);
  assert.equal(Math.round(midTop.x), 50);
  assert.equal(Math.round(midTop.y), 0);

  const midBottom = sampleQuadPerimeter(quad, 0.625);
  assert.equal(Math.round(midBottom.x), 50);
  assert.equal(Math.round(midBottom.y), 200);
});

test('computeTargetTiltDeg starts flat at top, leans back on scroll, and flattens for flat mode or input focus', () => {
  assert.equal(computeTargetTiltDeg(0, 0, false, false), 0);
  assert.ok(computeTargetTiltDeg(0.5, 0, false, false) > 18);
  assert.ok(computeTargetTiltDeg(1.0, 0, false, false) > computeTargetTiltDeg(0.3, 0, false, false));
  assert.ok(computeTargetTiltDeg(0.5, 1600, false, false) > computeTargetTiltDeg(0.5, 0, false, false));
  assert.equal(computeTargetTiltDeg(0.8, 1200, true, false), 0);
  assert.equal(computeTargetTiltDeg(0.8, 0, false, true), 2);
});

test('stepSpring converges smoothly toward target without overshoot', () => {
  let value = 0;
  let velocity = 0;
  for (let i = 0; i < 90; i++) {
    const next = stepSpring(value, velocity, 26, 6.0, 1 / 60);
    value = next.value;
    velocity = next.velocity;
    assert.ok(value <= 26.01, `spring overshot target: ${value}`);
  }
  assert.ok(Math.abs(value - 26) < 0.15, `expected spring near 26, got ${value}`);
});

test('scrambleText preserves exact length and whitespace and restores verbatim at >= 0.9', () => {
  const original = 'AI Club Research Collective';
  const early = scrambleText(original, 0.12, 3, 7);
  assert.equal(early.length, original.length);
  assert.equal(early[2], ' ');
  assert.equal(early[7], ' ');
  assert.notEqual(early, original);

  const mid = scrambleText(original, 0.55, 4, 7);
  assert.equal(mid.length, original.length);
  assert.ok(mid.startsWith('AI Club'), `expected locked prefix to decode, got "${mid}"`);

  assert.equal(scrambleText(original, 0.90, 8, 7), original);
  assert.equal(scrambleText(original, 1.0, 12, 7), original);
});

test('samplePortalIntro sequences robot hold, eye zoom, volumetric spiral circuit portal, and exit handoff cleanly', () => {
  const start = samplePortalIntro(0);
  assert.equal(start.zoomScale, 1);
  assert.equal(start.portalIn, 0);
  assert.equal(start.eyeBeam, 0);
  assert.equal(start.shouldOpenWebsite, false);
  assert.equal(start.isDone, false);

  const blink = samplePortalIntro(0.61);
  assert.ok(blink.blinkScale < 0.25, `expected mid-blink eye squash, got ${blink.blinkScale}`);

  const eyeLock = samplePortalIntro(1.30);
  assert.ok(eyeLock.irisWake > 0.9, `expected cyber iris awake before zoom, got ${eyeLock.irisWake}`);
  assert.ok(eyeLock.eyeBeam > 0.5, `expected volumetric eye beam glowing, got ${eyeLock.eyeBeam}`);

  const midZoom = samplePortalIntro(2.22);
  assert.ok(midZoom.zoomScale > 3, `expected dramatic zoom into eye, got ${midZoom.zoomScale}`);
  assert.ok(midZoom.portalIn > 0.3 && midZoom.portalIn < 1, `expected portal aperture opening, got ${midZoom.portalIn}`);

  const tunnel = samplePortalIntro(3.3);
  assert.equal(tunnel.portalIn, 1);
  assert.ok(tunnel.robotOpacity <= 0.01);
  assert.ok(tunnel.warpBoost > 1.2);

  const open = samplePortalIntro(PORTAL_TIMELINE.exitStart + 0.05);
  assert.equal(open.shouldOpenWebsite, true);
  assert.ok(open.overlayOpacity > 0.5 && open.overlayOpacity <= 1);

  const end = samplePortalIntro(PORTAL_TIMELINE.exitEnd + 0.05);
  assert.equal(end.isDone, true);
  assert.equal(end.overlayOpacity, 0);
});

test('computeRevealStage follows strict card-shadow -> text-shadow -> ascii -> settling -> done order', () => {
  assert.equal(computeRevealStage(0), 'hidden');
  assert.equal(computeRevealStage(0.18), 'card-shadow');
  assert.equal(computeRevealStage(0.45), 'text-shadow');
  assert.equal(computeRevealStage(0.75), 'ascii');
  assert.equal(computeRevealStage(0.95), 'settling');
  assert.equal(computeRevealStage(1), 'done');

  assert.ok(computeStaggeredReveal(0.25, 0) > computeStaggeredReveal(0.25, 1));
  assert.equal(computeStaggeredReveal(1, 3), 1);
});
