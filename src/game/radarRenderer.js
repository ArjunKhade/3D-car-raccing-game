import { COLORS } from './race';
/**
 * Modern HiDPI perspective highway radar renderer (inspired by Forza / Tesla ADAS).
 * Draws a sleek circular dark-glass telemetry scope with tapered perspective lanes,
 * curved range arcs, blind-spot proximity arcs, glowing vehicle capsules with
 * taillight streaks, and dynamic threat-lane highlighting.
 */

const MAP_LOOKAHEAD = 165; // meters visible ahead

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

export function drawModernRadar({
  canvas,
  playerX,
  laneWidth,
  enemies,
  totalDistance,
  speedNorm,
  isGameOver,
  now,
}) {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // HiDPI crisp scaling
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const cssW = 148;
  const cssH = 148;
  if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
  }

  ctx.save();
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, cssW, cssH);

  const cx = cssW / 2;
  const cy = cssH / 2;
  const radius = 66;

  // Clip everything inside sleek circular radar scope
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.clip();

  // Deep slate radial glass background
  const bgGrad = ctx.createRadialGradient(cx, cssH - 22, 8, cx, cy, radius * 1.15);
  bgGrad.addColorStop(0, 'rgba(14, 30, 56, 0.90)');
  bgGrad.addColorStop(0.65, 'rgba(8, 16, 30, 0.84)');
  bgGrad.addColorStop(1, 'rgba(4, 9, 18, 0.78)');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, cssW, cssH);

  // Subtle concentric telemetry sweep pulse
  const sweepPhase = ((now * 0.00055 * (1 + speedNorm * 0.65)) % 1);
  const sweepR = 14 + sweepPhase * (radius + 26);
  ctx.strokeStyle = `rgba(255, 214, 24, ${(1 - sweepPhase) * 0.16})`;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(cx, cssH - 28, sweepR, -Math.PI, 0);
  ctx.stroke();

  // --- True Perspective Projection Helper ---
  // Maps (worldX, aheadMeters) -> (screenX, screenY, scale)
  const playerY = cssH - 30;
  const horizonY = 18;
  const halfRoadBottom = 46;
  const halfRoadTop = 14;
  const halfRoadWorld = laneWidth * 1.55;

  const project = (worldX, ahead) => {
    const tLin = clamp(ahead / MAP_LOOKAHEAD, -0.15, 1.05);
    // Perspective foreshortening curve (closer cars span wider, far cars compress smoothly)
    const tPersp = tLin >= 0 ? Math.pow(tLin, 0.72) : tLin * 0.7;
    const y = playerY - tPersp * (playerY - horizonY);
    const halfW = halfRoadBottom + (halfRoadTop - halfRoadBottom) * tPersp;
    const normX = worldX / halfRoadWorld;
    const x = cx + normX * halfW;
    const scale = 1 - tPersp * 0.56;
    return { x, y, scale, halfW, tPersp };
  };

  // --- Tapered Highway Surface Glow ---
  const bL = project(-halfRoadWorld, -12);
  const bR = project(halfRoadWorld, -12);
  const tL = project(-halfRoadWorld, MAP_LOOKAHEAD);
  const tR = project(halfRoadWorld, MAP_LOOKAHEAD);

  const roadGrad = ctx.createLinearGradient(cx, playerY, cx, horizonY);
  roadGrad.addColorStop(0, 'rgba(30, 41, 59, 0.75)');
  roadGrad.addColorStop(0.7, 'rgba(15, 23, 42, 0.52)');
  roadGrad.addColorStop(1, 'rgba(15, 23, 42, 0.08)');
  ctx.fillStyle = roadGrad;
  ctx.beginPath();
  ctx.moveTo(bL.x, bL.y);
  ctx.lineTo(bR.x, bR.y);
  ctx.lineTo(tR.x, tR.y);
  ctx.lineTo(tL.x, tL.y);
  ctx.closePath();
  ctx.fill();

  // --- Curved Distance Range Arcs (50m, 100m, 150m) ---
  for (const dist of [50, 100, 150]) {
    const p = project(0, dist);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(cx - p.halfW - 14, p.y + 4);
    ctx.quadraticCurveTo(cx, p.y - 4, cx + p.halfW + 14, p.y + 4);
    ctx.stroke();
  }

  // --- Glowing Outer Highway Edge Rails ---
  for (const side of [-1, 1]) {
    const eBot = project(side * halfRoadWorld, -12);
    const eTop = project(side * halfRoadWorld, MAP_LOOKAHEAD);
    const edgeGrad = ctx.createLinearGradient(eBot.x, eBot.y, eTop.x, eTop.y);
    edgeGrad.addColorStop(0, 'rgba(255, 214, 24, 0.75)');
    edgeGrad.addColorStop(0.65, 'rgba(255, 214, 24, 0.35)');
    edgeGrad.addColorStop(1, 'rgba(255, 214, 24, 0)');
    ctx.strokeStyle = edgeGrad;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(eBot.x, eBot.y);
    ctx.lineTo(eTop.x, eTop.y);
    ctx.stroke();
  }

  // --- Flowing Perspective Lane Dividers ---
  const segCount = 9;
  const flowPhase = ((totalDistance * 0.085) % 1);
  for (const divX of [-laneWidth / 2, laneWidth / 2]) {
    for (let i = 0; i < segCount; i++) {
      const a0 = ((i - flowPhase) / segCount) * MAP_LOOKAHEAD;
      const a1 = a0 + (MAP_LOOKAHEAD / segCount) * 0.44;
      if (a1 < -10 || a0 > MAP_LOOKAHEAD) continue;
      const p0 = project(divX, Math.max(-10, a0));
      const p1 = project(divX, Math.min(MAP_LOOKAHEAD, a1));
      const alpha = (1 - Math.max(0, p0.tPersp)) * 0.45;
      ctx.strokeStyle = `rgba(226, 232, 240, ${alpha.toFixed(3)})`;
      ctx.lineWidth = Math.max(0.7, 1.45 * p0.scale);
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.stroke();
    }
  }

  // --- Highlight Active Player Lane with Soft Ambient Beam ---
  const activeLaneCenter = clamp(Math.round(playerX / laneWidth) * laneWidth, -laneWidth, laneWidth);
  const alBL = project(activeLaneCenter - laneWidth / 2, 0);
  const alBR = project(activeLaneCenter + laneWidth / 2, 0);
  const alTL = project(activeLaneCenter - laneWidth / 2, MAP_LOOKAHEAD);
  const alTR = project(activeLaneCenter + laneWidth / 2, MAP_LOOKAHEAD);
  const laneGrad = ctx.createLinearGradient(cx, playerY, cx, horizonY);
  laneGrad.addColorStop(0, isGameOver ? 'rgba(239, 68, 68, 0.22)' : 'rgba(255, 214, 24, 0.17)');
  laneGrad.addColorStop(0.65, 'rgba(255, 214, 24, 0.05)');
  laneGrad.addColorStop(1, 'rgba(255, 214, 24, 0)');
  ctx.fillStyle = laneGrad;
  ctx.beginPath();
  ctx.moveTo(alBL.x, alBL.y);
  ctx.lineTo(alBR.x, alBR.y);
  ctx.lineTo(alTR.x, alTR.y);
  ctx.lineTo(alTL.x, alTL.y);
  ctx.closePath();
  ctx.fill();

  // --- Traffic Vehicles (Sorted far-to-near for crisp layering) ---
  let leftBlindSpot = false;
  let rightBlindSpot = false;
  const visible = [];
  for (const e of enemies) {
    const ahead = e.distance - totalDistance;
    if (ahead >= -12 && ahead <= MAP_LOOKAHEAD) {
      visible.push({ e, ahead });
      if (ahead > -8 && ahead < 26) {
        const dx = e.x - playerX;
        if (dx < -1.5 && dx > -5.5) leftBlindSpot = true;
        if (dx > 1.5 && dx < 5.5) rightBlindSpot = true;
      }
    }
  }
  visible.sort((a, b) => b.ahead - a.ahead);

  for (const { e, ahead } of visible) {
    const p = project(e.x, ahead);
    const sameLane = Math.abs(e.x - playerX) < 1.9;
    const isDanger = sameLane && ahead > 0 && ahead < 46;

    const cw = Math.max(5.5, 11.5 * p.scale);
    const ch = Math.max(7.5, (e.variant === 'suv' ? 18 : 15) * p.scale);

    // Threat pulse halo & subtle lock line when directly ahead
    if (isDanger) {
      const pulse = 0.55 + Math.sin(now * 0.015) * 0.35;
      ctx.fillStyle = `rgba(239, 68, 68, ${0.28 * pulse})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, cw * 1.15, 0, Math.PI * 2);
      ctx.fill();

      // Subtle dashed warning tether between player and threat car
      const pp = project(playerX, 0);
      ctx.strokeStyle = `rgba(248, 113, 113, ${0.42 * pulse})`;
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(pp.x, pp.y - 8);
      ctx.lineTo(p.x, p.y + ch / 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Soft glowing taillight streak underneath each traffic car
    const tailGrad = ctx.createLinearGradient(p.x, p.y + ch * 0.3, p.x, p.y + ch * 1.25);
    tailGrad.addColorStop(0, isDanger ? 'rgba(239, 68, 68, 0.72)' : 'rgba(248, 113, 113, 0.42)');
    tailGrad.addColorStop(1, 'rgba(248, 113, 113, 0)');
    ctx.fillStyle = tailGrad;
    ctx.fillRect(p.x - cw * 0.4, p.y + ch * 0.35, cw * 0.8, ch * 0.8);

    // Sleek rounded capsule representing the car
    ctx.fillStyle = '#' + COLORS[e.paint].toString(16).padStart(6, '0');
    ctx.beginPath();
    ctx.roundRect(p.x - cw / 2, p.y - ch / 2, cw, ch, Math.max(2, cw * 0.32));
    ctx.fill();

    // Subtle crisp glass roof highlight
    ctx.fillStyle = 'rgba(255, 255, 255, 0.32)';
    ctx.beginPath();
    ctx.roundRect(p.x - cw * 0.3, p.y - ch * 0.22, cw * 0.6, ch * 0.36, 1.5);
    ctx.fill();

    // Thin outer ring for sharp contrast
    ctx.strokeStyle = isDanger ? '#fca5a5' : 'rgba(255, 255, 255, 0.65)';
    ctx.lineWidth = isDanger ? 1.3 : 0.8;
    ctx.beginPath();
    ctx.roundRect(p.x - cw / 2, p.y - ch / 2, cw, ch, Math.max(2, cw * 0.32));
    ctx.stroke();

    // Crisp micro red taillight bar at rear
    ctx.fillStyle = '#ff3b3b';
    ctx.fillRect(p.x - cw * 0.36, p.y + ch / 2 - 1.8, cw * 0.72, 1.6);
  }

  // --- Side Blind-Spot Proximity Arcs ---
  if (leftBlindSpot) {
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.85)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, radius - 3, Math.PI * 0.78, Math.PI * 1.18);
    ctx.stroke();
  }
  if (rightBlindSpot) {
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.85)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, radius - 3, -Math.PI * 0.18, Math.PI * 0.22);
    ctx.stroke();
  }

  // --- Player Vehicle Marker (Luminous Futuristic Arrow) ---
  const pp = project(playerX, 0);
  const coneGrad = ctx.createLinearGradient(pp.x, pp.y, pp.x, pp.y - 36);
  coneGrad.addColorStop(0, isGameOver ? 'rgba(239, 68, 68, 0.32)' : 'rgba(255, 214, 24, 0.34)');
  coneGrad.addColorStop(1, 'rgba(255, 214, 24, 0)');
  ctx.fillStyle = coneGrad;
  ctx.beginPath();
  ctx.moveTo(pp.x - 4, pp.y - 4);
  ctx.lineTo(pp.x - 20, pp.y - 36);
  ctx.lineTo(pp.x + 20, pp.y - 36);
  ctx.lineTo(pp.x + 4, pp.y - 4);
  ctx.closePath();
  ctx.fill();

  ctx.save();
  ctx.translate(pp.x, pp.y);
  ctx.shadowColor = isGameOver ? '#ef4444' : '#ffd618';
  ctx.shadowBlur = 12;
  ctx.fillStyle = isGameOver ? '#ef4444' : '#ffd618';
  ctx.beginPath();
  ctx.moveTo(0, -10.5);
  ctx.lineTo(7.5, 6.5);
  ctx.lineTo(0, 2.5);
  ctx.lineTo(-7.5, 6.5);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(0, -6.5);
  ctx.lineTo(3.4, 2.5);
  ctx.lineTo(0, 0.8);
  ctx.lineTo(-3.4, 2.5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Subtle top horizon vignette fade inside the circle
  const topFade = ctx.createLinearGradient(cx, 0, cx, 32);
  topFade.addColorStop(0, 'rgba(4, 9, 18, 0.72)');
  topFade.addColorStop(1, 'rgba(4, 9, 18, 0)');
  ctx.fillStyle = topFade;
  ctx.fillRect(0, 0, cssW, 32);

  ctx.restore(); // end circle clip

  // --- Sleek Metallic Outer Bezel Ring + Cardinal Tick Marks ---
  const ringGrad = ctx.createLinearGradient(cx, cy - radius, cx, cy + radius);
  ringGrad.addColorStop(0, 'rgba(148, 163, 184, 0.52)');
  ringGrad.addColorStop(0.5, 'rgba(255, 214, 24, 0.42)');
  ringGrad.addColorStop(1, 'rgba(255, 255, 255, 0.25)');
  ctx.strokeStyle = ringGrad;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.stroke();

  // Subtle outer ambient glow arc on top (speed-reactive telemetry highlight!)
  ctx.strokeStyle = speedNorm > 0.78 ? 'rgba(239, 68, 68, 0.85)' : 'rgba(255, 214, 24, 0.85)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  const arcHalf = 0.2 + speedNorm * 0.65;
  ctx.arc(cx, cy, radius + 3.5, -Math.PI / 2 - arcHalf, -Math.PI / 2 + arcHalf);
  ctx.stroke();

  // Crisp tiny N compass tick
  ctx.fillStyle = 'rgba(226, 232, 240, 0.82)';
  ctx.font = '800 8px "Inter", "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('N', cx, cy - radius + 9);

  ctx.restore();
}