import {
  BALL_RADIUS,
  GOAL_BOTTOM,
  GOAL_DEPTH,
  GOAL_TOP,
  MAX_SHOT_SPEED,
  PITCH_BOTTOM,
  PITCH_LEFT,
  PITCH_RIGHT,
  PITCH_TOP,
  POST_RADIUS,
  TeamSide,
  WallFlash,
  WorldState,
  Player,
} from './types';

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function dist(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(bx - ax, by - ay);
}

export function normalize(x: number, y: number): { x: number; y: number; len: number } {
  const len = Math.hypot(x, y);
  if (len < 1e-6) return { x: 0, y: 0, len: 0 };
  return { x: x / len, y: y / len, len };
}

export function lerpAngle(a: number, b: number, t: number): number {
  let diff = ((b - a + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
  return a + diff * clamp(t, 0, 1);
}

export function spawnParticles(
  world: WorldState,
  x: number,
  y: number,
  count: number,
  colors: string[],
  speedMin: number,
  speedMax: number,
  shape: 'circle' | 'rect' | 'confetti' = 'circle'
): void {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = speedMin + Math.random() * (speedMax - speedMin);
    const maxLife = shape === 'confetti' ? 1.1 + Math.random() * 1.1 : 0.3 + Math.random() * 0.35;
    world.particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      size: shape === 'confetti' ? 4 + Math.random() * 5 : 2 + Math.random() * 3.5,
      color: colors[i % colors.length],
      alpha: 1,
      life: maxLife,
      maxLife,
      rotation: Math.random() * Math.PI * 2,
      rotSpeed: (Math.random() - 0.5) * 11,
      shape,
    });
  }
}

function addWallFlash(
  world: WorldState,
  edge: WallFlash['edge'],
  x: number,
  y: number
): void {
  world.wallFlashes.push({ edge, x, y, alpha: 0.9 });
  if (world.wallFlashes.length > 10) {
    world.wallFlashes.shift();
  }
}

export function isShotHeadingOnTarget(
  ballX: number,
  ballY: number,
  vx: number,
  vy: number,
  shootingSide: TeamSide
): boolean {
  if (shootingSide === 'home') {
    if (vx < 160) return false;
    const time = (PITCH_RIGHT - ballX) / vx;
    if (time < 0 || time > 2.2) return false;
    const projY = ballY + vy * time;
    return projY >= GOAL_TOP - 8 && projY <= GOAL_BOTTOM + 8;
  } else {
    if (vx > -160) return false;
    const time = (PITCH_LEFT - ballX) / vx;
    if (time < 0 || time > 2.2) return false;
    const projY = ballY + vy * time;
    return projY >= GOAL_TOP - 8 && projY <= GOAL_BOTTOM + 8;
  }
}

export function keepPlayerInBounds(p: Player): void {
  const margin = 12;
  p.x = clamp(p.x, PITCH_LEFT - margin + p.radius, PITCH_RIGHT + margin - p.radius);
  p.y = clamp(p.y, PITCH_TOP - margin + p.radius, PITCH_BOTTOM + margin - p.radius);
}

