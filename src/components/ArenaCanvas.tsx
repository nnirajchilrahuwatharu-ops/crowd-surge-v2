import React, { useEffect, useRef } from 'react';
import {
  DIFFICULTY_CONFIGS,
  type Difficulty,
  type EnemyUnit,
  type FireSpeedLevel,
  type FloatingText,
  type GameState,
  type Gate,
  type GateOp,
  type Particle,
  type PlayerUnit,
  type RunStats,
} from '../types/game';
import { soundEngine } from '../audio/soundEngine';

interface ArenaCanvasProps {
  gameState: GameState;
  difficulty: Difficulty;
  fireSpeed: FireSpeedLevel;
  runId: number;
  onStatsUpdate: (stats: RunStats) => void;
  onGameOver: (finalStats: RunStats) => void;
}

interface InternalSimulation {
  width: number;
  height: number;
  score: number;
  wave: number;
  defeated: number;
  peakSquad: number;
  gatesHit: number;
  fireTimer: number;
  spawnTimer: number;
  trackOffset: number;
  recoil: number;
  shakeTimer: number;
  nextId: number;
  breachWarning: boolean;
  launcher: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  keys: {
    left: boolean;
    right: boolean;
  };
  pointerActive: boolean;
  playerUnits: PlayerUnit[];
  enemyUnits: EnemyUnit[];
  gates: Gate[];
  particles: Particle[];
  floatingTexts: FloatingText[];
}

const GATE_OPS: GateOp[] = [
  { label: '+5', type: 'add', val: 5, tier: 'normal' },
  { label: '+10', type: 'add', val: 10, tier: 'normal' },
  { label: '+20', type: 'add', val: 20, tier: 'rare' },
  { label: '×6', type: 'mul', val: 6, tier: 'rare' },
  { label: '×8', type: 'mul', val: 8, tier: 'legendary' },
  { label: '×20', type: 'mul', val: 20, tier: 'mythic' },
];

const pickWeightedGateOp = (excludeLabel?: string): GateOp => {
  const candidates = excludeLabel
    ? GATE_OPS.filter((op) => op.label !== excludeLabel)
    : GATE_OPS;

  const weights = candidates.map((op) => {
    if (op.tier === 'mythic') return 0.7;
    if (op.tier === 'legendary') return 1.1;
    if (op.tier === 'rare') return 2.2;
    return 5;
  });

  const totalWeight = weights.reduce((sum, w) => sum + w, 0);
  let roll = Math.random() * totalWeight;
  for (let i = 0; i < candidates.length; i++) {
    roll -= weights[i];
    if (roll <= 0) return candidates[i];
  }
  return candidates[0];
};

const MAX_ACTIVE_PLAYER_UNITS = 200;

