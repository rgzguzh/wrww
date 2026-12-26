export type ClubId = 'fenerbahce' | 'galatasaray' | 'realmadrid';
export type Difficulty = 'easy' | 'normal' | 'hard';
export type MatchDuration = 120 | 180 | 300;
export type GamePhase = 'TITLE_MENU' | 'PLAYING' | 'PAUSED' | 'GAME_OVER';
export type MatchSubPhase = 'KICKOFF' | 'OPEN_PLAY' | 'GOAL_CELEBRATION' | 'GK_HOLD';
export type TeamSide = 'home' | 'away'; // home = human (left -> attacks right), away = bot (right -> attacks left)
export type PlayerRole = 'GK' | 'DEF' | 'WING' | 'FWD';
export type KitPattern = 'stripes' | 'half-and-half' | 'solid-trim' | 'sash' | 'split-shoulders';

export interface KitColors {
  pattern: KitPattern;
  primary: string;
  secondary: string;
  trim: string;
  collar: string;
  shorts: string;
  socks: string;
  socksTrim: string;
  numberColor: string;
  numberStroke: string;
  skinTones?: string[];
  label: string;
}

export interface ClubDefinition {
  id: ClubId;
  name: string;
  shortName: string;
  city: string;
  scoreAccent: string;
  scoreBg: string;
  scoreText: string;
  homeKit: KitColors;
  awayKit: KitColors;
  gkKit: KitColors;
  gkAwayKit: KitColors;
  outfieldNumbers: [number, number, number, number]; // [GK, DEF, WING, FWD]
  skinTones: [string, string, string, string];
  hairColors: [string, string, string, string];
  particleColors: string[];
}

export interface Vec2 {
  x: number;
  y: number;
}

export interface Player {
  id: string;
  side: TeamSide;
  role: PlayerRole;
  number: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: number; // radians
  radius: number;
  homeX: number; // base formation position
  homeY: number;
  skinColor: string;
  hairColor: string;
  stridePhase: number;
  kickAnim: number; // 0..1 decaying kick swing
  stamina: number; // 0..100
  isSprinting: boolean;
  tackleTimer: number; // > 0 while lunging in slide tackle
  tackleCooldown: number; // > 0 before can tackle again
  tackleDirX: number;
  tackleDirY: number;
  stunTimer: number; // brief stagger after being tackled or missing
  diveTimer: number; // GK dive duration
  diveCooldown: number;
  diveDirY: number;
  aiActionTimer: number;
  passReceiveCooldown: number;
  isHumanControlled: boolean;
  hasBall: boolean;
}

export interface BallTrailPoint {
  x: number;
  y: number;
  z: number;
  alpha: number;
  speed: number;
}

export interface Ball {
  x: number;
  y: number;
  z: number; // height off pitch for lifted shots
  vx: number;
  vy: number;
  vz: number;
  spin: number; // lateral curve velocity (rad/s visual + Magnus force)
  radius: number;
  rollAngle: number;
  ownerId: string | null;
  lastTouchSide: TeamSide | null;
  lastTouchPlayerId: string | null;
  lastTouchNumber: number | null;
  lastKickWasShot: boolean;
  lastShotCountedOnTarget: boolean;
  lastShotSide: TeamSide | null;
  shotGraceTimer: number; // prevents immediate self-re-grab after kicking
  trail: BallTrailPoint[];
}

export interface NetRipple {
  y: number; // world Y impact
  strength: number; // 0..1
  time: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  rotation: number;
  rotSpeed: number;
  shape: 'circle' | 'rect' | 'confetti';
}

export interface WallFlash {
  edge: 'top' | 'bottom' | 'left-top' | 'left-bottom' | 'right-top' | 'right-bottom';
  x: number;
  y: number;
  alpha: number;
}

export interface MatchStats {
  homeGoals: number;
  awayGoals: number;
  homeShots: number;
  awayShots: number;
  homeShotsOnTarget: number;
  awayShotsOnTarget: number;
  homePossessionTime: number;
  awayPossessionTime: number;
}

export interface GoalBannerState {
  active: boolean;
  scoringSide: TeamSide;
  clubName: string;
  clubColor: string;
  clubAccent: string;
  scorerNumber: number;
  scoreText: string;
  timer: number;
}

export interface MatchConfig {
  homeClubId: ClubId;
  awayClubId: ClubId;
  difficulty: Difficulty;
  duration: MatchDuration;
}

export interface HudSnapshot {
  phase: GamePhase;
  subPhase: MatchSubPhase;
  config: MatchConfig;
  homeUsesAwayKit: boolean;
  awayUsesAwayKit: boolean;
  homeScore: number;
  awayScore: number;
  timeRemaining: number;
  slowMoActive: boolean;
  stats: MatchStats;
  goalBanner: GoalBannerState | null;
  kickoffLabel: string | null;
}

export interface WorldState {
  phase: GamePhase;
  subPhase: MatchSubPhase;
  subPhaseTimer: number;
  config: MatchConfig;
  timeRemaining: number;
  slowMoActive: boolean;
  slowMoBlend: number; // smooth 0..1 visual blend
  players: Player[];
  ball: Ball;
  stats: MatchStats;
  goalBanner: GoalBannerState | null;
  particles: Particle[];
  wallFlashes: WallFlash[];
  leftNetRipple: NetRipple;
  rightNetRipple: NetRipple;
  shakeTime: number;
  shakeIntensity: number;
  shotCharge: number; // 0..1 human shot charge
  isChargingShot: boolean;
  chargeCurveInput: number; // -1..1 perpendicular input during charge
  passTargetId: string | null;
  gkHoldPlayerId: string | null;
  kickoffSide: TeamSide;
  kickoffBannerTimer: number;
  matchElapsed: number;
  hitStopTimer: number;
  goalBannerKey: number;
}

// Logical world constants (1200 x 760 coordinate space, rendered cleanly at any DPR/aspect)
export const WORLD_WIDTH = 1200;
export const WORLD_HEIGHT = 760;

export const PITCH_X = 80;
export const PITCH_Y = 70;
export const PITCH_W = 1040;
export const PITCH_H = 620;

export const PITCH_LEFT = PITCH_X;
export const PITCH_RIGHT = PITCH_X + PITCH_W;
export const PITCH_TOP = PITCH_Y;
export const PITCH_BOTTOM = PITCH_Y + PITCH_H;
export const PITCH_CX = PITCH_X + PITCH_W / 2;
export const PITCH_CY = PITCH_Y + PITCH_H / 2;

export const GOAL_WIDTH = 172;
export const GOAL_TOP = PITCH_CY - GOAL_WIDTH / 2;
export const GOAL_BOTTOM = PITCH_CY + GOAL_WIDTH / 2;
export const GOAL_DEPTH = 46;
export const POST_RADIUS = 5.5;

export const PENALTY_W = 160;
export const PENALTY_H = 340;
export const GOAL_AREA_W = 62;
export const GOAL_AREA_H = 224;
export const CENTER_CIRCLE_R = 78;

export const PLAYER_RADIUS = 17;
export const GK_RADIUS = 18.5;
export const BALL_RADIUS = 9.5;

export const SLOW_MO_SCALE = 0.35;

export const MAX_SHOT_SPEED = 910;
export const MIN_SHOT_SPEED = 490;
export const PASS_SPEED = 540;
