import { HudSnapshot } from '../game/types';
import { CLUBS_BY_ID } from '../game/teams';
import { ClubCrest } from './KitPreview';
import { Pause, Play } from 'lucide-react';

interface HudProps {
  hud: HudSnapshot;
  onTogglePause: () => void;
  onToggleSlowMo: () => void;
}

function formatClock(sec: number): string {
  const clamped = Math.max(0, Math.ceil(sec));
  const m = Math.floor(clamped / 60);
  const s = clamped % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function Hud({ hud, onTogglePause, onToggleSlowMo }: HudProps) {
  const homeClub = CLUBS_BY_ID[hud.config.homeClubId];
  const awayClub = CLUBS_BY_ID[hud.config.awayClubId];

  return (
    <>
      {/* Subtle cool cyan Slow-Motion vignette overlay (pointer-events-none) */}
      {hud.slowMoActive && (
        <div
          aria-hidden="true"
          className="fixed inset-0 pointer-events-none z-10 slowmo-vignette transition-opacity duration-200"
        />
      )}

      {/* Top-center broadcast scoreboard */}
      <div className="fixed top-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 pointer-events-auto">
        <div className="flex items-center bg-[#0c1422]/92 border border-white/14 rounded-xl shadow-[0_10px_28px_rgba(0,0,0,0.5)] overflow-hidden">
          {/* Home Team Block */}
          <div className="flex items-center gap-2 pl-3 pr-2.5 py-1.5 min-w-[116px] justify-end">
            <span className="font-display text-lg font-bold tracking-wide text-white whitespace-nowrap">
              {homeClub.shortName}
            </span>
            <ClubCrest clubId={hud.config.homeClubId} size={22} />
            <span
              className="w-1 h-5 rounded-full shrink-0"
              style={{ backgroundColor: homeClub.scoreAccent }}
              aria-hidden="true"
            />
          </div>

          {/* Score */}
          <div className="flex items-center gap-2 px-3 py-1 bg-slate-950/85 border-x border-white/10 font-mono-tabular text-2xl font-bold text-white leading-none">
            <span>{hud.homeScore}</span>
            <span className="text-slate-500 text-lg">–</span>
            <span>{hud.awayScore}</span>
          </div>

          {/* Away Team Block */}
          <div className="flex items-center gap-2 pl-2.5 pr-3 py-1.5 min-w-[116px]">
            <span
              className="w-1 h-5 rounded-full shrink-0"
              style={{
                backgroundColor: hud.awayUsesAwayKit
                  ? '#94A3B8'
                  : awayClub.scoreAccent,
              }}
              aria-hidden="true"
            />
            <ClubCrest
              clubId={hud.config.awayClubId}
              useAwayKit={hud.awayUsesAwayKit}
              size={22}
            />
            <span className="font-display text-lg font-bold tracking-wide text-white whitespace-nowrap">
              {awayClub.shortName}
            </span>
          </div>

          {/* Clock */}
          <div className="px-3 py-1.5 bg-slate-900/90 border-l border-white/10 font-mono-tabular text-sm font-semibold text-slate-100 whitespace-nowrap">
            {formatClock(hud.timeRemaining)}
          </div>
        </div>

        {/* Clickable Slow-Mo HUD indicator / toggle */}
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleSlowMo();
          }}
          className={`px-3 py-2 rounded-xl border font-mono-tabular text-xs font-semibold transition-all duration-150 whitespace-nowrap shrink-0 ${
            hud.slowMoActive
              ? 'bg-cyan-500/22 border-cyan-300 text-cyan-100 shadow-[0_0_20px_rgba(34,211,238,0.28)]'
              : 'bg-[#0c1422]/88 border-white/14 text-slate-300 hover:text-white hover:border-white/30'
          }`}
        >
          {hud.slowMoActive ? '[E] SLOW-MO: ACTIVE' : '[E] Slow-Mo: Off'}
        </button>

        {/* Pause Button */}
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={(e) => {
            e.currentTarget.blur();
            onTogglePause();
          }}
          aria-label={hud.phase === 'PAUSED' ? 'Resume match' : 'Pause match'}
          className="p-2 rounded-xl bg-[#0c1422]/88 border border-white/14 text-slate-200 hover:text-white hover:border-white/30 transition-colors shrink-0"
        >
          {hud.phase === 'PAUSED' ? (
            <Play className="w-4 h-4" />
          ) : (
            <Pause className="w-4 h-4" />
          )}
        </button>
      </div>

      {/* Kickoff micro-banner */}
      {hud.kickoffLabel && !hud.goalBanner && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-15 pointer-events-none">
          <div className="px-4 py-1 rounded-lg bg-slate-950/75 border border-white/15 font-display text-lg font-bold tracking-widest text-white">
            {hud.kickoffLabel}
          </div>
        </div>
      )}

      {/* Strictly Silent GOAL! Celebration Banner */}
      {hud.goalBanner && hud.goalBanner.active && (
        <div
          key={hud.goalBanner.scoreText}
          className="fixed top-1/2 left-1/2 z-30 pointer-events-none animate-goal-banner"
        >
          <div
            className="px-10 py-5 rounded-2xl border border-white/25 shadow-[0_24px_70px_rgba(0,0,0,0.7)] text-center min-w-[310px]"
            style={{
              background: `linear-gradient(135deg, ${hud.goalBanner.clubColor}ee 0%, #090f1d 100%)`,
            }}
          >
            <div
              className="font-display text-6xl font-extrabold tracking-wider leading-none"
              style={{ color: hud.goalBanner.clubAccent }}
            >
              GOAL!
            </div>
            <div className="mt-2 font-display text-2xl font-bold text-white tracking-wide">
              {hud.goalBanner.clubName} · #{hud.goalBanner.scorerNumber}
            </div>
            <div className="mt-1 font-mono-tabular text-sm font-semibold text-slate-200">
              {hud.goalBanner.scoreText}
            </div>
          </div>
        </div>
      )}

      {/* Minimal Bottom Controls Strip */}
      <div className="fixed bottom-2.5 left-1/2 -translate-x-1/2 z-15 pointer-events-none max-w-[96vw]">
        <div className="px-4 py-1.5 rounded-lg bg-[#0a111f]/82 border border-white/10 text-[11px] sm:text-xs text-slate-300 font-medium whitespace-nowrap overflow-hidden text-ellipsis">
          <span>WASD: Move</span>
          <span className="mx-2 text-slate-500">·</span>
          <span>Shift: Sprint</span>
          <span className="mx-2 text-slate-500">·</span>
          <span>Space: Pass/Switch</span>
          <span className="mx-2 text-slate-500">·</span>
          <span>F: Shoot</span>
          <span className="mx-2 text-slate-500">·</span>
          <span>Q: Tackle</span>
          <span className="mx-2 text-slate-500">·</span>
          <span className={hud.slowMoActive ? 'text-cyan-300 font-semibold' : 'text-slate-200'}>
            E: Slow-Mo
          </span>
        </div>
      </div>
    </>
  );
}
