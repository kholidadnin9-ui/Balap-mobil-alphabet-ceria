import React from 'react';
import { Home, Play, RotateCcw, Star, Trophy } from 'lucide-react';
import { ALPHABET } from '../game/alphabet';
import { HudSnapshot } from '../game/types';

interface AlphabetResultOverlayProps {
  hud: HudSnapshot;
  onNextLevel: () => void;
  onReplayLevel: () => void;
  onPlayAllAgain: () => void;
  onGoHome: () => void;
}

function praiseFor(score: number, total: number): string {
  if (total > 0 && score >= total) return 'Sempurna! Kamu hebat sekali!';
  if (score >= Math.ceil(total * 0.6)) return 'Kerja bagus! Terus berlatih ya!';
  return 'Bagus! Ayo coba lagi, kamu pasti bisa!';
}

export const AlphabetResultOverlay: React.FC<AlphabetResultOverlayProps> = ({
  hud,
  onNextLevel,
  onReplayLevel,
  onPlayAllAgain,
  onGoHome,
}) => {
  const alpha = hud.alphabet;
  if (!alpha) return null;
  const isAll = hud.phase === 'allComplete';
  const stars =
    alpha.score >= alpha.questionCount && alpha.questionCount > 0
      ? 3
      : alpha.score >= Math.ceil(alpha.questionCount * 0.6)
      ? 2
      : 1;

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between safe-top safe-bottom safe-x">
      {/* Top celebration */}
      <div className="flex flex-col items-center text-center pt-2 sm:pt-4 animate-pop-bounce">
        <div className="text-4xl sm:text-6xl drop-shadow-lg">{isAll ? '🏆' : '🎉'}</div>
        <h2 className="font-display text-3xl sm:text-5xl font-black text-yellow-300 text-stroke-title leading-none mt-1">
          {isAll ? 'JUARA HURUF A–Z!' : `${alpha.levelName.toUpperCase()} SELESAI!`}
        </h2>
        <p className="mt-1.5 rounded-full bg-sky-900/40 backdrop-blur-sm px-4 py-1 text-sm sm:text-base font-extrabold text-white shadow">
          {isAll
            ? 'Kamu sudah mengenal seluruh huruf A sampai Z. Hebat!'
            : praiseFor(alpha.score, alpha.questionCount)}
        </p>

        {!isAll && (
          <div className="mt-2 flex items-center gap-2">
            {[1, 2, 3].map((idx) => (
              <Star
                key={idx}
                className={`h-10 w-10 sm:h-12 sm:w-12 drop-shadow-md ${
                  idx <= stars ? 'fill-yellow-300 text-amber-500 scale-110' : 'fill-white/40 text-white/70 scale-95'
                }`}
              />
            ))}
          </div>
        )}
      </div>

      <div className="flex-1" />

      {/* Bottom results card */}
      <div className="pointer-events-auto mx-auto w-full max-w-md pb-1">
        <div className="toy-panel rounded-3xl p-4 flex flex-col gap-3">
          {isAll ? (
            <>
              <div className="flex items-center justify-center gap-3">
                <Trophy className="h-8 w-8 text-amber-500" />
                <div className="text-left leading-tight">
                  <div className="text-[11px] font-extrabold uppercase text-amber-700/75">
                    Total Bintang
                  </div>
                  <div className="text-2xl font-black text-amber-900">
                    {alpha.totalStars} <span className="text-base text-amber-700/70">/ 15</span>
                  </div>
                </div>
              </div>
              {/* A-Z recap grid */}
              <div className="grid grid-cols-9 gap-1 sm:gap-1.5">
                {ALPHABET.map((letter) => (
                  <div
                    key={letter}
                    className="flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-lg bg-emerald-100 border-2 border-emerald-300 text-sm sm:text-base font-black text-emerald-800"
                  >
                    {letter}
                  </div>
                ))}
              </div>
            </>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-2">
                <div className="flex items-center justify-center gap-2 rounded-2xl bg-emerald-50 border-2 border-emerald-200 py-2 px-3">
                  <Star className="h-5 w-5 fill-emerald-400 text-emerald-500" />
                  <div className="text-left leading-tight">
                    <div className="text-[10px] font-extrabold uppercase text-emerald-700/75">
                      Benar
                    </div>
                    <div className="text-lg font-black text-emerald-900">
                      {alpha.score}/{alpha.questionCount}
                    </div>
                  </div>
                </div>
                <div className="flex items-center justify-center gap-2 rounded-2xl bg-violet-50 border-2 border-violet-200 py-2 px-3">
                  <Trophy className="h-5 w-5 text-violet-600" />
                  <div className="text-left leading-tight">
                    <div className="text-[10px] font-extrabold uppercase text-violet-700/75">
                      Total Bintang
                    </div>
                    <div className="text-lg font-black text-violet-900">
                      {alpha.totalStars} <span className="text-xs text-violet-700/70">/15</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Letters learned this level */}
              <div className="flex justify-center">
                <span className="rounded-full bg-violet-50 border-2 border-violet-200 px-3 py-1 text-[11px] sm:text-xs font-extrabold text-violet-700">
                  🔤 Level {alpha.levelIndex + 1} • Huruf {alpha.rangeLabel}
                </span>
              </div>
            </>
          )}

          {/* Action buttons */}
          <div className="flex flex-col gap-2.5 pt-0.5">
            {isAll ? (
              <button
                type="button"
                onClick={onPlayAllAgain}
                className="toy-btn toy-btn-green flex items-center justify-center gap-2 rounded-2xl py-3 text-base sm:text-lg font-black text-white text-stroke-dark cursor-pointer"
              >
                <Play className="h-5 w-5 fill-white" />
                <span>MAIN LAGI DARI LEVEL 1!</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onNextLevel}
                className="toy-btn toy-btn-green flex items-center justify-center gap-2 rounded-2xl py-3 text-base sm:text-lg font-black text-white text-stroke-dark cursor-pointer"
              >
                <Play className="h-5 w-5 fill-white" />
                <span>LEVEL BERIKUTNYA!</span>
              </button>
            )}
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={onReplayLevel}
                className="toy-btn toy-btn-gold flex items-center justify-center gap-1.5 rounded-2xl py-2.5 text-sm font-black text-amber-950 cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" />
                <span>ULANGI LEVEL</span>
              </button>
              <button
                type="button"
                onClick={onGoHome}
                className="toy-btn toy-btn-blue flex items-center justify-center gap-1.5 rounded-2xl py-2.5 text-sm font-black text-white cursor-pointer"
              >
                <Home className="h-4 w-4" />
                <span>MENU</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
