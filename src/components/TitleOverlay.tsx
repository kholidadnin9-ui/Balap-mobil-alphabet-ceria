import React from 'react';
import {
  Maximize2,
  Minimize2,
  Music,
  Play,
  Rocket,
  Sparkles,
  Star,
  Turtle,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { CARS, TRACKS } from '../game/catalog';
import { ALPHABET_LEVELS } from '../game/alphabet';
import { CarId, GameMode, GameSettings, SpeedMode, TrackId } from '../game/types';

interface TitleOverlayProps {
  mode: GameMode;
  selectedCar: CarId;
  selectedTrack: TrackId;
  selectedLevel: number;
  levelStars: number[];
  settings: GameSettings;
  isFullscreen: boolean;
  canFullscreen: boolean;
  gamepadConnected: boolean;
  onModeChange: (mode: GameMode) => void;
  onSelectCar: (id: CarId) => void;
  onSelectTrack: (id: TrackId) => void;
  onSelectLevel: (index: number) => void;
  onChangeSpeedMode: (mode: SpeedMode) => void;
  onToggleSound: () => void;
  onToggleMusic: () => void;
  onToggleFullscreen: () => void;
  onHonkPreview: () => void;
  onStartRace: () => void;
  onStartAlphabet: () => void;
}

const TRACK_EMOJI: Record<TrackId, string> = {
  meadow: '🌈',
  beach: '🌴',
  canyon: '☀️',
};

export const TitleOverlay: React.FC<TitleOverlayProps> = ({
  mode,
  selectedCar,
  selectedTrack,
  selectedLevel,
  levelStars,
  settings,
  isFullscreen,
  canFullscreen,
  gamepadConnected,
  onModeChange,
  onSelectCar,
  onSelectTrack,
  onSelectLevel,
  onChangeSpeedMode,
  onToggleSound,
  onToggleMusic,
  onToggleFullscreen,
  onHonkPreview,
  onStartRace,
  onStartAlphabet,
}) => {
  const activeCar = CARS.find((c) => c.id === selectedCar) ?? CARS[0];
  const activeTrack = TRACKS.find((t) => t.id === selectedTrack) ?? TRACKS[0];

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between safe-top safe-bottom safe-x">
      {/* Top Bar */}
      <div className="flex items-start justify-between gap-2 pt-1">
        <div className="w-10 sm:w-28" />

        <div className="flex flex-col items-center text-center animate-float-slow">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-300/95 px-3 py-0.5 text-[11px] sm:text-xs font-extrabold uppercase tracking-wider text-amber-950 shadow-md border-2 border-white mb-1">
            <Sparkles className="w-3.5 h-3.5 text-orange-600" />
            <span>Game Balap Anak</span>
          </div>
          <h1 className="font-display text-3xl sm:text-5xl md:text-6xl font-bold tracking-tight text-white text-stroke-title leading-none">
            BALAP <span className="text-yellow-300">CERIA</span>{' '}
            <span className="inline-block rounded-2xl bg-gradient-to-b from-rose-400 to-rose-600 px-2.5 py-0.5 text-2xl sm:text-4xl md:text-5xl border-[3px] border-white shadow-lg align-middle -rotate-3">
              3D
            </span>
          </h1>
          {/* Credit — high contrast dark pill so it is clearly readable */}
          <p className="mt-1.5 rounded-full bg-sky-950/80 px-3.5 py-0.5 text-[11px] sm:text-sm font-extrabold tracking-wide text-white border-2 border-white/90 shadow-md">
            created by: widodo guru sd
          </p>
          <p className="mt-1 hidden sm:inline-block rounded-full bg-sky-900/35 backdrop-blur-sm px-3.5 py-0.5 text-sm font-bold text-white shadow">
            {activeCar.name} #{activeCar.number} • {activeCar.tagline}
          </p>
        </div>

        <div className="pointer-events-auto flex items-center justify-end gap-1.5 sm:gap-2 w-auto sm:w-28">
          <button
            type="button"
            onClick={onToggleSound}
            aria-label={settings.soundEnabled ? 'Matikan suara' : 'Nyalakan suara'}
            className="toy-btn toy-pill flex h-10 w-10 sm:h-11 sm:w-11 items-center justify-center rounded-full text-sky-700 hover:brightness-105 cursor-pointer"
          >
            {settings.soundEnabled ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5 text-rose-500" />}
          </button>
          <button
            type="button"
            onClick={onToggleMusic}
            aria-label={settings.musicEnabled ? 'Matikan musik' : 'Nyalakan musik'}
            className={`toy-btn toy-pill flex h-10 w-10 sm:h-11 sm:w-11 items-center justify-center rounded-full hover:brightness-105 cursor-pointer ${
              settings.musicEnabled && settings.soundEnabled ? 'text-emerald-600' : 'text-slate-400'
            }`}
          >
            <Music className="h-5 w-5" />
          </button>
          {canFullscreen && (
            <button
              type="button"
              onClick={onToggleFullscreen}
              aria-label="Layar penuh"
              className="toy-btn toy-pill flex h-10 w-10 sm:h-11 sm:w-11 items-center justify-center rounded-full text-sky-700 hover:brightness-105 cursor-pointer"
            >
              {isFullscreen ? <Minimize2 className="h-5 w-5" /> : <Maximize2 className="h-5 w-5" />}
            </button>
          )}
        </div>
      </div>

      {/* Middle: honk preview */}
      <div className="flex-1 flex items-end justify-center pb-2 sm:pb-3">
        <button
          type="button"
          onClick={onHonkPreview}
          className="pointer-events-auto toy-btn rounded-full bg-white/85 hover:bg-white backdrop-blur-md px-3.5 py-1.5 text-xs sm:text-sm font-extrabold text-sky-800 border-2 border-white shadow-md cursor-pointer flex items-center gap-1.5"
        >
          <span>📯</span>
          <span>Tin-Tin!</span>
          <span className="sm:hidden text-slate-500 font-bold">• {activeCar.name}</span>
        </button>
      </div>

      {/* Bottom panel */}
      <div className="pointer-events-auto mx-auto w-full max-w-4xl">
        <div className="toy-panel rounded-3xl p-2.5 sm:p-4 flex flex-col gap-2.5 sm:gap-3">
          {/* Mode tabs */}
          <div className="flex rounded-2xl bg-sky-100/90 p-1 border-2 border-white">
            <button
              type="button"
              onClick={() => onModeChange('race')}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs sm:text-sm font-extrabold transition cursor-pointer ${
                mode === 'race' ? 'bg-gradient-to-b from-orange-400 to-orange-600 text-white shadow-md' : 'text-sky-900/70 hover:bg-white/60'
              }`}
            >
              <span>🏁</span>
              <span>Balapan</span>
            </button>
            <button
              type="button"
              onClick={() => onModeChange('alphabet')}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs sm:text-sm font-extrabold transition cursor-pointer ${
                mode === 'alphabet' ? 'bg-gradient-to-b from-violet-400 to-purple-600 text-white shadow-md' : 'text-sky-900/70 hover:bg-white/60'
              }`}
            >
              <span>🔤</span>
              <span>Belajar Huruf</span>
            </button>
          </div>

          {mode === 'race' ? (
            <>
              {/* Row 1: Car & Track selectors */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3 items-center">
                <div className="flex flex-col gap-1">
                  <div className="flex items-center justify-between px-1">
                    <span className="text-[11px] sm:text-xs font-extrabold uppercase tracking-wider text-sky-900/75">
                      Pilih Mobil Lucu
                    </span>
                    <span className="text-xs font-extrabold text-sky-800">{activeCar.name}</span>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5 sm:gap-2">
                    {CARS.map((car) => {
                      const active = car.id === selectedCar;
                      return (
                        <button
                          key={car.id}
                          type="button"
                          onClick={() => onSelectCar(car.id)}
                          className={`toy-btn flex flex-col items-center justify-center rounded-2xl py-1.5 sm:py-2 px-1 border-[3px] cursor-pointer transition-all ${
                            active
                              ? 'scale-[1.04] border-yellow-300 shadow-lg ring-2 ring-sky-400'
                              : 'border-white/90 opacity-90 hover:opacity-100 shadow-sm'
                          }`}
                          style={{ background: `linear-gradient(180deg, ${car.bodyColor} 0%, ${car.bodyColor}dd 100%)` }}
                        >
                          <span
                            className="flex h-6 w-6 sm:h-7 sm:w-7 items-center justify-center rounded-full text-xs sm:text-sm font-black shadow-inner border-2 border-white"
                            style={{ backgroundColor: '#ffffff', color: car.bodyColor }}
                          >
                            {car.number}
                          </span>
                          <span className="mt-0.5 text-[10px] sm:text-[11px] font-extrabold text-white drop-shadow leading-tight truncate max-w-full">
                            {car.name.split(' ')[0]}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex flex-col gap-1">
                  <div className="flex items-center justify-between px-1">
                    <span className="text-[11px] sm:text-xs font-extrabold uppercase tracking-wider text-sky-900/75">
                      Pilih Lintasan
                    </span>
                    <span className="text-xs font-extrabold text-sky-800 truncate max-w-[60%]">
                      {activeTrack.badge}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
                    {TRACKS.map((trk) => {
                      const active = trk.id === selectedTrack;
                      return (
                        <button
                          key={trk.id}
                          type="button"
                          onClick={() => onSelectTrack(trk.id)}
                          className={`toy-btn flex flex-col items-center justify-center rounded-2xl py-1.5 sm:py-2 px-1.5 border-[3px] cursor-pointer ${
                            active
                              ? 'bg-gradient-to-b from-sky-400 to-blue-600 text-white border-yellow-300 shadow-lg scale-[1.03]'
                              : 'bg-sky-50 text-sky-900 border-sky-100 hover:bg-sky-100'
                          }`}
                        >
                          <span className="text-base sm:text-xl leading-none">{TRACK_EMOJI[trk.id]}</span>
                          <span className="mt-1 text-[10px] sm:text-xs font-extrabold leading-tight text-center truncate w-full">
                            {trk.name}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Row 2: speed + play */}
              <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 sm:gap-3 pt-0.5">
                <div className="flex items-center gap-1 rounded-2xl bg-sky-100/90 p-1 border-2 border-white flex-1 sm:flex-initial">
                  <button
                    type="button"
                    onClick={() => onChangeSpeedMode('santai')}
                    className={`flex flex-1 sm:flex-initial items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs sm:text-sm font-extrabold transition cursor-pointer ${
                      settings.speedMode === 'santai' ? 'bg-emerald-500 text-white shadow-md' : 'text-sky-900/70 hover:bg-white/60'
                    }`}
                  >
                    <Turtle className="w-4 h-4 shrink-0" />
                    <span>Santai</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeSpeedMode('seru')}
                    className={`flex flex-1 sm:flex-initial items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs sm:text-sm font-extrabold transition cursor-pointer ${
                      settings.speedMode === 'seru' ? 'bg-orange-500 text-white shadow-md' : 'text-sky-900/70 hover:bg-white/60'
                    }`}
                  >
                    <Rocket className="w-4 h-4 shrink-0" />
                    <span>Seru!</span>
                  </button>
                </div>

                <div className="hidden lg:flex items-center gap-1.5 text-xs font-bold text-slate-500 px-1">
                  <span>{gamepadConnected ? '🎮 Stik Tersambung!' : '⌨️ Panah / WASD • Spasi = Turbo • 📱 Sentuh'}</span>
                </div>

                <button
                  type="button"
                  onClick={onStartRace}
                  className="toy-btn toy-btn-green flex-1 sm:flex-initial sm:min-w-[205px] flex items-center justify-center gap-2 rounded-2xl px-6 py-2.5 sm:py-3.5 text-xl sm:text-2xl font-black tracking-wide text-white text-stroke-dark cursor-pointer"
                >
                  <Play className="w-6 h-6 sm:w-7 sm:h-7 fill-white" />
                  <span>MAIN!</span>
                </button>
              </div>
            </>
          ) : (
            <>
              {/* Alphabet hint */}
              <p className="text-center text-[11px] sm:text-sm font-extrabold text-sky-800/85">
                🔊 Dengar hurufnya, lalu pilih gapura huruf yang benar di atas lintasan!
              </p>

              {/* Level cards */}
              <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
                {ALPHABET_LEVELS.map((lv, i) => {
                  const active = i === selectedLevel;
                  const stars = levelStars[i] ?? 0;
                  return (
                    <button
                      key={lv.id}
                      type="button"
                      onClick={() => onSelectLevel(i)}
                      className={`toy-btn flex flex-col items-center justify-center rounded-2xl py-1.5 sm:py-2 px-0.5 border-[3px] cursor-pointer transition-all ${
                        active
                          ? 'scale-[1.05] border-white shadow-lg ring-4 ring-yellow-300/70 text-white'
                          : 'bg-sky-50 border-sky-100 text-sky-900 hover:bg-sky-100'
                      }`}
                      style={active ? { background: `linear-gradient(180deg, ${lv.color}, ${lv.color}cc)` } : undefined}
                    >
                      <span className={`text-[9px] sm:text-[10px] font-extrabold uppercase ${active ? 'text-white/85' : 'text-sky-700/70'}`}>
                        LV {lv.id}
                      </span>
                      <span className="text-xs sm:text-base font-black leading-tight">{lv.rangeLabel}</span>
                      <span className="flex gap-0.5 mt-0.5">
                        {[1, 2, 3].map((s) => (
                          <Star
                            key={s}
                            className={`h-2.5 w-2.5 sm:h-3 sm:w-3 ${
                              s <= stars ? 'fill-yellow-300 text-amber-500' : active ? 'fill-white/30 text-white/40' : 'fill-slate-200 text-slate-300'
                            }`}
                          />
                        ))}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Car selector + start */}
              <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 sm:gap-3 pt-0.5">
                <div className="flex flex-col gap-1 flex-1 sm:flex-initial">
                  <span className="text-[11px] sm:text-xs font-extrabold uppercase tracking-wider text-sky-900/75 px-1">
                    Mobil Belajar
                  </span>
                  <div className="grid grid-cols-4 gap-1.5 sm:gap-2">
                    {CARS.map((car) => {
                      const active = car.id === selectedCar;
                      return (
                        <button
                          key={car.id}
                          type="button"
                          onClick={() => onSelectCar(car.id)}
                          className={`toy-btn flex items-center justify-center rounded-2xl py-2 px-1 border-[3px] cursor-pointer ${
                            active ? 'scale-[1.04] border-yellow-300 shadow-lg ring-2 ring-sky-400' : 'border-white/90 opacity-90 hover:opacity-100 shadow-sm'
                          }`}
                          style={{ background: `linear-gradient(180deg, ${car.bodyColor}, ${car.bodyColor}dd)` }}
                        >
                          <span
                            className="flex h-7 w-7 items-center justify-center rounded-full text-sm font-black border-2 border-white"
                            style={{ backgroundColor: '#ffffff', color: car.bodyColor }}
                          >
                            {car.number}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onStartAlphabet}
                  className="toy-btn toy-btn-green flex-1 sm:flex-initial sm:min-w-[215px] flex items-center justify-center gap-2 rounded-2xl px-6 py-3 sm:py-3.5 text-xl sm:text-2xl font-black tracking-wide text-white text-stroke-dark cursor-pointer"
                >
                  <Play className="w-6 h-6 sm:w-7 sm:h-7 fill-white" />
                  <span>MULAI!</span>
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
