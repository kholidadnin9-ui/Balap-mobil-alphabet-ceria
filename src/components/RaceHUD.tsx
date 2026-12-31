import React, { useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  ChevronLeft,
  ChevronRight,
  Flag,
  Gamepad2,
  Home,
  Maximize2,
  Minimize2,
  Music,
  Pause,
  Play,
  RotateCcw,
  Star,
  Trophy,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { ExternalInputState, GameSettings, HudSnapshot } from '../game/types';

interface RaceHUDProps {
  hud: HudSnapshot;
  settings: GameSettings;
  isFullscreen: boolean;
  canFullscreen: boolean;
  onInputChange: (partial: Partial<ExternalInputState>) => void;
  onTriggerTurbo: () => void;
  onTriggerHorn: () => void;
  onCycleCamera: () => void;
  onTogglePause: () => void;
  onRestart: () => void;
  onGoHome: () => void;
  onUpdateSettings: (partial: Partial<GameSettings>) => void;
  onToggleFullscreen: () => void;
}

const POSITION_COLORS: Record<number, string> = {
  1: 'from-yellow-300 to-amber-500 text-amber-950',
  2: 'from-slate-100 to-slate-300 text-slate-800',
  3: 'from-orange-300 to-orange-500 text-orange-950',
  4: 'from-sky-200 to-sky-400 text-sky-950',
};

export const RaceHUD: React.FC<RaceHUDProps> = ({
  hud,
  settings,
  isFullscreen,
  canFullscreen,
  onInputChange,
  onTriggerTurbo,
  onTriggerHorn,
  onCycleCamera,
  onTogglePause,
  onRestart,
  onGoHome,
  onUpdateSettings,
  onToggleFullscreen,
}) => {
  const [leftPressed, setLeftPressed] = useState(false);
  const [rightPressed, setRightPressed] = useState(false);
  const [gasPressed, setGasPressed] = useState(false);
  const [wheelAngle, setWheelAngle] = useState(0); // -1..1
  const wheelStartXRef = useRef<number | null>(null);
  const wheelPointerIdRef = useRef<number | null>(null);

  const turboReady = hud.turboCharge >= 35 && !hud.turboActive;
  const posGradient = POSITION_COLORS[hud.position] ?? POSITION_COLORS[4];

  const handleLeftDown = (e: React.PointerEvent) => {
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setLeftPressed(true);
    onInputChange({ steerLeft: true, wheelSteer: null });
  };
  const handleLeftUp = (e: React.PointerEvent) => {
    e.preventDefault();
    setLeftPressed(false);
    onInputChange({ steerLeft: false });
  };

  const handleRightDown = (e: React.PointerEvent) => {
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setRightPressed(true);
    onInputChange({ steerRight: true, wheelSteer: null });
  };
  const handleRightUp = (e: React.PointerEvent) => {
    e.preventDefault();
    setRightPressed(false);
    onInputChange({ steerRight: false });
  };

  const handleGasDown = (e: React.PointerEvent) => {
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setGasPressed(true);
    onInputChange({ gas: true });
  };
  const handleGasUp = (e: React.PointerEvent) => {
    e.preventDefault();
    setGasPressed(false);
    onInputChange({ gas: false });
  };

  // Draggable interactive toy steering wheel!
  const handleWheelDown = (e: React.PointerEvent) => {
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    wheelPointerIdRef.current = e.pointerId;
    wheelStartXRef.current = e.clientX;
    setWheelAngle(0);
    onInputChange({ wheelSteer: 0, steerLeft: false, steerRight: false });
  };
  const handleWheelMove = (e: React.PointerEvent) => {
    if (wheelPointerIdRef.current !== e.pointerId || wheelStartXRef.current === null) return;
    e.preventDefault();
    const dx = e.clientX - wheelStartXRef.current;
    const norm = Math.max(-1, Math.min(1, dx / 54));
    setWheelAngle(norm);
    onInputChange({ wheelSteer: norm });
  };
  const handleWheelUp = (e: React.PointerEvent) => {
    if (wheelPointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    wheelPointerIdRef.current = null;
    wheelStartXRef.current = null;
    setWheelAngle(0);
    onInputChange({ wheelSteer: null });
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between safe-top safe-bottom safe-x">
      {/* === TOP HUD BAR === */}
      <div className="flex items-start justify-between gap-2 pt-1">
        {/* Left: Position Trophy + Lap Counter */}
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2.5">
          <div
            className={`flex items-center gap-1.5 rounded-2xl bg-gradient-to-b ${posGradient} px-2.5 sm:px-3.5 py-1.5 border-[3px] border-white shadow-lg`}
          >
            <Trophy className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
            <span className="text-lg sm:text-2xl font-black leading-none">{hud.position}</span>
            <span className="text-[11px] sm:text-xs font-extrabold opacity-75">/{hud.totalCars}</span>
          </div>

          <div className="toy-pill flex items-center gap-1.5 rounded-2xl px-2.5 sm:px-3.5 py-1.5 text-sky-900">
            <Flag className="w-4 h-4 sm:w-5 sm:h-5 text-rose-500 shrink-0" />
            <div className="flex items-baseline gap-1 leading-none">
              <span className="hidden sm:inline text-xs font-extrabold uppercase text-sky-700/75">
                Putaran
              </span>
              <span className="text-base sm:text-xl font-black">
                {hud.lap}/{hud.totalLaps}
              </span>
            </div>
          </div>

          <div className="toy-pill flex items-center gap-1 rounded-2xl px-2.5 sm:px-3 py-1.5 text-amber-700">
            <Star className="w-4 h-4 sm:w-5 sm:h-5 fill-amber-400 text-amber-500 shrink-0" />
            <span className="text-base sm:text-xl font-black leading-none">{hud.stars}</span>
          </div>
        </div>

        {/* Right: Mini-map (responsive for HP, tablet & PC) + Action Icon Buttons */}
        <div className="flex flex-col sm:flex-row items-end sm:items-start gap-1.5 sm:gap-2">
          {/* Winding Track Mini-Map */}
          {hud.miniMapPath && (
            <div className="order-2 sm:order-1 flex h-14 w-14 sm:h-20 sm:w-20 md:h-24 md:w-24 items-center justify-center rounded-2xl bg-sky-950/35 backdrop-blur-md border-2 sm:border-[3px] border-white/90 shadow-lg p-1">
              <svg viewBox="0 0 100 100" className="h-full w-full overflow-visible">
                <path
                  d={hud.miniMapPath}
                  fill="none"
                  stroke="rgba(255,255,255,0.48)"
                  strokeWidth="12"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
                <path
                  d={hud.miniMapPath}
                  fill="none"
                  stroke="#334155"
                  strokeWidth="7"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
                {hud.miniMapDots
                  .slice()
                  .sort((a, b) => Number(a.isPlayer) - Number(b.isPlayer))
                  .map((dot) => (
                    <circle
                      key={dot.id}
                      cx={dot.x}
                      cy={dot.y}
                      r={dot.isPlayer ? 7.2 : 4.6}
                      fill={dot.color}
                      stroke="#ffffff"
                      strokeWidth={dot.isPlayer ? 2.6 : 1.6}
                    />
                  ))}
              </svg>
            </div>
          )}

          <div className="order-1 sm:order-2 pointer-events-auto flex items-center gap-1.5">
            <button
              type="button"
              onClick={onCycleCamera}
              aria-label="Ganti kamera"
              title="Ganti Kamera (C)"
              className="toy-btn toy-pill flex h-10 w-10 sm:h-11 sm:w-11 items-center justify-center rounded-full text-sky-700 cursor-pointer"
            >
              <Camera className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => onUpdateSettings({ soundEnabled: !settings.soundEnabled })}
              aria-label="Suara"
              className="toy-btn toy-pill flex h-10 w-10 sm:h-11 sm:w-11 items-center justify-center rounded-full text-sky-700 cursor-pointer"
            >
              {settings.soundEnabled ? (
                <Volume2 className="w-5 h-5" />
              ) : (
                <VolumeX className="w-5 h-5 text-rose-500" />
              )}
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
              title="Jeda (P)"
              className="toy-btn toy-pill flex h-10 w-10 sm:h-11 sm:w-11 items-center justify-center rounded-full text-slate-800 cursor-pointer"
            >
              <Pause className="w-5 h-5 fill-slate-800" />
            </button>
          </div>
        </div>
      </div>

      {/* === CENTER FLOATING CALLOUTS (Curve Hint, Countdown, Motivational Banner) === */}
      <div className="flex-1 flex flex-col items-center justify-start pt-3 sm:pt-5 relative">
        {/* Cute upcoming winding curve helper for 6-year-olds */}
        {hud.phase === 'racing' && hud.curveHint !== 'none' && !hud.bannerMessage && (
          <div className="flex items-center gap-1 rounded-full bg-amber-400/92 px-3.5 py-1 text-sm sm:text-base font-black text-white border-[3px] border-white shadow-lg animate-pulse">
            {hud.curveHint === 'left' ? (
              <>
                <ArrowLeft className="w-5 h-5 stroke-[3]" />
                <span>BELOK KIRI</span>
              </>
            ) : (
              <>
                <span>BELOK KANAN</span>
                <ArrowRight className="w-5 h-5 stroke-[3]" />
              </>
            )}
          </div>
        )}

        {/* Motivational cheerful banner pop */}
        {hud.bannerMessage && hud.phase === 'racing' && (
          <div
            key={hud.bannerKey}
            className="animate-banner-pop rounded-full bg-gradient-to-r from-rose-500 via-amber-400 to-sky-500 px-5 sm:px-7 py-1.5 sm:py-2 text-lg sm:text-2xl font-black text-white border-[3px] border-white shadow-xl text-stroke-dark"
          >
            {hud.bannerMessage}
          </div>
        )}

        {/* Giant Joyful 3 - 2 - 1 - AYO! Countdown */}
        {hud.phase === 'countdown' && hud.countdownText && (
          <div className="absolute inset-0 flex items-center justify-center">
            <div
              key={hud.countdownText}
              className={`animate-pop-bounce font-display text-8xl sm:text-9xl font-black tracking-tight text-stroke-title ${
                hud.countdownText === '3'
                  ? 'text-rose-400'
                  : hud.countdownText === '2'
                  ? 'text-amber-300'
                  : hud.countdownText === '1'
                  ? 'text-emerald-300'
                  : 'text-yellow-300'
              }`}
            >
              {hud.countdownText}
            </div>
          </div>
        )}
      </div>

      {/* === BOTTOM CONTROLS & SPEED / TURBO BAR === */}
      <div className="flex flex-col gap-2 pb-1">
        <div className="flex items-end justify-between gap-2">
          {/* LEFT: Touch Steering Controls (Big Arrows OR Interactive Toy Steering Wheel) */}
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
              <span>{hud.gamepadConnected ? '🎮 Stik Aktif' : '⌨️ ◀ ▶ Belok • Spasi Turbo • H Tin-Tin!'}</span>
            </div>
          )}

          {/* CENTER: Compact Glossy Speedometer + Rainbow Turbo Charge Bar */}
          <div className="mx-auto flex flex-col items-center gap-1 min-w-[116px] sm:min-w-[180px] mb-1">
            <div className="toy-pill rounded-2xl px-3 sm:px-4 py-1 sm:py-1.5 flex flex-col items-center w-full">
              <div className="flex items-baseline gap-1 leading-none">
                <span className="text-xl sm:text-2xl font-black text-sky-900 tabular-nums">
                  {hud.speedKmh}
                </span>
                <span className="text-[10px] sm:text-xs font-extrabold text-sky-600 uppercase">
                  km/j
                </span>
              </div>
              <div className="mt-1 h-2.5 sm:h-3 w-full overflow-hidden rounded-full bg-slate-200 border border-white shadow-inner">
                <div
                  className="h-full rounded-full transition-all duration-100"
                  style={{
                    width: `${Math.max(4, hud.turboCharge)}%`,
                    background:
                      hud.turboCharge >= 35 || hud.turboActive
                        ? 'linear-gradient(90deg, #ff4d6d, #ffbe0b, #4ade80, #38bdf8, #c084fc)'
                        : 'linear-gradient(90deg, #94a3b8, #60a5fa)',
                  }}
                />
              </div>
            </div>
          </div>

          {/* RIGHT: Giant TURBO! + Cute Horn/Hop Button (+ Optional GAS when Auto-Gas OFF) */}
          <div className="pointer-events-auto flex items-end gap-2 sm:gap-3">
            {/* Optional manual GAS pedal if Auto-Gas was turned off */}
            {settings.showTouchControls && !settings.autoGas && (
              <button
                type="button"
                data-active={gasPressed}
                onPointerDown={handleGasDown}
                onPointerUp={handleGasUp}
                onPointerCancel={handleGasUp}
                onLostPointerCapture={handleGasUp}
                className="toy-btn toy-btn-green flex h-[66px] w-[62px] sm:h-[78px] sm:w-[74px] flex-col items-center justify-center rounded-2xl text-white font-black text-xs sm:text-sm cursor-pointer"
              >
                <span>GAS</span>
              </button>
            )}

            {/* Cute Horn + Bouncy Hop button (accessible on ALL devices!) */}
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                onTriggerHorn();
              }}
              aria-label="Klakson dan lompat"
              title="Tin-Tin! Lompat (H)"
              className="toy-btn toy-btn-gold flex h-[58px] w-[58px] sm:h-[68px] sm:w-[68px] flex-col items-center justify-center rounded-full text-amber-950 cursor-pointer"
            >
              <span className="text-xl sm:text-2xl leading-none">📯</span>
              <span className="text-[9px] sm:text-[10px] font-black leading-none mt-0.5">LOMPAT</span>
            </button>

            {/* Giant Glowing TURBO Button */}
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                onTriggerTurbo();
              }}
              aria-label="Turbo"
              title="Turbo! (Spasi)"
              className={`toy-btn flex h-[78px] w-[78px] sm:h-[92px] sm:w-[92px] flex-col items-center justify-center rounded-full text-white cursor-pointer ${
                turboReady || hud.turboActive
                  ? 'toy-btn-turbo-ready'
                  : 'toy-btn-blue opacity-80'
              }`}
            >
              <Zap className="h-7 w-7 sm:h-9 sm:w-9 fill-yellow-200 text-white drop-shadow" />
              <span className="text-[11px] sm:text-xs font-black tracking-wide text-stroke-dark leading-none mt-0.5">
                TURBO!
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* === PAUSE & KID-FRIENDLY SETTINGS MODAL === */}
      {hud.phase === 'paused' && (
        <div className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-sky-950/45 backdrop-blur-sm p-4">
          <div className="toy-panel animate-pop-bounce w-full max-w-sm rounded-3xl p-5 sm:p-6 flex flex-col gap-3.5 text-center">
            <h2 className="font-display text-3xl font-black text-sky-900">ISTIRAHAT</h2>

            {/* Kid-friendly quick toggles */}
            <div className="flex flex-col gap-2 text-left">
              <button
                type="button"
                onClick={() => onUpdateSettings({ autoGas: !settings.autoGas })}
                className="flex items-center justify-between rounded-2xl bg-sky-50 px-3.5 py-2.5 border-2 border-sky-100 font-extrabold text-sm text-sky-900 cursor-pointer"
              >
                <span>🚗 Gas Otomatis (Mudah)</span>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs text-white ${
                    settings.autoGas ? 'bg-emerald-500' : 'bg-slate-400'
                  }`}
                >
                  {settings.autoGas ? 'AKTIF' : 'MANUAL'}
                </span>
              </button>

              <button
                type="button"
                onClick={() =>
                  onUpdateSettings({
                    controlStyle: settings.controlStyle === 'arrows' ? 'wheel' : 'arrows',
                    showTouchControls: true,
                  })
                }
                className="flex items-center justify-between rounded-2xl bg-sky-50 px-3.5 py-2.5 border-2 border-sky-100 font-extrabold text-sm text-sky-900 cursor-pointer"
              >
                <span>🕹️ Gaya Setir Sentuh</span>
                <span className="rounded-full bg-sky-500 px-2.5 py-0.5 text-xs text-white">
                  {settings.controlStyle === 'arrows' ? '◀ PANAH ▶' : '☸️ SETIR'}
                </span>
              </button>

              <button
                type="button"
                onClick={() =>
                  onUpdateSettings({ showTouchControls: !settings.showTouchControls })
                }
                className="flex items-center justify-between rounded-2xl bg-sky-50 px-3.5 py-2.5 border-2 border-sky-100 font-extrabold text-sm text-sky-900 cursor-pointer"
              >
                <span className="flex items-center gap-1.5">
                  <Gamepad2 className="w-4 h-4 text-sky-600" />
                  Tombol di Layar
                </span>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs text-white ${
                    settings.showTouchControls ? 'bg-emerald-500' : 'bg-slate-400'
                  }`}
                >
                  {settings.showTouchControls ? 'TAMPIL' : 'SEMBUNYI'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => onUpdateSettings({ musicEnabled: !settings.musicEnabled })}
                className="flex items-center justify-between rounded-2xl bg-sky-50 px-3.5 py-2.5 border-2 border-sky-100 font-extrabold text-sm text-sky-900 cursor-pointer"
              >
                <span className="flex items-center gap-1.5">
                  <Music className="w-4 h-4 text-emerald-600" />
                  Musik Ceria
                </span>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs text-white ${
                    settings.musicEnabled ? 'bg-emerald-500' : 'bg-slate-400'
                  }`}
                >
                  {settings.musicEnabled ? 'NYALA' : 'MATI'}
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
                <span>LANJUT MAIN!</span>
              </button>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={onRestart}
                  className="toy-btn toy-btn-gold flex items-center justify-center gap-1.5 rounded-2xl py-2.5 text-sm font-black text-amber-950 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>ULANG</span>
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
