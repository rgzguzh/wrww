import {
  Difficulty,
  GOAL_BOTTOM,
  GOAL_TOP,
  PITCH_BOTTOM,
  PITCH_CX,
  PITCH_CY,
  PITCH_LEFT,
  PITCH_RIGHT,
  PITCH_TOP,
  Player,
  TeamSide,
  WorldState,
} from './types';
import {
  clamp,
  dist,
  executePass,
  executeShot,
  lerpAngle,
  normalize,
  triggerTackle,
} from './physics';

interface DifficultyProfile {
  botMaxSpeed: number;
  botSprintSpeed: number;
  gkMaxSpeed: number;
  gkDiveSpeed: number;
  gkReactionDist: number;
  pressAggression: number; // 0..1
  tackleChance: number;
  passRate: number;
  shotAccuracyError: number; // radians
  shotPowerBase: number;
  decisionCooldown: number;
}

export const DIFFICULTY_PROFILES: Record<Difficulty, DifficultyProfile> = {
  easy: {
    botMaxSpeed: 178,
    botSprintSpeed: 222,
    gkMaxSpeed: 175,
    gkDiveSpeed: 315,
    gkReactionDist: 230,
    pressAggression: 0.48,
    tackleChance: 0.008,
    passRate: 0.022,
    shotAccuracyError: 0.24,
    shotPowerBase: 600,
    decisionCooldown: 0.58,
  },
  normal: {
    botMaxSpeed: 214,
    botSprintSpeed: 266,
    gkMaxSpeed: 212,
    gkDiveSpeed: 380,
    gkReactionDist: 295,
    pressAggression: 0.72,
    tackleChance: 0.017,
    passRate: 0.036,
    shotAccuracyError: 0.13,
    shotPowerBase: 710,
    decisionCooldown: 0.36,
  },
  hard: {
    botMaxSpeed: 242,
    botSprintSpeed: 300,
    gkMaxSpeed: 248,
    gkDiveSpeed: 435,
    gkReactionDist: 360,
    pressAggression: 0.92,
    tackleChance: 0.028,
    passRate: 0.052,
    shotAccuracyError: 0.055,
    shotPowerBase: 810,
    decisionCooldown: 0.22,
  },
};

export function steerToward(
  p: Player,
  tx: number,
  ty: number,
  maxSpeed: number,
  dt: number,
  turnRate = 11
): void {
  const d = dist(p.x, p.y, tx, ty);
  if (d < 5) {
    const stop = Math.pow(0.01, dt);
    p.vx *= stop;
    p.vy *= stop;
    return;
  }
  const n = normalize(tx - p.x, ty - p.y);
  const desiredSpeed = d < 36 ? maxSpeed * (d / 36) : maxSpeed;
  const accel = 1 - Math.exp(-12 * dt);
  p.vx += (n.x * desiredSpeed - p.vx) * accel;
  p.vy += (n.y * desiredSpeed - p.vy) * accel;
  if (desiredSpeed > 18) {
    p.facing = lerpAngle(p.facing, Math.atan2(n.y, n.x), turnRate * dt);
  }
}

export function findBestPassTarget(
  world: WorldState,
  passer: Player,
  aimX: number,
  aimY: number
): Player | null {
  const mates = world.players.filter(
    (p) => p.side === passer.side && p.id !== passer.id && p.role !== 'GK'
  );
  if (mates.length === 0) return null;

  const aimLen = Math.hypot(aimX, aimY);
  const ax = aimLen > 0.1 ? aimX / aimLen : Math.cos(passer.facing);
  const ay = aimLen > 0.1 ? aimY / aimLen : Math.sin(passer.facing);

  let best: Player | null = null;
  let bestScore = -Infinity;

  for (const mate of mates) {
    const dx = mate.x - passer.x;
    const dy = mate.y - passer.y;
    const d = Math.hypot(dx, dy);
    if (d < 30) continue;
    const dot = (dx / d) * ax + (dy / d) * ay;
    // Favor players aligned with aim direction, penalize extremely far or very close
    const score = dot * 2.4 - Math.abs(d - 230) / 480;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }

  return best ?? mates[0];
}

function getClosestOutfieldToBall(world: WorldState, side: TeamSide): Player | null {
  let best: Player | null = null;
  let bestDist = Infinity;
  for (const p of world.players) {
    if (p.side !== side || p.role === 'GK' || p.stunTimer > 0) continue;
    const d = dist(p.x, p.y, world.ball.x, world.ball.y);
    if (d < bestDist) {
      bestDist = d;
      best = p;
    }
  }
  return best;
}

