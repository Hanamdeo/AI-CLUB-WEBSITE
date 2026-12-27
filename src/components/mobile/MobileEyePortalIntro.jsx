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

// Deterministic spiral circuit geometry configuration (zero allocation per frame)
const SPIRAL_ARMS = 12;
const RING_COUNT = 28;
const PULSE_COUNT = 42;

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
    const segCount = 4 + (i % 4);
    for (let s = 0; s < segCount; s++) {
      const start = (s / segCount) * Math.PI * 2 + rng() * 0.25;
      const span = 0.22 + rng() * 0.42;
      const hasVia = rng() > 0.36;
      const hasSpur = rng() > 0.42;
      const spurLen = 0.14 + rng() * 0.24;
      const spurDir = rng() > 0.5 ? 1 : -1;
      const isSage = rng() > 0.78;
      segs.push({ start, span, hasVia, hasSpur, spurLen, spurDir, isSage });
    }
    rings.push({
      zOffset: i / RING_COUNT,
      twist: i * 0.38,
      segs,
      icNodes: Array.from({ length: 3 }, () => ({
        angle: rng() * Math.PI * 2,
        w: 3 + rng() * 4,
      })),
    });
  }

  const pulses = Array.from({ length: PULSE_COUNT }, (_, i) => ({
    arm: i % SPIRAL_ARMS,
    zOffset: rng(),
    speed: 0.45 + rng() * 0.65,
    length: 0.06 + rng() * 0.09,
    isSage: rng() > 0.78,
    width: 1.4 + rng() * 1.9,
  }));

  const armMeta = Array.from({ length: SPIRAL_ARMS }, (_, i) => ({
    baseAngle: (i / SPIRAL_ARMS) * Math.PI * 2,
    wobble: (rng() - 0.5) * 0.12,
    isSage: i % 5 === 2,
    hasDoubleRail: i % 2 === 0,
  }));

  return { rings, pulses, armMeta };
}

/**
 * Draw the hypnotic twisting spiral portal of lit-up PCB circuits on Canvas2D.
 * Zero WebGL overhead — silky 60fps on every mobile chipset.
 */