export function resolvePlayerCollisions(world: WorldState): void {
  const players = world.players;
  for (let i = 0; i < players.length; i++) {
    for (let j = i + 1; j < players.length; j++) {
      const a = players[i];
      const b = players[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const minDist = a.radius + b.radius - 1.5;

      if (d > 0.001 && d < minDist) {
        const nx = dx / d;
        const ny = dy / d;
        const overlap = (minDist - d) * 0.5;
        a.x -= nx * overlap;
        a.y -= ny * overlap;
        b.x += nx * overlap;
        b.y += ny * overlap;

        // Slight body momentum exchange
        const rvx = b.vx - a.vx;
        const rvy = b.vy - a.vy;
        const sepVel = rvx * nx + rvy * ny;
        if (sepVel < 0) {
          const impulse = -sepVel * 0.32;
          a.vx -= nx * impulse;
          a.vy -= ny * impulse;
          b.vx += nx * impulse;
          b.vy += ny * impulse;
        }
      }
    }
  }

  for (const p of players) {
    keepPlayerInBounds(p);
  }
}

export function updatePlayerKinematics(
  p: Player,
  dt: number
): void {
  if (p.kickAnim > 0) p.kickAnim = Math.max(0, p.kickAnim - dt * 4.5);
  if (p.tackleCooldown > 0) p.tackleCooldown = Math.max(0, p.tackleCooldown - dt);
  if (p.stunTimer > 0) p.stunTimer = Math.max(0, p.stunTimer - dt);
  if (p.diveCooldown > 0) p.diveCooldown = Math.max(0, p.diveCooldown - dt);
  if (p.passReceiveCooldown > 0) p.passReceiveCooldown = Math.max(0, p.passReceiveCooldown - dt);
  if (p.aiActionTimer > 0) p.aiActionTimer = Math.max(0, p.aiActionTimer - dt);

  if (p.tackleTimer > 0) {
    p.tackleTimer = Math.max(0, p.tackleTimer - dt);
    const decay = Math.pow(0.08, dt);
    p.vx *= decay;
    p.vy *= decay;
    if (p.tackleTimer <= 0) {
      // Short recovery after finishing lunge
      p.stunTimer = Math.max(p.stunTimer, 0.16);
    }
  }

  if (p.diveTimer > 0) {
    p.diveTimer = Math.max(0, p.diveTimer - dt);
    const decay = Math.pow(0.18, dt);
    p.vy *= decay;
    p.vx *= decay;
  }

  p.x += p.vx * dt;
  p.y += p.vy * dt;
  keepPlayerInBounds(p);

  const speed = Math.hypot(p.vx, p.vy);
  if (speed > 20 && p.tackleTimer <= 0 && p.diveTimer <= 0) {
    p.stridePhase += (speed / 34) * dt;
  }
}

export type BallEvent = 'NONE' | 'GOAL_HOME' | 'GOAL_AWAY';

export function updateBallPhysics(world: WorldState, dt: number): BallEvent {
  const ball = world.ball;
  if (ball.shotGraceTimer > 0) {
    ball.shotGraceTimer = Math.max(0, ball.shotGraceTimer - dt);
  }

  // Track owner dribble position smoothly
  if (ball.ownerId) {
    const owner = world.players.find((p) => p.id === ball.ownerId);
    if (owner) {
      const holdDist =
        owner.role === 'GK' && world.subPhase === 'GK_HOLD'
          ? owner.radius - 2
          : owner.radius + ball.radius + 2.5;
      const targetX = owner.x + Math.cos(owner.facing) * holdDist;
      const targetY = owner.y + Math.sin(owner.facing) * holdDist;

      const followRate = 1 - Math.exp(-26 * dt);
      const prevX = ball.x;
      const prevY = ball.y;
      ball.x += (targetX - ball.x) * followRate;
      ball.y += (targetY - ball.y) * followRate;
      ball.z = Math.max(0, ball.z - 60 * dt);
      ball.vx = (ball.x - prevX) / Math.max(dt, 0.001);
      ball.vy = (ball.y - prevY) / Math.max(dt, 0.001);
      ball.spin *= Math.pow(0.05, dt);

      const moveSpeed = Math.hypot(owner.vx, owner.vy);
      if (moveSpeed > 15) {
        ball.rollAngle += (moveSpeed * dt) / (ball.radius * 1.1);
      }

      // Clamp dribble inside pitch edges so you can't clip ball through wall
      if (ball.y < PITCH_TOP + ball.radius) ball.y = PITCH_TOP + ball.radius;
      if (ball.y > PITCH_BOTTOM - ball.radius) ball.y = PITCH_BOTTOM - ball.radius;
      if (ball.x < PITCH_LEFT + ball.radius && (ball.y < GOAL_TOP || ball.y > GOAL_BOTTOM)) {
        ball.x = PITCH_LEFT + ball.radius;
      }
      if (ball.x > PITCH_RIGHT - ball.radius && (ball.y < GOAL_TOP || ball.y > GOAL_BOTTOM)) {
        ball.x = PITCH_RIGHT - ball.radius;
      }

      // Fade trail when dribbling
      for (let i = ball.trail.length - 1; i >= 0; i--) {
        ball.trail[i].alpha -= dt * 4.2;
        if (ball.trail[i].alpha <= 0) ball.trail.splice(i, 1);
      }
      return 'NONE';
    } else {
      ball.ownerId = null;
    }
  }

  // Free-ball physics with Magnus curve
  const speed = Math.hypot(ball.vx, ball.vy);
  if (Math.abs(ball.spin) > 0.02 && speed > 60) {
    const perpX = -ball.vy / speed;
    const perpY = ball.vx / speed;
    const magnusAccel = ball.spin * speed * 0.42;
    ball.vx += perpX * magnusAccel * dt;
    ball.vy += perpY * magnusAccel * dt;
    ball.spin *= Math.pow(0.45, dt);
  }

  // Integrate position
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;

  // Vertical arc & grass bounce
  if (ball.z > 0 || ball.vz > 0) {
    ball.vz -= 780 * dt;
    ball.z += ball.vz * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      if (Math.abs(ball.vz) > 75) {
        ball.vz = -ball.vz * 0.46;
      } else {
        ball.vz = 0;
      }
    }
  }

  // Friction
  const drag = ball.z > 2 ? Math.pow(0.62, dt) : Math.pow(0.24, dt);
  ball.vx *= drag;
  ball.vy *= drag;
  const newSpeed = Math.hypot(ball.vx, ball.vy);
  if (newSpeed < 6) {
    ball.vx = 0;
    ball.vy = 0;
    ball.spin = 0;
    ball.lastKickWasShot = false;
  }

  ball.rollAngle += (newSpeed * dt) / (ball.radius * 0.95);

  // Speed trail for crisp shots and hard passes
  if (newSpeed > 330) {
    ball.trail.push({
      x: ball.x,
      y: ball.y,
      z: ball.z,
      alpha: clamp((newSpeed - 300) / (MAX_SHOT_SPEED - 300), 0.18, 0.72),
      speed: newSpeed,
    });
    if (ball.trail.length > 14) ball.trail.shift();
  }
  for (let i = ball.trail.length - 1; i >= 0; i--) {
    ball.trail[i].alpha -= dt * 2.8;
    if (ball.trail[i].alpha <= 0) ball.trail.splice(i, 1);
  }

  // Goalpost collisions (4 metal posts)
  const posts = [
    { x: PITCH_LEFT, y: GOAL_TOP, side: 'left' as const },
    { x: PITCH_LEFT, y: GOAL_BOTTOM, side: 'left' as const },
    { x: PITCH_RIGHT, y: GOAL_TOP, side: 'right' as const },
    { x: PITCH_RIGHT, y: GOAL_BOTTOM, side: 'right' as const },
  ];

  for (const post of posts) {
    const dx = ball.x - post.x;
    const dy = ball.y - post.y;
    const d = Math.hypot(dx, dy);
    const minDist = ball.radius + POST_RADIUS;
    if (d < minDist && d > 0.001) {
      const nx = dx / d;
      const ny = dy / d;
      ball.x = post.x + nx * minDist;
      ball.y = post.y + ny * minDist;
      const dot = ball.vx * nx + ball.vy * ny;
      if (dot < 0) {
        ball.vx = (ball.vx - 2 * dot * nx) * 0.84;
        ball.vy = (ball.vy - 2 * dot * ny) * 0.84;
        if (Math.abs(dot) > 150) {
          world.shakeTime = 0.14;
          world.shakeIntensity = clamp(Math.abs(dot) / 90, 2, 7);
          spawnParticles(world, post.x, post.y, 10, ['#FFFFFF', '#FDE047', '#CBD5E1'], 70, 220);
        }
      }
    }
  }

  // Top & Bottom cushioned arcade walls
  if (ball.y - ball.radius < PITCH_TOP) {
    ball.y = PITCH_TOP + ball.radius;
    if (ball.vy < 0) {
      if (Math.abs(ball.vy) > 90) addWallFlash(world, 'top', ball.x, PITCH_TOP);
      ball.vy = -ball.vy * 0.76;
    }
  } else if (ball.y + ball.radius > PITCH_BOTTOM) {
    ball.y = PITCH_BOTTOM - ball.radius;
    if (ball.vy > 0) {
      if (Math.abs(ball.vy) > 90) addWallFlash(world, 'bottom', ball.x, PITCH_BOTTOM);
      ball.vy = -ball.vy * 0.76;
    }
  }

  const inGoalY = ball.y > GOAL_TOP + 2 && ball.y < GOAL_BOTTOM - 2;

  // During goal celebration, keep ball softly inside the net pocket so the mesh ripples
  if (world.subPhase === 'GOAL_CELEBRATION') {
    if (ball.x < PITCH_LEFT - GOAL_DEPTH + ball.radius) {
      ball.x = PITCH_LEFT - GOAL_DEPTH + ball.radius;
      ball.vx = Math.abs(ball.vx) * 0.28;
      world.leftNetRipple = { y: ball.y, strength: clamp(Math.hypot(ball.vx, ball.vy) / 300, 0.35, 1), time: 0 };
    }
    if (ball.x > PITCH_RIGHT + GOAL_DEPTH - ball.radius) {
      ball.x = PITCH_RIGHT + GOAL_DEPTH - ball.radius;
      ball.vx = -Math.abs(ball.vx) * 0.28;
      world.rightNetRipple = { y: ball.y, strength: clamp(Math.hypot(ball.vx, ball.vy) / 300, 0.35, 1), time: 0 };
    }
    if (ball.x < PITCH_LEFT || ball.x > PITCH_RIGHT) {
      if (ball.y < GOAL_TOP + ball.radius) {
        ball.y = GOAL_TOP + ball.radius;
        ball.vy = Math.abs(ball.vy) * 0.3;
      }
      if (ball.y > GOAL_BOTTOM - ball.radius) {
        ball.y = GOAL_BOTTOM - ball.radius;
        ball.vy = -Math.abs(ball.vy) * 0.3;
      }
    }
    return 'NONE';
  }

  // Left endline / Goal check
  if (ball.x - ball.radius < PITCH_LEFT) {
    if (inGoalY) {
      // Check if ball crossed fully past the goal line
      if (ball.x < PITCH_LEFT - BALL_RADIUS * 0.45) {
        world.leftNetRipple = {
          y: clamp(ball.y, GOAL_TOP + 14, GOAL_BOTTOM - 14),
          strength: clamp(Math.hypot(ball.vx, ball.vy) / 680, 0.5, 1),
          time: 0,
        };
        return 'GOAL_AWAY';
      }
    } else {
      ball.x = PITCH_LEFT + ball.radius;
      if (ball.vx < 0) {
        const edge = ball.y < GOAL_TOP ? 'left-top' : 'left-bottom';
        if (Math.abs(ball.vx) > 90) addWallFlash(world, edge, PITCH_LEFT, ball.y);
        ball.vx = -ball.vx * 0.74;
      }
    }
  }

  // Right endline / Goal check
  if (ball.x + ball.radius > PITCH_RIGHT) {
    if (inGoalY) {
      if (ball.x > PITCH_RIGHT + BALL_RADIUS * 0.45) {
        world.rightNetRipple = {
          y: clamp(ball.y, GOAL_TOP + 14, GOAL_BOTTOM - 14),
          strength: clamp(Math.hypot(ball.vx, ball.vy) / 680, 0.5, 1),
          time: 0,
        };
        return 'GOAL_HOME';
      }
    } else {
      ball.x = PITCH_RIGHT - ball.radius;
      if (ball.vx > 0) {
        const edge = ball.y < GOAL_TOP ? 'right-top' : 'right-bottom';
        if (Math.abs(ball.vx) > 90) addWallFlash(world, edge, PITCH_RIGHT, ball.y);
        ball.vx = -ball.vx * 0.74;
      }
    }
  }

  // Extra safety containment so ball never leaves outer stadium
  ball.x = clamp(ball.x, PITCH_LEFT - GOAL_DEPTH + 4, PITCH_RIGHT + GOAL_DEPTH - 4);
  ball.y = clamp(ball.y, PITCH_TOP + 4, PITCH_BOTTOM - 4);

  return 'NONE';
}