function updateGoalkeeperAI(
  world: WorldState,
  gk: Player,
  profile: DifficultyProfile,
  dt: number
): void {
  const isHome = gk.side === 'home';
  const goalLineX = isHome ? PITCH_LEFT : PITCH_RIGHT;
  const ball = world.ball;

  // If holding the ball during GK_HOLD phase, distribute cleanly to open teammate!
  if (world.subPhase === 'GK_HOLD' && world.gkHoldPlayerId === gk.id) {
    gk.facing = isHome ? 0 : Math.PI;
    gk.vx *= Math.pow(0.01, dt);
    gk.vy *= Math.pow(0.01, dt);
    if (world.subPhaseTimer <= 0) {
      const mates = world.players.filter((p) => p.side === gk.side && p.id !== gk.id);
      // Pick the most open teammate ahead
      let bestMate = mates[0];
      let bestOpenness = -Infinity;
      for (const m of mates) {
        const oppDist = Math.min(
          ...world.players
            .filter((o) => o.side !== gk.side)
            .map((o) => dist(o.x, o.y, m.x, m.y))
        );
        const forwardBonus = isHome ? (m.x - PITCH_LEFT) * 0.2 : (PITCH_RIGHT - m.x) * 0.2;
        const score = oppDist + forwardBonus;
        if (score > bestOpenness) {
          bestOpenness = score;
          bestMate = m;
        }
      }
      if (bestMate) {
        executePass(world, gk, bestMate, 570);
      } else {
        executeShot(world, gk, isHome ? 1 : -1, (Math.random() - 0.5) * 0.4, 590, 0, true);
      }
      world.subPhase = 'OPEN_PLAY';
      world.gkHoldPlayerId = null;
    }
    return;
  }

  if (gk.diveTimer > 0) return;

  // Determine ideal X positioning (narrow angle slightly on breakaways)
  const distToGoal = Math.abs(ball.x - goalLineX);
  const advance = clamp((420 - distToGoal) * 0.11, 22, 62);
  const targetX = isHome ? PITCH_LEFT + advance : PITCH_RIGHT - advance;

  // Track ball Y dynamically inside goal mouth
  let targetY = clamp(ball.y, GOAL_TOP + 22, GOAL_BOTTOM - 22);

  // Predict incoming shot intersection and dive!
  const ballHeadingAtGoal = isHome ? ball.vx < -210 : ball.vx > 210;
  if (ballHeadingAtGoal && !ball.ownerId && distToGoal < profile.gkReactionDist + 140) {
    const tToLine = Math.abs((targetX - ball.x) / (ball.vx || 1));
    if (tToLine > 0 && tToLine < 0.72) {
      const predY = clamp(ball.y + ball.vy * tToLine, GOAL_TOP + 14, GOAL_BOTTOM - 14);
      targetY = predY;
      const yGap = predY - gk.y;
      if (Math.abs(yGap) > 26 && Math.abs(yGap) < 115 && gk.diveCooldown <= 0 && tToLine < 0.42) {
        gk.diveDirY = Math.sign(yGap);
        gk.vy = gk.diveDirY * (isHome ? profile.gkDiveSpeed * 0.96 : profile.gkDiveSpeed);
        gk.vx = isHome ? -30 : 30;
        gk.diveTimer = 0.34;
        gk.diveCooldown = isHome ? 0.9 : 1.05;
        return;
      }
    }
  }

  // Slightly looser home GK reaction makes human shots feel great, enemy GK follows difficulty
  const moveSpeed = isHome ? 215 : profile.gkMaxSpeed;
  steerToward(gk, targetX, targetY, moveSpeed, dt, 14);
  gk.facing = Math.atan2(ball.y - gk.y, ball.x - gk.x);
}

