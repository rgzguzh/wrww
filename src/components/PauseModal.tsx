import { Play, RotateCcw, Users } from 'lucide-react';

interface PauseModalProps {
  onResume: () => void;
  onRestart: () => void;
  onChangeTeams: () => void;
}

export function PauseModal({ onResume, onRestart, onChangeTeams }: PauseModalProps) {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-sm">
      <div className="w-full max-w-sm bg-[#0d1524] border border-white/14 rounded-2xl shadow-[0_24px_70px_rgba(0,0,0,0.7)] p-6 text-center">
        <h2 className="font-display text-4xl font-extrabold tracking-wide text-white">
          Match Paused
        </h2>
        <p className="mt-1 text-sm text-slate-400">
          Press Esc or P to jump back onto the pitch.
        </p>

        <div className="mt-6 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="w-full flex items-center justify-center gap-2 py-2.5 px-5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold transition-colors whitespace-nowrap"
          >
            <Play className="w-4 h-4 fill-current" />
            Resume Match
          </button>
          <button
            type="button"
            onClick={onRestart}
            className="w-full flex items-center justify-center gap-2 py-2.5 px-5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/10 text-white font-medium transition-colors whitespace-nowrap"
          >
            <RotateCcw className="w-4 h-4" />
            Restart Match
          </button>
          <button
            type="button"
            onClick={onChangeTeams}
            className="w-full flex items-center justify-center gap-2 py-2.5 px-5 rounded-xl bg-transparent hover:bg-white/5 border border-white/12 text-slate-300 hover:text-white font-medium transition-colors whitespace-nowrap"
          >
            <Users className="w-4 h-4" />
            Change Teams
          </button>
        </div>
      </div>
    </div>
  );
}