export function clearBallOwnership(world: WorldState): void {
  for (const p of world.players) p.hasBall = false;
  world.ball.ownerId = null;
}

export function assignBallOwner(world: WorldState, player: Player): void {
  for (const p of world.players) p.hasBall = p.id === player.id;
  world.ball.ownerId = player.id;
  world.ball.lastTouchSide = player.side;
  world.ball.lastTouchPlayerId = player.id;
  world.ball.lastTouchNumber = player.number;
  world.ball.lastKickWasShot = false;
  world.ball.lastShotCountedOnTarget = false;
  world.ball.lastShotSide = null;
}

export function executePass(
  world: WorldState,
  passer: Player,
  target: Player,
  power = 540
): void {
  clearBallOwnership(world);
  // Lead the pass slightly ahead of moving target
  const leadTime = clamp(dist(passer.x, passer.y, target.x, target.y) / power, 0.08, 0.36);
  const tx = target.x + target.vx * leadTime * 0.55;
  const ty = target.y + target.vy * leadTime * 0.55;
  const dir = normalize(tx - passer.x, ty - passer.y);
  const distance = dist(passer.x, passer.y, tx, ty);
  const finalSpeed = clamp(power * (0.72 + (distance / 520) * 0.42), 400, 680);

  world.ball.x = passer.x + dir.x * (passer.radius + world.ball.radius + 5);
  world.ball.y = passer.y + dir.y * (passer.radius + world.ball.radius + 5);
  world.ball.vx = dir.x * finalSpeed;
  world.ball.vy = dir.y * finalSpeed;
  world.ball.vz = distance > 280 ? 115 : 42;
  world.ball.spin = 0;
  world.ball.shotGraceTimer = 0.16;
  world.ball.lastTouchSide = passer.side;
  world.ball.lastTouchPlayerId = passer.id;
  world.ball.lastTouchNumber = passer.number;
  world.ball.lastKickWasShot = false;

  passer.facing = Math.atan2(dir.y, dir.x);
  passer.kickAnim = 1;
  passer.passReceiveCooldown = 0.25;
}

