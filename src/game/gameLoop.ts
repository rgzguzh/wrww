import {
  BALL_RADIUS,
  GamePhase,
  GK_RADIUS,
  HudSnapshot,
  MatchConfig,
  MAX_SHOT_SPEED,
  MIN_SHOT_SPEED,
  PASS_SPEED,
  PITCH_BOTTOM,
  PITCH_CX,
  PITCH_CY,
  PITCH_LEFT,
  PITCH_RIGHT,
  PITCH_TOP,
  PLAYER_RADIUS,
  Player,
  PlayerRole,
  SLOW_MO_SCALE,
  TeamSide,
  WorldState,
} from './types';
import { CLUBS_BY_ID } from './teams';
import {
  assignBallOwner,
  clamp,
  dist,
  executePass,
  executeShot,
  lerpAngle,
  normalize,
  resolveBallPlayerInteractions,
  resolvePlayerCollisions,
  spawnParticles,
  triggerTackle,
  updateBallPhysics,
  updatePlayerKinematics,
} from './physics';
import { findBestPassTarget, updateAIPlayers } from './ai';
import { PitchRenderer } from './renderer';

const DEFAULT_CONFIG: MatchConfig = {
  homeClubId: 'fenerbahce',
  awayClubId: 'galatasaray',
  difficulty: 'normal',
  duration: 180,
};

function createTeamPlayers(
  side: TeamSide,
  clubId: MatchConfig['homeClubId']
): Player[] {
  const club = CLUBS_BY_ID[clubId];
  const isHome = side === 'home';
  const dir = isHome ? 1 : -1;

  // Compact 4v4 diamond formation: GK, DEF, WING, FWD
  const specs: Array<{
    role: PlayerRole;
    numIdx: number;
    hx: number;
    hy: number;
    humanStart: boolean;
  }> = [
    {
      role: 'GK',
      numIdx: 0,
      hx: isHome ? PITCH_LEFT + 44 : PITCH_RIGHT - 44,
      hy: PITCH_CY,
      humanStart: false,
    },
    {
      role: 'DEF',
      numIdx: 1,
      hx: PITCH_CX - 255 * dir,
      hy: PITCH_CY + 12 * dir,
      humanStart: false,
    },
    {
      role: 'WING',
      numIdx: 2,
      hx: PITCH_CX - 115 * dir,
      hy: PITCH_CY - 125 * dir,
      humanStart: false,
    },
    {
      role: 'FWD',
      numIdx: 3,
      hx: PITCH_CX - 62 * dir,
      hy: PITCH_CY + 24 * dir,
      humanStart: isHome,
    },
  ];

  return specs.map((s, idx) => ({
    id: `${side}-${s.role.toLowerCase()}`,
    side,
    role: s.role,
    number: club.outfieldNumbers[s.numIdx],
    x: s.hx,
    y: s.hy,
    vx: 0,
    vy: 0,
    facing: isHome ? 0 : Math.PI,
    radius: s.role === 'GK' ? GK_RADIUS : PLAYER_RADIUS,
    homeX: s.hx,
    homeY: s.hy,
    skinColor: club.skinTones[idx],
    hairColor: club.hairColors[idx],
    stridePhase: idx * 1.4,
    kickAnim: 0,
    stamina: 100,
    isSprinting: false,
    tackleTimer: 0,
    tackleCooldown: 0,
    tackleDirX: dir,
    tackleDirY: 0,
    stunTimer: 0,
    diveTimer: 0,
    diveCooldown: 0,
    diveDirY: 0,
    aiActionTimer: 0.2,
    passReceiveCooldown: 0,
    isHumanControlled: s.humanStart,
    hasBall: false,
  }));
}

