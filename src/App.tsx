import { useCallback, useEffect, useRef, useState } from 'react';
import { GameEngine } from './game/gameLoop';
import { HudSnapshot, MatchConfig } from './game/types';
import { TitleMenu } from './components/TitleMenu';
import { Hud } from './components/Hud';
import { PauseModal } from './components/PauseModal';
import { PostMatchModal } from './components/PostMatchModal';

const INITIAL_CONFIG: MatchConfig = {
  homeClubId: 'fenerbahce',
  awayClubId: 'galatasaray',
  difficulty: 'normal',
  duration: 180,
};

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const [config, setConfig] = useState<MatchConfig>(INITIAL_CONFIG);
  const [hud, setHud] = useState<HudSnapshot>({
    phase: 'TITLE_MENU',
    subPhase: 'OPEN_PLAY',
    config: INITIAL_CONFIG,
    homeUsesAwayKit: false,
    awayUsesAwayKit: false,
    homeScore: 0,
    awayScore: 0,
    timeRemaining: INITIAL_CONFIG.duration,
    slowMoActive: false,
    stats: {
      homeGoals: 0,
      awayGoals: 0,
      homeShots: 0,
      awayShots: 0,
      homeShotsOnTarget: 0,
      awayShotsOnTarget: 0,
      homePossessionTime: 0,
      awayPossessionTime: 0,
    },
    goalBanner: null,
    kickoffLabel: null,
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const engine = new GameEngine(canvas, (snapshot) => {
      setHud(snapshot);
    });
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleChangeConfig = useCallback((next: MatchConfig) => {
    setConfig(next);
    engineRef.current?.previewConfig(next);
  }, []);

  const handleStartMatch = useCallback(() => {
    engineRef.current?.startMatch(config);
  }, [config]);

  const handleTogglePause = useCallback(() => {
    engineRef.current?.togglePause();
  }, []);

  const handleToggleSlowMo = useCallback(() => {
    engineRef.current?.toggleSlowMo();
  }, []);

  const handleRestart = useCallback(() => {
    engineRef.current?.restartMatch();
  }, []);

  const handleChangeTeams = useCallback(() => {
    engineRef.current?.returnToMenu();
  }, []);

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#050911]">
      <canvas
        ref={canvasRef}
        className="block w-full h-full"
        aria-label="Night Derby 4v4 football pitch"
      />

      {hud.phase === 'TITLE_MENU' && (
        <TitleMenu
          config={config}
          onChangeConfig={handleChangeConfig}
          onStartMatch={handleStartMatch}
        />
      )}

      {(hud.phase === 'PLAYING' || hud.phase === 'PAUSED') && (
        <Hud
          hud={hud}
          onTogglePause={handleTogglePause}
          onToggleSlowMo={handleToggleSlowMo}
        />
      )}

      {hud.phase === 'PAUSED' && (
        <PauseModal
          onResume={handleTogglePause}
          onRestart={handleRestart}
          onChangeTeams={handleChangeTeams}
        />
      )}

      {hud.phase === 'GAME_OVER' && (
        <PostMatchModal
          hud={hud}
          onRematch={handleRestart}
          onChangeTeams={handleChangeTeams}
        />
      )}
    </main>
  );
}