export function executeShot(
  world: WorldState,
  shooter: Player,
  dirX: number,
  dirY: number,
  speed: number,
  curveAmount: number,
  isGoalkeeperClear = false
): void {
  const dir = normalize(dirX, dirY);
  const fx = dir.len > 0 ? dir.x : Math.cos(shooter.facing);
  const fy = dir.len > 0 ? dir.y : Math.sin(shooter.facing);

  clearBallOwnership(world);
  world.ball.x = shooter.x + fx * (shooter.radius + world.ball.radius + 6);
  world.ball.y = shooter.y + fy * (shooter.radius + world.ball.radius + 6);
  world.ball.vx = fx * speed;
  world.ball.vy = fy * speed;
  world.ball.vz = isGoalkeeperClear ? 160 : clamp((speed - 450) * 0.36, 40, 175);
  world.ball.spin = curveAmount * 2.1;
  world.ball.shotGraceTimer = 0.18;
  world.ball.lastTouchSide = shooter.side;
  world.ball.lastTouchPlayerId = shooter.id;
  world.ball.lastTouchNumber = shooter.number;
  world.ball.lastKickWasShot = !isGoalkeeperClear;
  world.ball.lastShotSide = isGoalkeeperClear ? null : shooter.side;
  world.ball.lastShotCountedOnTarget = false;

  if (!isGoalkeeperClear) {
    if (shooter.side === 'home') {
      world.stats.homeShots++;
    } else {
      world.stats.awayShots++;
    }
    if (isShotHeadingOnTarget(world.ball.x, world.ball.y, world.ball.vx, world.ball.vy, shooter.side)) {
      world.ball.lastShotCountedOnTarget = true;
      if (shooter.side === 'home') {
        world.stats.homeShotsOnTarget++;
      } else {
        world.stats.awayShotsOnTarget++;
      }
    }
    if (speed > 760) {
      world.shakeTime = 0.1;
      world.shakeIntensity = 3;
      spawnParticles(world, world.ball.x, world.ball.y, 7, ['#FFFFFF', '#E2E8F0', '#94A3B8'], 40, 140);
    }
  }

  shooter.facing = Math.atan2(fy, fx);
  shooter.kickAnim = 1;
  shooter.passReceiveCooldown = 0.25;
}

