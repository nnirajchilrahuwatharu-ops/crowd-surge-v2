export type GameState = 'TITLE_MENU' | 'PLAYING' | 'PAUSED' | 'GAME_OVER';

export type Difficulty = 'standard' | 'rapid' | 'blitz';

export interface DifficultyConfig {
  id: Difficulty;
  label: string;
  description: string;
  fireSpeedMultiplier: number;
  enemySpeedScale: number;
  enemyCountScale: number;
  gateInterval: number;
}

export const DIFFICULTY_CONFIGS: Record<Difficulty, DifficultyConfig> = {
  standard: {
    id: 'standard',
    label: 'Standard',
    description: 'Balanced wave speed and steady squad fire rate.',
    fireSpeedMultiplier: 1.0,
    enemySpeedScale: 1.0,
    enemyCountScale: 1.0,
    gateInterval: 2.35,
  },
  rapid: {
    id: 'rapid',
    label: 'Rapid',
    description: 'Faster enemy advance with quicker gate cycles.',
    fireSpeedMultiplier: 1.2,
    enemySpeedScale: 1.22,
    enemyCountScale: 1.2,
    gateInterval: 2.0,
  },
  blitz: {
    id: 'blitz',
    label: 'Blitz',
    description: 'High-tempo waves and heavy armored captains.',
    fireSpeedMultiplier: 1.45,
    enemySpeedScale: 1.42,
    enemyCountScale: 1.4,
    gateInterval: 1.75,
  },
};

export type FireSpeedLevel = 1 | 1.5 | 2;

export interface FireSpeedOption {
  value: FireSpeedLevel;
  label: string;
  rateLabel: string;
}

export const FIRE_SPEED_OPTIONS: FireSpeedOption[] = [
  { value: 1, label: '1×', rateLabel: '6.7/s' },
  { value: 1.5, label: '1.5×', rateLabel: '10/s' },
  { value: 2, label: '2×', rateLabel: '13.3/s' },
];

export type GateTier = 'normal' | 'rare' | 'legendary' | 'mythic';

export interface GateOp {
  label: string;
  type: 'add' | 'mul';
  val: number;
  tier: GateTier;
}

export interface PlayerUnit {
  id: number;
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
}

export interface EnemyUnit {
  id: number;
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  isHeavy: boolean;
}

export interface Gate {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
  vy: number;
  op: GateOp;
  triggeredIds: Set<number>;
  pulse: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

export interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

export interface RunStats {
  score: number;
  wave: number;
  defeated: number;
  activeSquad: number;
  peakSquad: number;
  gatesHit: number;
  breachWarning: boolean;
  gameOverReason: string;
}
