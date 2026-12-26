import { HudSnapshot } from '../game/types';
import { CLUBS_BY_ID } from '../game/teams';
import { ClubCrest } from './KitPreview';
import { RotateCcw, Users } from 'lucide-react';

interface PostMatchModalProps {
  hud: HudSnapshot;
  onRematch: () => void;
  onChangeTeams: () => void;
}

export function PostMatchModal({ hud, onRematch, onChangeTeams }: PostMatchModalProps) {
  const homeClub = CLUBS_BY_ID[hud.config.homeClubId];
  const awayClub = CLUBS_BY_ID[hud.config.awayClubId];

  const totalPoss = hud.stats.homePossessionTime + hud.stats.awayPossessionTime;
  const homePossPct =
    totalPoss > 0 ? Math.round((hud.stats.homePossessionTime / totalPoss) * 100) : 50;
  const awayPossPct = 100 - homePossPct;

  let winnerLine = 'Full-Time Draw';
  if (hud.homeScore > hud.awayScore) winnerLine = `${homeClub.name} Wins`;
  else if (hud.awayScore > hud.homeScore) winnerLine = `${awayClub.name} Wins`;

  const statRows = [
    { label: 'Goals', home: hud.stats.homeGoals, away: hud.stats.awayGoals },
    { label: 'Shots', home: hud.stats.homeShots, away: hud.stats.awayShots },
    {
      label: 'Shots on Target',
      home: hud.stats.homeShotsOnTarget,
      away: hud.stats.awayShotsOnTarget,
    },
    {
      label: 'Possession',
      home: `${homePossPct}%`,
      away: `${awayPossPct}%`,
      barHome: homePossPct,
    },
  ];

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-slate-950/72 backdrop-blur-sm">
      <div className="w-full max-w-lg bg-[#0d1524] border border-white/15 rounded-2xl shadow-[0_28px_80px_rgba(0,0,0,0.75)] p-6 sm:p-7 text-slate-100">
        <div className="text-center">
          <div className="text-xs font-medium text-slate-400">
            Full Time · {hud.config.duration / 60}:00 · {hud.config.difficulty.toUpperCase()}
          </div>
          <h2 className="mt-1 font-display text-4xl sm:text-5xl font-extrabold tracking-wide text-white leading-none">
            {winnerLine}
          </h2>
        </div>

        {/* Final Scoreboard */}
        <div className="mt-5 flex items-center justify-between gap-4 py-4 px-5 rounded-xl bg-slate-950/75 border border-white/10">
          <div className="flex flex-col items-center gap-1.5 flex-1 min-w-0">
            <ClubCrest clubId={hud.config.homeClubId} size={38} />
            <span className="font-display text-xl font-bold text-white truncate max-w-full">
              {homeClub.name}
            </span>
          </div>

          <div className="flex items-center gap-3 font-mono-tabular text-5xl font-bold text-white shrink-0">
            <span>{hud.homeScore}</span>
            <span className="text-slate-500 text-3xl">–</span>
            <span>{hud.awayScore}</span>
          </div>

          <div className="flex flex-col items-center gap-1.5 flex-1 min-w-0">
            <ClubCrest
              clubId={hud.config.awayClubId}
              useAwayKit={hud.awayUsesAwayKit}
              size={38}
            />
            <span className="font-display text-xl font-bold text-white truncate max-w-full">
              {awayClub.name}
            </span>
          </div>
        </div>

        {/* Match Stats */}
        <div className="mt-5 space-y-3">
          {statRows.map((row) => (
            <div key={row.label} className="space-y-1">
              <div className="grid grid-cols-3 items-center text-sm">
                <span className="font-mono-tabular font-semibold text-white text-left">
                  {row.home}
                </span>
                <span className="text-xs text-slate-400 text-center">{row.label}</span>
                <span className="font-mono-tabular font-semibold text-white text-right">
                  {row.away}
                </span>
              </div>
              {row.barHome !== undefined && (
                <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden flex">
                  <div
                    className="h-full transition-all duration-300"
                    style={{
                      width: `${row.barHome}%`,
                      backgroundColor: homeClub.scoreAccent,
                    }}
                  />
                  <div
                    className="h-full transition-all duration-300"
                    style={{
                      width: `${100 - row.barHome}%`,
                      backgroundColor: hud.awayUsesAwayKit
                        ? '#64748B'
                        : awayClub.scoreBg === '#1E293B'
                        ? '#94A3B8'
                        : awayClub.scoreBg,
                    }}
                  />
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Actions */}
        <div className="mt-6 grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={onRematch}
            className="flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold transition-colors whitespace-nowrap"
          >
            <RotateCcw className="w-4 h-4" />
            Rematch
          </button>
          <button
            type="button"
            onClick={onChangeTeams}
            className="flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/12 text-white font-medium transition-colors whitespace-nowrap"
          >
            <Users className="w-4 h-4" />
            Change Teams
          </button>
        </div>
      </div>
    </div>
  );
}