export const ArenaCanvas: React.FC<ArenaCanvasProps> = ({
  gameState,
  difficulty,
  fireSpeed,
  runId,
  onStatsUpdate,
  onGameOver,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const gameStateRef = useRef<GameState>(gameState);
  const difficultyRef = useRef<Difficulty>(difficulty);
  const fireSpeedRef = useRef<FireSpeedLevel>(fireSpeed);
  const onStatsUpdateRef = useRef(onStatsUpdate);
  const onGameOverRef = useRef(onGameOver);

  gameStateRef.current = gameState;
  difficultyRef.current = difficulty;
  fireSpeedRef.current = fireSpeed;
  onStatsUpdateRef.current = onStatsUpdate;
  onGameOverRef.current = onGameOver;

  const simRef = useRef<InternalSimulation>({
    width: 420,
    height: 760,
    score: 0,
    wave: 1,
    defeated: 0,
    peakSquad: 0,
    gatesHit: 0,
    fireTimer: 0,
    spawnTimer: 1.5,
    trackOffset: 0,
    recoil: 0,
    shakeTimer: 0,
    nextId: 1,
    breachWarning: false,
    launcher: {
      x: 210,
      y: 680,
      width: 68,
      height: 30,
    },
    keys: {
      left: false,
      right: false,
    },
    pointerActive: false,
    playerUnits: [],
    enemyUnits: [],
    gates: [],
    particles: [],
    floatingTexts: [],
  });

  // Reset simulation whenever a new run begins
  useEffect(() => {
    const sim = simRef.current;
    sim.score = 0;
    sim.wave = 1;
    sim.defeated = 0;
    sim.peakSquad = 0;
    sim.gatesHit = 0;
    sim.fireTimer = 0.12;
    sim.spawnTimer = 1.65;
    sim.recoil = 0;
    sim.shakeTimer = 0;
    sim.breachWarning = false;
    sim.playerUnits = [];
    sim.enemyUnits = [];
    sim.gates = [];
    sim.particles = [];
    sim.floatingTexts = [];
    sim.launcher.x = sim.width * 0.5;
    sim.launcher.y = Math.max(140, sim.height - 76);

    onStatsUpdateRef.current({
      score: 0,
      wave: 1,
      defeated: 0,
      activeSquad: 0,
      peakSquad: 0,
      gatesHit: 0,
      breachWarning: false,
      gameOverReason: '',
    });
  }, [runId]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const syncCanvasSize = () => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(rect.width * dpr);
      canvas.height = Math.round(rect.height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const sim = simRef.current;
      const prevW = sim.width || rect.width;
      const ratio = rect.width / prevW;
      sim.width = rect.width;
      sim.height = rect.height;
      sim.launcher.y = Math.max(140, sim.height - 76);
      const half = sim.launcher.width / 2 + 16;
      sim.launcher.x = Math.max(half, Math.min(sim.width - half, sim.launcher.x * ratio));
    };

    syncCanvasSize();
    const resizeObserver = new ResizeObserver(syncCanvasSize);
    resizeObserver.observe(canvas);

    const clampLauncherX = (rawX: number) => {
      const sim = simRef.current;
      const half = sim.launcher.width / 2 + 16;
      sim.launcher.x = Math.max(half, Math.min(sim.width - half, rawX));
    };

    const handlePointerDown = (e: PointerEvent) => {
      if (gameStateRef.current !== 'PLAYING') return;
      soundEngine.unlock();
      simRef.current.pointerActive = true;
      canvas.setPointerCapture(e.pointerId);
      const rect = canvas.getBoundingClientRect();
      clampLauncherX(e.clientX - rect.left);
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (gameStateRef.current !== 'PLAYING') return;
      if (!simRef.current.pointerActive && e.buttons === 0 && e.pointerType !== 'touch') {
        return;
      }
      const rect = canvas.getBoundingClientRect();
      clampLauncherX(e.clientX - rect.left);
    };

    const handlePointerUp = (e: PointerEvent) => {
      simRef.current.pointerActive = false;
      if (canvas.hasPointerCapture(e.pointerId)) {
        canvas.releasePointerCapture(e.pointerId);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        simRef.current.keys.left = true;
      }
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        simRef.current.keys.right = true;
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        simRef.current.keys.left = false;
      }
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        simRef.current.keys.right = false;
      }
    };

    canvas.addEventListener('pointerdown', handlePointerDown);
    canvas.addEventListener('pointermove', handlePointerMove);
    canvas.addEventListener('pointerup', handlePointerUp);
    canvas.addEventListener('pointercancel', handlePointerUp);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);

    const addBurst = (x: number, y: number, color: string, count = 6) => {
      const sim = simRef.current;
      const actualCount = prefersReducedMotion ? Math.min(2, count) : count;
      for (let i = 0; i < actualCount; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 45 + Math.random() * 120;
        const life = 0.28 + Math.random() * 0.2;
        sim.particles.push({
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          life,
          maxLife: life,
          size: 2.5 + Math.random() * 2.5,
          color,
        });
      }
    };

    const addFloatingText = (x: number, y: number, text: string, color: string) => {
      if (prefersReducedMotion) return;
      simRef.current.floatingTexts.push({
        x,
        y,
        vy: -42,
        text,
        color,
        life: 0.65,
        maxLife: 0.65,
      });
    };

    const spawnPlayerUnit = (x: number, y: number) => {
      const sim = simRef.current;
      if (sim.playerUnits.length >= MAX_ACTIVE_PLAYER_UNITS) return;
      sim.playerUnits.push({
        id: sim.nextId++,
        x: x + (Math.random() - 0.5) * 14,
        y,
        r: 7,
        vx: (Math.random() - 0.5) * 24,
        vy: -285,
      });
      sim.recoil = 5;
      soundEngine.playLaunch();
    };

    const spawnGatePair = () => {
      const sim = simRef.current;
      const W = sim.width;
      const cfg = DIFFICULTY_CONFIGS[difficultyRef.current];
      const gateY = -44;
      const sidePad = 14;
      const centerGap = 14;
      const gateW = (W - sidePad * 2 - centerGap) / 2;

      const leftOp = pickWeightedGateOp();
      const rightOp = pickWeightedGateOp(leftOp.label);

      const vy = (112 + sim.wave * 5.5) * cfg.enemySpeedScale;

      sim.gates.push({
        id: sim.nextId++,
        x: sidePad,
        y: gateY,
        w: gateW,
        h: 38,
        vy,
        op: leftOp,
        triggeredIds: new Set<number>(),
        pulse: 0,
      });

      sim.gates.push({
        id: sim.nextId++,
        x: sidePad + gateW + centerGap,
        y: gateY,
        w: gateW,
        h: 38,
        vy,
        op: rightOp,
        triggeredIds: new Set<number>(),
        pulse: 0,
      });
    };

    const spawnEnemyWave = () => {
      const sim = simRef.current;
      const W = sim.width;
      const cfg = DIFFICULTY_CONFIGS[difficultyRef.current];
      const count = Math.round((7 + sim.wave * 4.5) * cfg.enemyCountScale);
      const cols = Math.min(8, Math.max(4, Math.floor((W - 40) / 48)));
      const spacingX = (W - 64) / Math.max(1, cols - 1);

      for (let i = 0; i < count; i++) {
        const col = i % cols;
        const row = Math.floor(i / cols);
        const isHeavy = sim.wave >= 3 && i === Math.floor(count / 2) && sim.wave % 2 === 1;
        const hp = isHeavy ? Math.min(6, 2 + Math.floor(sim.wave / 3)) : 1;

        sim.enemyUnits.push({
          id: sim.nextId++,
          x: 32 + col * spacingX + (Math.random() - 0.5) * 10,
          y: -26 - row * 24,
          r: isHeavy ? 12.5 : 8.5,
          vx: (Math.random() - 0.5) * 18,
          vy: (54 + Math.min(62, sim.wave * 3.8)) * cfg.enemySpeedScale,
          hp,
          maxHp: hp,
          isHeavy,
        });
      }
    };

    let lastTime = performance.now();
    let hudSyncAccumulator = 0;
    let rafId = 0;

    const pushStats = (reason = '') => {
      const sim = simRef.current;
      onStatsUpdateRef.current({
        score: sim.score,
        wave: sim.wave,
        defeated: sim.defeated,
        activeSquad: sim.playerUnits.length,
        peakSquad: sim.peakSquad,
        gatesHit: sim.gatesHit,
        breachWarning: sim.breachWarning,
        gameOverReason: reason,
      });
    };

    const updateSimulation = (dt: number) => {
      const sim = simRef.current;
      const W = sim.width;
      const H = sim.height;
      const cfg = DIFFICULTY_CONFIGS[difficultyRef.current];

      // Keyboard steering
      const keySpeed = 420;
      if (sim.keys.left && !sim.keys.right) {
        clampLauncherX(sim.launcher.x - keySpeed * dt);
      } else if (sim.keys.right && !sim.keys.left) {
        clampLauncherX(sim.launcher.x + keySpeed * dt);
      }

      // Scrolling lane markings
      sim.trackOffset = (sim.trackOffset + dt * (95 + sim.wave * 4)) % 44;
      if (sim.recoil > 0) sim.recoil = Math.max(0, sim.recoil - dt * 28);
      if (sim.shakeTimer > 0) sim.shakeTimer = Math.max(0, sim.shakeTimer - dt);

      // Smooth firing pace (around 6-7 units/sec at 1x normal speed)
      sim.fireTimer += dt;
      const baseFireInterval = 0.15;
      const fireSpeedMultiplier =
        fireSpeedRef.current * (cfg.fireSpeedMultiplier + Math.min(0.25, (sim.wave - 1) * 0.02));
      const fireInterval = Math.max(0.065, baseFireInterval / (fireSpeedMultiplier || 1));
      if (sim.fireTimer >= fireInterval) {
        sim.fireTimer = 0;
        spawnPlayerUnit(sim.launcher.x, sim.launcher.y - 32);
      }

      // Spawning gates & enemy waves
      sim.spawnTimer += dt;
      if (sim.spawnTimer >= cfg.gateInterval) {
        sim.spawnTimer = 0;
        spawnGatePair();
        if (sim.wave === 1 || Math.random() < 0.82) {
          spawnEnemyWave();
        }
        if (sim.wave > 1) {
          soundEngine.playWaveAdvance();
        }
        sim.wave += 1;
        pushStats();
      }

      const applyGateToUnit = (gate: Gate, unit: PlayerUnit) => {
        if (gate.triggeredIds.has(unit.id)) return;
        gate.triggeredIds.add(unit.id);
        gate.pulse = 1;
        sim.gatesHit += 1;
        soundEngine.playGate(gate.op.type === 'mul');

        let extra = 0;
        if (gate.op.type === 'add') {
          extra = gate.op.val >= 20 ? 10 : Math.min(6, gate.op.val);
        } else if (gate.op.type === 'mul') {
          extra = gate.op.val >= 20 ? 12 : Math.min(8, gate.op.val);
        }

        const allowedSpawn = Math.max(
          0,
          Math.min(extra, MAX_ACTIVE_PLAYER_UNITS - sim.playerUnits.length)
        );
        for (let k = 0; k < allowedSpawn; k++) {
          const clone: PlayerUnit = {
            id: sim.nextId++,
            x: Math.max(20, Math.min(W - 20, unit.x + (Math.random() - 0.5) * 18)),
            y: unit.y - 6 - Math.random() * 8,
            r: unit.r,
            vy: unit.vy,
            vx: (Math.random() - 0.5) * 30,
          };
          sim.playerUnits.push(clone);
          gate.triggeredIds.add(clone.id);
        }

        const burstColor =
          gate.op.val >= 20
            ? '#c084fc'
            : gate.op.type === 'mul'
              ? '#fbbf24'
              : '#60a5fa';
        addBurst(unit.x, unit.y, burstColor, gate.op.val >= 20 ? 5 : 3);

        if (allowedSpawn > 0) {
          const textColor =
            gate.op.tier === 'mythic'
              ? '#9333ea'
              : gate.op.tier === 'legendary'
                ? '#b45309'
                : gate.op.tier === 'rare'
                  ? '#6d28d9'
                  : '#047857';
          addFloatingText(unit.x, gate.y + 8, gate.op.label, textColor);
        }
      };

      // Update gates & multiply passing units
      for (let i = sim.gates.length - 1; i >= 0; i--) {
        const g = sim.gates[i];
        g.y += g.vy * dt;
        if (g.pulse > 0) g.pulse = Math.max(0, g.pulse - dt * 5);

        for (let j = 0; j < sim.playerUnits.length; j++) {
          const u = sim.playerUnits[j];
          if (g.triggeredIds.has(u.id)) continue;
          if (
            u.x + u.r > g.x &&
            u.x - u.r < g.x + g.w &&
            u.y - u.r < g.y + g.h &&
            u.y + u.r > g.y
          ) {
            applyGateToUnit(g, u);
          }
        }

        if (g.y > H + 60) {
          sim.gates.splice(i, 1);
        }
      }

      // Update player units
      for (let i = sim.playerUnits.length - 1; i >= 0; i--) {
        const u = sim.playerUnits[i];
        u.x += u.vx * dt;
        u.y += u.vy * dt;
        if (u.x < u.r + 12) {
          u.x = u.r + 12;
          u.vx = Math.abs(u.vx);
        }
        if (u.x > W - u.r - 12) {
          u.x = W - u.r - 12;
          u.vx = -Math.abs(u.vx);
        }
        if (u.y < -35) {
          sim.playerUnits.splice(i, 1);
        }
      }

      if (sim.playerUnits.length > sim.peakSquad) {
        sim.peakSquad = sim.playerUnits.length;
      }

      // Update enemy units & check collisions
      let closestEnemyY = -100;
      const defenseLineY = sim.launcher.y + 14;

      for (let i = sim.enemyUnits.length - 1; i >= 0; i--) {
        const e = sim.enemyUnits[i];
        e.x += e.vx * dt;
        e.y += e.vy * dt;

        if (e.x < e.r + 12) {
          e.x = e.r + 12;
          e.vx = Math.abs(e.vx);
        }
        if (e.x > W - e.r - 12) {
          e.x = W - e.r - 12;
          e.vx = -Math.abs(e.vx);
        }

        let enemyRemoved = false;
        for (let j = sim.playerUnits.length - 1; j >= 0; j--) {
          const p = sim.playerUnits[j];
          const dx = e.x - p.x;
          const dy = e.y - p.y;
          const hitDist = e.r + p.r + 2;
          if (dx * dx + dy * dy < hitDist * hitDist) {
            sim.playerUnits.splice(j, 1);
            e.hp -= 1;

            if (e.hp <= 0) {
              sim.enemyUnits.splice(i, 1);
              sim.defeated += 1;
              const pts = e.isHeavy ? 35 : 10;
              sim.score += pts;
              addBurst(e.x, e.y, e.isHeavy ? '#f59e0b' : '#fb923c', e.isHeavy ? 12 : 7);
              if (e.isHeavy) {
                addFloatingText(e.x, e.y - 6, `+${pts}`, '#b45309');
                sim.shakeTimer = 0.12;
              }
              soundEngine.playHit(e.isHeavy);
              enemyRemoved = true;
              break;
            } else {
              addBurst(p.x, p.y, '#f87171', 4);
              soundEngine.playHit(false);
            }
          }
        }

        if (enemyRemoved) continue;

        if (e.y > closestEnemyY) {
          closestEnemyY = e.y;
        }

        if (e.y + e.r * 0.5 >= defenseLineY) {
          const reason = e.isHeavy
            ? 'An armored enemy captain breached your defense line.'
            : 'Enemy mob broke through your defense line.';
          soundEngine.playGameOver();
          sim.breachWarning = true;
          const finalStats: RunStats = {
            score: sim.score,
            wave: sim.wave,
            defeated: sim.defeated,
            activeSquad: sim.playerUnits.length,
            peakSquad: sim.peakSquad,
            gatesHit: sim.gatesHit,
            breachWarning: true,
            gameOverReason: reason,
          };
          onGameOverRef.current(finalStats);
          return;
        }
      }

      sim.breachWarning = closestEnemyY > defenseLineY - 125;

      // Update particles
      for (let i = sim.particles.length - 1; i >= 0; i--) {
        const pt = sim.particles[i];
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.life -= dt;
        if (pt.life <= 0) {
          sim.particles.splice(i, 1);
        }
      }

      // Update floating texts
      for (let i = sim.floatingTexts.length - 1; i >= 0; i--) {
        const ft = sim.floatingTexts[i];
        ft.y += ft.vy * dt;
        ft.life -= dt;
        if (ft.life <= 0) {
          sim.floatingTexts.splice(i, 1);
        }
      }

      hudSyncAccumulator += dt;
      if (hudSyncAccumulator >= 0.1) {
        hudSyncAccumulator = 0;
        pushStats();
      }
    };

    const renderScene = () => {
      const sim = simRef.current;
      const W = sim.width;
      const H = sim.height;
      const defenseLineY = sim.launcher.y + 14;

      ctx.save();
      if (sim.shakeTimer > 0 && !prefersReducedMotion) {
        const mag = sim.shakeTimer * 18;
        ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
      }

      // Vibrant sky backdrop behind the lane
      const skyGrad = ctx.createLinearGradient(0, 0, 0, H);
      skyGrad.addColorStop(0, '#38bdf8');
      skyGrad.addColorStop(0.55, '#7dd3fc');
      skyGrad.addColorStop(1, '#bae6fd');
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, W, H);

      // Soft sunlit horizon glow at the top of the sky
      const sunGrad = ctx.createRadialGradient(W * 0.5, 0, 10, W * 0.5, 0, W * 0.75);
      sunGrad.addColorStop(0, 'rgba(255, 255, 255, 0.55)');
      sunGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = sunGrad;
      ctx.fillRect(0, 0, W, H * 0.45);

      const laneLeft = 12;
      const laneW = W - 24;

      // Bright arcade runner track gradient
      const trackGrad = ctx.createLinearGradient(0, 0, 0, H);
      trackGrad.addColorStop(0, '#e0f2fe');
      trackGrad.addColorStop(0.32, '#f8fafc');
      trackGrad.addColorStop(1, '#e2e8f0');
      ctx.fillStyle = trackGrad;
      ctx.fillRect(laneLeft, 0, laneW, H);

      // Subtle track edge shading
      const edgeLeftGrad = ctx.createLinearGradient(laneLeft, 0, laneLeft + 14, 0);
      edgeLeftGrad.addColorStop(0, 'rgba(14, 165, 233, 0.14)');
      edgeLeftGrad.addColorStop(1, 'rgba(14, 165, 233, 0)');
      ctx.fillStyle = edgeLeftGrad;
      ctx.fillRect(laneLeft, 0, 14, H);

      const edgeRightGrad = ctx.createLinearGradient(laneLeft + laneW - 14, 0, laneLeft + laneW, 0);
      edgeRightGrad.addColorStop(0, 'rgba(14, 165, 233, 0)');
      edgeRightGrad.addColorStop(1, 'rgba(14, 165, 233, 0.14)');
      ctx.fillStyle = edgeRightGrad;
      ctx.fillRect(laneLeft + laneW - 14, 0, 14, H);

      // Vibrant arcade side curb rails
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(laneLeft, 0, 4, H);
      ctx.fillRect(laneLeft + laneW - 4, 0, 4, H);
      ctx.fillStyle = '#bae6fd';
      ctx.fillRect(laneLeft + 4, 0, 1.5, H);
      ctx.fillRect(laneLeft + laneW - 5.5, 0, 1.5, H);

      // Scrolling center divider dashes
      ctx.strokeStyle = 'rgba(14, 165, 233, 0.30)';
      ctx.lineWidth = 3;
      ctx.setLineDash([22, 22]);
      ctx.lineDashOffset = -sim.trackOffset;
      ctx.beginPath();
      ctx.moveTo(W / 2, 0);
      ctx.lineTo(W / 2, H);
      ctx.stroke();
      ctx.setLineDash([]);

      // Defense breach line
      ctx.save();
      if (sim.breachWarning) {
        ctx.fillStyle = 'rgba(239, 68, 68, 0.16)';
        ctx.fillRect(laneLeft + 4, defenseLineY, laneW - 8, H - defenseLineY);
      } else {
        ctx.fillStyle = 'rgba(14, 165, 233, 0.06)';
        ctx.fillRect(laneLeft + 4, defenseLineY, laneW - 8, H - defenseLineY);
      }
      ctx.strokeStyle = sim.breachWarning ? 'rgba(220, 38, 38, 0.9)' : 'rgba(100, 116, 139, 0.45)';
      ctx.lineWidth = sim.breachWarning ? 2.5 : 2;
      ctx.setLineDash([9, 6]);
      ctx.beginPath();
      ctx.moveTo(laneLeft + 6, defenseLineY);
      ctx.lineTo(laneLeft + laneW - 6, defenseLineY);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      // Subtle launcher aim guide
      if (gameStateRef.current === 'PLAYING') {
        ctx.save();
        ctx.strokeStyle = 'rgba(2, 132, 199, 0.28)';
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 8]);
        ctx.beginPath();
        ctx.moveTo(sim.launcher.x, sim.launcher.y - 36);
        ctx.lineTo(sim.launcher.x, Math.max(30, sim.launcher.y - 240));
        ctx.stroke();
        ctx.restore();
      }

      // Colorful Arcade Gates (normal, rare, legendary, mythic tiers)
      for (const g of sim.gates) {
        const isMul = g.op.type === 'mul';
        const isRare = g.op.tier === 'rare';
        const isLegendary = g.op.tier === 'legendary';
        const isMythic = g.op.tier === 'mythic';
        const scaleOffset = g.pulse * 3;
        const gx = g.x - scaleOffset;
        const gy = g.y - scaleOffset * 0.5;
        const gw = g.w + scaleOffset * 2;
        const gh = g.h + scaleOffset;

        // Soft drop shadow on bright track
        ctx.fillStyle = isMythic
          ? 'rgba(147, 51, 234, 0.34)'
          : isLegendary
            ? 'rgba(180, 83, 9, 0.30)'
            : isRare
              ? 'rgba(109, 40, 217, 0.28)'
              : isMul
                ? 'rgba(29, 78, 216, 0.25)'
                : 'rgba(4, 120, 87, 0.25)';
        ctx.beginPath();
        ctx.roundRect(gx, gy + 4, gw, gh, 10);
        ctx.fill();

        const gateGrad = ctx.createLinearGradient(gx, gy, gx, gy + gh);
        if (isMythic) {
          gateGrad.addColorStop(0, '#e879f9');
          gateGrad.addColorStop(1, '#9333ea');
        } else if (isLegendary) {
          gateGrad.addColorStop(0, '#fbbf24');
          gateGrad.addColorStop(1, '#d97706');
        } else if (isRare) {
          gateGrad.addColorStop(0, '#8b5cf6');
          gateGrad.addColorStop(1, '#6d28d9');
        } else if (isMul) {
          gateGrad.addColorStop(0, '#3b82f6');
          gateGrad.addColorStop(1, '#1d4ed8');
        } else {
          gateGrad.addColorStop(0, '#10b981');
          gateGrad.addColorStop(1, '#047857');
        }
        ctx.fillStyle = gateGrad;
        ctx.beginPath();
        ctx.roundRect(gx, gy, gw, gh, 10);
        ctx.fill();

        ctx.strokeStyle = isMythic
          ? '#fae8ff'
          : isLegendary
            ? '#fef08a'
            : isRare
              ? '#ddd6fe'
              : isMul
                ? '#bfdbfe'
                : '#a7f3d0';
        ctx.lineWidth = isMythic || isLegendary ? 2.5 : 2;
        ctx.stroke();

        // Glossy top highlight bar inside gate
        ctx.fillStyle = 'rgba(255, 255, 255, 0.30)';
        ctx.beginPath();
        ctx.roundRect(gx + 5, gy + 3, gw - 10, 6, 3);
        ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.font = '800 19px "Outfit", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(g.op.label, g.x + g.w / 2, g.y + g.h / 2 + 1);
      }

      // Player squad units with bright cyan highlights
      for (const u of sim.playerUnits) {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.16)';
        ctx.beginPath();
        ctx.arc(u.x, u.y + 3, u.r, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#0284c7';
        ctx.beginPath();
        ctx.arc(u.x, u.y, u.r, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = '#bae6fd';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.arc(u.x, u.y - 1, u.r * 0.65, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(u.x - 1.8, u.y - 2.2, u.r * 0.3, 0, Math.PI * 2);
        ctx.fill();
      }

      // Enemy units with vivid coral/crimson highlights
      for (const e of sim.enemyUnits) {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.2)';
        ctx.beginPath();
        ctx.arc(e.x, e.y + 3.5, e.r, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = e.isHeavy ? '#b91c1c' : '#ef4444';
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = e.isHeavy ? '#facc15' : '#fecaca';
        ctx.lineWidth = e.isHeavy ? 2.5 : 1.5;
        ctx.stroke();

        if (e.isHeavy) {
          ctx.fillStyle = '#ffffff';
          ctx.font = '700 11px "JetBrains Mono", monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(String(e.hp), e.x, e.y + 0.5);
        } else {
          ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
          ctx.beginPath();
          ctx.arc(e.x - 2, e.y - 2.5, e.r * 0.28, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = '#7f1d1d';
          ctx.fillRect(e.x - 4, e.y + 1.5, 8, 2.2);
        }
      }

      // Particles
      for (const pt of sim.particles) {
        const alpha = Math.max(0, pt.life / pt.maxLife);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size * alpha + 1, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Floating text popups with crisp white outline for bright track legibility
      for (const ft of sim.floatingTexts) {
        ctx.globalAlpha = Math.max(0, ft.life / ft.maxLife);
        ctx.font = '700 14px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = '#ffffff';
        ctx.strokeText(ft.text, ft.x, ft.y);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, ft.x, ft.y);
      }
      ctx.globalAlpha = 1;

      const drawGun = (
        gunCtx: CanvasRenderingContext2D,
        x: number,
        y: number,
        recoilOffset = 0
      ) => {
        gunCtx.save();
        gunCtx.translate(x, y + recoilOffset);

        // Base platform
        gunCtx.fillStyle = '#1e293b';
        gunCtx.beginPath();
        gunCtx.roundRect(-34, -8, 68, 24, 10);
        gunCtx.fill();
        gunCtx.strokeStyle = '#38bdf8';
        gunCtx.lineWidth = 2;
        gunCtx.stroke();

        // Gun Barrel
        gunCtx.fillStyle = '#475569';
        gunCtx.fillRect(-10, -28, 20, 22);
        gunCtx.strokeStyle = '#94a3b8';
        gunCtx.strokeRect(-10, -28, 20, 22);

        // Barrel Tip (Glowing Muzzle)
        gunCtx.fillStyle = '#38bdf8';
        gunCtx.fillRect(-12, -32, 24, 5);

        // Center Energy Core
        gunCtx.fillStyle = '#0ea5e9';
        gunCtx.beginPath();
        gunCtx.arc(0, 3, 8, 0, Math.PI * 2);
        gunCtx.fill();

        gunCtx.restore();
      };

      drawGun(ctx, sim.launcher.x, sim.launcher.y, sim.recoil);

      ctx.restore();
    };

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;

      if (gameStateRef.current === 'PLAYING') {
        updateSimulation(dt);
      }
      renderScene();
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      canvas.removeEventListener('pointerdown', handlePointerDown);
      canvas.removeEventListener('pointermove', handlePointerMove);
      canvas.removeEventListener('pointerup', handlePointerUp);
      canvas.removeEventListener('pointercancel', handlePointerUp);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-label="Crowd Surge game arena"
      className="block h-full w-full touch-none select-none cursor-crosshair"
    />
  );
};