function createInitialWorld(config: MatchConfig, phase: GamePhase): WorldState {
  return {
    phase,
    subPhase: phase === 'PLAYING' ? 'KICKOFF' : 'OPEN_PLAY',
    subPhaseTimer: phase === 'PLAYING' ? 0.9 : 0,
    config: { ...config },
    timeRemaining: config.duration,
    slowMoActive: false,
    slowMoBlend: 0,
    players: [
      ...createTeamPlayers('home', config.homeClubId),
      ...createTeamPlayers('away', config.awayClubId),
    ],
    ball: {
      x: PITCH_CX,
      y: PITCH_CY,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      spin: 0,
      radius: BALL_RADIUS,
      rollAngle: 0,
      ownerId: null,
      lastTouchSide: null,
      lastTouchPlayerId: null,
      lastTouchNumber: null,
      lastKickWasShot: false,
      lastShotCountedOnTarget: false,
      lastShotSide: null,
      shotGraceTimer: 0,
      trail: [],
    },
    stats: {
      homeGoals: 0,
      awayGoals: 0,
      homeShots: 0,
      awayShots: 0,
      homeShotsOnTarget: 0,
      awayShotsOnTarget: 0,
      homePossessionTime: 0,
      awayPossessionTime: 0,
    },
    goalBanner: null,
    particles: [],
    wallFlashes: [],
    leftNetRipple: { y: PITCH_CY, strength: 0, time: 10 },
    rightNetRipple: { y: PITCH_CY, strength: 0, time: 10 },
    shakeTime: 0,
    shakeIntensity: 0,
    shotCharge: 0,
    isChargingShot: false,
    chargeCurveInput: 0,
    passTargetId: null,
    gkHoldPlayerId: null,
    kickoffSide: 'home',
    kickoffBannerTimer: phase === 'PLAYING' ? 1.15 : 0,
    matchElapsed: 0,
    hitStopTimer: 0,
    goalBannerKey: 0,
  };
}

