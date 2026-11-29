import { useCallback, useEffect, useState } from 'react';
import { LogOut, Pause, Play, RotateCcw, Volume2, VolumeX, Zap } from 'lucide-react';
import { ArenaCanvas } from './components/ArenaCanvas';
import { soundEngine } from './audio/soundEngine';
import {
  DIFFICULTY_CONFIGS,
  FIRE_SPEED_OPTIONS,
  type Difficulty,
  type FireSpeedLevel,
  type GameState,
  type RunStats,
} from './types/game';

const BEST_SCORE_STORAGE_KEY = 'crowd_surge_best_score';

const INITIAL_STATS: RunStats = {
  score: 0,
  wave: 1,
  defeated: 0,
  activeSquad: 0,
  peakSquad: 0,
  gatesHit: 0,
  breachWarning: false,
  gameOverReason: '',
};

export default function App() {
  const [gameState, setGameState] = useState<GameState>('TITLE_MENU');
  const [difficulty, setDifficulty] = useState<Difficulty>('standard');
  const [fireSpeed, setFireSpeed] = useState<FireSpeedLevel>(1);
  const [runId, setRunId] = useState<number>(1);
  const [stats, setStats] = useState<RunStats>(INITIAL_STATS);
  const [muted, setMuted] = useState<boolean>(false);
  const [bestScore, setBestScore] = useState<number>(() => {
    try {
      const saved = window.localStorage.getItem(BEST_SCORE_STORAGE_KEY);
      const parsed = saved ? Number.parseInt(saved, 10) : 0;
      return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
    } catch {
      return 0;
    }
  });
  const [isNewBest, setIsNewBest] = useState<boolean>(false);

  const startNewGame = useCallback(() => {
    soundEngine.unlock();
    setIsNewBest(false);
    setStats(INITIAL_STATS);
    setRunId((id) => id + 1);
    setGameState('PLAYING');
  }, []);

  const togglePause = useCallback(() => {
    setGameState((prev) => {
      if (prev === 'PLAYING') return 'PAUSED';
      if (prev === 'PAUSED') return 'PLAYING';
      return prev;
    });
  }, []);

  const quitToMenu = useCallback(() => {
    setIsNewBest(false);
    setStats(INITIAL_STATS);
    setRunId((id) => id + 1);
    setGameState('TITLE_MENU');
  }, []);

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      soundEngine.setMuted(next);
      return next;
    });
  }, []);

  const cycleFireSpeed = useCallback(() => {
    setFireSpeed((prev) => (prev === 1 ? 1.5 : prev === 1.5 ? 2 : 1));
  }, []);

  const handleStatsUpdate = useCallback((nextStats: RunStats) => {
    setStats(nextStats);
  }, []);

  const handleGameOver = useCallback(
    (finalStats: RunStats) => {
      setStats(finalStats);
      setGameState('GAME_OVER');
      if (finalStats.score > bestScore) {
        setBestScore(finalStats.score);
        setIsNewBest(true);
        try {
          window.localStorage.setItem(BEST_SCORE_STORAGE_KEY, String(finalStats.score));
        } catch {
          // Ignore storage quota errors
        }
      }
    },
    [bestScore]
  );

  const handleSelectDifficulty = useCallback(
    (nextDifficulty: Difficulty) => {
      setDifficulty(nextDifficulty);
      if (gameState === 'PLAYING' || gameState === 'PAUSED') {
        setIsNewBest(false);
        setStats(INITIAL_STATS);
        setRunId((id) => id + 1);
        setGameState('PLAYING');
      }
    },
    [gameState]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
        if (gameState === 'PLAYING' || gameState === 'PAUSED') {
          e.preventDefault();
          togglePause();
        }
      } else if (e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        toggleMute();
      } else if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        cycleFireSpeed();
      } else if (e.key === 'Enter' || e.key === ' ') {
        if (gameState === 'TITLE_MENU' || gameState === 'GAME_OVER') {
          e.preventDefault();
          startNewGame();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [cycleFireSpeed, gameState, startNewGame, toggleMute, togglePause]);

  const activeConfig = DIFFICULTY_CONFIGS[difficulty];
  const activeFireOption =
    FIRE_SPEED_OPTIONS.find((opt) => opt.value === fireSpeed) ?? FIRE_SPEED_OPTIONS[0];
  const displayBest = Math.max(bestScore, stats.score);

  return (
    <div className="min-h-dvh w-full bg-gradient-to-b from-sky-400 via-sky-200 to-cyan-100 text-slate-900 flex items-center justify-center lg:p-6">
      <main className="w-full max-w-4xl flex flex-col lg:flex-row items-center lg:items-stretch justify-center gap-6">
        {/* Primary Game Arena */}
        <section
          aria-label="Game Arena"
          className="relative w-full max-w-[460px] h-dvh lg:h-[min(820px,calc(100dvh-3rem))] bg-white/95 lg:rounded-3xl lg:border-2 lg:border-white shadow-2xl shadow-sky-900/15 overflow-hidden flex flex-col shrink-0"
        >
          {/* Compact Top Arena HUD */}
          <header className="h-14 px-4 bg-white/95 border-b border-sky-100 flex items-center justify-between gap-3 shrink-0 z-10">
            <div className="flex items-center gap-4 min-w-0">
              <div className="flex flex-col">
                <span className="text-[11px] font-medium text-slate-500 leading-none">
                  Score
                </span>
                <span className="font-mono tabular-nums text-base font-bold text-slate-900 leading-tight">
                  {stats.score.toLocaleString()}
                </span>
              </div>

              <div className="h-6 w-px bg-slate-200" aria-hidden="true" />

              <div className="flex flex-col">
                <span className="text-[11px] font-medium text-slate-500 leading-none">
                  Wave
                </span>
                <span className="font-mono tabular-nums text-base font-bold text-blue-600 leading-tight">
                  {stats.wave}
                </span>
              </div>

              <div className="h-6 w-px bg-slate-200 hidden sm:block" aria-hidden="true" />

              <div className="hidden sm:flex flex-col">
                <span className="text-[11px] font-medium text-slate-500 leading-none">
                  Best
                </span>
                <span className="font-mono tabular-nums text-base font-bold text-slate-700 leading-tight">
                  {displayBest.toLocaleString()}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {stats.breachWarning && gameState === 'PLAYING' && (
                <span className="text-xs font-bold text-red-600 mr-1 whitespace-nowrap">
                  Breach Risk
                </span>
              )}

              {(gameState === 'PLAYING' || gameState === 'PAUSED') && (
                <button
                  type="button"
                  onClick={cycleFireSpeed}
                  aria-label={`Fire speed ${activeFireOption.label}. Click to change.`}
                  title={`Fire Speed ${activeFireOption.label} (F)`}
                  className="h-10 px-2.5 inline-flex items-center justify-center gap-1 rounded-xl bg-sky-50 hover:bg-sky-100 border border-sky-200 text-blue-700 font-mono tabular-nums text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 whitespace-nowrap cursor-pointer"
                >
                  <Zap className="w-3.5 h-3.5" />
                  <span>{activeFireOption.label}</span>
                </button>
              )}

              <button
                type="button"
                onClick={toggleMute}
                aria-label={muted ? 'Unmute audio' : 'Mute audio'}
                title={muted ? 'Unmute (M)' : 'Mute (M)'}
                className="h-10 w-10 inline-flex items-center justify-center rounded-xl text-slate-600 hover:text-slate-900 hover:bg-sky-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 cursor-pointer"
              >
                {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>

              {(gameState === 'PLAYING' || gameState === 'PAUSED') && (
                <>
                  <button
                    type="button"
                    onClick={togglePause}
                    aria-label={gameState === 'PAUSED' ? 'Resume game' : 'Pause game'}
                    title={gameState === 'PAUSED' ? 'Resume (P)' : 'Pause (P)'}
                    className="h-10 w-10 inline-flex items-center justify-center rounded-xl text-slate-600 hover:text-slate-900 hover:bg-sky-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 cursor-pointer"
                  >
                    {gameState === 'PAUSED' ? (
                      <Play className="w-4 h-4" />
                    ) : (
                      <Pause className="w-4 h-4" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={quitToMenu}
                    aria-label="Quit game"
                    title="Quit to Menu"
                    className="h-10 w-10 inline-flex items-center justify-center rounded-xl text-slate-600 hover:text-red-600 hover:bg-red-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                  </button>
                </>
              )}
            </div>
          </header>

          {/* Canvas Viewport */}
          <div className="relative flex-1 min-h-0 w-full">
            <ArenaCanvas
              gameState={gameState}
              difficulty={difficulty}
              fireSpeed={fireSpeed}
              runId={runId}
              onStatsUpdate={handleStatsUpdate}
              onGameOver={handleGameOver}
            />

            {/* Title Menu Overlay */}
            {gameState === 'TITLE_MENU' && (
              <div className="absolute inset-0 bg-sky-900/20 backdrop-blur-[2px] flex flex-col items-center justify-center p-5 text-center z-20">
                <div className="w-full max-w-[336px] bg-white rounded-3xl p-6 shadow-2xl shadow-sky-950/20 border-2 border-white space-y-5">
                  {/* Bold Arcade Title Badge */}
                  <div className="flex flex-col items-center space-y-3">
                    <div className="w-full bg-gradient-to-b from-blue-500 to-blue-600 border border-blue-400/70 rounded-2xl px-5 py-3.5 shadow-[0_4px_0_#1d4ed8]">
                      <h1
                        className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white text-balance drop-shadow-sm"
                        style={{ fontFamily: 'var(--font-display)' }}
                      >
                        Crowd Surge
                      </h1>
                    </div>
                    <p className="text-sm text-slate-600 leading-relaxed">
                      Steer your cannon across the lane, hit multiplier gates, and stop incoming waves before they cross the rail.
                    </p>
                  </div>

                  {/* Pace Segmented Control */}
                  <div className="space-y-2 text-left">
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
                      <span>Pace</span>
                      <span className="text-blue-700 truncate">{activeConfig.label}</span>
                    </div>
                    <div
                      role="group"
                      aria-label="Select game pace"
                      className="grid grid-cols-3 gap-1 p-1 bg-slate-100 border border-slate-200 rounded-xl"
                    >
                      {(Object.keys(DIFFICULTY_CONFIGS) as Difficulty[]).map((key) => {
                        const cfg = DIFFICULTY_CONFIGS[key];
                        const active = difficulty === key;
                        return (
                          <button
                            key={key}
                            type="button"
                            onClick={() => setDifficulty(key)}
                            className={`py-2 px-3 text-xs font-semibold rounded-lg transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 cursor-pointer ${
                              active
                                ? 'bg-blue-600 text-white shadow-sm'
                                : 'text-slate-700 hover:text-slate-950 hover:bg-white/70'
                            }`}
                          >
                            {cfg.label}
                          </button>
                        );
                      })}
                    </div>
                    <p className="text-xs text-slate-500 leading-snug">
                      {activeConfig.description}
                    </p>
                  </div>

                  {/* Fire Speed Segmented Control */}
                  <div className="space-y-1.5 text-left">
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
                      <span>Fire Speed</span>
                      <span className="font-mono tabular-nums text-sky-700">
                        {activeFireOption.label} ({activeFireOption.rateLabel})
                      </span>
                    </div>
                    <div
                      role="group"
                      aria-label="Select fire speed"
                      className="grid grid-cols-3 gap-1 p-1 bg-slate-100 border border-slate-200 rounded-xl"
                    >
                      {FIRE_SPEED_OPTIONS.map((opt) => {
                        const active = fireSpeed === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => setFireSpeed(opt.value)}
                            className={`py-2 px-3 font-mono tabular-nums text-xs font-semibold rounded-lg transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 cursor-pointer ${
                              active
                                ? 'bg-sky-600 text-white shadow-sm'
                                : 'text-slate-700 hover:text-slate-950 hover:bg-white/70'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={startNewGame}
                    className="w-full py-3.5 px-6 rounded-2xl bg-gradient-to-b from-emerald-500 to-emerald-600 hover:from-emerald-400 hover:to-emerald-500 text-white font-bold text-base transition-all shadow-[0_4px_0_#047857] active:translate-y-[2px] active:shadow-[0_2px_0_#047857] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 whitespace-nowrap cursor-pointer"
                  >
                    Start Game
                  </button>

                  {bestScore > 0 && (
                    <p className="text-xs text-slate-500">
                      Best Score:{' '}
                      <span className="font-mono tabular-nums font-bold text-slate-800">
                        {bestScore.toLocaleString()}
                      </span>
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* Pause Overlay */}
            {gameState === 'PAUSED' && (
              <div className="absolute inset-0 bg-sky-900/25 backdrop-blur-xs flex flex-col items-center justify-center p-5 text-center z-20">
                <div className="w-full max-w-[320px] bg-white rounded-3xl p-6 shadow-2xl shadow-sky-950/20 border-2 border-white space-y-5">
                  <div className="space-y-1.5">
                    <h2
                      className="text-3xl font-extrabold text-slate-900"
                      style={{ fontFamily: 'var(--font-display)' }}
                    >
                      Paused
                    </h2>
                    <p className="text-sm text-slate-600">
                      Wave <span className="font-mono tabular-nums font-bold text-blue-600">{stats.wave}</span>
                      <span aria-hidden="true"> · </span>
                      Score{' '}
                      <span className="font-mono tabular-nums font-bold text-slate-900">
                        {stats.score.toLocaleString()}
                      </span>
                    </p>
                  </div>

                  <div className="space-y-1.5 text-left">
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
                      <span>Fire Speed</span>
                      <span className="font-mono tabular-nums text-sky-700">
                        {activeFireOption.label}
                      </span>
                    </div>
                    <div
                      role="group"
                      aria-label="Adjust fire speed"
                      className="grid grid-cols-3 gap-1 p-1 bg-slate-100 border border-slate-200 rounded-xl"
                    >
                      {FIRE_SPEED_OPTIONS.map((opt) => {
                        const active = fireSpeed === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => setFireSpeed(opt.value)}
                            className={`py-1.5 px-2.5 font-mono tabular-nums text-xs font-semibold rounded-lg transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 cursor-pointer ${
                              active
                                ? 'bg-sky-600 text-white shadow-sm'
                                : 'text-slate-700 hover:text-slate-950 hover:bg-white/70'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex flex-col gap-2.5">
                    <button
                      type="button"
                      onClick={togglePause}
                      className="w-full py-3 px-5 rounded-2xl bg-gradient-to-b from-blue-500 to-blue-600 hover:from-blue-400 hover:to-blue-500 text-white font-bold text-sm transition-all shadow-[0_3px_0_#1d4ed8] active:translate-y-[1px] active:shadow-[0_2px_0_#1d4ed8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 whitespace-nowrap cursor-pointer"
                    >
                      Resume
                    </button>
                    <button
                      type="button"
                      onClick={startNewGame}
                      className="w-full py-3 px-5 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 whitespace-nowrap cursor-pointer"
                    >
                      Restart
                    </button>
                    <button
                      type="button"
                      onClick={quitToMenu}
                      className="w-full py-3 px-5 rounded-2xl border border-slate-200 hover:bg-red-50 hover:border-red-200 text-slate-600 hover:text-red-700 font-semibold text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 whitespace-nowrap cursor-pointer"
                    >
                      Quit
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Game Over Overlay */}
            {gameState === 'GAME_OVER' && (
              <div className="absolute inset-0 bg-sky-900/30 backdrop-blur-xs flex flex-col items-center justify-center p-5 text-center z-20">
                <div className="w-full max-w-[336px] bg-white rounded-3xl p-6 shadow-2xl shadow-sky-950/20 border-2 border-white space-y-5">
                  <div className="space-y-1.5">
                    <h2
                      className="text-3xl font-extrabold text-slate-900"
                      style={{ fontFamily: 'var(--font-display)' }}
                    >
                      Defense Breached
                    </h2>
                    <p className="text-sm text-slate-600 leading-relaxed">
                      {stats.gameOverReason || 'Enemy mob broke through your defense line.'}
                    </p>
                  </div>

                  <div className="border-y border-slate-200 py-4 space-y-2.5">
                    <div className="flex items-baseline justify-between">
                      <span className="text-sm font-medium text-slate-500">Final Score</span>
                      <span className="font-mono tabular-nums text-2xl font-bold text-slate-900">
                        {stats.score.toLocaleString()}
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-xs text-slate-600">
                      <span>Wave Reached</span>
                      <span className="font-mono tabular-nums font-bold text-blue-600">{stats.wave}</span>
                    </div>

                    <div className="flex items-center justify-between text-xs text-slate-600">
                      <span>Enemies Defeated</span>
                      <span className="font-mono tabular-nums font-bold text-slate-800">
                        {stats.defeated.toLocaleString()}
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-xs text-slate-600">
                      <span>Best Score</span>
                      <span className="font-mono tabular-nums font-bold text-emerald-600">
                        {displayBest.toLocaleString()}
                        {isNewBest ? ' · New Best' : ''}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-col gap-2.5">
                    <button
                      type="button"
                      onClick={startNewGame}
                      className="w-full py-3.5 px-6 rounded-2xl bg-gradient-to-b from-emerald-500 to-emerald-600 hover:from-emerald-400 hover:to-emerald-500 text-white font-bold text-base transition-all shadow-[0_4px_0_#047857] active:translate-y-[2px] active:shadow-[0_2px_0_#047857] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 whitespace-nowrap cursor-pointer"
                    >
                      Play Again
                    </button>
                    <button
                      type="button"
                      onClick={quitToMenu}
                      className="w-full py-3 px-5 rounded-2xl border border-slate-200 hover:bg-slate-100 text-slate-700 font-semibold text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 whitespace-nowrap cursor-pointer"
                    >
                      Quit
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Desktop Tactical Sidebar */}
        <aside className="hidden lg:flex flex-col justify-between w-80 bg-white/95 border-2 border-white rounded-3xl p-6 shadow-xl shadow-sky-900/10 shrink-0">
          <div className="space-y-6">
            <div className="space-y-1.5">
              <h2
                className="text-2xl font-extrabold tracking-tight text-slate-900"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Crowd Surge
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                Multiply your squad through tactical gates and hold the lower rail.
              </p>
            </div>

            <div className="border-t border-slate-200 pt-5 space-y-3">
              <div className="flex items-center justify-between text-sm">
                <span className="text-slate-500">Active Squad</span>
                <span className="font-mono tabular-nums font-bold text-blue-600">
                  {stats.activeSquad}
                </span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-slate-500">Enemies Defeated</span>
                <span className="font-mono tabular-nums font-bold text-slate-900">
                  {stats.defeated.toLocaleString()}
                </span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-slate-500">Gates Triggered</span>
                <span className="font-mono tabular-nums font-bold text-slate-900">
                  {stats.gatesHit.toLocaleString()}
                </span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-slate-500">Peak Squad</span>
                <span className="font-mono tabular-nums font-bold text-slate-900">
                  {stats.peakSquad}
                </span>
              </div>
            </div>

            <div className="border-t border-slate-200 pt-5 space-y-2.5">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>Game Pace</span>
                <span className="text-blue-700 font-semibold">{activeConfig.label}</span>
              </div>
              <div
                role="group"
                aria-label="Game pace selector"
                className="grid grid-cols-3 gap-1 p-1 bg-slate-100 border border-slate-200 rounded-xl"
              >
                {(Object.keys(DIFFICULTY_CONFIGS) as Difficulty[]).map((key) => {
                  const cfg = DIFFICULTY_CONFIGS[key];
                  const active = difficulty === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => handleSelectDifficulty(key)}
                      className={`py-1.5 px-2.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 cursor-pointer ${
                        active
                          ? 'bg-blue-600 text-white shadow-sm'
                          : 'text-slate-600 hover:text-slate-900 hover:bg-white/80'
                      }`}
                    >
                      {cfg.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="border-t border-slate-200 pt-5 space-y-2.5">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>Fire Speed</span>
                <span className="font-mono tabular-nums text-sky-700 font-semibold">
                  {activeFireOption.label} ({activeFireOption.rateLabel})
                </span>
              </div>
              <div
                role="group"
                aria-label="Fire speed selector"
                className="grid grid-cols-3 gap-1 p-1 bg-slate-100 border border-slate-200 rounded-xl"
              >
                {FIRE_SPEED_OPTIONS.map((opt) => {
                  const active = fireSpeed === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setFireSpeed(opt.value)}
                      className={`py-1.5 px-2.5 font-mono tabular-nums text-xs font-semibold rounded-lg transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 cursor-pointer ${
                        active
                          ? 'bg-sky-600 text-white shadow-sm'
                          : 'text-slate-600 hover:text-slate-900 hover:bg-white/80'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="border-t border-slate-200 pt-5 space-y-2">
              <h3 className="text-xs font-semibold text-slate-700">Controls</h3>
              <ul className="space-y-1.5 text-xs text-slate-600">
                <li className="flex items-center justify-between">
                  <span>Steer Launcher</span>
                  <span className="font-mono text-slate-800">Drag / A, D / Arrows</span>
                </li>
                <li className="flex items-center justify-between">
                  <span>Fire Speed</span>
                  <span className="font-mono text-slate-800">F</span>
                </li>
                <li className="flex items-center justify-between">
                  <span>Pause or Resume</span>
                  <span className="font-mono text-slate-800">P / Esc</span>
                </li>
                <li className="flex items-center justify-between">
                  <span>Toggle Audio</span>
                  <span className="font-mono text-slate-800">M</span>
                </li>
              </ul>
            </div>
          </div>

          <div className="border-t border-slate-200 pt-5 flex items-center gap-2">
            {gameState === 'PLAYING' || gameState === 'PAUSED' ? (
              <>
                <button
                  type="button"
                  onClick={togglePause}
                  className="flex-1 py-2.5 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-sm font-semibold transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 cursor-pointer"
                >
                  {gameState === 'PAUSED' ? (
                    <>
                      <Play className="w-4 h-4" />
                      <span>Resume</span>
                    </>
                  ) : (
                    <>
                      <Pause className="w-4 h-4" />
                      <span>Pause</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={startNewGame}
                  aria-label="Restart game"
                  title="Restart"
                  className="py-2.5 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-sm font-semibold transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Reset</span>
                </button>
                <button
                  type="button"
                  onClick={quitToMenu}
                  aria-label="Quit game"
                  title="Quit to Menu"
                  className="py-2.5 px-3 rounded-xl border border-slate-200 hover:bg-red-50 hover:border-red-200 text-slate-600 hover:text-red-700 text-sm font-semibold transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Quit</span>
                </button>
              </>
            ) : gameState === 'GAME_OVER' ? (
              <>
                <button
                  type="button"
                  onClick={startNewGame}
                  className="flex-1 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 cursor-pointer"
                >
                  Play Again
                </button>
                <button
                  type="button"
                  onClick={quitToMenu}
                  className="py-2.5 px-3.5 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-700 text-sm font-semibold transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 cursor-pointer"
                >
                  Quit
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={startNewGame}
                className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 cursor-pointer"
              >
                Start Game
              </button>
            )}
          </div>
        </aside>
      </main>
    </div>
  );
}
