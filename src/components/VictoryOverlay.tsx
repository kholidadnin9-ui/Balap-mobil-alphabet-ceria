import React from 'react';
import { Home, RotateCcw, Star, Trophy } from 'lucide-react';
import { HudSnapshot } from '../game/types';

interface VictoryOverlayProps {
  hud: HudSnapshot;
  onPlayAgain: () => void;
  onChooseCar: () => void;
}

function getPraise(pos: number): { title: string; subtitle: string; medal: string } {
  if (pos === 1) {
    return {
      title: 'JUARA 1!!',
      subtitle: 'Horee! Kamu super hebat & cepat!',
      medal: '🏆',
    };
  }
  if (pos === 2) {
    return {
      title: 'JUARA 2!!',
      subtitle: 'Keren banget! Hampir juara satu!',
      medal: '🥈',
    };
  }
  if (pos === 3) {
    return {
      title: 'JUARA 3!!',
      subtitle: 'Hebat sekali! Belokannya lancar!',
      medal: '🥉',
    };
  }
  return {
    title: 'FINISH!!',
    subtitle: 'Yeeay! Balapan yang seru sekali!',
    medal: '🌟',
  };
}

function formatTime(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem < 10 ? '0' : ''}${rem}`;
}

export const VictoryOverlay: React.FC<VictoryOverlayProps> = ({
  hud,
  onPlayAgain,
  onChooseCar,
}) => {
  const praise = getPraise(hud.position);
  // Generous kid-friendly 1..3 big golden rating stars (always at least 2 stars for finishing!)
  const ratingStars = hud.position === 1 || hud.stars >= 16 ? 3 : 2;

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between safe-top safe-bottom safe-x">
      {/* Top Celebration Banner */}
      <div className="flex flex-col items-center text-center pt-2 sm:pt-4 animate-pop-bounce">
        <div className="text-4xl sm:text-6xl drop-shadow-lg">{praise.medal}</div>
        <h2 className="font-display text-4xl sm:text-6xl font-black text-yellow-300 text-stroke-title leading-none mt-1">
          {praise.title}
        </h2>
        <p className="mt-1.5 rounded-full bg-sky-900/40 backdrop-blur-sm px-4 py-1 text-sm sm:text-base font-extrabold text-white shadow">
          {praise.subtitle}
        </p>

        {/* Big Shining Rating Stars */}
        <div className="mt-2 flex items-center gap-2">
          {[1, 2, 3].map((idx) => (
            <Star
              key={idx}
              className={`h-9 w-9 sm:h-11 sm:w-11 drop-shadow-md transition-transform ${
                idx <= ratingStars
                  ? 'fill-yellow-300 text-amber-500 scale-110'
                  : 'fill-white/40 text-white/70 scale-95'
              }`}
            />
          ))}
        </div>
      </div>

      {/* Center stays open so the child enjoys watching their bouncing smiling 3D car & confetti! */}
      <div className="flex-1" />

      {/* Bottom Compact Results Card + Big Action Buttons */}
      <div className="pointer-events-auto mx-auto w-full max-w-md pb-1">
        <div className="toy-panel rounded-3xl p-4 flex flex-col gap-3">
          {/* Quick stats pills */}
          <div className="grid grid-cols-2 gap-2">
            <div className="flex items-center justify-center gap-2 rounded-2xl bg-amber-50 border-2 border-amber-200 py-2 px-3">
              <Star className="h-5 w-5 fill-amber-400 text-amber-500" />
              <div className="text-left leading-tight">
                <div className="text-[10px] font-extrabold uppercase text-amber-700/75">Bintang</div>
                <div className="text-lg font-black text-amber-900">{hud.stars}</div>
              </div>
            </div>
            <div className="flex items-center justify-center gap-2 rounded-2xl bg-sky-50 border-2 border-sky-200 py-2 px-3">
              <Trophy className="h-5 w-5 text-sky-600" />
              <div className="text-left leading-tight">
                <div className="text-[10px] font-extrabold uppercase text-sky-700/75">Waktu</div>
                <div className="text-lg font-black text-sky-900 tabular-nums">
                  {formatTime(hud.elapsedSeconds)}
                </div>
              </div>
            </div>
          </div>

          {/* Mini joyful standings list */}
          <div className="grid grid-cols-2 gap-1.5">
            {hud.standings.map((row) => (
              <div
                key={row.id}
                className={`flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-extrabold border-2 ${
                  row.isPlayer
                    ? 'bg-yellow-100 border-amber-400 text-amber-950 shadow-sm'
                    : 'bg-slate-50 border-slate-100 text-slate-600'
                }`}
              >
                <span className="font-black text-slate-800">#{row.position}</span>
                <span
                  className="h-3 w-3 rounded-full shrink-0 border border-white shadow"
                  style={{ backgroundColor: row.color }}
                />
                <span className="truncate">{row.isPlayer ? `${row.name} (Kamu)` : row.name}</span>
              </div>
            ))}
          </div>

          {/* Big Replay Buttons */}
          <div className="grid grid-cols-2 gap-2.5 pt-0.5">
            <button
              type="button"
              onClick={onChooseCar}
              className="toy-btn toy-btn-blue flex items-center justify-center gap-1.5 rounded-2xl py-3 text-sm sm:text-base font-black text-white text-stroke-dark cursor-pointer"
            >
              <Home className="h-5 w-5" />
              <span>GANTI MOBIL</span>
            </button>
            <button
              type="button"
              onClick={onPlayAgain}
              className="toy-btn toy-btn-green flex items-center justify-center gap-1.5 rounded-2xl py-3 text-sm sm:text-base font-black text-white text-stroke-dark cursor-pointer"
            >
              <RotateCcw className="h-5 w-5" />
              <span>MAIN LAGI!</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
