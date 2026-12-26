import { ClubId, Difficulty, MatchConfig, MatchDuration } from '../game/types';
import { CLUB_LIST, CLUBS_BY_ID, resolveKitForSide } from '../game/teams';
import { JerseySwatch } from './KitPreview';
import { Play } from 'lucide-react';

interface TitleMenuProps {
  config: MatchConfig;
  onChangeConfig: (next: MatchConfig) => void;
  onStartMatch: () => void;
}

const DIFFICULTIES: { id: Difficulty; label: string }[] = [
  { id: 'easy', label: 'Easy' },
  { id: 'normal', label: 'Normal' },
  { id: 'hard', label: 'Hard' },
];

const DURATIONS: { value: MatchDuration; label: string }[] = [
  { value: 120, label: '2:00' },
  { value: 180, label: '3:00' },
  { value: 300, label: '5:00' },
];

export function TitleMenu({ config, onChangeConfig, onStartMatch }: TitleMenuProps) {
  const mirrorMatch = config.homeClubId === config.awayClubId;
  const homeClub = CLUBS_BY_ID[config.homeClubId];
  const awayClub = CLUBS_BY_ID[config.awayClubId];

  const selectHome = (id: ClubId) => onChangeConfig({ ...config, homeClubId: id });
  const selectAway = (id: ClubId) => onChangeConfig({ ...config, awayClubId: id });

  return (
    <div className="fixed inset-0 z-20 flex items-center justify-center p-4 sm:p-6 bg-slate-950/62 backdrop-blur-[3px] overflow-y-auto">
      <div className="w-full max-w-5xl bg-[#0d1524]/92 border border-white/12 rounded-2xl shadow-[0_28px_80px_rgba(0,0,0,0.65)] p-5 sm:p-7 text-slate-100">
        {/* Title Row */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 pb-5 border-b border-white/10">
          <div>
            <h1 className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight text-white leading-none text-balance">
              Night Derby 4v4
            </h1>
            <p className="mt-1.5 text-sm text-slate-300">
              Top-down arcade football · 3 outfield + 1 goalkeeper per side · Silent edition
            </p>
          </div>
          <div className="text-xs text-slate-400 font-mono-tabular whitespace-nowrap shrink-0">
            {homeClub.shortName} vs {awayClub.shortName} · {config.duration / 60}:00 · {config.difficulty.toUpperCase()}
          </div>
        </div>

        {/* Team Selection Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 py-5 border-b border-white/10">
          {/* Your Team */}
          <div>
            <div className="flex items-baseline justify-between mb-3">
              <h2 className="font-display text-xl font-bold tracking-wide text-white">
                Your Team
              </h2>
              <span className="text-xs text-slate-400">Home · Attacks right</span>
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              {CLUB_LIST.map((club) => {
                const selected = config.homeClubId === club.id;
                const kit = resolveKitForSide(club.id, false, false);
                const gkKit = resolveKitForSide(club.id, false, true);
                return (
                  <button
                    key={club.id}
                    type="button"
                    onClick={() => selectHome(club.id)}
                    className={`flex flex-col items-center gap-2 p-3 rounded-xl border transition-all duration-150 ${
                      selected
                        ? 'bg-slate-800/95 border-white/75 shadow-[0_6px_20px_rgba(0,0,0,0.4)] -translate-y-0.5'
                        : 'bg-slate-900/55 border-white/10 hover:bg-slate-800/60 hover:border-white/25'
                    }`}
                  >
                    <div className="flex items-end -space-x-2">
                      <JerseySwatch kit={kit} size={44} number={club.outfieldNumbers[3]} />
                      <JerseySwatch kit={gkKit} size={28} number={1} title="Goalkeeper kit" />
                    </div>
                    <div className="text-center">
                      <div className="font-display text-lg font-bold leading-tight text-white whitespace-nowrap">
                        {club.name}
                      </div>
                      <div className="text-[11px] text-slate-400 leading-tight mt-0.5">
                        {club.city}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Bot Team */}
          <div>
            <div className="flex items-baseline justify-between mb-3">
              <h2 className="font-display text-xl font-bold tracking-wide text-white">
                Bot Team
              </h2>
              <span className="text-xs text-slate-400">
                {mirrorMatch ? 'Away kit auto-applied' : 'Opponent · Attacks left'}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              {CLUB_LIST.map((club) => {
                const selected = config.awayClubId === club.id;
                const useAway = selected && mirrorMatch;
                const kit = resolveKitForSide(club.id, useAway, false);
                const gkKit = resolveKitForSide(club.id, useAway, true);
                return (
                  <button
                    key={club.id}
                    type="button"
                    onClick={() => selectAway(club.id)}
                    className={`flex flex-col items-center gap-2 p-3 rounded-xl border transition-all duration-150 ${
                      selected
                        ? 'bg-slate-800/95 border-white/75 shadow-[0_6px_20px_rgba(0,0,0,0.4)] -translate-y-0.5'
                        : 'bg-slate-900/55 border-white/10 hover:bg-slate-800/60 hover:border-white/25'
                    }`}
                  >
                    <div className="flex items-end -space-x-2">
                      <JerseySwatch kit={kit} size={44} number={club.outfieldNumbers[3]} />
                      <JerseySwatch kit={gkKit} size={28} number={1} title="Goalkeeper kit" />
                    </div>
                    <div className="text-center">
                      <div className="font-display text-lg font-bold leading-tight text-white whitespace-nowrap">
                        {club.name}
                      </div>
                      <div className="text-[11px] text-slate-400 leading-tight mt-0.5">
                        {useAway ? 'Away Kit' : club.city}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Settings + Controls Row */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 pt-5 items-stretch">
          {/* Difficulty & Duration */}
          <div className="lg:col-span-5 flex flex-col justify-between gap-4">
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm font-medium text-slate-300 whitespace-nowrap">
                Bot Difficulty
              </span>
              <div className="flex items-center gap-1 p-1 bg-slate-900/80 border border-white/10 rounded-lg">
                {DIFFICULTIES.map((d) => {
                  const active = config.difficulty === d.id;
                  return (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => onChangeConfig({ ...config, difficulty: d.id })}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-slate-100 text-slate-950'
                          : 'text-slate-300 hover:text-white hover:bg-white/5'
                      }`}
                    >
                      {d.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-between gap-3">
              <span className="text-sm font-medium text-slate-300 whitespace-nowrap">
                Match Duration
              </span>
              <div className="flex items-center gap-1 p-1 bg-slate-900/80 border border-white/10 rounded-lg">
                {DURATIONS.map((d) => {
                  const active = config.duration === d.value;
                  return (
                    <button
                      key={d.value}
                      type="button"
                      onClick={() => onChangeConfig({ ...config, duration: d.value })}
                      className={`px-3 py-1.5 text-xs font-semibold font-mono-tabular rounded-md transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-slate-100 text-slate-950'
                          : 'text-slate-300 hover:text-white hover:bg-white/5'
                      }`}
                    >
                      {d.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              onClick={onStartMatch}
              className="mt-1 w-full flex items-center justify-center gap-2.5 py-3 px-6 rounded-xl bg-emerald-500 hover:bg-emerald-400 active:scale-[0.99] text-slate-950 font-display text-2xl font-extrabold tracking-wide transition-all duration-150 shadow-[0_10px_28px_rgba(16,185,129,0.3)] whitespace-nowrap"
            >
              <Play className="w-5 h-5 fill-current" />
              Kick Off
            </button>
          </div>

          {/* Controls Cheat-Sheet */}
          <div className="lg:col-span-7 bg-slate-900/65 border border-white/10 rounded-xl p-4 flex flex-col justify-between">
            <div className="flex items-baseline justify-between mb-3">
              <h3 className="font-display text-lg font-bold tracking-wide text-white">
                Controls
              </h3>
              <span className="text-xs text-cyan-300">
                Tip: Press E anytime for tactical slow-motion
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-2.5 text-xs">
              <ControlRow keys="WASD / Arrows" label="Move & aim" />
              <ControlRow keys="Shift" label="Sprint turbo" />
              <ControlRow keys="Space" label="Pass / Switch" />
              <ControlRow keys="F or J" label="Hold to shoot" />
              <ControlRow keys="Q or K" label="Slide tackle" />
              <ControlRow keys="E" label="Slow-Mo (0.35x)" highlight />
            </div>

            <div className="mt-3 pt-2.5 border-t border-white/10 text-[11px] text-slate-400 flex flex-wrap items-center justify-between gap-2">
              <span>Cushioned sidelines keep play nonstop · Goalkeeper distributes on saves</span>
              <span className="font-mono-tabular">Esc / P: Pause</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function ControlRow({
  keys,
  label,
  highlight = false,
}: {
  keys: string;
  label: string;
  highlight?: boolean;
}) {
  return (
    <div className="flex items-center gap-2 min-w-0">
      <kbd
        className={`font-mono-tabular text-[11px] font-semibold px-1.5 py-0.5 rounded border whitespace-nowrap shrink-0 ${
          highlight
            ? 'bg-cyan-500/20 border-cyan-400/60 text-cyan-200'
            : 'bg-slate-800 border-white/15 text-slate-100'
        }`}
      >
        {keys}
      </kbd>
      <span className={`truncate ${highlight ? 'text-cyan-200 font-medium' : 'text-slate-300'}`}>
        {label}
      </span>
    </div>
  );
}