function getFormationTarget(world: WorldState, p: Player): { x: number; y: number } {
  const isHome = p.side === 'home';
  const dir = isHome ? 1 : -1;
  const ball = world.ball;
  const ballProgress = isHome
    ? (ball.x - PITCH_LEFT) / (PITCH_RIGHT - PITCH_LEFT)
    : (PITCH_RIGHT - ball.x) / (PITCH_RIGHT - PITCH_LEFT);

  const attacking =
    world.players.some((o) => o.id === ball.ownerId && o.side === p.side) ||
    (!ball.ownerId && ball.lastTouchSide === p.side);

  // Dynamic offensive / defensive shift
  const shiftX = (attacking ? 115 : -85) * dir + (ballProgress - 0.5) * 190 * dir;
  const shiftY = (ball.y - PITCH_CY) * (p.role === 'DEF' ? 0.36 : 0.28);

  let tx = p.homeX + shiftX;
  let ty = p.homeY + shiftY;

  // Give smart width lanes during attack so passing always feels crisp
  if (attacking) {
    if (p.role === 'WING') {
      ty = ball.y < PITCH_CY ? PITCH_CY + 165 : PITCH_CY - 165;
      tx = isHome ? Math.min(PITCH_RIGHT - 185, tx + 95) : Math.max(PITCH_LEFT + 185, tx - 95);
    } else if (p.role === 'FWD') {
      tx = isHome ? Math.max(PITCH_CX + 70, tx + 90) : Math.min(PITCH_CX - 70, tx - 90);
      ty = clamp(PITCH_CY + (ball.y > PITCH_CY ? -70 : 70), GOAL_TOP - 25, GOAL_BOTTOM + 25);
    } else if (p.role === 'DEF') {
      tx = isHome
        ? clamp(ball.x - 210, PITCH_LEFT + 135, PITCH_CX + 30)
        : clamp(ball.x + 210, PITCH_CX - 30, PITCH_RIGHT - 135);
    }
  } else {
    if (p.role === 'DEF') {
      // Tuck in between ball and own goal
      const ownGoalX = isHome ? PITCH_LEFT + 85 : PITCH_RIGHT - 85;
      tx = ownGoalX * 0.58 + ball.x * 0.42;
      ty = PITCH_CY * 0.45 + ball.y * 0.55;
    }
  }

  return {
    x: clamp(tx, PITCH_LEFT + 60, PITCH_RIGHT - 60),
    y: clamp(ty, PITCH_TOP + 54, PITCH_BOTTOM - 54),
  };
}

function updateOutfieldWithBallAI(
  world: WorldState,
  p: Player,
  profile: DifficultyProfile,
  dt: number
): void {
  const isHome = p.side === 'home';
  const targetGoalX = isHome ? PITCH_RIGHT : PITCH_LEFT;
  const distGoal = dist(p.x, p.y, targetGoalX, PITCH_CY);

  const opponents = world.players.filter((o) => o.side !== p.side && o.role !== 'GK');
  const nearestOppDist = Math.min(...opponents.map((o) => dist(o.x, o.y, p.x, p.y)));
  const nearestOpp = opponents.reduce((a, b) =>
    dist(a.x, a.y, p.x, p.y) < dist(b.x, b.y, p.x, p.y) ? a : b
  );

  // Shooting logic when in scoring range
  if (distGoal < 355 && p.aiActionTimer <= 0) {
    const enemyGK = world.players.find((o) => o.side !== p.side && o.role === 'GK');
    const goalTargetY =
      enemyGK && enemyGK.y > PITCH_CY
        ? GOAL_TOP + 26 + Math.random() * 28
        : GOAL_BOTTOM - 26 - Math.random() * 28;
    const baseAngle = Math.atan2(goalTargetY - p.y, targetGoalX - p.x);
    const shouldShoot = distGoal < 235 || (distGoal < 335 && Math.random() < 0.045);

    if (shouldShoot) {
      const error = (Math.random() - 0.5) * 2 * profile.shotAccuracyError;
      const finalAngle = baseAngle + error;
      const shotSpeed = profile.shotPowerBase + (Math.random() - 0.5) * 90;
      const curve = (Math.random() - 0.5) * 0.65;
      executeShot(world, p, Math.cos(finalAngle), Math.sin(finalAngle), shotSpeed, curve);
      p.aiActionTimer = profile.decisionCooldown + 0.25;
      return;
    }
  }

  // Pass to a better-positioned teammate if pressured or randomly building play
  if (p.aiActionTimer <= 0 && (nearestOppDist < 95 || Math.random() < profile.passRate)) {
    const forwardAimX = isHome ? 1 : -1;
    const candidate = findBestPassTarget(world, p, forwardAimX, (Math.random() - 0.5) * 0.5);
    if (candidate) {
      const mateAhead = isHome ? candidate.x > p.x + 25 : candidate.x < p.x - 25;
      if (nearestOppDist < 88 || mateAhead) {
        executePass(world, p, candidate, 520);
        p.aiActionTimer = profile.decisionCooldown + 0.15;
        return;
      }
    }
  }

  // Dribble intelligently toward goal while subtly weaving away from nearest defender
  let targetX = targetGoalX + (isHome ? -55 : 55);
  let targetY = PITCH_CY;
  if (nearestOppDist < 110 && nearestOpp) {
    const dodgeDir = p.y > nearestOpp.y ? 1 : -1;
    targetY = clamp(p.y + dodgeDir * 110, PITCH_TOP + 60, PITCH_BOTTOM - 60);
  }
  const speed = p.stamina > 20 && nearestOppDist < 140 ? profile.botSprintSpeed : profile.botMaxSpeed;
  if (speed === profile.botSprintSpeed) {
    p.stamina = Math.max(0, p.stamina - 22 * dt);
    p.isSprinting = true;
  } else {
    p.isSprinting = false;
  }
  steerToward(p, targetX, targetY, speed * 0.94, dt, 10);
}