export function triggerTackle(world: WorldState, p: Player, dirX?: number, dirY?: number): boolean {
  if (p.tackleCooldown > 0 || p.tackleTimer > 0 || p.stunTimer > 0) return false;
  let tx = dirX ?? Math.cos(p.facing);
  let ty = dirY ?? Math.sin(p.facing);
  const n = normalize(tx, ty);
  if (n.len === 0) {
    tx = Math.cos(p.facing);
    ty = Math.sin(p.facing);
  } else {
    tx = n.x;
    ty = n.y;
  }

  p.tackleDirX = tx;
  p.tackleDirY = ty;
  p.facing = Math.atan2(ty, tx);
  p.vx = tx * 510;
  p.vy = ty * 510;
  p.tackleTimer = 0.24;
  p.tackleCooldown = 0.92;
  p.kickAnim = 0.9;
  spawnParticles(world, p.x - tx * 10, p.y - ty * 10, 5, ['#22543D', '#3F6212', '#D6D3D1'], 25, 80);
  return true;
}

export function resolveBallPlayerInteractions(world: WorldState): void {
  const ball = world.ball;
  if (world.subPhase === 'GOAL_CELEBRATION' || world.subPhase === 'KICKOFF') return;

  const owner = ball.ownerId ? world.players.find((p) => p.id === ball.ownerId) : null;

  for (const p of world.players) {
    if (p.stunTimer > 0) continue;
    const d = dist(p.x, p.y, ball.x, ball.y);
    const reach = p.role === 'GK' ? p.radius + ball.radius + (p.diveTimer > 0 ? 11 : 6) : p.radius + ball.radius + 5;

    if (d > reach) continue;

    // Tackle lunge steals cleanly from carrier or intercepts loose ball
    if (p.tackleTimer > 0) {
      if (owner && owner.id !== p.id && owner.side !== p.side) {
        // Successful tackle!
        owner.stunTimer = 0.45;
        owner.hasBall = false;
        const pushDir = normalize(owner.x - p.x, owner.y - p.y);
        owner.vx = pushDir.x * 130;
        owner.vy = pushDir.y * 130;
        assignBallOwner(world, p);
        p.tackleTimer = 0.05; // settle quickly with ball
        world.shakeTime = 0.08;
        world.shakeIntensity = 2.4;
        spawnParticles(world, ball.x, ball.y, 8, ['#FFFFFF', '#6EE7B7', '#D1FAE5'], 45, 160);
        return;
      } else if (!owner && ball.shotGraceTimer <= 0) {
        assignBallOwner(world, p);
        return;
      }
      continue;
    }

    // If opponent carries the ball and we run tightly into them, bump/dispossess
    if (owner && owner.side !== p.side && owner.role !== 'GK' && p.passReceiveCooldown <= 0) {
      const tackleRange = owner.radius + p.radius + 2;
      if (d < tackleRange * 0.65 && p.role !== 'GK' && ball.shotGraceTimer <= 0) {
        if (Math.random() < 0.14 || dist(p.x, p.y, ball.x, ball.y) < p.radius + ball.radius - 1) {
          owner.stunTimer = 0.28;
          owner.passReceiveCooldown = 0.45;
          assignBallOwner(world, p);
          return;
        }
      }
      continue;
    }

    // Loose ball pickup or GK save
    if (!owner) {
      if (ball.shotGraceTimer > 0 && ball.lastTouchPlayerId === p.id) continue;
      if (p.passReceiveCooldown > 0 && ball.lastTouchPlayerId === p.id) continue;

      const ballSpeed = Math.hypot(ball.vx, ball.vy);

      // Goalkeeper save handling!
      if (p.role === 'GK') {
        // High blistering power shot past diving edge can deflect or sneak through
        const diving = p.diveTimer > 0;
        const canCatch = ballSpeed < 640 || (!diving && d < p.radius + ball.radius + 2);
        if (canCatch && ball.z < 38) {
          assignBallOwner(world, p);
          world.subPhase = 'GK_HOLD';
          world.subPhaseTimer = 0.72;
          world.gkHoldPlayerId = p.id;
          ball.vx = 0;
          ball.vy = 0;
          ball.z = 0;
          spawnParticles(world, ball.x, ball.y, 7, ['#FFFFFF', '#38BDF8', '#E2E8F0'], 35, 130);
          return;
        } else if (ball.z < 46) {
          // Dramatic parry deflection!
          const nx = normalize(ball.x - p.x, ball.y - p.y);
          ball.vx = nx.x * Math.max(ballSpeed * 0.52, 240);
          ball.vy = nx.y * Math.max(ballSpeed * 0.52, 240) + (Math.random() - 0.5) * 140;
          ball.shotGraceTimer = 0.14;
          ball.lastTouchSide = p.side;
          ball.lastTouchPlayerId = p.id;
          world.shakeTime = 0.08;
          world.shakeIntensity = 2.6;
          spawnParticles(world, ball.x, ball.y, 9, ['#FFFFFF', '#7DD3FC', '#CBD5E1'], 60, 175);
          return;
        }
        continue;
      }

      // Outfield pickup (don't allow instant chest trap of absolute cannonball if grazing edge)
      if (ballSpeed > 780 && d > p.radius + ball.radius - 1) {
        const nx = normalize(ball.x - p.x, ball.y - p.y);
        ball.vx = nx.x * ballSpeed * 0.42;
        ball.vy = nx.y * ballSpeed * 0.42;
        ball.shotGraceTimer = 0.1;
        ball.lastTouchSide = p.side;
        ball.lastTouchPlayerId = p.id;
        return;
      }

      assignBallOwner(world, p);
      return;
    }
  }
}
