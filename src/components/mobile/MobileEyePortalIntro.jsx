'use client';

import React, { useEffect, useRef } from 'react';
import { samplePortalIntro, easeOutCubic } from './mobileIntroMath';

// Robot viewBox & exact focal center of its right eye (viewer's right)
const ROBOT_VB_W = 220;
const ROBOT_VB_H = 280;
const EYE_CX = 133;
const EYE_CY = 82;
const ROBOT_RENDER_W = 212;
const ROBOT_RENDER_H = (ROBOT_RENDER_W * ROBOT_VB_H) / ROBOT_VB_W;
const EYE_OFFSET_X = (EYE_CX / ROBOT_VB_W - 0.5) * ROBOT_RENDER_W;
const EYE_OFFSET_Y = (EYE_CY / ROBOT_VB_H - 0.5) * ROBOT_RENDER_H;

// Clean, well-spaced spiral circuit geometry + volumetric shafts & motes
const SPIRAL_ARMS = 8;
const RING_COUNT = 20;
const PULSE_COUNT = 24;
const VOLUMETRIC_RAYS = 10;
const MOTE_COUNT = 28;

function makeRng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildCircuitTunnelData() {
  const rng = makeRng(20261227);
  const rings = [];
  for (let i = 0; i < RING_COUNT; i++) {
    const segs = [];
    const segCount = 3 + (i % 3);
    for (let s = 0; s < segCount; s++) {
      const start = (s / segCount) * Math.PI * 2 + rng() * 0.32;
      const span = 0.28 + rng() * 0.44;
      const hasVia = rng() > 0.48;
      const hasSpur = rng() > 0.52;
      const spurLen = 0.12 + rng() * 0.20;
      const spurDir = rng() > 0.5 ? 1 : -1;
      const isSage = rng() > 0.78;
      segs.push({ start, span, hasVia, hasSpur, spurLen, spurDir, isSage });
    }
    rings.push({
      zOffset: i / RING_COUNT,
      twist: i * 0.34,
      segs,
      icNodes: Array.from({ length: 2 }, () => ({
        angle: rng() * Math.PI * 2,
        w: 3 + rng() * 3.5,
      })),
    });
  }

  const pulses = Array.from({ length: PULSE_COUNT }, (_, i) => ({
    arm: i % SPIRAL_ARMS,
    zOffset: rng(),
    speed: 0.26 + rng() * 0.30,
    length: 0.08 + rng() * 0.11,
    isSage: rng() > 0.78,
    width: 1.2 + rng() * 1.4,
  }));

  const armMeta = Array.from({ length: SPIRAL_ARMS }, (_, i) => ({
    baseAngle: (i / SPIRAL_ARMS) * Math.PI * 2,
    wobble: (rng() - 0.5) * 0.07,
    isSage: i % 4 === 2,
    hasDoubleRail: i % 2 === 0,
  }));

  const rays = Array.from({ length: VOLUMETRIC_RAYS }, (_, i) => ({
    angle: (i / VOLUMETRIC_RAYS) * Math.PI * 2 + (rng() - 0.5) * 0.18,
    halfWidth: 0.07 + rng() * 0.09,
    alpha: 0.055 + rng() * 0.075,
    length: 0.85 + rng() * 0.35,
    phase: rng() * Math.PI * 2,
    isSage: i % 4 === 1,
  }));

  const motes = Array.from({ length: MOTE_COUNT }, () => ({
    angle: rng() * Math.PI * 2,
    zOffset: rng(),
    speed: 0.18 + rng() * 0.24,
    radiusFactor: 0.48 + rng() * 0.62,
    size: 1.0 + rng() * 2.2,
    isSage: rng() > 0.76,
    twinkle: rng() * Math.PI * 2,
  }));

  return { rings, pulses, armMeta, rays, motes };
}

/**
 * Draw a clean, slow, atmospheric spiral portal of lit-up PCB circuits
 * layered with rotating volumetric god-ray light shafts and backlit dust motes.
 * Zero WebGL overhead — silky 60fps on mobile chipsets.
 */
