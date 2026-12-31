import React, { useCallback, useEffect, useRef, useState } from 'react';
import { RaceEngine } from './game/RaceEngine';
import {
  CarId,
  ExternalInputState,
  GameMode,
  GameSettings,
  HudSnapshot,
  SpeedMode,
  TrackId,
} from './game/types';
import { TitleOverlay } from './components/TitleOverlay';
import { RaceHUD } from './components/RaceHUD';
import { VictoryOverlay } from './components/VictoryOverlay';
import { AlphabetHUD } from './components/AlphabetHUD';
import { AlphabetResultOverlay } from './components/AlphabetResultOverlay';
import { PrayerOverlay } from './components/PrayerOverlay';

function detectTouchDefault(): boolean {
  if (typeof window === 'undefined') return true;
  const hasTouch =
    'ontouchstart' in window ||
    (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0);
  const compact = window.innerWidth <= 1024;
  const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  return hasTouch || compact || coarse;
}

const INITIAL_HUD: HudSnapshot = {
  phase: 'title',
  countdownText: '',
  speedKmh: 0,
  lap: 1,
  totalLaps: 2,
  position: 1,
  totalCars: 4,
  stars: 0,
  turboCharge: 65,
  turboActive: false,
  elapsedSeconds: 0,
  bannerMessage: '',
  bannerKey: 0,
  miniMapPath: '',
  miniMapDots: [],
  curveHint: 'none',
  standings: [],
  gamepadConnected: false,
  mode: 'race',
  alphabet: null,
};