export class GameEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private renderer: PitchRenderer;
  private world: WorldState;
  private rafId: number | null = null;
  private lastTime = 0;
  private hudEmitTimer = 0;
  private onHudUpdate: (snapshot: HudSnapshot) => void;
  private keys = new Set<string>();
  private cssW = 1280;
  private cssH = 720;
  private disposed = false;

  constructor(canvas: HTMLCanvasElement, onHudUpdate: (snapshot: HudSnapshot) => void) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable');
    this.ctx = ctx;
    this.renderer = new PitchRenderer();
    this.onHudUpdate = onHudUpdate;
    this.world = createInitialWorld(DEFAULT_CONFIG, 'TITLE_MENU');

    this.handleResize = this.handleResize.bind(this);
    this.handleKeyDown = this.handleKeyDown.bind(this);
    this.handleKeyUp = this.handleKeyUp.bind(this);
    this.handleBlur = this.handleBlur.bind(this);
    this.tick = this.tick.bind(this);

    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown, { passive: false });
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);

    this.handleResize();
    this.emitHud();
    this.lastTime = performance.now();
    this.rafId = requestAnimationFrame(this.tick);
  }

  public dispose(): void {
    this.disposed = true;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
  }

  private handleResize(): void {
    const parent = this.canvas.parentElement;
    const w = parent ? parent.clientWidth : window.innerWidth;
    const h = parent ? parent.clientHeight : window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.cssW = Math.max(320, w);
    this.cssH = Math.max(240, h);
    this.canvas.width = Math.floor(this.cssW * dpr);
    this.canvas.height = Math.floor(this.cssH * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  public previewConfig(config: MatchConfig): void {
    if (this.world.phase === 'TITLE_MENU') {
      const clubsChanged =
        this.world.config.homeClubId !== config.homeClubId ||
        this.world.config.awayClubId !== config.awayClubId;
      this.world.config = { ...config };
      this.world.timeRemaining = config.duration;
      if (clubsChanged) {
        this.world.players = [
          ...createTeamPlayers('home', config.homeClubId),
          ...createTeamPlayers('away', config.awayClubId),
        ];
        this.world.ball.x = PITCH_CX;
        this.world.ball.y = PITCH_CY;
        this.world.ball.vx = 0;
        this.world.ball.vy = 0;
        this.world.ball.ownerId = null;
      }
      this.emitHud();
    }
  }

  public startMatch(config: MatchConfig): void {
    this.keys.clear();
    this.world = createInitialWorld(config, 'PLAYING');
    this.resetKickoffPositions('home');
    this.world.subPhase = 'KICKOFF';
    this.world.subPhaseTimer = 0.85;
    this.world.kickoffBannerTimer = 1.1;
    this.emitHud();
  }

  public togglePause(): void {
    if (this.world.phase === 'PLAYING') {
      this.world.phase = 'PAUSED';
      this.keys.clear();
      this.world.isChargingShot = false;
      this.world.shotCharge = 0;
      this.emitHud();
    } else if (this.world.phase === 'PAUSED') {
      this.world.phase = 'PLAYING';
      this.lastTime = performance.now();
      this.emitHud();
    }
  }

  public restartMatch(): void {
    this.startMatch(this.world.config);
  }

  public returnToMenu(): void {
    this.keys.clear();
    this.world = createInitialWorld(this.world.config, 'TITLE_MENU');
    this.emitHud();
  }

  public toggleSlowMo(): void {
    if (this.world.phase !== 'PLAYING') return;
    this.world.slowMoActive = !this.world.slowMoActive;
    this.emitHud();
  }

  private handleBlur(): void {
    this.keys.clear();
    if (this.world.isChargingShot) {
      this.releaseShot();
    }
  }

  private handleKeyDown(e: KeyboardEvent): void {
    const code = e.code;

    // Prevent browser scrolling on game keys
    if (
      code === 'Space' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight'
    ) {
      e.preventDefault();
    }

    if (code === 'Escape' || code === 'KeyP') {
      if (this.world.phase === 'PLAYING' || this.world.phase === 'PAUSED') {
        e.preventDefault();
        this.togglePause();
      }
      return;
    }

    if (this.world.phase !== 'PLAYING') return;

    const alreadyDown = this.keys.has(code);
    this.keys.add(code);

    if (alreadyDown) return;

    // E: Instant toggle for Slow-Motion Mode (no lockout)
    if (code === 'KeyE') {
      this.toggleSlowMo();
      return;
    }

    // Space: Pass (when possessing) or Switch Player (when defending)
    if (code === 'Space') {
      this.handleContextualSpace();
      return;
    }

    // F or J: Begin charging Power Shot
    if (code === 'KeyF' || code === 'KeyJ') {
      const human = this.getHumanPlayer();
      if (human && this.world.subPhase !== 'GOAL_CELEBRATION') {
        this.world.isChargingShot = true;
        this.world.shotCharge = 0.08;
        this.world.chargeCurveInput = 0;
      }
      return;
    }

    // Q or K: Quick lunge/slide tackle
    if (code === 'KeyQ' || code === 'KeyK') {
      const human = this.getHumanPlayer();
      if (human && !human.hasBall && this.world.subPhase === 'OPEN_PLAY') {
        const input = this.getMoveInput();
        triggerTackle(
          this.world,
          human,
          input.x !== 0 || input.y !== 0 ? input.x : Math.cos(human.facing),
          input.x !== 0 || input.y !== 0 ? input.y : Math.sin(human.facing)
        );
      }
    }
  }

  private handleKeyUp(e: KeyboardEvent): void {
    const code = e.code;
    this.keys.delete(code);

    if (
      (code === 'KeyF' || code === 'KeyJ') &&
      this.world.isChargingShot &&
      this.world.phase === 'PLAYING'
    ) {
      this.releaseShot();
    }
  }

  private getMoveInput(): { x: number; y: number } {
    let x = 0;
    let y = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) x -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) x += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) y -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) y += 1;
    const n = normalize(x, y);
    return { x: n.x, y: n.y };
  }

  private getHumanPlayer(): Player | null {
    return (
      this.world.players.find((p) => p.side === 'home' && p.isHumanControlled) ?? null
    );
  }

  private switchControlTo(player: Player): void {
    for (const p of this.world.players) {
      if (p.side === 'home') {
        p.isHumanControlled = p.id === player.id;
      }
    }
  }

  private handleContextualSpace(): void {
    if (this.world.subPhase === 'GOAL_CELEBRATION') return;
    const human = this.getHumanPlayer();
    if (!human) return;

    // Allow passing if human owns ball or is touching a loose ball cleanly
    const canPass =
      human.hasBall ||
      (!this.world.ball.ownerId &&
        dist(human.x, human.y, this.world.ball.x, this.world.ball.y) <
          human.radius + this.world.ball.radius + 22);

    if (canPass && human.role !== 'GK') {
      const input = this.getMoveInput();
      const target = findBestPassTarget(
        this.world,
        human,
        input.x,
        input.y
      );
      if (target) {
        if (this.world.subPhase === 'KICKOFF') this.world.subPhase = 'OPEN_PLAY';
        executePass(this.world, human, target, PASS_SPEED);
        this.world.isChargingShot = false;
        this.world.shotCharge = 0;
        // Transfer control seamlessly to receiver so team play feels silky!
        this.switchControlTo(target);
      }
      return;
    }

    // Off-ball defending: switch to outfield player closest to the ball
    const candidates = this.world.players.filter(
      (p) => p.side === 'home' && p.role !== 'GK'
    );
    if (candidates.length === 0) return;
    candidates.sort(
      (a, b) =>
        dist(a.x, a.y, this.world.ball.x, this.world.ball.y) -
        dist(b.x, b.y, this.world.ball.x, this.world.ball.y)
    );
    if (candidates[0].id === human.id && candidates[1]) {
      this.switchControlTo(candidates[1]);
    } else {
      this.switchControlTo(candidates[0]);
    }
  }

  private releaseShot(): void {
    const human = this.getHumanPlayer();
    const charge = clamp(this.world.shotCharge, 0, 1);
    const curve = this.world.chargeCurveInput;
    this.world.isChargingShot = false;
    this.world.shotCharge = 0;
    this.world.chargeCurveInput = 0;

    if (!human) return;
    const canStrike =
      human.hasBall ||
      (!this.world.ball.ownerId &&
        dist(human.x, human.y, this.world.ball.x, this.world.ball.y) <
          human.radius + this.world.ball.radius + 32);

    if (!canStrike) return;
    if (this.world.subPhase === 'KICKOFF') this.world.subPhase = 'OPEN_PLAY';

    const input = this.getMoveInput();
    let dirX = Math.cos(human.facing);
    let dirY = Math.sin(human.facing);
    if (input.x !== 0 || input.y !== 0) {
      // Blend facing slightly with input for crisp last-instant corner aiming
      dirX = dirX * 0.45 + input.x * 0.55;
      dirY = dirY * 0.45 + input.y * 0.55;
    }

    const speed = MIN_SHOT_SPEED + (MAX_SHOT_SPEED - MIN_SHOT_SPEED) * charge;
    executeShot(this.world, human, dirX, dirY, speed, curve);
  }

  private resetKickoffPositions(kickoffSide: TeamSide): void {
    const w = this.world;
    w.ball.x = PITCH_CX;
    w.ball.y = PITCH_CY;
    w.ball.z = 0;
    w.ball.vx = 0;
    w.ball.vy = 0;
    w.ball.vz = 0;
    w.ball.spin = 0;
    w.ball.ownerId = null;
    w.ball.trail = [];
    w.ball.lastKickWasShot = false;
    w.ball.lastTouchSide = null;
    w.ball.shotGraceTimer = 0;
    w.isChargingShot = false;
    w.shotCharge = 0;
    w.gkHoldPlayerId = null;
    w.kickoffSide = kickoffSide;

    for (const p of w.players) {
      p.vx = 0;
      p.vy = 0;
      p.tackleTimer = 0;
      p.tackleCooldown = 0;
      p.stunTimer = 0;
      p.diveTimer = 0;
      p.diveCooldown = 0;
      p.hasBall = false;
      p.isSprinting = false;
      p.passReceiveCooldown = 0;
      p.x = p.homeX;
      p.y = p.homeY;
      p.facing = p.side === 'home' ? 0 : Math.PI;
      if (p.side === 'home') {
        p.isHumanControlled = p.role === 'FWD';
      }
      // Put the kickoff striker closer to the center spot
      if (p.side === kickoffSide && p.role === 'FWD') {
        p.x = kickoffSide === 'home' ? PITCH_CX - 28 : PITCH_CX + 28;
        p.y = PITCH_CY;
      }
    }
  }

  private handleGoalScored(scoringSide: TeamSide): void {
    const w = this.world;
    if (w.phase === 'TITLE_MENU') {
      // Quietly reset attract mode demo
      this.resetKickoffPositions(scoringSide === 'home' ? 'away' : 'home');
      return;
    }

    w.subPhase = 'GOAL_CELEBRATION';
    w.subPhaseTimer = 2.25;
    w.isChargingShot = false;
    w.shotCharge = 0;
    w.hitStopTimer = 0.08;
    w.shakeTime = 0.34;
    w.shakeIntensity = 7.5;

    if (scoringSide === 'home') w.stats.homeGoals++;
    else w.stats.awayGoals++;

    const clubId = scoringSide === 'home' ? w.config.homeClubId : w.config.awayClubId;
    const club = CLUBS_BY_ID[clubId];
    const scorerNum = w.ball.lastTouchNumber ?? (scoringSide === 'home' ? 9 : 10);

    w.goalBannerKey++;
    w.goalBanner = {
      active: true,
      scoringSide,
      clubName: club.name,
      clubColor: club.scoreBg,
      clubAccent: club.scoreAccent,
      scorerNumber: scorerNum,
      scoreText: `${w.stats.homeGoals} – ${w.stats.awayGoals}`,
      timer: 2.25,
    };

    // Celebratory confetti burst around goal mouth and center-side
    const goalX = scoringSide === 'home' ? PITCH_RIGHT - 16 : PITCH_LEFT + 16;
    spawnParticles(w, goalX, w.ball.y, 46, club.particleColors, 120, 420, 'confetti');
    spawnParticles(w, goalX, w.ball.y, 20, ['#FFFFFF', club.scoreAccent], 80, 260, 'circle');

    this.emitHud();
  }

  private updateHumanControl(rawDt: number): void {
    const human = this.getHumanPlayer();
    if (!human) return;

    // Auto-switch control if another home outfield player picks up the ball!
    if (this.world.ball.ownerId) {
      const owner = this.world.players.find((p) => p.id === this.world.ball.ownerId);
      if (owner && owner.side === 'home' && owner.role !== 'GK' && !owner.isHumanControlled) {
        this.switchControlTo(owner);
      }
    }

    const active = this.getHumanPlayer();
    if (!active) return;

    // Hero feel during Slow-Mo: keep human player crisp & snappy (0.94x real-time!)
    const heroDt = this.world.slowMoActive ? rawDt * 0.94 : rawDt;
    const input = this.getMoveInput();

    // Update shot power charge smoothly at real-time speed
    if (this.world.isChargingShot) {
      this.world.shotCharge = clamp(this.world.shotCharge + rawDt * 1.28, 0, 1);
      // Perpendicular movement while charging subtly adds curve/spin!
      if (input.x !== 0 || input.y !== 0) {
        const fx = Math.cos(active.facing);
        const fy = Math.sin(active.facing);
        const cross = fx * input.y - fy * input.x;
        this.world.chargeCurveInput = clamp(
          this.world.chargeCurveInput + cross * rawDt * 3.8,
          -1,
          1
        );
      }
    }

    // Update pass target indicator highlight
    if (active.hasBall) {
      const t = findBestPassTarget(this.world, active, input.x, input.y);
      this.world.passTargetId = t?.id ?? null;
    } else {
      this.world.passTargetId = null;
    }

    if (active.stunTimer > 0 || active.tackleTimer > 0) return;

    const wantsSprint =
      (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) &&
      (input.x !== 0 || input.y !== 0) &&
      active.stamina > 6;

    active.isSprinting = wantsSprint;
    if (wantsSprint) {
      active.stamina = Math.max(0, active.stamina - 32 * heroDt);
    } else {
      active.stamina = Math.min(100, active.stamina + 26 * heroDt);
    }

    let maxSpeed = wantsSprint ? 306 : 232;
    if (active.hasBall) maxSpeed *= 0.93;
    if (this.world.isChargingShot) maxSpeed *= 0.62;

    const accel = 1 - Math.exp(-16 * heroDt);
    if (input.x !== 0 || input.y !== 0) {
      active.vx += (input.x * maxSpeed - active.vx) * accel;
      active.vy += (input.y * maxSpeed - active.vy) * accel;
      const turnRate = this.world.slowMoActive ? 18 : 15;
      active.facing = lerpAngle(
        active.facing,
        Math.atan2(input.y, input.x),
        turnRate * heroDt
      );
      if (this.world.subPhase === 'KICKOFF' && active.hasBall) {
        this.world.subPhase = 'OPEN_PLAY';
      }
    } else {
      const stop = Math.pow(0.002, heroDt);
      active.vx *= stop;
      active.vy *= stop;
      // When holding still with the ball in slow-mo, allow gentle aim toward goal if facing away
      if (this.world.slowMoActive && active.hasBall && active.facing > Math.PI * 0.6) {
        // Keep exact user facing — player chooses freely
      }
    }
  }

  private tick(now: number): void {
    if (this.disposed) return;

    const rawDt = Math.min((now - this.lastTime) / 1000, 0.05);
    this.lastTime = now;
    const timeSec = now / 1000;

    const w = this.world;

    // Smoothly blend visual slow-motion vignette & cyan tint
    const targetBlend = w.slowMoActive && w.phase === 'PLAYING' ? 1 : 0;
    w.slowMoBlend += (targetBlend - w.slowMoBlend) * Math.min(1, rawDt * 12);

    if (w.phase === 'PLAYING' || w.phase === 'TITLE_MENU') {
      const isAttract = w.phase === 'TITLE_MENU';

      if (w.hitStopTimer > 0) {
        w.hitStopTimer = Math.max(0, w.hitStopTimer - rawDt);
      } else {
        const timeScale = w.slowMoActive && !isAttract ? SLOW_MO_SCALE : 1;
        const worldDt = rawDt * timeScale;
        const heroDt = w.slowMoActive && !isAttract ? rawDt * 0.94 : rawDt;

        // Shake & net ripple updates
        if (w.shakeTime > 0) w.shakeTime = Math.max(0, w.shakeTime - rawDt);
        w.leftNetRipple.time += rawDt * (w.slowMoActive ? 0.5 : 1);
        w.rightNetRipple.time += rawDt * (w.slowMoActive ? 0.5 : 1);

        // Update particles
        for (let i = w.particles.length - 1; i >= 0; i--) {
          const pt = w.particles[i];
          const pdt = w.subPhase === 'GOAL_CELEBRATION' ? rawDt : worldDt;
          pt.life -= pdt;
          if (pt.life <= 0) {
            w.particles.splice(i, 1);
            continue;
          }
          pt.x += pt.vx * pdt;
          pt.y += pt.vy * pdt;
          pt.vx *= Math.pow(0.24, pdt);
          pt.vy *= Math.pow(0.24, pdt);
          pt.rotation += pt.rotSpeed * pdt;
          pt.alpha = clamp(pt.life / pt.maxLife, 0, 1);
        }

        // Update cushioned wall flashes
        for (let i = w.wallFlashes.length - 1; i >= 0; i--) {
          w.wallFlashes[i].alpha -= rawDt * 2.4;
          if (w.wallFlashes[i].alpha <= 0) w.wallFlashes.splice(i, 1);
        }

        // Sub-phase timers
        if (w.kickoffBannerTimer > 0) {
          w.kickoffBannerTimer = Math.max(0, w.kickoffBannerTimer - rawDt);
        }

        if (w.subPhase === 'KICKOFF') {
          w.subPhaseTimer -= rawDt;
          if (!isAttract) {
            this.updateHumanControl(rawDt);
          }
          if (w.subPhaseTimer <= 0) {
            w.subPhase = 'OPEN_PLAY';
            // If bot kicks off, let bot striker take possession cleanly
            if (w.kickoffSide === 'away' && !w.ball.ownerId) {
              const botFwd = w.players.find((p) => p.side === 'away' && p.role === 'FWD');
              if (botFwd) assignBallOwner(w, botFwd);
            }
          }
        } else if (w.subPhase === 'GOAL_CELEBRATION') {
          w.subPhaseTimer -= rawDt;
          updateBallPhysics(w, worldDt);
          if (w.goalBanner) {
            w.goalBanner.timer = w.subPhaseTimer;
          }
          if (w.subPhaseTimer <= 0) {
            w.goalBanner = null;
            const scoredHome = w.ball.x > PITCH_CX;
            this.resetKickoffPositions(scoredHome ? 'away' : 'home');
            w.subPhase = 'KICKOFF';
            w.subPhaseTimer = 0.8;
            w.kickoffBannerTimer = 1.0;
            this.emitHud();
          }
        } else {
          // Active play (OPEN_PLAY or GK_HOLD)
          if (w.subPhase === 'GK_HOLD') {
            w.subPhaseTimer -= worldDt;
          }

          if (!isAttract) {
            // Advance match countdown clock (also slows gently during Slow-Mo for generous feel)
            w.timeRemaining = Math.max(0, w.timeRemaining - worldDt);
            w.matchElapsed += worldDt;

            // Track possession time
            const owner = w.ball.ownerId
              ? w.players.find((p) => p.id === w.ball.ownerId)
              : null;
            const possSide = owner?.side ?? w.ball.lastTouchSide;
            if (possSide === 'home') w.stats.homePossessionTime += worldDt;
            else if (possSide === 'away') w.stats.awayPossessionTime += worldDt;

            if (w.timeRemaining <= 0) {
              w.phase = 'GAME_OVER';
              w.slowMoActive = false;
              w.isChargingShot = false;
              w.shotCharge = 0;
              this.keys.clear();
              this.emitHud();
            }
          }

          if (w.phase === 'PLAYING' || isAttract) {
            if (!isAttract) {
              this.updateHumanControl(rawDt);
            }
            updateAIPlayers(w, worldDt, isAttract);

            for (const p of w.players) {
              const dtForPlayer =
                !isAttract && p.isHumanControlled && p.side === 'home'
                  ? heroDt
                  : worldDt;
              updatePlayerKinematics(p, dtForPlayer);
            }

            resolvePlayerCollisions(w);

            // Keep ball strictly in bounds during attract mode with soft goal resets
            const ballEvent = updateBallPhysics(w, worldDt);
            if (ballEvent === 'GOAL_HOME') {
              this.handleGoalScored('home');
            } else if (ballEvent === 'GOAL_AWAY') {
              this.handleGoalScored('away');
            } else {
              resolveBallPlayerInteractions(w);
            }
          }
        }
      }

      // Throttled HUD snapshot updates (~12Hz) so React stays buttery fast
      this.hudEmitTimer += rawDt;
      if (this.hudEmitTimer >= 0.08 && w.phase === 'PLAYING') {
        this.hudEmitTimer = 0;
        this.emitHud();
      }
    }

    // Always keep canvas rendered crisply (including while paused or in menu!)
    this.renderer.render(this.ctx, w, this.cssW, this.cssH, timeSec);

    this.rafId = requestAnimationFrame(this.tick);
  }

  private emitHud(): void {
    const w = this.world;
    const awayUsesAwayKit = w.config.homeClubId === w.config.awayClubId;
    this.onHudUpdate({
      phase: w.phase,
      subPhase: w.subPhase,
      config: { ...w.config },
      homeUsesAwayKit: false,
      awayUsesAwayKit,
      homeScore: w.stats.homeGoals,
      awayScore: w.stats.awayGoals,
      timeRemaining: w.timeRemaining,
      slowMoActive: w.slowMoActive,
      stats: { ...w.stats },
      goalBanner: w.goalBanner ? { ...w.goalBanner } : null,
      kickoffLabel:
        w.phase === 'PLAYING' && w.subPhase === 'KICKOFF' && w.kickoffBannerTimer > 0
          ? w.kickoffSide === 'home'
            ? 'YOUR KICKOFF'
            : 'BOT KICKOFF'
          : null,
    });
  }
}

// Keep unused imports guard happy if pitch bounds ever adjusted
export const _PITCH_BOUNDS = { PITCH_LEFT, PITCH_RIGHT, PITCH_TOP, PITCH_BOTTOM };
