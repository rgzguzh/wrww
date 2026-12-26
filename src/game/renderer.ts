import {
  GOAL_AREA_H,
  GOAL_AREA_W,
  GOAL_BOTTOM,
  GOAL_DEPTH,
  GOAL_TOP,
  CENTER_CIRCLE_R,
  PENALTY_H,
  PENALTY_W,
  PITCH_BOTTOM,
  PITCH_CX,
  PITCH_CY,
  PITCH_H,
  PITCH_LEFT,
  PITCH_RIGHT,
  PITCH_TOP,
  PITCH_W,
  PITCH_X,
  PITCH_Y,
  POST_RADIUS,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  KitColors,
  NetRipple,
  Player,
  WorldState,
} from './types';
import { CLUBS_BY_ID, resolveKitForSide } from './teams';
import { clamp } from './physics';

export class PitchRenderer {
  private pitchCache: HTMLCanvasElement;
  private pitchCacheCtx: CanvasRenderingContext2D;

  constructor() {
    this.pitchCache = document.createElement('canvas');
    this.pitchCache.width = WORLD_WIDTH;
    this.pitchCache.height = WORLD_HEIGHT;
    const ctx = this.pitchCache.getContext('2d');
    if (!ctx) throw new Error('Could not initialize offscreen pitch canvas');
    this.pitchCacheCtx = ctx;
    this.bakeStaticPitch();
  }