function drawSpiralCircuitPortal(ctx, width, height, tunnelTime, warpBoost, exitT, data) {
  const cx = width * 0.5;
  const cy = height * 0.5;
  const maxR = Math.hypot(cx, cy) * 1.18;

  // Deep obsidian void backdrop with slight motion trail feel
  ctx.fillStyle = '#04070B';
  ctx.fillRect(0, 0, width, height);

  // Subtle ambient spiral core glow behind traces
  const coreGlowR = maxR * (0.38 + exitT * 0.75);
  const bgGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, coreGlowR);
  bgGrad.addColorStop(0, `rgba(224, 242, 254, ${(0.52 + exitT * 0.45).toFixed(3)})`);
  bgGrad.addColorStop(0.18, `rgba(56, 189, 248, ${(0.36 + exitT * 0.30).toFixed(3)})`);
  bgGrad.addColorStop(0.45, 'rgba(14, 116, 144, 0.18)');
  bgGrad.addColorStop(1, 'rgba(4, 7, 11, 0)');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  const roll = tunnelTime * (0.65 + exitT * 1.4);
  const spiralTwist = 4.2 + exitT * 1.8;
  const travel = tunnelTime * 0.68 * warpBoost;

  const projectR = (z) => {
    // Balanced perspective expansion so lit PCB rings & spurs fill the entire viewport cleanly
    const inv = 1 / (z * 2.35 + 0.16);
    const norm = (inv - 1 / 2.51) / (1 / 0.16 - 1 / 2.51);
    return maxR * (0.03 + Math.pow(Math.max(0, norm), 0.96) * 1.12);
  };

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // 1. Spiraling main PCB bus trunks
  const steps = 30;
  for (let a = 0; a < data.armMeta.length; a++) {
    const arm = data.armMeta[a];
    const baseHue = arm.isSage ? '162, 178, 159' : '56, 189, 248';
    const coreHue = arm.isSage ? '220, 232, 218' : '224, 242, 254';

    // Outer ambient trace
    ctx.beginPath();
    for (let s = 0; s <= steps; s++) {
      const z = 1 - s / steps;
      const r = projectR(z);
      const theta = arm.baseAngle + roll + spiralTwist * (1 - z) + Math.sin(z * 12 + a) * arm.wobble;
      const px = cx + Math.cos(theta) * r;
      const py = cy + Math.sin(theta) * r;
      if (s === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = `rgba(${baseHue}, 0.28)`;
    ctx.lineWidth = arm.hasDoubleRail ? 4.2 : 2.6;
    ctx.stroke();

    // Crisp lit inner conductor
    ctx.strokeStyle = `rgba(${coreHue}, 0.62)`;
    ctx.lineWidth = arm.hasDoubleRail ? 1.5 : 1.05;
    ctx.stroke();

    // Secondary parallel PCB rail on even arms for authentic circuit-board richness
    if (arm.hasDoubleRail) {
      ctx.beginPath();
      for (let s = 0; s <= steps; s++) {
        const z = 1 - s / steps;
        const r = projectR(z);
        const theta = arm.baseAngle + 0.085 + roll + spiralTwist * (1 - z);
        const px = cx + Math.cos(theta) * r;
        const py = cy + Math.sin(theta) * r;
        if (s === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.strokeStyle = `rgba(${baseHue}, 0.22)`;
      ctx.lineWidth = 1.0;
      ctx.stroke();
    }
  }

  // 2. Rushing concentric circuit rings, orthogonal spurs, IC pads & soldered vias
  for (let i = 0; i < data.rings.length; i++) {
    const ring = data.rings[i];
    const z = (ring.zOffset - travel) % 1;
    const wrappedZ = z < 0 ? z + 1 : z;
    if (wrappedZ < 0.015 || wrappedZ > 0.99) continue;

    const r = projectR(wrappedZ);
    const depthAlpha = Math.max(0.18, Math.sin(wrappedZ * Math.PI) * 0.95) * (0.55 + (1 - wrappedZ) * 0.55);
    if (depthAlpha < 0.08) continue;

    const ringAngleBase = roll + ring.twist + spiralTwist * (1 - wrappedZ);
    const scaleWidth = Math.max(1.2, (1 - wrappedZ * 0.65) * 3.2);

    for (let s = 0; s < ring.segs.length; s++) {
      const seg = ring.segs[s];
      const a0 = ringAngleBase + seg.start;
      const a1 = a0 + seg.span;
      const rgb = seg.isSage ? '182, 196, 180' : '56, 189, 248';
      const coreRgb = seg.isSage ? '230, 240, 228' : '224, 242, 254';

      // Soft outer neon trace halo
      ctx.beginPath();
      ctx.arc(cx, cy, r, a0, a1);
      ctx.strokeStyle = `rgba(${rgb}, ${(depthAlpha * 0.44).toFixed(3)})`;
      ctx.lineWidth = scaleWidth * 2.1;
      ctx.stroke();

      // Sharp lit PCB conductor arc
      ctx.strokeStyle = `rgba(${coreRgb}, ${(depthAlpha * 0.85).toFixed(3)})`;
      ctx.lineWidth = Math.max(1.0, scaleWidth * 0.72);
      ctx.stroke();

      // Glowing end-via ring (classic lit PCB solder pad)
      if (seg.hasVia) {
        const vx = cx + Math.cos(a1) * r;
        const vy = cy + Math.sin(a1) * r;
        const vr = Math.max(2.0, scaleWidth * 1.55);
        ctx.beginPath();
        ctx.arc(vx, vy, vr, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(224, 242, 254, ${(depthAlpha * 0.96).toFixed(3)})`;
        ctx.fill();
        ctx.beginPath();
        ctx.arc(vx, vy, vr * 0.46, 0, Math.PI * 2);
        ctx.fillStyle = '#04070B';
        ctx.fill();
      }

      // 45°/90° mitered PCB branch spur linking inward/outward between spiral rails
      if (seg.hasSpur) {
        const midA = a0 + seg.span * 0.5;
        const sx0 = cx + Math.cos(midA) * r;
        const sy0 = cy + Math.sin(midA) * r;
        const rElbow = r * (1 + seg.spurDir * seg.spurLen * 0.48);
        const sx1 = cx + Math.cos(midA) * rElbow;
        const sy1 = cy + Math.sin(midA) * rElbow;
        const endA = midA + seg.spurDir * 0.18;
        const rEnd = r * (1 + seg.spurDir * seg.spurLen * 1.15);
        const sx2 = cx + Math.cos(endA) * rEnd;
        const sy2 = cy + Math.sin(endA) * rEnd;

        ctx.beginPath();
        ctx.moveTo(sx0, sy0);
        ctx.lineTo(sx1, sy1);
        ctx.lineTo(sx2, sy2);
        ctx.strokeStyle = `rgba(125, 211, 252, ${(depthAlpha * 0.72).toFixed(3)})`;
        ctx.lineWidth = Math.max(1.1, scaleWidth * 0.85);
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(sx2, sy2, Math.max(1.8, scaleWidth * 1.05), 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255, 255, 255, ${(depthAlpha * 0.94).toFixed(3)})`;
        ctx.fill();
      }
    }

    // Tiny lit IC rectangular chip nodes along the ring
    for (let n = 0; n < ring.icNodes.length; n++) {
      const node = ring.icNodes[n];
      const na = ringAngleBase + node.angle;
      const nx = cx + Math.cos(na) * r;
      const ny = cy + Math.sin(na) * r;
      const size = Math.max(3, node.w * (1 - wrappedZ * 0.4) * 1.7);
      ctx.save();
      ctx.translate(nx, ny);
      ctx.rotate(na);
      ctx.fillStyle = `rgba(186, 230, 253, ${(depthAlpha * 0.85).toFixed(3)})`;
      ctx.fillRect(-size * 0.5, -size * 0.28, size, size * 0.56);
      ctx.restore();
    }
  }

  // 3. Electric data pulses shooting toward the camera along the spiral trunks
  for (let p = 0; p < data.pulses.length; p++) {
    const pulse = data.pulses[p];
    const arm = data.armMeta[pulse.arm];
    const zHead = (pulse.zOffset - tunnelTime * pulse.speed * warpBoost) % 1;
    const zh = zHead < 0 ? zHead + 1 : zHead;
    const zTail = Math.min(0.99, zh + pulse.length * (0.7 + warpBoost * 0.35));

    const rHead = projectR(zh);
    const aHead = arm.baseAngle + roll + spiralTwist * (1 - zh);
    const hx = cx + Math.cos(aHead) * rHead;
    const hy = cy + Math.sin(aHead) * rHead;

    const rTail = projectR(zTail);
    const aTail = arm.baseAngle + roll + spiralTwist * (1 - zTail);
    const tx = cx + Math.cos(aTail) * rTail;
    const ty = cy + Math.sin(aTail) * rTail;

    const pulseAlpha = Math.sin(zh * Math.PI);
    const pGrad = ctx.createLinearGradient(tx, ty, hx, hy);
    pGrad.addColorStop(0, 'rgba(56, 189, 248, 0)');
    pGrad.addColorStop(
      0.65,
      pulse.isSage
        ? `rgba(182, 196, 180, ${(pulseAlpha * 0.72).toFixed(3)})`
        : `rgba(56, 189, 248, ${(pulseAlpha * 0.85).toFixed(3)})`
    );
    pGrad.addColorStop(1, `rgba(255, 255, 255, ${(pulseAlpha * 1.0).toFixed(3)})`);

    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(hx, hy);
    ctx.strokeStyle = pGrad;
    ctx.lineWidth = pulse.width * (0.7 + (1 - zh) * 1.6);
    ctx.stroke();

    // Glowing pulse head spark
    ctx.beginPath();
    ctx.arc(hx, hy, Math.max(1.2, (1 - zh) * 3.4), 0, Math.PI * 2);
    ctx.fillStyle = `rgba(255, 255, 255, ${(pulseAlpha * 0.95).toFixed(3)})`;
    ctx.fill();
  }

  // 4. Central vortex iris rings & exit aperture bloom
  const innerRingR = Math.max(14, maxR * (0.045 + exitT * 0.55));
  const bloomGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, innerRingR * 2.2);
  bloomGrad.addColorStop(0, `rgba(255, 255, 255, ${(0.88 + exitT * 0.12).toFixed(3)})`);
  bloomGrad.addColorStop(0.28, `rgba(186, 230, 253, ${(0.62 - exitT * 0.15).toFixed(3)})`);
  bloomGrad.addColorStop(0.65, 'rgba(14, 165, 233, 0.16)');
  bloomGrad.addColorStop(1, 'rgba(14, 165, 233, 0)');
  ctx.fillStyle = bloomGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, innerRingR * 2.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();

  // Crisp vignette edge framing the tunnel during flight
  const vig = ctx.createRadialGradient(cx, cy, maxR * 0.25, cx, cy, maxR * 0.96);
  vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
  vig.addColorStop(1, `rgba(4, 7, 11, ${(0.72 * (1 - exitT)).toFixed(3)})`);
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
      const bobY = Math.sin(elapsed * 2.6) * 5 * (1 - s.zoomPull);

      // 1. Robot eye blink & right-eye cyber-iris awakening
      if (eyeGroupRef.current) {
        eyeGroupRef.current.style.transform = `scaleY(${s.blinkScale.toFixed(3)})`;
      }
      if (leftArchEyeRef.current) {
        leftArchEyeRef.current.style.opacity = `${(1 - s.irisWake * 0.45).toFixed(3)}`;
      }
      if (rightArchEyeRef.current) {
        rightArchEyeRef.current.style.opacity = `${Math.max(0, 1 - s.irisWake * 1.4).toFixed(3)}`;
      }
      if (mouthRef.current) {
        mouthRef.current.style.opacity = `${(1 - s.irisWake * 0.85).toFixed(3)}`;
      }
      if (rightIrisRef.current) {
        const irisSpin = elapsed * 145 + s.zoomRaw * 220;
        const irisScale = 0.25 + easeOutCubic(s.irisWake) * 0.85;
        rightIrisRef.current.style.opacity = `${s.irisWake.toFixed(3)}`;
        rightIrisRef.current.style.transform = `scale(${irisScale.toFixed(3)}) rotate(${irisSpin.toFixed(1)}deg)`;
      }

      // 2. Camera lock & exponential zoom into the robot's right eye
      if (robotWrapRef.current) {
        const tx = -EYE_OFFSET_X * s.zoomPull;
        const ty = -EYE_OFFSET_Y * s.zoomPull + bobY;
        robotWrapRef.current.style.transform = `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0) scale(${s.zoomScale.toFixed(4)})`;
        robotWrapRef.current.style.opacity = `${s.robotOpacity.toFixed(3)}`;
      }

      // 3. Spiral circuit portal emerges from inside the eye aperture
      if (portalWrapRef.current) {
        const clipR = Math.pow(s.portalIn, 1.35) * 140;
        portalWrapRef.current.style.opacity = `${Math.min(1, s.portalIn * 1.15).toFixed(3)}`;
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

      // 4. Subtle cyan-white bloom flash as portal opens out to the website
      if (flashRef.current) {
        const flashPeak =
          s.portalExit > 0
            ? Math.sin(Math.min(1, s.portalExit) * Math.PI) * 0.42
            : 0;
        flashRef.current.style.opacity = `${flashPeak.toFixed(3)}`;
      }

      // 5. Status telemetry text & progress bar
      if (hudTextRef.current) {
        if (elapsed < 0.46) {
          hudTextRef.current.textContent = 'NEX-01 // INITIALIZING OPTIC LINK';
        } else if (elapsed < 1.25) {
          hudTextRef.current.textContent = 'OPTIC LOCK // ENTERING CORE';
        } else {
          hudTextRef.current.textContent = 'CIRCUIT PORTAL // DECODING STREAM';
        }
        const hudFade = 1 - Math.max(0, Math.min(1, (elapsed - 2.10) / 0.25));
        hudTextRef.current.style.opacity = `${hudFade.toFixed(3)}`;
      }
      if (hudBarRef.current) {
        const pct = Math.min(1, elapsed / 2.28);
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
        className="absolute inset-0 bg-[#0A0E10]"
      >
        <div className="absolute inset-0 bg-facility-grid opacity-40" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_46%,rgba(56,189,248,0.16)_0%,rgba(162,178,159,0.08)_34%,rgba(10,14,16,0)_68%)]" />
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

      {/* Subtle Exit Bloom Flash */}
      <div
        ref={flashRef}
        aria-hidden="true"
        className="absolute inset-0 z-20 pointer-events-none"
        style={{
          opacity: 0,
          background:
            'radial-gradient(circle at 50% 50%, rgba(255,255,255,0.95) 0%, rgba(186,230,253,0.65) 38%, rgba(14,165,233,0.15) 75%, rgba(4,7,11,0) 100%)',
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
