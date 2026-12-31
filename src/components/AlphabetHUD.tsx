import React, { useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Gamepad2,
  Home,
  Maximize2,
  Minimize2,
  Music,
  Pause,
  Play,
  RotateCcw,
  Star,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { GameSettings, HudSnapshot } from '../game/types';

interface AlphabetHUDProps {
  hud: HudSnapshot;
  settings: GameSettings;
  isFullscreen: boolean;
  canFullscreen: boolean;
  onStepLane: (dir: -1 | 1) => void;
  onReplayPrompt: () => void;
  onTriggerHorn: () => void;
  onTogglePause: () => void;
  onRestartLevel: () => void;
  onGoHome: () => void;
  onUpdateSettings: (partial: Partial<GameSettings>) => void;
  onToggleFullscreen: () => void;
  onWheelInput: (value: number | null) => void;
}

export const AlphabetHUD: React.FC<AlphabetHUDProps> = ({
  hud,
  settings,
  isFullscreen,
  canFullscreen,
  onStepLane,
  onReplayPrompt,
  onTriggerHorn,
  onTogglePause,
  onRestartLevel,
  onGoHome,
  onUpdateSettings,
  onToggleFullscreen,
  onWheelInput,
}) => {
  const alpha = hud.alphabet;
  const [leftPressed, setLeftPressed] = useState(false);
  const [rightPressed, setRightPressed] = useState(false);
  const [wheelAngle, setWheelAngle] = useState(0);
  const wheelStartXRef = useRef<number | null>(null);
  const wheelPointerIdRef = useRef<number | null>(null);

  if (!alpha) return null;
  const inPlay = hud.phase === 'alphabet';

  const handleLeftDown = (e: React.PointerEvent) => {
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setLeftPressed(true);
    onStepLane(-1);
  };
  const handleLeftUp = (e: React.PointerEvent) => {
    e.preventDefault();
    setLeftPressed(false);
  };
  const handleRightDown = (e: React.PointerEvent) => {
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setRightPressed(true);
    onStepLane(1);
  };
  const handleRightUp = (e: React.PointerEvent) => {
    e.preventDefault();
    setRightPressed(false);
  };

  const handleWheelDown = (e: React.PointerEvent) => {
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    wheelPointerIdRef.current = e.pointerId;
    wheelStartXRef.current = e.clientX;
    setWheelAngle(0);
    onWheelInput(0);
  };
  const handleWheelMove = (e: React.PointerEvent) => {
    if (wheelPointerIdRef.current !== e.pointerId || wheelStartXRef.current === null) return;
    e.preventDefault();
    const dx = e.clientX - wheelStartXRef.current;
    const norm = Math.max(-1, Math.min(1, dx / 54));
    setWheelAngle(norm);
    onWheelInput(norm);
  };
  const handleWheelUp = (e: React.PointerEvent) => {
    if (wheelPointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    wheelPointerIdRef.current = null;
    wheelStartXRef.current = null;
    setWheelAngle(0);
    onWheelInput(null);
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between safe-top safe-bottom safe-x">
      {/* === TOP BAR === */}
      <div className="flex items-start justify-between gap-2 pt-1">
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <div className="flex items-center gap-1.5 rounded-2xl bg-gradient-to-b from-violet-400 to-purple-600 px-2.5 sm:px-3.5 py-1.5 border-[3px] border-white shadow-lg text-white">
            <span className="text-base sm:text-xl leading-none">🔤</span>
            <div className="leading-none">
              <div className="text-[9px] sm:text-[10px] font-extrabold uppercase opacity-85">
                {alpha.levelName}
              </div>
              <div className="text-sm sm:text-lg font-black">{alpha.rangeLabel}</div>
            </div>
          </div>

          <div className="toy-pill flex items-center gap-1.5 rounded-2xl px-2.5 sm:px-3.5 py-1.5 text-sky-900">
            <span className="text-[10px] sm:text-xs font-extrabold uppercase text-sky-700/75">
              Soal
            </span>
            <span className="text-base sm:text-xl font-black leading-none">
              {alpha.questionIndex}/{alpha.questionCount}
            </span>
          </div>

          <div className="toy-pill flex items-center gap-1 rounded-2xl px-2.5 sm:px-3 py-1.5 text-amber-700">
            <Star className="w-4 h-4 sm:w-5 sm:h-5 fill-amber-400 text-amber-500" />
            <span className="text-base sm:text-xl font-black leading-none">{alpha.score}</span>
          </div>
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onUpdateSettings({ soundEnabled: !settings.soundEnabled })}
            aria-label="Suara"
            className="toy-btn toy-pill flex h-10 w-10 sm:h-11 sm:w-11 items-center justify-center rounded-full text-sky-700 cursor-pointer"
          >
            {settings.soundEnabled ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5 text-rose-500" />}
          </button>
          {canFullscreen && (
            <button
              type="button"
              onClick={onToggleFullscreen}
              aria-label="Layar penuh"
              className="toy-btn toy-pill hidden md:flex h-11 w-11 items-center justify-center rounded-full text-sky-700 cursor-pointer"
            >
              {isFullscreen ? <Minimize2 className="w-5 h-5" /> : <Maximize2 className="w-5 h-5" />}
            </button>
          )}
          <button
            type="button"
            onClick={onTogglePause}
            aria-label="Jeda"
            className="toy-btn toy-pill flex h-10 w-10 sm:h-11 sm:w-11 items-center justify-center rounded-full text-slate-800 cursor-pointer"
          >
            <Pause className="w-5 h-5 fill-slate-800" />
          </button>
        </div>
      </div>

      {/* === CENTER: PROMPT + FEEDBACK === */}
      <div className="flex-1 flex flex-col items-center justify-start pt-2 sm:pt-4 gap-2 relative">
        {/* Prompt card */}
        {inPlay && (
          <div className="toy-panel flex items-center gap-2.5 sm:gap-3 rounded-3xl px-3 py-2 sm:px-4 sm:py-2.5 max-w-[92vw]">
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                onReplayPrompt();
              }}
              aria-label="Dengarkan lagi hurufnya"
              className={`toy-btn flex h-14 w-14 sm:h-16 sm:w-16 shrink-0 items-center justify-center rounded-full text-white cursor-pointer ${
                alpha.promptActive ? 'toy-btn-turbo-ready' : 'toy-btn-blue'
              }`}
            >
              <Volume2 className="h-7 w-7 sm:h-8 sm:w-8" />
            </button>
            <div className="flex flex-col items-start leading-tight">
              {alpha.speechAvailable ? (
                <>
                  <span className="text-sm sm:text-lg font-black text-sky-900">
                    Dengar hurufnya! 🔊
                  </span>
                  <span className="text-[11px] sm:text-sm font-bold text-sky-700/80">
                    Pilih gapura huruf yang benar di atas
                  </span>
                </>
              ) : (
                <>
                  <span className="text-[11px] sm:text-sm font-extrabold text-sky-700/80">
                    Hurufnya adalah
                  </span>
                  <span className="text-3xl sm:text-4xl font-black text-sky-900 leading-none">
                    {alpha.promptLetter}
                  </span>
                </>
              )}
            </div>
          </div>
        )}

        {/* Feedback banner with animated BAROKALLAHU! */}
        {inPlay && alpha.feedback && (
          <div
            key={alpha.feedbackKey}
            className="flex flex-col items-center gap-1.5 w-full max-w-[94vw]"
          >
            <div
              className={`animate-barokallahu font-display font-black tracking-wide text-stroke-title ${
                alpha.feedback === 'correct'
                  ? 'text-3xl sm:text-5xl text-yellow-300'
                  : 'text-xl sm:text-3xl text-sky-300'
              }`}
            >
              {alpha.feedback === 'correct'
                ? 'BAROKALLAHU! ✨'
                : 'TETAP SEMANGAT, COBA LAGI YA!'}
            </div>
            <div
              className={`animate-banner-pop rounded-full px-4 sm:px-6 py-1.5 sm:py-2 text-sm sm:text-xl font-black text-white border-[3px] border-white shadow-xl text-stroke-dark ${
                alpha.feedback === 'correct'
                  ? 'bg-gradient-to-r from-emerald-400 to-green-600'
                  : 'bg-gradient-to-r from-rose-400 to-red-600'
              }`}
            >
              {alpha.feedbackText}
            </div>
          </div>
        )}
      </div>

      {/* === BOTTOM: LANE CHIPS + CONTROLS === */}
      <div className="flex flex-col gap-2 pb-1">
        {/* Three lane letter chips — all same color! Only green/red during answer feedback */}
        {inPlay && alpha.options.length === 3 && (
          <div className="flex justify-center">
            <div className="flex items-center gap-2 sm:gap-3">
              {alpha.options.map((letter, i) => {
                const active = i === alpha.activeLane;
                const showGateResult =
                  alpha.feedback !== null && alpha.feedbackGateIndex === alpha.questionIndex - 2;
                const isCorrectOption = showGateResult && i === alpha.feedbackCorrectLane;
                const isWrongChosen =
                  showGateResult && i === alpha.feedbackChosenLane && i !== alpha.feedbackCorrectLane;

                return (
                  <div
                    key={`${letter}-${i}`}
                    className={`flex h-12 w-12 sm:h-14 sm:w-14 items-center justify-center rounded-2xl border-[3px] text-xl sm:text-2xl font-black transition-all duration-150 ${
                      isCorrectOption
                        ? 'scale-110 bg-emerald-500 border-white text-white shadow-lg ring-4 ring-emerald-200/80'
                        : isWrongChosen
                        ? 'scale-105 bg-rose-500 border-white text-white shadow-lg ring-4 ring-rose-200/80'
                        : 'bg-sky-100/95 border-sky-200 text-sky-900 shadow'
                    } ${active && !showGateResult ? 'scale-110 ring-4 ring-yellow-300 border-yellow-300 shadow-lg' : ''}`}
                  >
                    {letter}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div className="flex items-end justify-between gap-2">
          {/* Left steering */}
          {settings.showTouchControls ? (
            <div className="pointer-events-auto flex flex-col items-start gap-1.5">
              <button
                type="button"
                onClick={() =>
                  onUpdateSettings({
                    controlStyle: settings.controlStyle === 'arrows' ? 'wheel' : 'arrows',
                  })
                }
                className="rounded-full bg-white/80 hover:bg-white backdrop-blur-sm px-2.5 py-0.5 text-[10px] font-black text-sky-900 border-2 border-white shadow cursor-pointer"
              >
                {settings.controlStyle === 'arrows' ? '☸️ Pakai Setir' : '◀▶ Pakai Panah'}
              </button>
              <div className="flex items-end gap-2.5 sm:gap-3.5">
                {settings.controlStyle === 'arrows' ? (
                  <>
                    <button
                      type="button"
                      data-active={leftPressed}
                      onPointerDown={handleLeftDown}
                      onPointerUp={handleLeftUp}
                      onPointerCancel={handleLeftUp}
                      onLostPointerCapture={handleLeftUp}
                      aria-label="Belok kiri"
                      className="toy-btn toy-btn-steer flex h-[74px] w-[74px] sm:h-[88px] sm:w-[88px] items-center justify-center rounded-full text-sky-700 cursor-pointer"
                    >
                      <ChevronLeft className="h-12 w-12 sm:h-14 sm:w-14 stroke-[3.5] -ml-1" />
                    </button>
                    <button
                      type="button"
                      data-active={rightPressed}
                      onPointerDown={handleRightDown}
                      onPointerUp={handleRightUp}
                      onPointerCancel={handleRightUp}
                      onLostPointerCapture={handleRightUp}
                      aria-label="Belok kanan"
                      className="toy-btn toy-btn-steer flex h-[74px] w-[74px] sm:h-[88px] sm:w-[88px] items-center justify-center rounded-full text-sky-700 cursor-pointer"
                    >
                      <ChevronRight className="h-12 w-12 sm:h-14 sm:w-14 stroke-[3.5] -mr-1" />
                    </button>
                  </>
                ) : (
                  <div
                    onPointerDown={handleWheelDown}
                    onPointerMove={handleWheelMove}
                    onPointerUp={handleWheelUp}
                    onPointerCancel={handleWheelUp}
                    onLostPointerCapture={handleWheelUp}
                    role="slider"
                    aria-label="Setir mobil"
                    aria-valuenow={Math.round(wheelAngle * 100)}
                    className="relative flex h-32 w-32 sm:h-36 sm:w-36 items-center justify-center rounded-full bg-white/30 backdrop-blur-sm border-4 border-white/80 shadow-xl touch-none cursor-grab active:cursor-grabbing"
                  >
                    <svg
                      viewBox="0 0 120 120"
                      className="h-28 w-28 sm:h-32 sm:w-32 drop-shadow-md transition-transform duration-75"
                      style={{ transform: `rotate(${wheelAngle * 72}deg)` }}
                    >
                      <circle cx="60" cy="60" r="46" fill="none" stroke="#1e293b" strokeWidth="15" />
                      <circle cx="60" cy="60" r="46" fill="none" stroke="#38bdf8" strokeWidth="15" strokeDasharray="46 250" strokeDashoffset="-121" />
                      <line x1="18" y1="60" x2="102" y2="60" stroke="#334155" strokeWidth="11" strokeLinecap="round" />
                      <line x1="60" y1="60" x2="60" y2="104" stroke="#334155" strokeWidth="11" strokeLinecap="round" />
                      <circle cx="60" cy="60" r="16" fill="#fbbf24" stroke="#ffffff" strokeWidth="4" />
                      <text x="60" y="65" textAnchor="middle" fontSize="13" fontWeight="900" fill="#78350f">★</text>
                    </svg>
                    <span className="pointer-events-none absolute -top-2.5 rounded-full bg-white/95 px-2 py-0.5 text-[10px] font-black text-sky-800 shadow">
                      GESER ◀ ▶
                    </span>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="hidden sm:flex items-center gap-2 rounded-2xl bg-sky-950/35 backdrop-blur-md px-3 py-1.5 text-xs font-bold text-white border-2 border-white/50">
              <span>{hud.gamepadConnected ? '🎮 Stik Aktif' : '⌨️ ◀ ▶ Pilih Jalur • Spasi = Dengar Lagi'}</span>
            </div>
          )}

          {/* Right actions: horn + big replay speaker */}
          <div className="pointer-events-auto flex items-end gap-2 sm:gap-3">
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                onTriggerHorn();
              }}
              aria-label="Klakson dan lompat"
              className="toy-btn toy-btn-gold flex h-[58px] w-[58px] sm:h-[68px] sm:w-[68px] flex-col items-center justify-center rounded-full text-amber-950 cursor-pointer"
            >
              <span className="text-xl sm:text-2xl leading-none">📯</span>
              <span className="text-[9px] sm:text-[10px] font-black leading-none mt-0.5">LOMPAT</span>
            </button>
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                onReplayPrompt();
              }}
              aria-label="Dengarkan lagi"
              className="toy-btn toy-btn-blue flex h-[70px] w-[70px] sm:h-[84px] sm:w-[84px] flex-col items-center justify-center rounded-full text-white cursor-pointer"
            >
              <Volume2 className="h-8 w-8 sm:h-10 sm:w-10" />
              <span className="text-[9px] sm:text-[10px] font-black leading-none mt-0.5 text-stroke-dark">
                DENGAR
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* === PAUSE MODAL === */}
      {hud.phase === 'paused' && (
        <div className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-sky-950/45 backdrop-blur-sm p-4">
          <div className="toy-panel animate-pop-bounce w-full max-w-sm rounded-3xl p-5 sm:p-6 flex flex-col gap-3.5 text-center">
            <h2 className="font-display text-3xl font-black text-sky-900">ISTIRAHAT</h2>
            <p className="text-sm font-bold text-sky-700/80 -mt-2">
              {alpha.levelName} • {alpha.rangeLabel} • Benar {alpha.score}/{alpha.questionCount}
            </p>

            <div className="flex flex-col gap-2 text-left">
              <button
                type="button"
                onClick={() => onUpdateSettings({ musicEnabled: !settings.musicEnabled })}
                className="flex items-center justify-between rounded-2xl bg-sky-50 px-3.5 py-2.5 border-2 border-sky-100 font-extrabold text-sm text-sky-900 cursor-pointer"
              >
                <span className="flex items-center gap-1.5">
                  <Music className="w-4 h-4 text-emerald-600" /> Musik Ceria
                </span>
                <span className={`rounded-full px-2.5 py-0.5 text-xs text-white ${settings.musicEnabled ? 'bg-emerald-500' : 'bg-slate-400'}`}>
                  {settings.musicEnabled ? 'NYALA' : 'MATI'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => onUpdateSettings({ showTouchControls: !settings.showTouchControls })}
                className="flex items-center justify-between rounded-2xl bg-sky-50 px-3.5 py-2.5 border-2 border-sky-100 font-extrabold text-sm text-sky-900 cursor-pointer"
              >
                <span className="flex items-center gap-1.5">
                  <Gamepad2 className="w-4 h-4 text-sky-600" /> Tombol di Layar
                </span>
                <span className={`rounded-full px-2.5 py-0.5 text-xs text-white ${settings.showTouchControls ? 'bg-emerald-500' : 'bg-slate-400'}`}>
                  {settings.showTouchControls ? 'TAMPIL' : 'SEMBUNYI'}
                </span>
              </button>
            </div>

            <div className="flex flex-col gap-2.5 pt-1">
              <button
                type="button"
                onClick={onTogglePause}
                className="toy-btn toy-btn-green flex items-center justify-center gap-2 rounded-2xl py-3 text-lg font-black text-white text-stroke-dark cursor-pointer"
              >
                <Play className="w-5 h-5 fill-white" />
                <span>LANJUT BELAJAR!</span>
              </button>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={onRestartLevel}
                  className="toy-btn toy-btn-gold flex items-center justify-center gap-1.5 rounded-2xl py-2.5 text-sm font-black text-amber-950 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>ULANGI</span>
                </button>
                <button
                  type="button"
                  onClick={onGoHome}
                  className="toy-btn toy-btn-blue flex items-center justify-center gap-1.5 rounded-2xl py-2.5 text-sm font-black text-white cursor-pointer"
                >
                  <Home className="w-4 h-4" />
                  <span>MENU</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
