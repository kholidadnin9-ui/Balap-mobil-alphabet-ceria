import React from 'react';
import { Play } from 'lucide-react';

interface PrayerOverlayProps {
  onStart: () => void;
  onBack: () => void;
}

export const PrayerOverlay: React.FC<PrayerOverlayProps> = ({ onStart, onBack }) => {
  return (
    <div className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-slate-950/55 backdrop-blur-md p-3 sm:p-5 safe-top safe-bottom">
      <div className="toy-panel animate-pop-bounce relative flex max-h-[94dvh] w-full max-w-xl flex-col items-center gap-2.5 overflow-y-auto rounded-[28px] border-4 border-amber-300 p-4 sm:p-6 text-center">
        {/* Small back link */}
        <button
          type="button"
          onClick={onBack}
          className="absolute left-4 top-4 rounded-full bg-sky-100 px-3 py-1 text-xs font-extrabold text-sky-800 border-2 border-white shadow-sm hover:bg-sky-200 cursor-pointer"
        >
          ← Menu
        </button>

        <div className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-4 py-1 text-xs sm:text-sm font-black text-emerald-800 border-2 border-emerald-300">
          <span>🕌</span>
          <span>Doa Sebelum Naik Kendaraan Darat</span>
        </div>

        <h2 className="font-display text-2xl sm:text-3xl font-black text-sky-900">
          Baca Doa Dulu Ya! ✨
        </h2>

        {/* Animated Arabic verses */}
        <div className="w-full rounded-2xl bg-gradient-to-b from-emerald-600 to-teal-700 p-3 sm:p-4 border-[3px] border-white shadow-lg text-white">
          <p className="font-arabic-doa animate-doa-fade text-2xl sm:text-3xl md:text-[30px] font-bold leading-[2.1] drop-shadow" dir="rtl" lang="ar">
            سُبْحٰنَ الَّذِيْ سَخَّرَ لَنَا هٰذَا وَمَا كُنَّا لَهٗ مُقْرِنِيْنَ ۙ وَاِنَّآ اِلٰى رَبِّنَا لَمُنْقَلِبُوْنَ
          </p>
        </div>

        {/* Exact requested meaning */}
        <div className="w-full rounded-2xl bg-sky-50/95 border-2 border-sky-200 px-3.5 py-2.5 text-left">
          <p className="text-[11px] sm:text-xs font-extrabold uppercase tracking-wider text-sky-600">
            Artinya:
          </p>
          <p className="mt-0.5 text-xs sm:text-sm font-bold leading-relaxed text-slate-800">
            Maha-suci (Allah) yang telah menundukkan semua ini bagi kami padahal kami sebelumnya tidak mampu menguasainya, dan sesungguhnya kami akan kembali kepada Tuhan kami.
          </p>
          <p className="mt-1 text-right text-xs font-extrabold text-emerald-700">
            (QS az-Zukhruf: 13-14)
          </p>
        </div>

        {/* Big bright START button — clicking dismisses prayer & begins race */}
        <button
          type="button"
          onClick={onStart}
          className="toy-btn toy-btn-green mt-1 flex w-full items-center justify-center gap-2 rounded-2xl px-5 py-3 sm:py-3.5 text-lg sm:text-xl font-black text-white text-stroke-dark cursor-pointer"
        >
          <Play className="h-6 w-6 fill-white" />
          <span>MULAI BALAPAN!</span>
        </button>
      </div>
    </div>
  );
};