export function updateAIPlayers(
  world: WorldState,
  dt: number,
  attractMode = false
): void {
  const profile = DIFFICULTY_PROFILES[world.config.difficulty];
  const ball = world.ball;
  const owner = ball.ownerId ? world.players.find((p) => p.id === ball.ownerId) : null;

  const closestHomeDef = getClosestOutfieldToBall(world, 'home');
  const closestAwayDef = getClosestOutfieldToBall(world, 'away');

  for (const p of world.players) {
    // Skip human-controlled player during active play
    if (!attractMode && p.isHumanControlled && p.side === 'home') continue;
    if (p.stunTimer > 0 || p.tackleTimer > 0) continue;

    // Recover stamina slowly when not sprinting
    if (!p.isSprinting) {
      p.stamina = Math.min(100, p.stamina + 20 * dt);
    }
    p.isSprinting = false;

    if (p.role === 'GK') {
      updateGoalkeeperAI(world, p, profile, dt);
      continue;
    }

    // If this AI player currently owns the ball
    if (owner && owner.id === p.id) {
      if (p.side === 'away' || attractMode) {
        updateOutfieldWithBallAI(world, p, profile, dt);
      }
      continue;
    }

    const isClosest =
      (p.side === 'away' && closestAwayDef?.id === p.id) ||
      (p.side === 'home' && closestHomeDef?.id === p.id);

    const teamHasBall = owner?.side === p.side;
    const isBot = p.side === 'away';
    const maxSpeed = isBot ? profile.botMaxSpeed : 216;
    const sprintSpeed = isBot ? profile.botSprintSpeed : 272;

    // Press the ball or chase loose ball if closest defender
    if (!teamHasBall && isClosest) {
      const targetX = ball.x + ball.vx * 0.14;
      const targetY = ball.y + ball.vy * 0.14;
      const d = dist(p.x, p.y, targetX, targetY);

      const pressSpeed =
        isBot && d > 40 && Math.random() < profile.pressAggression
          ? sprintSpeed
          : maxSpeed * (isBot ? 0.96 : 0.92);
      if (pressSpeed === sprintSpeed && p.stamina > 12) {
        p.stamina = Math.max(0, p.stamina - 18 * dt);
        p.isSprinting = true;
      }

      steerToward(p, targetX, targetY, pressSpeed, dt, 12);

      // Bot may lunge for a slide tackle when closing down human carrier
      if (
        isBot &&
        owner &&
        owner.side !== p.side &&
        d > 48 &&
        d < 92 &&
        p.tackleCooldown <= 0 &&
        Math.random() < profile.tackleChance
      ) {
        triggerTackle(world, p, owner.x - p.x, owner.y - p.y);
      }
      continue;
    }

    // Otherwise hold intelligent off-ball formation position
    const form = getFormationTarget(world, p);
    // Avoid bunching directly on top of teammates
    for (const other of world.players) {
      if (other.id === p.id || other.side !== p.side || other.role === 'GK') continue;
      const od = dist(form.x, form.y, other.x, other.y);
      if (od < 95 && od > 0.1) {
        form.x += ((form.x - other.x) / od) * 28;
        form.y += ((form.y - other.y) / od) * 28;
      }
    }

    steerToward(p, form.x, form.y, maxSpeed * 0.95, dt, 9);
    if (dist(p.x, p.y, form.x, form.y) < 30) {
      p.facing = lerpAngle(p.facing, Math.atan2(ball.y - p.y, ball.x - p.x), 8 * dt);
    }
  }
}