  private bakeStaticPitch(): void {
    const ctx = this.pitchCacheCtx;
    ctx.clearRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

    // Outer floodlit night-stadium bowl
    const bgGrad = ctx.createRadialGradient(
      PITCH_CX,
      PITCH_CY,
      140,
      PITCH_CX,
      PITCH_CY,
      WORLD_WIDTH * 0.65
    );
    bgGrad.addColorStop(0, '#0f1c2e');
    bgGrad.addColorStop(0.55, '#0a1220');
    bgGrad.addColorStop(1, '#050911');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

    // Subtle stadium perimeter apron / running track border
    const apronPad = 24;
    ctx.fillStyle = '#0e1726';
    this.roundRect(
      ctx,
      PITCH_X - apronPad - 12,
      PITCH_Y - apronPad - 8,
      PITCH_W + (apronPad + 12) * 2,
      PITCH_H + (apronPad + 8) * 2,
      20
    );
    ctx.fill();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Subtle ad-board perimeter strip along top & bottom edges
    this.drawPerimeterBoards(ctx);

    // Outer grass runoff apron
    ctx.fillStyle = '#0e4126';
    this.roundRect(ctx, PITCH_X - 18, PITCH_Y - 16, PITCH_W + 36, PITCH_H + 32, 10);
    ctx.fill();

    // Mowed alternating grass stripes inside playable pitch
    ctx.save();
    ctx.beginPath();
    ctx.rect(PITCH_X, PITCH_Y, PITCH_W, PITCH_H);
    ctx.clip();

    const stripeCount = 12;
    const stripeW = PITCH_W / stripeCount;
    for (let i = 0; i < stripeCount; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#145f37' : '#1a7042';
      ctx.fillRect(PITCH_X + i * stripeW, PITCH_Y, stripeW + 0.6, PITCH_H);
    }

    // Cross-mowed faint checkerboard sheen for broadcast turf depth
    for (let r = 0; r < 6; r++) {
      ctx.fillStyle = r % 2 === 0 ? 'rgba(255,255,255,0.018)' : 'rgba(0,0,0,0.025)';
      ctx.fillRect(PITCH_X, PITCH_Y + r * (PITCH_H / 6), PITCH_W, PITCH_H / 6);
    }

    // Deterministic micro turf texture speckles
    let seed = 1337;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    ctx.fillStyle = 'rgba(255, 255, 255, 0.035)';
    for (let i = 0; i < 650; i++) {
      const gx = PITCH_X + rand() * PITCH_W;
      const gy = PITCH_Y + rand() * PITCH_H;
      ctx.fillRect(gx, gy, 2, 1);
    }
    ctx.fillStyle = 'rgba(0, 0, 0, 0.06)';
    for (let i = 0; i < 650; i++) {
      const gx = PITCH_X + rand() * PITCH_W;
      const gy = PITCH_Y + rand() * PITCH_H;
      ctx.fillRect(gx, gy, 2, 1.5);
    }

    // Subtle floodlit center illumination pool
    const centerLight = ctx.createRadialGradient(
      PITCH_CX,
      PITCH_CY,
      40,
      PITCH_CX,
      PITCH_CY,
      PITCH_W * 0.62
    );
    centerLight.addColorStop(0, 'rgba(255, 250, 224, 0.09)');
    centerLight.addColorStop(0.55, 'rgba(255, 255, 255, 0.02)');
    centerLight.addColorStop(1, 'rgba(0, 8, 18, 0.24)');
    ctx.fillStyle = centerLight;
    ctx.fillRect(PITCH_X, PITCH_Y, PITCH_W, PITCH_H);

    // Subtle corner floodlight pools
    const corners = [
      [PITCH_LEFT, PITCH_TOP],
      [PITCH_RIGHT, PITCH_TOP],
      [PITCH_LEFT, PITCH_BOTTOM],
      [PITCH_RIGHT, PITCH_BOTTOM],
    ];
    for (const [cx, cy] of corners) {
      const cg = ctx.createRadialGradient(cx, cy, 8, cx, cy, 290);
      cg.addColorStop(0, 'rgba(255, 248, 220, 0.12)');
      cg.addColorStop(1, 'rgba(255, 248, 220, 0)');
      ctx.fillStyle = cg;
      ctx.fillRect(PITCH_X, PITCH_Y, PITCH_W, PITCH_H);
    }
    ctx.restore();

    // Crisp chalk pitch markings
    ctx.strokeStyle = 'rgba(248, 250, 252, 0.9)';
    ctx.lineWidth = 3;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    // Outer boundary rectangle
    ctx.strokeRect(PITCH_LEFT, PITCH_TOP, PITCH_W, PITCH_H);

    // Halfway line
    ctx.beginPath();
    ctx.moveTo(PITCH_CX, PITCH_TOP);
    ctx.lineTo(PITCH_CX, PITCH_BOTTOM);
    ctx.stroke();

    // Center circle & spot
    ctx.beginPath();
    ctx.arc(PITCH_CX, PITCH_CY, CENTER_CIRCLE_R, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(248, 250, 252, 0.95)';
    ctx.beginPath();
    ctx.arc(PITCH_CX, PITCH_CY, 5, 0, Math.PI * 2);
    ctx.fill();

    // Left penalty box & goal area
    ctx.strokeRect(PITCH_LEFT, PITCH_CY - PENALTY_H / 2, PENALTY_W, PENALTY_H);
    ctx.strokeRect(PITCH_LEFT, PITCH_CY - GOAL_AREA_H / 2, GOAL_AREA_W, GOAL_AREA_H);
    ctx.beginPath();
    ctx.arc(PITCH_LEFT + 114, PITCH_CY, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(PITCH_LEFT + 114, PITCH_CY, 68, -0.78, 0.78);
    ctx.stroke();

    // Right penalty box & goal area
    ctx.strokeRect(PITCH_RIGHT - PENALTY_W, PITCH_CY - PENALTY_H / 2, PENALTY_W, PENALTY_H);
    ctx.strokeRect(PITCH_RIGHT - GOAL_AREA_W, PITCH_CY - GOAL_AREA_H / 2, GOAL_AREA_W, GOAL_AREA_H);
    ctx.beginPath();
    ctx.arc(PITCH_RIGHT - 114, PITCH_CY, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(PITCH_RIGHT - 114, PITCH_CY, 68, Math.PI - 0.78, Math.PI + 0.78);
    ctx.stroke();

    // Corner arcs
    const cr = 18;
    ctx.beginPath();
    ctx.arc(PITCH_LEFT, PITCH_TOP, cr, 0, Math.PI / 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(PITCH_RIGHT, PITCH_TOP, cr, Math.PI / 2, Math.PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(PITCH_LEFT, PITCH_BOTTOM, cr, -Math.PI / 2, 0);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(PITCH_RIGHT, PITCH_BOTTOM, cr, Math.PI, Math.PI * 1.5);
    ctx.stroke();

    // Subtle cushioned arcade wall rail outside chalk line (excluding goals)
    ctx.strokeStyle = 'rgba(203, 213, 225, 0.25)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(PITCH_LEFT - 3, PITCH_TOP - 3);
    ctx.lineTo(PITCH_RIGHT + 3, PITCH_TOP - 3);
    ctx.moveTo(PITCH_LEFT - 3, PITCH_BOTTOM + 3);
    ctx.lineTo(PITCH_RIGHT + 3, PITCH_BOTTOM + 3);
    // Left wall segments
    ctx.moveTo(PITCH_LEFT - 3, PITCH_TOP - 3);
    ctx.lineTo(PITCH_LEFT - 3, GOAL_TOP - POST_RADIUS);
    ctx.moveTo(PITCH_LEFT - 3, GOAL_BOTTOM + POST_RADIUS);
    ctx.lineTo(PITCH_LEFT - 3, PITCH_BOTTOM + 3);
    // Right wall segments
    ctx.moveTo(PITCH_RIGHT + 3, PITCH_TOP - 3);
    ctx.lineTo(PITCH_RIGHT + 3, GOAL_TOP - POST_RADIUS);
    ctx.moveTo(PITCH_RIGHT + 3, GOAL_BOTTOM + POST_RADIUS);
    ctx.lineTo(PITCH_RIGHT + 3, PITCH_BOTTOM + 3);
    ctx.stroke();

    // Dark goal interior floor pads
    ctx.fillStyle = '#0c331e';
    ctx.fillRect(PITCH_LEFT - GOAL_DEPTH, GOAL_TOP, GOAL_DEPTH, GOAL_BOTTOM - GOAL_TOP);
    ctx.fillRect(PITCH_RIGHT, GOAL_TOP, GOAL_DEPTH, GOAL_BOTTOM - GOAL_TOP);

    // Subtle stadium floodlight tower halos outside the 4 corners
    const towers = [
      [26, 26],
      [WORLD_WIDTH - 26, 26],
      [26, WORLD_HEIGHT - 26],
      [WORLD_WIDTH - 26, WORLD_HEIGHT - 26],
    ];
    for (const [tx, ty] of towers) {
      const tg = ctx.createRadialGradient(tx, ty, 3, tx, ty, 90);
      tg.addColorStop(0, 'rgba(255, 250, 232, 0.34)');
      tg.addColorStop(0.35, 'rgba(254, 243, 199, 0.12)');
      tg.addColorStop(1, 'rgba(254, 243, 199, 0)');
      ctx.fillStyle = tg;
      ctx.beginPath();
      ctx.arc(tx, ty, 90, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.arc(tx, ty, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fef9c3';
      ctx.beginPath();
      ctx.arc(tx, ty, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawPerimeterBoards(ctx: CanvasRenderingContext2D): void {
    const boardH = 8;
    const segments = 10;
    const segW = PITCH_W / segments;
    const palette = ['#172554', '#0f172a', '#1e293b', '#132a1c'];
    for (let i = 0; i < segments; i++) {
      ctx.fillStyle = palette[i % palette.length];
      ctx.fillRect(PITCH_LEFT + i * segW + 1, PITCH_TOP - 28, segW - 2, boardH);
      ctx.fillRect(PITCH_LEFT + i * segW + 1, PITCH_BOTTOM + 20, segW - 2, boardH);
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(254,190,16,0.09)';
      ctx.fillRect(PITCH_LEFT + i * segW + 8, PITCH_TOP - 26, segW - 16, 4);
      ctx.fillRect(PITCH_LEFT + i * segW + 8, PITCH_BOTTOM + 22, segW - 16, 4);
    }
  }

  private roundRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number
  ): void {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  public render(
    ctx: CanvasRenderingContext2D,
    world: WorldState,
    canvasCssW: number,
    canvasCssH: number,
    timeNow: number
  ): { scale: number; offsetX: number; offsetY: number } {
    // Fit the 1200x760 world cleanly inside the viewport with crisp aspect preservation
    ctx.fillStyle = '#050911';
    ctx.fillRect(0, 0, canvasCssW, canvasCssH);

    const scale = Math.min(canvasCssW / WORLD_WIDTH, canvasCssH / WORLD_HEIGHT);
    const offsetX = (canvasCssW - WORLD_WIDTH * scale) / 2;
    const offsetY = (canvasCssH - WORLD_HEIGHT * scale) / 2;

    let shakeX = 0;
    let shakeY = 0;
    if (world.shakeTime > 0) {
      shakeX = (Math.random() - 0.5) * 2 * world.shakeIntensity;
      shakeY = (Math.random() - 0.5) * 2 * world.shakeIntensity;
    }

    ctx.save();
    ctx.translate(offsetX + shakeX * scale, offsetY + shakeY * scale);
    ctx.scale(scale, scale);

    // 1. Baked floodlit pitch
    ctx.drawImage(this.pitchCache, 0, 0);

    // 2. Cushioned wall rebound flashes
    this.drawWallFlashes(ctx, world);

    // 3. Fluttering corner flags
    this.drawCornerFlags(ctx, timeNow);

    // 4. Slow-Motion ground tint over field (subtle cool cyan contrast shift)
    if (world.slowMoBlend > 0.01) {
      ctx.fillStyle = `rgba(6, 182, 212, ${0.065 * world.slowMoBlend})`;
      ctx.fillRect(PITCH_LEFT, PITCH_TOP, PITCH_W, PITCH_H);
    }

    // 5. Pass-target indicator ring on teammate
    this.drawPassTargetRing(ctx, world, timeNow);

    // 6. Active human player ring / chevron / stamina / shot charge
    this.drawHumanIndicators(ctx, world, timeNow);

    // 7. Hero Slow-Motion dotted aim trajectory guide
    if (world.slowMoBlend > 0.08 && world.phase === 'PLAYING') {
      this.drawSlowMoAimGuide(ctx, world, timeNow);
    }

    // 8. Ball trail behind moving ball
    this.drawBallTrail(ctx, world);

    // 9. Players sorted cleanly by Y for subtle natural overlap
    const homeUsesAway = false;
    const awayUsesAway = world.config.homeClubId === world.config.awayClubId;
    const sortedPlayers = [...world.players].sort((a, b) => a.y - b.y);
    for (const p of sortedPlayers) {
      const clubId = p.side === 'home' ? world.config.homeClubId : world.config.awayClubId;
      const useAway = p.side === 'home' ? homeUsesAway : awayUsesAway;
      const kit = resolveKitForSide(clubId, useAway, p.role === 'GK');
      this.drawPlayer(ctx, p, kit, timeNow, world.slowMoBlend);
    }

    // 10. Ball (shadow + rotating pentagon sphere)
    this.drawBall(ctx, world);

    // 11. Goals (rippling nets + metallic posts & crossbars rendered over ball)
    this.drawGoal(ctx, 'left', world.leftNetRipple);
    this.drawGoal(ctx, 'right', world.rightNetRipple);

    // 12. Particles (celebration confetti, turf puffs, post sparks)
    this.drawParticles(ctx, world);

    ctx.restore();
    return { scale, offsetX, offsetY };
  }

  private drawWallFlashes(ctx: CanvasRenderingContext2D, world: WorldState): void {
    for (const f of world.wallFlashes) {
      ctx.save();
      const grad = ctx.createRadialGradient(f.x, f.y, 2, f.x, f.y, 44);
      grad.addColorStop(0, `rgba(125, 211, 252, ${f.alpha * 0.65})`);
      grad.addColorStop(1, 'rgba(125, 211, 252, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(f.x, f.y, 44, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private drawCornerFlags(ctx: CanvasRenderingContext2D, timeNow: number): void {
    const corners = [
      { x: PITCH_LEFT, y: PITCH_TOP, dx: -1, dy: -1 },
      { x: PITCH_RIGHT, y: PITCH_TOP, dx: 1, dy: -1 },
      { x: PITCH_LEFT, y: PITCH_BOTTOM, dx: -1, dy: 1 },
      { x: PITCH_RIGHT, y: PITCH_BOTTOM, dx: 1, dy: 1 },
    ];
    const wave = Math.sin(timeNow * 4.2) * 3;
    for (const c of corners) {
      const fx = c.x + c.dx * 3;
      const fy = c.y + c.dy * 3;
      // Pole shadow
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath();
      ctx.arc(fx + 2, fy + 2, 3.5, 0, Math.PI * 2);
      ctx.fill();
      // Flag pennant
      ctx.fillStyle = '#FACC15';
      ctx.beginPath();
      ctx.moveTo(fx, fy);
      ctx.lineTo(fx + 14, fy - 4 + wave);
      ctx.lineTo(fx + 11, fy + 4 + wave * 0.7);
      ctx.closePath();
      ctx.fill();
      // Pole tip
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(fx, fy, 2.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawPassTargetRing(ctx: CanvasRenderingContext2D, world: WorldState, timeNow: number): void {
    if (!world.passTargetId || world.phase !== 'PLAYING') return;
    const target = world.players.find((p) => p.id === world.passTargetId);
    if (!target) return;

    const pulse = 1 + Math.sin(timeNow * 6) * 0.08;
    ctx.save();
    ctx.translate(target.x, target.y);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.52)';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 5]);
    ctx.rotate(timeNow * 0.9);
    ctx.beginPath();
    ctx.arc(0, 0, (target.radius + 9) * pulse, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  private drawHumanIndicators(ctx: CanvasRenderingContext2D, world: WorldState, timeNow: number): void {
    if (world.phase !== 'PLAYING') return;
    const active = world.players.find((p) => p.isHumanControlled && p.side === 'home');
    if (!active) return;

    const homeClub = CLUBS_BY_ID[world.config.homeClubId];
    const ringColor = world.slowMoActive ? '#22D3EE' : homeClub.scoreAccent === '#FFFFFF' ? '#38BDF8' : homeClub.scoreAccent;

    ctx.save();
    ctx.translate(active.x, active.y);

    // Outer ground ring
    const pulse = 1 + Math.sin(timeNow * 5.2) * 0.05;
    ctx.strokeStyle = ringColor;
    ctx.lineWidth = 2.8;
    ctx.globalAlpha = 0.9;
    ctx.beginPath();
    ctx.arc(0, 0, (active.radius + 8) * pulse, 0, Math.PI * 2);
    ctx.stroke();

    // Soft halo fill
    ctx.fillStyle = ringColor;
    ctx.globalAlpha = 0.14;
    ctx.beginPath();
    ctx.arc(0, 0, (active.radius + 8) * pulse, 0, Math.PI * 2);
    ctx.fill();

    // Forward directional chevron
    ctx.globalAlpha = 0.95;
    ctx.save();
    ctx.rotate(active.facing);
    ctx.fillStyle = ringColor;
    ctx.beginPath();
    ctx.moveTo(active.radius + 17, 0);
    ctx.lineTo(active.radius + 10, -5.5);
    ctx.lineTo(active.radius + 10, 5.5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Compact floating downward pointer triangle above player
    ctx.globalAlpha = 0.92;
    const bob = Math.sin(timeNow * 6) * 2;
    ctx.fillStyle = ringColor;
    ctx.beginPath();
    ctx.moveTo(0, -active.radius - 13 + bob);
    ctx.lineTo(-5.5, -active.radius - 21 + bob);
    ctx.lineTo(5.5, -active.radius - 21 + bob);
    ctx.closePath();
    ctx.fill();

    // Stamina arc (shown cleanly below active player when below 97%)
    if (active.stamina < 97 || active.isSprinting) {
      const r = active.radius + 14;
      const start = Math.PI * 0.28;
      const end = Math.PI * 0.72;
      const frac = clamp(active.stamina / 100, 0, 1);
      ctx.globalAlpha = 0.85;
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.7)';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, r, start, end);
      ctx.stroke();

      ctx.strokeStyle = frac > 0.35 ? '#34D399' : '#F59E0B';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(0, 0, r, start, start + (end - start) * frac);
      ctx.stroke();
    }

    // Curved Shot Power Meter arc when charging F / J
    if (world.isChargingShot) {
      const charge = clamp(world.shotCharge, 0, 1);
      const r = active.radius + 20;
      const start = Math.PI * 0.16;
      const end = Math.PI * 0.84;
      ctx.globalAlpha = 0.95;
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, r, end, start, true);
      ctx.stroke();

      const meterColor =
        charge < 0.45 ? '#22C55E' : charge < 0.78 ? '#FACC15' : '#EF4444';
      ctx.strokeStyle = meterColor;
      ctx.lineWidth = 4.6;
      ctx.beginPath();
      ctx.arc(0, 0, r, end, end - (end - start) * charge, true);
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawSlowMoAimGuide(
    ctx: CanvasRenderingContext2D,
    world: WorldState,
    timeNow: number
  ): void {
    const active = world.players.find((p) => p.isHumanControlled && p.side === 'home');
    if (!active) return;

    const showFull = active.hasBall || world.isChargingShot;
    const alpha = (showFull ? 0.92 : 0.32) * world.slowMoBlend;
    const guideLen = showFull
      ? 145 + (world.isChargingShot ? world.shotCharge * 170 : 40)
      : 78;

    const dirX = Math.cos(active.facing);
    const dirY = Math.sin(active.facing);
    const perpX = -dirY;
    const perpY = dirX;
    const curveShift = world.isChargingShot ? world.chargeCurveInput * 52 : 0;

    const sx = active.x + dirX * (active.radius + 14);
    const sy = active.y + dirY * (active.radius + 14);
    const ex = sx + dirX * guideLen + perpX * curveShift;
    const ey = sy + dirY * guideLen + perpY * curveShift;
    const cx = sx + dirX * guideLen * 0.52;
    const cy = sy + dirY * guideLen * 0.52;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = '#22D3EE';
    ctx.lineWidth = showFull ? 3 : 2;
    ctx.lineCap = 'round';
    ctx.setLineDash([7, 8]);
    ctx.lineDashOffset = -timeNow * 36;

    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo(cx, cy, ex, ey);
    ctx.stroke();
    ctx.setLineDash([]);

    // Reticle arrowhead / target dot
    if (showFull) {
      const ang = Math.atan2(ey - cy, ex - cx);
      ctx.fillStyle = '#67E8F9';
      ctx.beginPath();
      ctx.moveTo(ex, ey);
      ctx.lineTo(ex - Math.cos(ang - 0.45) * 12, ey - Math.sin(ang - 0.45) * 12);
      ctx.lineTo(ex - Math.cos(ang + 0.45) * 12, ey - Math.sin(ang + 0.45) * 12);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = 'rgba(103, 232, 249, 0.55)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(ex, ey, 9, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawPlayer(
    ctx: CanvasRenderingContext2D,
    p: Player,
    kit: KitColors,
    timeNow: number,
    slowMoBlend: number
  ): void {
    ctx.save();
    ctx.translate(p.x, p.y);

    // Subtle cool cyan rim behind opponent during hero slow-mo for dramatic readability
    if (p.side === 'away' && slowMoBlend > 0.2) {
      ctx.strokeStyle = `rgba(34, 211, 238, ${0.28 * slowMoBlend})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, p.radius + 3, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Ground drop shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
    ctx.beginPath();
    ctx.ellipse(2.5, 4.5, p.radius * 0.96, p.radius * 0.78, p.facing, 0, Math.PI * 2);
    ctx.fill();

    // Rotate into player's facing frame (+X is forward)
    ctx.save();
    ctx.rotate(p.facing);

    const speed = Math.hypot(p.vx, p.vy);
    const isMoving = speed > 18;
    const stride = isMoving ? Math.sin(p.stridePhase) * 6.5 : 0;
    const kickOffset = p.kickAnim > 0 ? Math.sin(p.kickAnim * Math.PI) * 11 : 0;
    const tackling = p.tackleTimer > 0;

    // 1. Boots & socks (animated feet)
    const leftFootX = tackling ? 13 : stride + kickOffset * 0.9;
    const rightFootX = tackling ? -5 : -stride;
    const footSpreadY = 6.2;

    // Left boot
    ctx.fillStyle = kit.socks;
    this.roundRect(ctx, leftFootX - 6, -footSpreadY - 3, 10, 6, 3);
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.ellipse(leftFootX + 3.5, -footSpreadY, 5, 3.3, 0, 0, Math.PI * 2);
    ctx.fill();

    // Right boot
    ctx.fillStyle = kit.socks;
    this.roundRect(ctx, rightFootX - 6, footSpreadY - 3, 10, 6, 3);
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.ellipse(rightFootX + 3.5, footSpreadY, 5, 3.3, 0, 0, Math.PI * 2);
    ctx.fill();

    // 2. Shorts subtle glimpse behind hips
    ctx.fillStyle = kit.shorts;
    ctx.beginPath();
    ctx.ellipse(-4.5, 0, 7.5, 11.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // 3. Arms / hands (goalkeepers wear prominent padded gloves)
    const armSwing = isMoving ? -stride * 0.45 : 0;
    ctx.fillStyle = p.skinColor;
    ctx.beginPath();
    ctx.ellipse(3 + armSwing * 0.5, -14.5, 4.5, 3.4, 0.25, 0, Math.PI * 2);
    ctx.ellipse(3 - armSwing * 0.5, 14.5, 4.5, 3.4, -0.25, 0, Math.PI * 2);
    ctx.fill();

    if (p.role === 'GK') {
      // Prominent white/accent keeper gloves
      ctx.fillStyle = '#F8FAFC';
      ctx.strokeStyle = kit.trim;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(6.5, -15, 5.2, 4.2, 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(6.5, 15, 5.2, 4.2, -0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // 4. Athletic Top-Down Torso & Shoulders clipped to jersey silhouette
    const torsoW = 10.5;
    const torsoH = 14.8;
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(0, 0, torsoW, torsoH, 0, 0, Math.PI * 2);
    ctx.clip();

    if (kit.pattern === 'stripes') {
      // Fenerbahçe iconic vertical yellow & navy stripes
      ctx.fillStyle = kit.primary;
      ctx.fillRect(-torsoW - 2, -torsoH - 2, torsoW * 2 + 4, torsoH * 2 + 4);
      ctx.fillStyle = kit.secondary;
      const stripeCount = 5;
      const sw = (torsoH * 2) / stripeCount;
      for (let i = 0; i < stripeCount; i += 2) {
        ctx.fillRect(-torsoW - 2, -torsoH + i * sw, torsoW * 2 + 4, sw + 0.5);
      }
      // Subtle gold side cuff trim
      ctx.strokeStyle = kit.trim;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-torsoW, -torsoH + 2);
      ctx.lineTo(torsoW, -torsoH + 2);
      ctx.moveTo(-torsoW, torsoH - 2);
      ctx.lineTo(torsoW, torsoH - 2);
      ctx.stroke();
    } else if (kit.pattern === 'half-and-half') {
      // Galatasaray iconic half-and-half red & amber split jersey
      ctx.fillStyle = kit.primary;
      ctx.fillRect(-torsoW - 2, -torsoH - 2, torsoW * 2 + 4, torsoH + 2);
      ctx.fillStyle = kit.secondary;
      ctx.fillRect(-torsoW - 2, 0, torsoW * 2 + 4, torsoH + 2);
      // Crisp centerline seam
      ctx.strokeStyle = 'rgba(0,0,0,0.18)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-torsoW, 0);
      ctx.lineTo(torsoW, 0);
      ctx.stroke();
    } else if (kit.pattern === 'sash') {
      // Away Fenerbahçe diagonal gold sash over navy
      ctx.fillStyle = kit.primary;
      ctx.fillRect(-torsoW - 2, -torsoH - 2, torsoW * 2 + 4, torsoH * 2 + 4);
      ctx.fillStyle = kit.secondary;
      ctx.beginPath();
      ctx.moveTo(-torsoW, -torsoH);
      ctx.lineTo(-torsoW + 7, -torsoH);
      ctx.lineTo(torsoW, torsoH);
      ctx.lineTo(torsoW - 7, torsoH);
      ctx.closePath();
      ctx.fill();
    } else if (kit.pattern === 'split-shoulders') {
      // Away Galatasaray charcoal with red/amber shoulder trim
      ctx.fillStyle = kit.primary;
      ctx.fillRect(-torsoW - 2, -torsoH - 2, torsoW * 2 + 4, torsoH * 2 + 4);
      ctx.fillStyle = kit.secondary;
      ctx.fillRect(-torsoW - 2, -torsoH - 2, torsoW * 2 + 4, 7.5);
      ctx.fillStyle = kit.trim;
      ctx.fillRect(-torsoW - 2, torsoH - 5.5, torsoW * 2 + 4, 7.5);
    } else {
      // Real Madrid crisp white with gold & black shoulder trim (and GK kits)
      ctx.fillStyle = kit.primary;
      ctx.fillRect(-torsoW - 2, -torsoH - 2, torsoW * 2 + 4, torsoH * 2 + 4);
      // Shoulder stripes
      ctx.fillStyle = kit.secondary;
      ctx.fillRect(-4, -torsoH - 1, 8, 4.2);
      ctx.fillRect(-4, torsoH - 3.2, 8, 4.2);
      // Thin dark trim accents
      ctx.fillStyle = kit.trim;
      ctx.fillRect(-3.5, -torsoH + 3.2, 7, 1.8);
      ctx.fillRect(-3.5, torsoH - 5, 7, 1.8);
    }

    // Subtle 3D shading across jersey edge
    const shadeGrad = ctx.createLinearGradient(-torsoW, 0, torsoW, 0);
    shadeGrad.addColorStop(0, 'rgba(0,0,0,0.22)');
    shadeGrad.addColorStop(0.55, 'rgba(255,255,255,0.08)');
    shadeGrad.addColorStop(1, 'rgba(0,0,0,0.16)');
    ctx.fillStyle = shadeGrad;
    ctx.fillRect(-torsoW - 2, -torsoH - 2, torsoW * 2 + 4, torsoH * 2 + 4);

    ctx.restore();

    // Jersey outline for razor-sharp turf separation
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.5)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(0, 0, torsoW, torsoH, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Collar accent
    ctx.strokeStyle = kit.collar;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(2.5, 0, 6.2, Math.PI * 0.55, Math.PI * 1.45);
    ctx.stroke();

    // 5. Head & Hair
    ctx.fillStyle = p.skinColor;
    ctx.beginPath();
    ctx.arc(2.2, 0, 7.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.3)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Hair cap positioned toward back/top of head
    ctx.fillStyle = p.hairColor;
    ctx.beginPath();
    ctx.arc(0.4, 0, 7.3, Math.PI * 0.35, Math.PI * 1.65);
    ctx.closePath();
    ctx.fill();

    // Tiny specular crown highlight
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.beginPath();
    ctx.ellipse(-1.2, -1.8, 2.2, 1.4, -0.4, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore(); // undo facing rotation so jersey number stays upright & readable!

    // 6. Crisp upright jersey number badge near lower back/shoulders
    ctx.font = '700 10.5px "Barlow Condensed", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const numStr = String(p.number);
    const numX = -Math.cos(p.facing) * 6.5;
    const numY = -Math.sin(p.facing) * 6.5 + 0.5;
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = kit.numberStroke;
    ctx.strokeText(numStr, numX, numY);
    ctx.fillStyle = kit.numberColor;
    ctx.fillText(numStr, numX, numY);

    // 7. Brief stagger visual if just tackled
    if (p.stunTimer > 0.08) {
      ctx.strokeStyle = 'rgba(253, 224, 71, 0.8)';
      ctx.lineWidth = 1.8;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.arc(0, 0, p.radius + 5, timeNow * 8, timeNow * 8 + Math.PI * 1.5);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.restore();
  }

  private drawBallTrail(ctx: CanvasRenderingContext2D, world: WorldState): void {
    const trail = world.ball.trail;
    if (trail.length < 2) return;
    for (let i = 0; i < trail.length; i++) {
      const t = trail[i];
      const frac = (i + 1) / trail.length;
      const r = world.ball.radius * (0.35 + frac * 0.58);
      ctx.fillStyle = world.slowMoActive
        ? `rgba(103, 232, 249, ${t.alpha * 0.36 * frac})`
        : `rgba(255, 255, 255, ${t.alpha * 0.32 * frac})`;
      ctx.beginPath();
      ctx.arc(t.x, t.y - t.z * 0.32, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawBall(ctx: CanvasRenderingContext2D, world: WorldState): void {
    const ball = world.ball;
    const lift = ball.z * 0.38;
    const visualScale = 1 + clamp(ball.z * 0.011, 0, 0.45);
    const r = ball.radius * visualScale;

    // Ground shadow
    ctx.fillStyle = `rgba(0, 0, 0, ${clamp(0.42 - ball.z * 0.006, 0.16, 0.42)})`;
    ctx.beginPath();
    ctx.ellipse(
      ball.x + 2.5 + lift * 0.4,
      ball.y + 3.5 + lift * 0.25,
      ball.radius * 0.96,
      ball.radius * 0.72,
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();

    ctx.save();
    ctx.translate(ball.x, ball.y - lift);

    // Crisp leather sphere base
    const grad = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.15, 0, 0, r);
    grad.addColorStop(0, '#FFFFFF');
    grad.addColorStop(0.75, '#E2E8F0');
    grad.addColorStop(1, '#94A3B8');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    // Rotating classic football pentagon panels
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, r - 0.5, 0, Math.PI * 2);
    ctx.clip();
    ctx.rotate(ball.rollAngle);
    ctx.fillStyle = '#0F172A';
    // Center pentagon
    this.drawPolygon(ctx, 0, 0, r * 0.38, 5);
    ctx.fill();
    // Outer orbiting patches
    for (let i = 0; i < 5; i++) {
      const ang = (i * Math.PI * 2) / 5;
      this.drawPolygon(ctx, Math.cos(ang) * r * 0.85, Math.sin(ang) * r * 0.85, r * 0.3, 5);
      ctx.fill();
    }
    ctx.restore();

    // Sharp ball rim stroke
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.72)';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
  }

  private drawPolygon(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    radius: number,
    sides: number
  ): void {
    ctx.beginPath();
    for (let i = 0; i < sides; i++) {
      const a = (i * Math.PI * 2) / sides - Math.PI / 2;
      const px = cx + Math.cos(a) * radius;
      const py = cy + Math.sin(a) * radius;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  private drawGoal(
    ctx: CanvasRenderingContext2D,
    side: 'left' | 'right',
    ripple: NetRipple
  ): void {
    const isLeft = side === 'left';
    const xFront = isLeft ? PITCH_LEFT : PITCH_RIGHT;
    const xBack = isLeft ? PITCH_LEFT - GOAL_DEPTH : PITCH_RIGHT + GOAL_DEPTH;
    const dir = isLeft ? -1 : 1;

    ctx.save();

    // Compute ripple bulge along the back mesh
    const decay = Math.exp(-ripple.time * 3.8);
    const waveOffset = (y: number) => {
      if (ripple.strength <= 0.01 || decay < 0.02) return 0;
      const dy = (y - ripple.y) / 68;
      const gauss = Math.exp(-dy * dy);
      return dir * Math.sin(ripple.time * 24) * ripple.strength * decay * gauss * 14;
    };

    // Diamond net mesh
    ctx.strokeStyle = 'rgba(241, 245, 249, 0.34)';
    ctx.lineWidth = 1.15;

    const cols = 5;
    const rows = 14;
    // Horizontal lines
    for (let r = 0; r <= rows; r++) {
      const y = GOAL_TOP + (r / rows) * (GOAL_BOTTOM - GOAL_TOP);
      const bulge = waveOffset(y);
      ctx.beginPath();
      ctx.moveTo(xFront, y);
      ctx.quadraticCurveTo(xFront + (xBack - xFront) * 0.5 + bulge * 0.6, y, xBack + bulge, y);
      ctx.stroke();
    }
    // Vertical net cords
    for (let c = 1; c <= cols; c++) {
      const t = c / cols;
      ctx.beginPath();
      for (let r = 0; r <= rows; r++) {
        const y = GOAL_TOP + (r / rows) * (GOAL_BOTTOM - GOAL_TOP);
        const x = xFront + (xBack - xFront) * t + waveOffset(y) * t;
        if (r === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    // Thick white steel back/side frame
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.78)';
    ctx.lineWidth = 3.2;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(xFront, GOAL_TOP);
    ctx.lineTo(xBack, GOAL_TOP);
    for (let r = 0; r <= rows; r++) {
      const y = GOAL_TOP + (r / rows) * (GOAL_BOTTOM - GOAL_TOP);
      ctx.lineTo(xBack + waveOffset(y), y);
    }
    ctx.lineTo(xFront, GOAL_BOTTOM);
    ctx.stroke();

    // Front crossbar & posts
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(xFront, GOAL_TOP);
    ctx.lineTo(xFront, GOAL_BOTTOM);
    ctx.stroke();

    // Steel goal posts with subtle depth shadow
    const postYs = [GOAL_TOP, GOAL_BOTTOM];
    for (const py of postYs) {
      ctx.fillStyle = 'rgba(0,0,0,0.42)';
      ctx.beginPath();
      ctx.arc(xFront + 2, py + 2.5, POST_RADIUS + 0.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(xFront, py, POST_RADIUS, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#64748B';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawParticles(ctx: CanvasRenderingContext2D, world: WorldState): void {
    for (const p of world.particles) {
      ctx.save();
      ctx.globalAlpha = clamp(p.alpha, 0, 1);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);
      ctx.fillStyle = p.color;
      if (p.shape === 'circle') {
        ctx.beginPath();
        ctx.arc(0, 0, p.size, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.shape === 'confetti') {
        ctx.fillRect(-p.size, -p.size * 0.45, p.size * 2, p.size * 0.9);
      } else {
        ctx.fillRect(-p.size * 0.5, -p.size * 0.5, p.size, p.size);
      }
      ctx.restore();
    }
  }
}