function drawSpiralCircuitPortal(ctx, width, height, tunnelTime, warpBoost, exitT, data) {
  const cx = width * 0.5;
  const cy = height * 0.5;
  const maxR = Math.hypot(cx, cy) * 1.18;

  // Deep velvety obsidian void backdrop
  ctx.fillStyle = '#03060A';
  ctx.fillRect(0, 0, width, height);

  // Soft wide atmospheric light scattering haze (volumetric base volume)
  const hazeGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, maxR * (0.78 + exitT * 0.38));
  hazeGrad.addColorStop(0, `rgba(224, 242, 254, ${(0.34 + exitT * 0.48).toFixed(3)})`);
  hazeGrad.addColorStop(0.20, `rgba(56, 189, 248, ${(0.22 + exitT * 0.28).toFixed(3)})`);
  hazeGrad.addColorStop(0.46, `rgba(14, 116, 144, ${(0.12 + exitT * 0.10).toFixed(3)})`);
  hazeGrad.addColorStop(0.75, 'rgba(7, 30, 46, 0.06)');
  hazeGrad.addColorStop(1, 'rgba(3, 6, 10, 0)');
  ctx.fillStyle = hazeGrad;
  ctx.fillRect(0, 0, width, height);

  const roll = tunnelTime * (0.28 + exitT * 0.55);
  const rayRoll = tunnelTime * 0.14 - exitT * 0.25;
  const spiralTwist = 3.4 + exitT * 1.1;
  const travel = tunnelTime * 0.34 * warpBoost;

  const projectR = (z) => {
    // Clean hollow perspective curve so center iris stays crisp and uncluttered
    const inv = 1 / (z * 2.2 + 0.20);
    const norm = (inv - 1 / 2.4) / (1 / 0.20 - 1 / 2.4);
    return maxR * (0.055 + Math.pow(Math.max(0, norm), 1.02) * 1.10);
  };

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  // 0. Softly feathered Volumetric God-Ray Light Shafts (dual-layer wide + inner core)
  for (let i = 0; i < data.rays.length; i++) {
    const ray = data.rays[i];
    const pulse = 0.72 + 0.28 * Math.sin(tunnelTime * 1.1 + ray.phase);
    const aMid = ray.angle + rayRoll;
    const hwWide = ray.halfWidth * (1.85 + exitT * 0.45);
    const hwCore = ray.halfWidth * (0.72 + exitT * 0.25);
    const rOuter = maxR * ray.length * (0.95 + exitT * 0.25);

    const ex = cx + Math.cos(aMid) * rOuter;
    const ey = cy + Math.sin(aMid) * rOuter;
    const rgb = ray.isSage ? '182, 196, 180' : '125, 211, 252';
    const peakAlpha = ray.alpha * pulse * (0.78 + exitT * 1.05);

    // Wide atmospheric scattering halo
    const wideGrad = ctx.createLinearGradient(cx, cy, ex, ey);
    wideGrad.addColorStop(0, `rgba(224, 242, 254, ${(peakAlpha * 0.65).toFixed(3)})`);
    wideGrad.addColorStop(0.32, `rgba(${rgb}, ${(peakAlpha * 0.42).toFixed(3)})`);
    wideGrad.addColorStop(0.75, `rgba(${rgb}, ${(peakAlpha * 0.10).toFixed(3)})`);
    wideGrad.addColorStop(1, `rgba(${rgb}, 0)`);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(aMid - hwWide) * rOuter, cy + Math.sin(aMid - hwWide) * rOuter);
    ctx.lineTo(cx + Math.cos(aMid + hwWide) * rOuter, cy + Math.sin(aMid + hwWide) * rOuter);
    ctx.closePath();
    ctx.fillStyle = wideGrad;
    ctx.fill();

    // Soft inner shaft core (feathered naturally without harsh wedge edges)
    const coreGrad = ctx.createLinearGradient(cx, cy, ex, ey);
    coreGrad.addColorStop(0, `rgba(224, 242, 254, ${(peakAlpha * 0.95).toFixed(3)})`);
    coreGrad.addColorStop(0.28, `rgba(${rgb}, ${(peakAlpha * 0.56).toFixed(3)})`);
    coreGrad.addColorStop(0.68, `rgba(${rgb}, ${(peakAlpha * 0.14).toFixed(3)})`);
    coreGrad.addColorStop(1, `rgba(${rgb}, 0)`);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(aMid - hwCore) * rOuter, cy + Math.sin(aMid - hwCore) * rOuter);
    ctx.lineTo(cx + Math.cos(aMid + hwCore) * rOuter, cy + Math.sin(aMid + hwCore) * rOuter);
    ctx.closePath();
    ctx.fillStyle = coreGrad;
    ctx.fill();
  }

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // 1. Clean spiraling PCB bus trunks (fade softly into the hollow iris core)
  const steps = 32;
  for (let a = 0; a < data.armMeta.length; a++) {
    const arm = data.armMeta[a];
    const baseHue = arm.isSage ? '162, 178, 159' : '56, 189, 248';
    const coreHue = arm.isSage ? '222, 234, 220' : '224, 242, 254';

    const armGrad = ctx.createRadialGradient(cx, cy, maxR * 0.06, cx, cy, maxR * 0.92);
    armGrad.addColorStop(0, `rgba(${coreHue}, 0.05)`);
    armGrad.addColorStop(0.18, `rgba(${coreHue}, 0.42)`);
    armGrad.addColorStop(0.65, `rgba(${baseHue}, 0.46)`);
    armGrad.addColorStop(1, `rgba(${baseHue}, 0.08)`);

    const outerGrad = ctx.createRadialGradient(cx, cy, maxR * 0.06, cx, cy, maxR * 0.92);
    outerGrad.addColorStop(0, `rgba(${baseHue}, 0.02)`);
    outerGrad.addColorStop(0.22, `rgba(${baseHue}, 0.16)`);
    outerGrad.addColorStop(0.7, `rgba(${baseHue}, 0.18)`);
    outerGrad.addColorStop(1, `rgba(${baseHue}, 0.02)`);

    ctx.beginPath();
    for (let s = 0; s <= steps; s++) {
      const z = 1 - s / steps;
      const r = projectR(z);
      const theta = arm.baseAngle + roll + spiralTwist * (1 - z) + Math.sin(z * 8 + a) * arm.wobble;
      const px = cx + Math.cos(theta) * r;
      const py = cy + Math.sin(theta) * r;
      if (s === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = outerGrad;
    ctx.lineWidth = arm.hasDoubleRail ? 5.2 : 3.4;
    ctx.stroke();

    ctx.strokeStyle = armGrad;
    ctx.lineWidth = arm.hasDoubleRail ? 1.25 : 0.95;
    ctx.stroke();

    // Fine parallel companion trace on alternating arms
    if (arm.hasDoubleRail) {
      ctx.beginPath();
      for (let s = 0; s <= steps; s++) {
        const z = 1 - s / steps;
        const r = projectR(z);
        const theta = arm.baseAngle + 0.075 + roll + spiralTwist * (1 - z);
        const px = cx + Math.cos(theta) * r;
        const py = cy + Math.sin(theta) * r;
        if (s === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.strokeStyle = `rgba(${baseHue}, 0.16)`;
      ctx.lineWidth = 0.85;
      ctx.stroke();
    }
  }

  // 2. Clean concentric circuit rings, delicate mitered spurs & glowing vias
  for (let i = 0; i < data.rings.length; i++) {
    const ring = data.rings[i];
    const z = (ring.zOffset - travel) % 1;
    const wrappedZ = z < 0 ? z + 1 : z;
    // Fade cleanly away from center vanishing point & outer screen edge
    if (wrappedZ < 0.03 || wrappedZ > 0.88) continue;

    const r = projectR(wrappedZ);
    const fadeCenter = Math.min(1, (0.88 - wrappedZ) / 0.22);
    const fadeNear = Math.min(1, (wrappedZ - 0.03) / 0.16);
    const depthAlpha = fadeCenter * fadeNear * (0.34 + (1 - wrappedZ) * 0.50);
    if (depthAlpha < 0.05) continue;

    const ringAngleBase = roll + ring.twist + spiralTwist * (1 - wrappedZ);
    const scaleWidth = Math.max(0.9, (1 - wrappedZ * 0.65) * 2.2);

    for (let s = 0; s < ring.segs.length; s++) {
      const seg = ring.segs[s];
      const a0 = ringAngleBase + seg.start;
      const a1 = a0 + seg.span;
      const rgb = seg.isSage ? '182, 196, 180' : '56, 189, 248';
      const coreRgb = seg.isSage ? '230, 240, 228' : '224, 242, 254';

      // Soft bloom trace
      ctx.beginPath();
      ctx.arc(cx, cy, r, a0, a1);
      ctx.strokeStyle = `rgba(${rgb}, ${(depthAlpha * 0.30).toFixed(3)})`;
      ctx.lineWidth = scaleWidth * 2.4;
      ctx.stroke();

      // Precision thin lit conductor
      ctx.strokeStyle = `rgba(${coreRgb}, ${(depthAlpha * 0.72).toFixed(3)})`;
      ctx.lineWidth = Math.max(0.85, scaleWidth * 0.58);
      ctx.stroke();

      // Subtle glowing end-via ring
      if (seg.hasVia) {
        const vx = cx + Math.cos(a1) * r;
        const vy = cy + Math.sin(a1) * r;
        const vr = Math.max(1.8, scaleWidth * 1.35);
        ctx.beginPath();
        ctx.arc(vx, vy, vr, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(224, 242, 254, ${(depthAlpha * 0.85).toFixed(3)})`;
        ctx.fill();
        ctx.beginPath();
        ctx.arc(vx, vy, vr * 0.52, 0, Math.PI * 2);
        ctx.fillStyle = '#03060A';
        ctx.fill();
      }

      // Clean 45° mitered PCB spur
      if (seg.hasSpur) {
        const midA = a0 + seg.span * 0.5;
        const sx0 = cx + Math.cos(midA) * r;
        const sy0 = cy + Math.sin(midA) * r;
        const rElbow = r * (1 + seg.spurDir * seg.spurLen * 0.45);
        const sx1 = cx + Math.cos(midA) * rElbow;
        const sy1 = cy + Math.sin(midA) * rElbow;
        const endA = midA + seg.spurDir * 0.16;
        const rEnd = r * (1 + seg.spurDir * seg.spurLen);
        const sx2 = cx + Math.cos(endA) * rEnd;
        const sy2 = cy + Math.sin(endA) * rEnd;

        ctx.beginPath();
        ctx.moveTo(sx0, sy0);
        ctx.lineTo(sx1, sy1);
        ctx.lineTo(sx2, sy2);
        ctx.strokeStyle = `rgba(125, 211, 252, ${(depthAlpha * 0.52).toFixed(3)})`;
        ctx.lineWidth = Math.max(0.8, scaleWidth * 0.65);
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(sx2, sy2, Math.max(1.3, scaleWidth * 0.78), 0, Math.PI * 2);
        ctx.fillStyle = `rgba(224, 242, 254, ${(depthAlpha * 0.82).toFixed(3)})`;
        ctx.fill();
      }
    }

    // Minimal lit IC chip markers along the outer/mid rings
    if (wrappedZ < 0.78) {
      for (let n = 0; n < ring.icNodes.length; n++) {
        const node = ring.icNodes[n];
        const na = ringAngleBase + node.angle;
        const nx = cx + Math.cos(na) * r;
        const ny = cy + Math.sin(na) * r;
        const size = Math.max(2.6, node.w * (1 - wrappedZ * 0.45) * 1.45);
        ctx.save();
        ctx.translate(nx, ny);
        ctx.rotate(na);
        ctx.fillStyle = `rgba(186, 230, 253, ${(depthAlpha * 0.68).toFixed(3)})`;
        ctx.fillRect(-size * 0.5, -size * 0.24, size, size * 0.48);
        ctx.restore();
      }
    }
  }

  // 3. Soft, gliding light pulses along the spiral trunks
  for (let p = 0; p < data.pulses.length; p++) {
    const pulse = data.pulses[p];
    const arm = data.armMeta[pulse.arm];
    const zHead = (pulse.zOffset - tunnelTime * pulse.speed * warpBoost) % 1;
    const zh = zHead < 0 ? zHead + 1 : zHead;
    if (zh < 0.04 || zh > 0.86) continue;
    const zTail = Math.min(0.92, zh + pulse.length * (0.85 + warpBoost * 0.2));

    const rHead = projectR(zh);
    const aHead = arm.baseAngle + roll + spiralTwist * (1 - zh);
    const hx = cx + Math.cos(aHead) * rHead;
    const hy = cy + Math.sin(aHead) * rHead;

    const rTail = projectR(zTail);
    const aTail = arm.baseAngle + roll + spiralTwist * (1 - zTail);
    const tx = cx + Math.cos(aTail) * rTail;
    const ty = cy + Math.sin(aTail) * rTail;

    const pulseAlpha = Math.sin(((zh - 0.04) / 0.82) * Math.PI) * 0.82;
    const pGrad = ctx.createLinearGradient(tx, ty, hx, hy);
    pGrad.addColorStop(0, 'rgba(56, 189, 248, 0)');
    pGrad.addColorStop(
      0.65,
      pulse.isSage
        ? `rgba(182, 196, 180, ${(pulseAlpha * 0.65).toFixed(3)})`
        : `rgba(56, 189, 248, ${(pulseAlpha * 0.78).toFixed(3)})`
    );
    pGrad.addColorStop(1, `rgba(255, 255, 255, ${(pulseAlpha * 0.95).toFixed(3)})`);

    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(hx, hy);
    ctx.strokeStyle = pGrad;
    ctx.lineWidth = pulse.width * (0.65 + (1 - zh) * 1.15);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(hx, hy, Math.max(1.0, (1 - zh) * 2.4), 0, Math.PI * 2);
    ctx.fillStyle = `rgba(255, 255, 255, ${(pulseAlpha * 0.90).toFixed(3)})`;
    ctx.fill();
  }

  // 4. Drifting volumetric dust motes backlit by the portal light
  for (let m = 0; m < data.motes.length; m++) {
    const mote = data.motes[m];
    const zm = (mote.zOffset - tunnelTime * mote.speed * warpBoost) % 1;
    const wz = zm < 0 ? zm + 1 : zm;
    if (wz < 0.04 || wz > 0.92) continue;

    const r = projectR(wz) * mote.radiusFactor;
    const a = mote.angle + rayRoll * 1.5;
    const mx = cx + Math.cos(a) * r;
    const my = cy + Math.sin(a) * r;
    const twinkle = 0.55 + 0.45 * Math.sin(tunnelTime * 2.2 + mote.twinkle);
    const ma = Math.sin(wz * Math.PI) * twinkle * 0.42;
    const mr = mote.size * (0.6 + (1 - wz) * 1.9);

    const mGrad = ctx.createRadialGradient(mx, my, 0, mx, my, mr * 2.6);
    mGrad.addColorStop(0, `rgba(255, 255, 255, ${ma.toFixed(3)})`);
    mGrad.addColorStop(
      0.4,
      mote.isSage
        ? `rgba(182, 196, 180, ${(ma * 0.45).toFixed(3)})`
        : `rgba(125, 211, 252, ${(ma * 0.55).toFixed(3)})`
    );
    mGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = mGrad;
    ctx.beginPath();
    ctx.arc(mx, my, mr * 2.6, 0, Math.PI * 2);
    ctx.fill();
  }

  // 5. Crisp hollow central aperture ring + soft volumetric exit bloom
  const coreR = Math.max(18, maxR * (0.045 + exitT * 0.42));
  const bloomGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, coreR * 3.0);
  bloomGrad.addColorStop(0, `rgba(255, 255, 255, ${(0.82 + exitT * 0.16).toFixed(3)})`);
  bloomGrad.addColorStop(0.18, `rgba(224, 242, 254, ${(0.48 + exitT * 0.12).toFixed(3)})`);
  bloomGrad.addColorStop(0.42, `rgba(56, 189, 248, ${(0.20 - exitT * 0.04).toFixed(3)})`);
  bloomGrad.addColorStop(1, 'rgba(14, 165, 233, 0)');
  ctx.fillStyle = bloomGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, coreR * 3.0, 0, Math.PI * 2);
  ctx.fill();

  // Subtle precision iris halo around the aperture
  ctx.beginPath();
  ctx.arc(cx, cy, coreR * 1.15, 0, Math.PI * 2);
  ctx.strokeStyle = `rgba(224, 242, 254, ${(0.45 * (1 - exitT * 0.7)).toFixed(3)})`;
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.restore();

  // Clean atmospheric vignette framing the tunnel depth
  const vig = ctx.createRadialGradient(cx, cy, maxR * 0.28, cx, cy, maxR * 0.98);
  vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
  vig.addColorStop(1, `rgba(3, 6, 10, ${(0.76 * (1 - exitT * 0.9)).toFixed(3)})`);
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, width, height);
}

/**
 * High-fidelity 2D studio rendering matching the desktop 3D BdxRobot (NEX-01):
 * pearl white dome, curved obsidian visor, dual ear pods with cyan LED rings & rear fins,
 * 12-segment shield chest arc reactor, teardrop arms, and cobalt thruster cone.
 */
function DesktopRobotHeroSVG({ eyeGroupRef, rightIrisRef, leftArchEyeRef, rightArchEyeRef, mouthRef }) {
  const reactorSegments = Array.from({ length: 12 }, (_, i) => {
    const startA = ((i / 12) * Math.PI * 2) - Math.PI / 2 + 0.08;
    const endA = (((i + 0.72) / 12) * Math.PI * 2) - Math.PI / 2;
    const r = 13.5;
    const x1 = 110 + Math.cos(startA) * r;
    const y1 = 191 + Math.sin(startA) * r;
    const x2 = 110 + Math.cos(endA) * r;
    const y2 = 191 + Math.sin(endA) * r;
    return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
  });

  return (
    <svg
      viewBox={`0 0 ${ROBOT_VB_W} ${ROBOT_VB_H}`}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="w-full h-full overflow-visible"
      aria-label="NEX-01 AI Club Companion Robot"
    >
      <defs>
        <radialGradient id="nexHeadPearl" cx="44%" cy="28%" r="72%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="52%" stopColor="#F1F5F9" />
          <stop offset="86%" stopColor="#CBD5E1" />
          <stop offset="100%" stopColor="#94A3B8" />
        </radialGradient>

        <radialGradient id="nexTorsoPearl" cx="44%" cy="25%" r="78%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="50%" stopColor="#EEF3F8" />
          <stop offset="88%" stopColor="#C4D1DE" />
          <stop offset="100%" stopColor="#8E9FB0" />
        </radialGradient>

        <linearGradient id="nexArmPearl" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="65%" stopColor="#DCE5EE" />
          <stop offset="100%" stopColor="#99AAB9" />
        </linearGradient>

        <radialGradient id="nexVisorGlass" cx="50%" cy="32%" r="68%">
          <stop offset="0%" stopColor="#132238" />
          <stop offset="45%" stopColor="#09101E" />
          <stop offset="100%" stopColor="#03060C" />
        </radialGradient>

        <linearGradient id="nexEarBezel" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#AEBCC9" />
        </linearGradient>

        <linearGradient id="nexThrusterCobalt" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#263140" />
          <stop offset="55%" stopColor="#151B24" />
          <stop offset="100%" stopColor="#0A0D12" />
        </linearGradient>

        <linearGradient id="nexFinCyan" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#7DD3FC" stopOpacity="0.92" />
          <stop offset="60%" stopColor="#0284C7" stopOpacity="0.82" />
          <stop offset="100%" stopColor="#0C4A6E" stopOpacity="0.9" />
        </linearGradient>

        <radialGradient id="nexPropulsionGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.65" />
          <stop offset="45%" stopColor="#00A3FF" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#00A3FF" stopOpacity="0" />
        </radialGradient>

        <radialGradient id="nexIrisCore" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="28%" stopColor="#E0F2FE" />
          <stop offset="58%" stopColor="#38BDF8" />
          <stop offset="100%" stopColor="#0284C7" stopOpacity="0" />
        </radialGradient>

        <filter id="nexCyanGlow" x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="3.2" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>

        <filter id="nexIrisGlow" x="-80%" y="-80%" width="260%" height="260%">
          <feGaussianBlur stdDeviation="5.5" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {/* Downward Hover Propulsion Ambient Glow */}
      <ellipse cx="110" cy="256" rx="54" ry="15" fill="url(#nexPropulsionGlow)" />

      {/* Rear Cyan Aerodynamic Stabilizer Fins (matches BdxRobot.jsx ear fins) */}
      <g>
        {/* Left Stabilizer Fin */}
        <path
          d="M44 68 L28 32 Q42 36 52 62 Z"
          fill="url(#nexFinCyan)"
          stroke="#7DD3FC"
          strokeWidth="0.9"
          strokeOpacity="0.7"
        />
        <path d="M28 32 L36 37 L31 44 Z" fill="#18202B" />

        {/* Right Stabilizer Fin */}
        <path
          d="M176 68 L192 32 Q178 36 168 62 Z"
          fill="url(#nexFinCyan)"
          stroke="#7DD3FC"
          strokeWidth="0.9"
          strokeOpacity="0.7"
        />
        <path d="M192 32 L184 37 L189 44 Z" fill="#18202B" />
      </g>

      {/* Hover Thruster Cone Base */}
      <g>
        <path
          d="M82 222 L95 248 Q110 256 125 248 L138 222 Z"
          fill="url(#nexThrusterCobalt)"
          stroke="#334155"
          strokeWidth="1"
        />
        <ellipse
          cx="110"
          cy="238"
          rx="18"
          ry="4.2"
          stroke="#00A3FF"
          strokeWidth="2.4"
          fill="none"
          filter="url(#nexCyanGlow)"
        />
        <ellipse cx="110" cy="249" rx="7" ry="2.2" fill="#38BDF8" opacity="0.9" filter="url(#nexCyanGlow)" />
      </g>

      {/* Teardrop Flipper Arms hanging downward with Titanium shoulder joints */}
      <g>
        {/* Left Arm */}
        <circle cx="64" cy="176" r="6.5" fill="#9EABB8" stroke="#475569" strokeWidth="1" />
        <g transform="rotate(14 62 182)">
          <rect x="52" y="175" width="16" height="44" rx="8" fill="url(#nexArmPearl)" stroke="#B8C5D4" strokeWidth="1" />
          <rect x="55" y="206" width="10" height="10" rx="5" fill="#141822" />
        </g>

        {/* Right Arm */}
        <circle cx="156" cy="176" r="6.5" fill="#9EABB8" stroke="#475569" strokeWidth="1" />
        <g transform="rotate(-14 158 182)">
          <rect x="152" y="175" width="16" height="44" rx="8" fill="url(#nexArmPearl)" stroke="#B8C5D4" strokeWidth="1" />
          <rect x="155" y="206" width="10" height="10" rx="5" fill="#141822" />
        </g>
      </g>

      {/* Pear-Egg Glossy Pearl White Torso */}
      <path
        d="M70 152 C68 176 70 218 110 232 C150 218 152 176 150 152 C148 140 72 140 70 152 Z"
        fill="url(#nexTorsoPearl)"
        stroke="#CBD5E1"
        strokeWidth="1.2"
      />
      {/* Torso left studio reflection highlight */}
      <path
        d="M81 160 C77 178 78 198 86 212"
        stroke="#FFFFFF"
        strokeWidth="3.2"
        strokeLinecap="round"
        opacity="0.55"
      />

      {/* Inverted Shield Chest Arc Reactor (12-segment ring matching BdxRobot.jsx) */}
      <g>
        <path
          d="M83 171 L137 171 C138 171 139 204 110 218 C81 204 82 171 83 171 Z"
          fill="#FFFFFF"
          stroke="#9EABB8"
          strokeWidth="1.4"
        />
        <path
          d="M87 175 L133 175 C134 175 135 201 110 213 C85 201 86 175 87 175 Z"
          fill="#0F141D"
          stroke="#334155"
          strokeWidth="0.9"
        />
        {/* 12 segmented glowing reactor bars */}
        <g filter="url(#nexCyanGlow)">
          {reactorSegments.map((d, idx) => (
            <path
              key={idx}
              d={d}
              stroke="#E2E8F0"
              strokeWidth="2.8"
              strokeLinecap="round"
              fill="none"
            />
          ))}
        </g>
        <circle cx="110" cy="191" r="8.2" fill="#161D28" stroke="#475569" strokeWidth="1" />
        <circle cx="110" cy="191" r="4.6" fill="#00A3FF" filter="url(#nexCyanGlow)" />
        <circle cx="110" cy="191" r="1.8" fill="#FFFFFF" />
      </g>

      {/* Recessed Dark Magnetic Neck Seam */}
      <rect x="86" y="138" width="48" height="12" rx="6" fill="#141822" />
      <rect x="88" y="143" width="44" height="2" rx="1" fill="#38BDF8" opacity="0.28" />

      {/* Cylindrical Headphone Ear Pods with Glowing Cyan LED Rings */}
      <g>
        {/* Left Ear Pod */}
        <ellipse cx="42" cy="88" rx="13" ry="26" fill="url(#nexEarBezel)" stroke="#94A3B8" strokeWidth="1.1" />
        <ellipse cx="40.5" cy="88" rx="8.5" ry="19" fill="#10151E" />
        <ellipse
          cx="40.5"
          cy="88"
          rx="5.5"
          ry="13"
          stroke="#00A3FF"
          strokeWidth="2.4"
          fill="none"
          filter="url(#nexCyanGlow)"
        />
        <ellipse cx="40.5" cy="88" rx="2.3" ry="5.5" fill="#7DD3FC" />

        {/* Right Ear Pod */}
        <ellipse cx="178" cy="88" rx="13" ry="26" fill="url(#nexEarBezel)" stroke="#94A3B8" strokeWidth="1.1" />
        <ellipse cx="179.5" cy="88" rx="8.5" ry="19" fill="#10151E" />
        <ellipse
          cx="179.5"
          cy="88"
          rx="5.5"
          ry="13"
          stroke="#00A3FF"
          strokeWidth="2.4"
          fill="none"
          filter="url(#nexCyanGlow)"
        />
        <ellipse cx="179.5" cy="88" rx="2.3" ry="5.5" fill="#7DD3FC" />
      </g>

      {/* Main Lacquered White Helmet Dome */}
      <ellipse
        cx="110"
        cy="86"
        rx="66"
        ry="57"
        fill="url(#nexHeadPearl)"
        stroke="#CBD5E1"
        strokeWidth="1.2"
      />
      {/* Top Dome Clearcoat Specular Arc */}
      <path
        d="M74 42 Q110 30 146 42"
        stroke="#FFFFFF"
        strokeWidth="6"
        strokeLinecap="round"
        opacity="0.88"
      />

      {/* Thick Smooth White Beveled Visor Outer Frame */}
      <ellipse cx="110" cy="86" rx="54" ry="39" fill="#E6EEF5" stroke="#B6C4D2" strokeWidth="1.6" />

      {/* Curved Obsidian Glass Visor Screen */}
      <ellipse
        cx="110"
        cy="86"
        rx="49"
        ry="34.5"
        fill="url(#nexVisorGlass)"
        stroke="rgba(56, 189, 248, 0.32)"
        strokeWidth="1.5"
      />

      {/* Visor Top Curved Glass Reflection Sheen */}
      <path
        d="M74 67 Q110 55 146 67"
        stroke="#FFFFFF"
        strokeWidth="2.4"
        strokeLinecap="round"
        opacity="0.32"
      />
      {/* Subtle Bottom Cyan Rim Ambient Bounce */}
      <path
        d="M81 108 Q110 116 139 108"
        stroke="#38BDF8"
        strokeWidth="1.4"
        strokeLinecap="round"
        opacity="0.28"
      />

      {/* Dynamic OLED Face Display */}
      <g ref={eyeGroupRef} style={{ transformOrigin: '110px 84px' }}>
        {/* Desktop Idle/Happy Smiling Arch Eyes + Mouth */}
        <g filter="url(#nexCyanGlow)">
          {/* Left Smiling Arch Eye ◠ */}
          <g ref={leftArchEyeRef}>
            <path
              d="M76 86 Q87 71 98 86"
              stroke="#E0F2FE"
              strokeWidth="5.8"
              strokeLinecap="round"
              fill="none"
            />
            <path
              d="M76 86 Q87 71 98 86"
              stroke="#FFFFFF"
              strokeWidth="2.6"
              strokeLinecap="round"
              fill="none"
            />
          </g>
          {/* Right Smiling Arch Eye ◠ (cleanly morphs into optic iris portal) */}
          <g ref={rightArchEyeRef}>
            <path
              d="M122 86 Q133 71 144 86"
              stroke="#E0F2FE"
              strokeWidth="5.8"
              strokeLinecap="round"
              fill="none"
            />
            <path
              d="M122 86 Q133 71 144 86"
              stroke="#FFFFFF"
              strokeWidth="2.6"
              strokeLinecap="round"
              fill="none"
            />
          </g>
        </g>

        {/* Subtle Happy Smiling Mouth ◡ */}
        <g ref={mouthRef} filter="url(#nexCyanGlow)">
          <path
            d="M99 98 Q110 107 121 98"
            stroke="#E0F2FE"
            strokeWidth="4.4"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M99 98 Q110 107 121 98"
            stroke="#FFFFFF"
            strokeWidth="2"
            strokeLinecap="round"
            fill="none"
          />
        </g>

        {/* Awakening Right Eye Cyber-Iris Portal Aperture (exact zoom center: 133, 82) */}
        <g
          ref={rightIrisRef}
          style={{
            opacity: 0,
            transformOrigin: `${EYE_CX}px ${EYE_CY}px`,
          }}
        >
          <circle cx={EYE_CX} cy={EYE_CY} r="17" fill="url(#nexIrisCore)" opacity="0.9" />
          <circle
            cx={EYE_CX}
            cy={EYE_CY}
            r="12.5"
            stroke="#7DD3FC"
            strokeWidth="1.6"
            strokeDasharray="4 3"
            fill="none"
            filter="url(#nexIrisGlow)"
          />
          <circle
            cx={EYE_CX}
            cy={EYE_CY}
            r="8.8"
            stroke="#FFFFFF"
            strokeWidth="1.8"
            fill="#020814"
          />
          <circle
            cx={EYE_CX}
            cy={EYE_CY}
            r="6.1"
            stroke="#38BDF8"
            strokeWidth="1.5"
            strokeDasharray="2.6 1.8"
            fill="none"
          />
          <circle cx={EYE_CX} cy={EYE_CY} r="3.4" fill="#E0F2FE" filter="url(#nexIrisGlow)" />
          <circle cx={EYE_CX} cy={EYE_CY} r="1.5" fill="#FFFFFF" />
        </g>
      </g>
    </svg>
  );
}

/**
 * MobileEyePortalIntro
 *
 * Full-screen mobile-only cinematic entrance:
 *   1. Shows the desktop NEX-01 companion robot greeting the user
 *   2. Locks onto the robot's right eye (morphs into a glowing cyber-iris) and zooms straight in
 *   3. Flies through a twisting 3D spiral portal of lit-up circuits (Canvas2D, zero WebGL)
 *   4. Opens smoothly so MobileSwarmExperience reveals card shadows -> text shadows -> ASCII -> live copy
 */
export default function MobileEyePortalIntro({ onPortalOpen, onComplete }) {
  const overlayRef = useRef(null);
  const backdropRef = useRef(null);
  const robotWrapRef = useRef(null);
  const portalWrapRef = useRef(null);
  const canvasRef = useRef(null);
  const eyeGroupRef = useRef(null);
  const leftArchEyeRef = useRef(null);
  const rightArchEyeRef = useRef(null);
  const rightIrisRef = useRef(null);
  const mouthRef = useRef(null);
  const hudTextRef = useRef(null);
  const hudBarRef = useRef(null);
  const flashRef = useRef(null);
  const eyeBeamRef = useRef(null);
  const stageVolumetricRef = useRef(null);
  const finishedRef = useRef(false);
  const portalOpenedRef = useRef(false);

  const handleSkip = () => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    if (!portalOpenedRef.current) {
      portalOpenedRef.current = true;
      onPortalOpen?.(true);
    }
    onComplete?.(true);
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d', { alpha: false });
    const tunnelData = buildCircuitTunnelData();

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (canvas) {
        canvas.width = Math.max(1, Math.round(width * dpr));
        canvas.height = Math.max(1, Math.round(height * dpr));
        canvas.style.width = `${width}px`;
        canvas.style.height = `${height}px`;
      }
      if (ctx) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
    };
    resize();
    window.addEventListener('resize', resize, { passive: true });

    // Lock body scrolling briefly while flying through the robot's eye
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const startTime = performance.now();
    let rafId = 0;

    const frame = (now) => {
      if (finishedRef.current) return;
      const elapsed = (now - startTime) / 1000;
      const s = samplePortalIntro(elapsed);

      // Gentle alive hover bob during Act 1, settles smoothly as we zoom
      const bobY = Math.sin(elapsed * 2.0) * 5 * (1 - s.zoomPull);

      // 1. Robot eye blink & deliberate right-eye cyber-iris awakening
      if (eyeGroupRef.current) {
        eyeGroupRef.current.style.transform = `scaleY(${s.blinkScale.toFixed(3)})`;
      }
      if (leftArchEyeRef.current) {
        leftArchEyeRef.current.style.opacity = `${(1 - s.irisWake * 0.50).toFixed(3)}`;
      }
      if (rightArchEyeRef.current) {
        rightArchEyeRef.current.style.opacity = `${Math.max(0, 1 - s.irisWake * 1.45).toFixed(3)}`;
      }
      if (mouthRef.current) {
        mouthRef.current.style.opacity = `${(1 - s.irisWake * 0.85).toFixed(3)}`;
      }
      if (rightIrisRef.current) {
        const irisSpin = elapsed * 88 + s.zoomRaw * 165;
        const irisScale = 0.28 + easeOutCubic(s.irisWake) * 0.82;
        rightIrisRef.current.style.opacity = `${s.irisWake.toFixed(3)}`;
        rightIrisRef.current.style.transform = `scale(${irisScale.toFixed(3)}) rotate(${irisSpin.toFixed(1)}deg)`;
      }

      // 1b. Volumetric optic light cone locked precisely to the robot's right eye
      if (eyeBeamRef.current) {
        const bx = EYE_OFFSET_X * (1 - s.zoomPull);
        const by = EYE_OFFSET_Y * (1 - s.zoomPull) + bobY;
        const beamScale = 0.52 + s.zoomPull * 0.85 + s.zoomRaw * 1.15;
        const beamRot = elapsed * 18;
        eyeBeamRef.current.style.opacity = `${(s.eyeBeam * 0.88).toFixed(3)}`;
        eyeBeamRef.current.style.transform = `translate(calc(-50% + ${bx.toFixed(1)}px), calc(-50% + ${by.toFixed(1)}px)) scale(${beamScale.toFixed(3)}) rotate(${beamRot.toFixed(1)}deg)`;
      }

      // Gentle ambient volumetric shafts behind robot fade out cleanly into portal
      if (stageVolumetricRef.current) {
        stageVolumetricRef.current.style.opacity = `${(1 - s.portalIn * 0.92).toFixed(3)}`;
      }

      // 2. Camera lock & slow exponential zoom into the robot's right eye
      if (robotWrapRef.current) {
        const tx = -EYE_OFFSET_X * s.zoomPull;
        const ty = -EYE_OFFSET_Y * s.zoomPull + bobY;
        robotWrapRef.current.style.transform = `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0) scale(${s.zoomScale.toFixed(4)})`;
        robotWrapRef.current.style.opacity = `${s.robotOpacity.toFixed(3)}`;
      }

      // 3. Spiral circuit portal emerges from inside the eye aperture
      if (portalWrapRef.current) {
        const clipR = Math.pow(s.portalIn, 1.25) * 145;
        portalWrapRef.current.style.opacity = `${Math.min(1, s.portalIn * 1.12).toFixed(3)}`;
        portalWrapRef.current.style.clipPath =
          s.portalIn >= 0.99
            ? 'none'
            : `circle(${clipR.toFixed(1)}% at 50% 50%)`;
      }

      if (ctx && s.portalIn > 0.01) {
        drawSpiralCircuitPortal(
          ctx,
          width,
          height,
          s.tunnelTime,
          s.warpBoost,
          s.portalExit,
          tunnelData
        );
      }

      // 4. Soft volumetric bloom flare as portal opens out to the card shadows
      if (flashRef.current) {
        const flashPeak =
          s.portalExit > 0
            ? Math.sin(Math.min(1, s.portalExit) * Math.PI) * 0.50
            : 0;
        flashRef.current.style.opacity = `${flashPeak.toFixed(3)}`;
      }

      // 5. Status telemetry text & progress bar synced to slower timeline
      if (hudTextRef.current) {
        if (elapsed < 0.80) {
          hudTextRef.current.textContent = 'NEX-01 // INITIALIZING OPTIC LINK';
        } else if (elapsed < 2.25) {
          hudTextRef.current.textContent = 'OPTIC LOCK // ENTERING CORE';
        } else {
          hudTextRef.current.textContent = 'CIRCUIT PORTAL // DECODING STREAM';
        }
        const hudFade = 1 - Math.max(0, Math.min(1, (elapsed - 3.92) / 0.42));
        hudTextRef.current.style.opacity = `${hudFade.toFixed(3)}`;
      }
      if (hudBarRef.current) {
        const pct = Math.min(1, elapsed / 4.25);
        hudBarRef.current.style.transform = `scaleX(${pct.toFixed(4)})`;
      }

      // 6. Trigger website reveal (card shadows -> text shadows -> ASCII) right as portal exits
      if (s.shouldOpenWebsite && !portalOpenedRef.current) {
        portalOpenedRef.current = true;
        document.body.style.overflow = prevOverflow;
        onPortalOpen?.(false);
      }

      // 7. Dissolve entire intro overlay cleanly to reveal emerging card shadows
      if (overlayRef.current) {
        overlayRef.current.style.opacity = `${s.overlayOpacity.toFixed(3)}`;
        if (s.shouldOpenWebsite) {
          overlayRef.current.style.pointerEvents = 'none';
        }
      }
      if (backdropRef.current) {
        backdropRef.current.style.opacity = `${(1 - s.portalIn).toFixed(3)}`;
      }

      if (s.isDone) {
        finishedRef.current = true;
        document.body.style.overflow = prevOverflow;
        onComplete?.(false);
        return;
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      document.body.style.overflow = prevOverflow;
    };
  }, [onPortalOpen, onComplete]);

  return (
    <div
      ref={overlayRef}
      className="fixed inset-0 z-[100] flex items-center justify-center overflow-hidden select-none bg-[#04070B]"
      style={{ willChange: 'opacity', touchAction: 'none' }}
      aria-label="AI Club interactive loading portal"
    >
      {/* Obsidian Facility Backdrop (behind robot before portal swallows screen) */}
      <div
        ref={backdropRef}
        aria-hidden="true"
        className="absolute inset-0 bg-[#070B0E]"
      >
        <div className="absolute inset-0 bg-facility-grid opacity-32" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_46%,rgba(56,189,248,0.22)_0%,rgba(162,178,159,0.10)_34%,rgba(7,11,14,0)_70%)]" />
      </div>

      {/* Volumetric Overhead God-Rays framing the Desktop Robot */}
      <div
        ref={stageVolumetricRef}
        aria-hidden="true"
        className="portal-volumetric-stage absolute inset-0 pointer-events-none overflow-hidden"
      >
        <div className="portal-ray portal-ray--center" />
        <div className="portal-ray portal-ray--left" />
        <div className="portal-ray portal-ray--right" />
        <div className="portal-floor-pool" />
      </div>

      {/* Spiral Circuit Portal Canvas (revealed from inside the robot's eye) */}
      <div
        ref={portalWrapRef}
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none"
        style={{
          opacity: 0,
          clipPath: 'circle(0% at 50% 50%)',
          willChange: 'opacity, clip-path',
        }}
      >
        <canvas ref={canvasRef} className="block w-full h-full" />
      </div>

      {/* Dynamic Volumetric Optic Beam projecting straight from the robot's right eye */}
      <div
        ref={eyeBeamRef}
        aria-hidden="true"
        className="absolute left-1/2 top-1/2 z-[15] pointer-events-none rounded-full"
        style={{
          width: '320px',
          height: '320px',
          opacity: 0,
          transform: 'translate(-50%, -50%) scale(0.65)',
          willChange: 'transform, opacity',
          background:
            'conic-gradient(from 0deg at 50% 50%, rgba(125,211,252,0) 0deg, rgba(224,242,254,0.26) 18deg, rgba(125,211,252,0) 40deg, rgba(125,211,252,0) 90deg, rgba(186,230,253,0.22) 114deg, rgba(125,211,252,0) 142deg, rgba(125,211,252,0) 205deg, rgba(224,242,254,0.24) 228deg, rgba(125,211,252,0) 256deg, rgba(125,211,252,0) 310deg, rgba(182,196,180,0.18) 334deg, rgba(125,211,252,0) 360deg)',
          maskImage: 'radial-gradient(circle at center, rgba(0,0,0,0.95) 0%, rgba(0,0,0,0.45) 45%, transparent 72%)',
          WebkitMaskImage: 'radial-gradient(circle at center, rgba(0,0,0,0.95) 0%, rgba(0,0,0,0.45) 45%, transparent 72%)',
        }}
      />

      {/* Desktop Companion Robot (NEX-01) */}
      <div
        ref={robotWrapRef}
        className="relative z-10 pointer-events-none flex items-center justify-center"
        style={{
          width: `${ROBOT_RENDER_W}px`,
          height: `${ROBOT_RENDER_H}px`,
          transformOrigin: `${((EYE_CX / ROBOT_VB_W) * 100).toFixed(3)}% ${((EYE_CY / ROBOT_VB_H) * 100).toFixed(3)}%`,
          willChange: 'transform, opacity',
        }}
      >
        <DesktopRobotHeroSVG
          eyeGroupRef={eyeGroupRef}
          leftArchEyeRef={leftArchEyeRef}
          rightArchEyeRef={rightArchEyeRef}
          rightIrisRef={rightIrisRef}
          mouthRef={mouthRef}
        />
      </div>

      {/* Soft Volumetric Exit Bloom Flare */}
      <div
        ref={flashRef}
        aria-hidden="true"
        className="absolute inset-0 z-20 pointer-events-none"
        style={{
          opacity: 0,
          background:
            'radial-gradient(circle at 50% 48%, rgba(255,255,255,0.92) 0%, rgba(186,230,253,0.58) 32%, rgba(56,189,248,0.22) 60%, rgba(3,6,10,0) 88%)',
        }}
      />

      {/* Minimal Top-Right Skip Control (>= 44px touch target) */}
      <button
        type="button"
        onClick={handleSkip}
        className="absolute top-4 right-4 z-30 min-h-[44px] min-w-[68px] px-3.5 rounded-xl bg-white/[0.06] border border-white/[0.14] font-mono text-[10px] tracking-[0.18em] uppercase text-slate-200 active:scale-95 transition-transform"
        aria-label="Skip intro animation"
      >
        SKIP
      </button>

      {/* Bottom Telemetry Strip */}
      <div className="absolute bottom-10 inset-x-8 z-30 pointer-events-none flex flex-col items-center gap-2.5">
        <div
          ref={hudTextRef}
          className="font-mono text-[10px] tracking-[0.22em] uppercase text-sky-200/85 text-center"
        >
          NEX-01 // INITIALIZING OPTIC LINK
        </div>
        <div className="w-full max-w-[200px] h-[2px] rounded-full bg-white/[0.10] overflow-hidden">
          <div
            ref={hudBarRef}
            className="h-full w-full origin-left bg-gradient-to-r from-[#A2B29F] via-[#E0F2FE] to-[#38BDF8]"
            style={{ transform: 'scaleX(0)' }}
          />
        </div>
      </div>
    </div>
  );
}