export function App() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<RaceEngine | null>(null);

  const [mode, setMode] = useState<GameMode>('race');
  const [selectedCar, setSelectedCar] = useState<CarId>('kilat');
  const [selectedTrack, setSelectedTrack] = useState<TrackId>('meadow');
  const [selectedLevel, setSelectedLevel] = useState(0);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [canFullscreen, setCanFullscreen] = useState(false);

  const [settings, setSettings] = useState<GameSettings>(() => {
    let savedSpeed: SpeedMode = 'santai';
    let savedCtrl: 'arrows' | 'wheel' = 'arrows';
    try {
      const sp = localStorage.getItem('balap_ceria_speed');
      if (sp === 'santai' || sp === 'seru') savedSpeed = sp;
      const ct = localStorage.getItem('balap_ceria_ctrl');
      if (ct === 'arrows' || ct === 'wheel') savedCtrl = ct;
    } catch { /* ignore */ }
    return {
      speedMode: savedSpeed,
      autoGas: true,
      soundEnabled: true,
      musicEnabled: true,
      controlStyle: savedCtrl,
      cameraMode: 'normal',
      showTouchControls: detectTouchDefault(),
    };
  });

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);

  useEffect(() => {
    setCanFullscreen(
      typeof document !== 'undefined' &&
        Boolean(document.fullscreenEnabled || (document as unknown as { webkitFullscreenEnabled?: boolean }).webkitFullscreenEnabled)
    );
    const onFsChange = () => {
      const fsEl =
        document.fullscreenElement ||
        (document as unknown as { webkitFullscreenElement?: Element }).webkitFullscreenElement;
      setIsFullscreen(Boolean(fsEl));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    document.addEventListener('webkitfullscreenchange', onFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      document.removeEventListener('webkitfullscreenchange', onFsChange);
    };
  }, []);

  // Reveal touch controls automatically on hybrid touch devices
  useEffect(() => {
    const onFirstTouch = () => {
      setSettings((prev) => (prev.showTouchControls ? prev : { ...prev, showTouchControls: true }));
    };
    window.addEventListener('touchstart', onFirstTouch, { passive: true, once: true });
    return () => window.removeEventListener('touchstart', onFirstTouch);
  }, []);

  // Mount Three.js RaceEngine once
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    try {
      const engine = new RaceEngine(el, settings, (snapshot) => {
        setHud(snapshot);
      });
      if (selectedTrack !== 'meadow' || selectedCar !== 'kilat') {
        engine.loadWorld(selectedTrack, selectedCar);
      }
      engineRef.current = engine;
    } catch (err) {
      console.error('WebGL init error:', err);
      setWebglError('Perangkat ini belum mendukung grafis 3D WebGL.');
    }

    return () => {
      engineRef.current?.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync settings to engine & persist key preferences
  useEffect(() => {
    engineRef.current?.updateSettings(settings);
    try {
      localStorage.setItem('balap_ceria_speed', settings.speedMode);
      localStorage.setItem('balap_ceria_ctrl', settings.controlStyle);
    } catch { /* ignore */ }
  }, [settings]);

  const handleUpdateSettings = useCallback((partial: Partial<GameSettings>) => {
    setSettings((prev) => ({ ...prev, ...partial }));
  }, []);

  const handleModeChange = useCallback((m: GameMode) => {
    setMode(m);
    engineRef.current?.setMode(m);
  }, []);

  const handleSelectCar = useCallback((id: CarId) => {
    setSelectedCar(id);
    try { localStorage.setItem('balap_ceria_car', id); } catch { /* ignore */ }
    engineRef.current?.selectCar(id);
  }, []);

  const handleSelectTrack = useCallback((id: TrackId) => {
    setSelectedTrack(id);
    try { localStorage.setItem('balap_ceria_track', id); } catch { /* ignore */ }
    engineRef.current?.selectTrack(id);
  }, []);

  const handleSelectLevel = useCallback((index: number) => {
    setSelectedLevel(index);
    engineRef.current?.sound.playClick();
  }, []);

  const handleChangeSpeedMode = useCallback((speedMode: SpeedMode) => {
    engineRef.current?.sound.playClick();
    setSettings((prev) => ({ ...prev, speedMode }));
  }, []);

  const handleStartRace = useCallback(() => {
    engineRef.current?.startRace();
  }, []);

  const handleConfirmPrayer = useCallback(() => {
    engineRef.current?.confirmPrayerAndStart();
  }, []);

  const handleStartAlphabet = useCallback(() => {
    engineRef.current?.startAlphabetLevel(selectedLevel);
  }, [selectedLevel]);

  const handleGoHome = useCallback(() => {
    engineRef.current?.returnToTitle();
  }, []);

  const handleAlphabetHome = useCallback(() => {
    engineRef.current?.exitAlphabetToTitle();
  }, []);

  const handleTogglePause = useCallback(() => {
    engineRef.current?.togglePause();
  }, []);

  const handleCycleCamera = useCallback(() => {
    const next = engineRef.current?.cycleCamera();
    if (next) {
      setSettings((prev) => ({ ...prev, cameraMode: next }));
    }
  }, []);

  const handleInputChange = useCallback((partial: Partial<ExternalInputState>) => {
    engineRef.current?.setExternalInput(partial);
  }, []);

  const handleStepLane = useCallback((dir: -1 | 1) => {
    engineRef.current?.stepAlphabetLane(dir);
  }, []);

  const handleReplayPrompt = useCallback(() => {
    engineRef.current?.replayAlphabetPrompt();
  }, []);

  const handleWheelInput = useCallback((value: number | null) => {
    engineRef.current?.setExternalInput({ wheelSteer: value });
  }, []);

  const handleTriggerTurbo = useCallback(() => {
    engineRef.current?.triggerTurbo();
  }, []);

  const handleTriggerHorn = useCallback(() => {
    engineRef.current?.triggerHornHop();
  }, []);

  const handleNextLevel = useCallback(() => {
    const next = Math.min(4, selectedLevel + 1);
    setSelectedLevel(next);
    engineRef.current?.startAlphabetLevel(next);
  }, [selectedLevel]);

  const handleReplayLevel = useCallback(() => {
    engineRef.current?.replayAlphabetLevel();
  }, []);

  const handlePlayAllAgain = useCallback(() => {
    setSelectedLevel(0);
    engineRef.current?.startAlphabetLevel(0);
  }, []);

  const handleToggleFullscreen = useCallback(async () => {
    try {
      const doc = document as unknown as {
        fullscreenElement?: Element;
        webkitFullscreenElement?: Element;
        exitFullscreen?: () => Promise<void>;
        webkitExitFullscreen?: () => Promise<void>;
      };
      const root = document.documentElement as unknown as {
        requestFullscreen?: () => Promise<void>;
        webkitRequestFullscreen?: () => Promise<void>;
      };
      if (doc.fullscreenElement || doc.webkitFullscreenElement) {
        if (doc.exitFullscreen) await doc.exitFullscreen();
        else if (doc.webkitExitFullscreen) await doc.webkitExitFullscreen();
      } else {
        if (root.requestFullscreen) await root.requestFullscreen();
        else if (root.webkitRequestFullscreen) await root.webkitRequestFullscreen();
      }
    } catch {
      // Ignore fullscreen denial on iOS Safari etc.
    }
  }, []);

  const handleCanvasTap = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (hud.phase === 'title' && e.target === containerRef.current?.querySelector('canvas')) {
        engineRef.current?.triggerHornHop();
      }
    },
    [hud.phase]
  );

  const levelStars = hud.alphabet?.levelStars ?? [0, 0, 0, 0, 0];
  const isAlphabet = mode === 'alphabet';
  const showRaceHUD =
    !isAlphabet &&
    (hud.phase === 'countdown' || hud.phase === 'racing' || hud.phase === 'paused');
  const showAlphabetHUD =
    isAlphabet && (hud.phase === 'alphabet' || hud.phase === 'paused');
  const showAlphabetResult =
    isAlphabet && (hud.phase === 'levelComplete' || hud.phase === 'allComplete');

  return (
    <div className="relative h-full w-full overflow-hidden bg-gradient-to-b from-sky-400 via-sky-200 to-emerald-200">
      {/* Live 3D WebGL Full-Viewport Canvas */}
      <div
        ref={containerRef}
        onClick={handleCanvasTap}
        className="fixed inset-0 h-full w-full cursor-pointer"
      />

      {webglError && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-sky-500">
          <div className="toy-panel max-w-sm rounded-3xl p-6 text-center">
            <div className="text-5xl mb-2">🚗</div>
            <h2 className="text-2xl font-black text-sky-900">Ups!</h2>
            <p className="mt-2 text-sm font-bold text-slate-600">{webglError}</p>
          </div>
        </div>
      )}

      {/* Title Screen */}
      {!webglError && hud.phase === 'title' && (
        <TitleOverlay
          mode={mode}
          selectedCar={selectedCar}
          selectedTrack={selectedTrack}
          selectedLevel={selectedLevel}
          levelStars={levelStars}
          settings={settings}
          isFullscreen={isFullscreen}
          canFullscreen={canFullscreen}
          gamepadConnected={hud.gamepadConnected}
          onModeChange={handleModeChange}
          onSelectCar={handleSelectCar}
          onSelectTrack={handleSelectTrack}
          onSelectLevel={handleSelectLevel}
          onChangeSpeedMode={handleChangeSpeedMode}
          onToggleSound={() => handleUpdateSettings({ soundEnabled: !settings.soundEnabled })}
          onToggleMusic={() => handleUpdateSettings({ musicEnabled: !settings.musicEnabled })}
          onToggleFullscreen={handleToggleFullscreen}
          onHonkPreview={handleTriggerHorn}
          onStartRace={handleStartRace}
          onStartAlphabet={handleStartAlphabet}
        />
      )}

      {/* Doa naik kendaraan darat — muncul sebelum balapan */}
      {!webglError && !isAlphabet && hud.phase === 'prayer' && (
        <PrayerOverlay onStart={handleConfirmPrayer} onBack={handleGoHome} />
      )}

      {/* Race HUD */}
      {!webglError && showRaceHUD && (
        <RaceHUD
          hud={hud}
          settings={settings}
          isFullscreen={isFullscreen}
          canFullscreen={canFullscreen}
          onInputChange={handleInputChange}
          onTriggerTurbo={handleTriggerTurbo}
          onTriggerHorn={handleTriggerHorn}
          onCycleCamera={handleCycleCamera}
          onTogglePause={handleTogglePause}
          onRestart={handleStartRace}
          onGoHome={handleGoHome}
          onUpdateSettings={handleUpdateSettings}
          onToggleFullscreen={handleToggleFullscreen}
        />
      )}

      {/* Alphabet HUD */}
      {!webglError && showAlphabetHUD && (
        <AlphabetHUD
          hud={hud}
          settings={settings}
          isFullscreen={isFullscreen}
          canFullscreen={canFullscreen}
          onStepLane={handleStepLane}
          onReplayPrompt={handleReplayPrompt}
          onTriggerHorn={handleTriggerHorn}
          onTogglePause={handleTogglePause}
          onRestartLevel={handleReplayLevel}
          onGoHome={handleAlphabetHome}
          onUpdateSettings={handleUpdateSettings}
          onToggleFullscreen={handleToggleFullscreen}
          onWheelInput={handleWheelInput}
        />
      )}

      {/* Alphabet result overlay */}
      {!webglError && showAlphabetResult && (
        <AlphabetResultOverlay
          hud={hud}
          onNextLevel={handleNextLevel}
          onReplayLevel={handleReplayLevel}
          onPlayAllAgain={handlePlayAllAgain}
          onGoHome={handleAlphabetHome}
        />
      )}

      {/* Race victory overlay */}
      {!webglError && !isAlphabet && hud.phase === 'victory' && (
        <VictoryOverlay
          hud={hud}
          onPlayAgain={handleStartRace}
          onChooseCar={handleGoHome}
        />
      )}
    </div>
  );
}

export default App;
