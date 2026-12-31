import { AlphabetLevelDef, AlphabetQuestion } from './types';

export const ALPHABET: string[] = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

// Nama huruf bahasa Indonesia (logat sekolah SD) untuk pengucapan yang tepat
export const INDONESIAN_LETTER_NAMES: Record<string, string> = {
  A: 'a',
  B: "Be'",
  C: 'ce',
  D: "De'",
  E: 'e',
  F: 'ef',
  G: 'ge',
  H: 'ha',
  I: 'i',
  J: 'je',
  K: 'ka',
  L: 'el',
  M: 'em',
  N: 'en',
  O: 'o',
  P: 'pe',
  Q: 'kiu',
  R: 'er',
  S: 'es',
  T: 'te',
  U: 'u',
  V: 've',
  W: 'we',
  X: 'eks',
  Y: 'ye',
  Z: 'zet',
};

// 5 level yang bersama-sama mencakup SELURUH huruf A sampai Z
export const ALPHABET_LEVELS: AlphabetLevelDef[] = [
  {
    id: 1,
    name: 'Level 1',
    title: 'A sampai E',
    letters: ['A', 'B', 'C', 'D', 'E'],
    rangeLabel: 'A – E',
    color: '#22c55e',
  },
  {
    id: 2,
    name: 'Level 2',
    title: 'F sampai J',
    letters: ['F', 'G', 'H', 'I', 'J'],
    rangeLabel: 'F – J',
    color: '#0ea5e9',
  },
  {
    id: 3,
    name: 'Level 3',
    title: 'K sampai O',
    letters: ['K', 'L', 'M', 'N', 'O'],
    rangeLabel: 'K – O',
    color: '#f59e0b',
  },
  {
    id: 4,
    name: 'Level 4',
    title: 'P sampai T',
    letters: ['P', 'Q', 'R', 'S', 'T'],
    rangeLabel: 'P – T',
    color: '#ec4899',
  },
  {
    id: 5,
    name: 'Level 5',
    title: 'U sampai Z',
    letters: ['U', 'V', 'W', 'X', 'Y', 'Z'],
    rangeLabel: 'U – Z',
    color: '#8b5cf6',
  },
];

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Membuat soal untuk satu level: setiap huruf pada level ditanyakan tepat sekali
 * (diacak urutannya). Pengecoh diambil dari huruf lain dalam level yang sama
 * agar anak belajar membedakan huruf-huruf yang mirip.
 */
export function generateLevelQuestions(level: AlphabetLevelDef): AlphabetQuestion[] {
  const targets = shuffle(level.letters);
  return targets.map((target) => {
    const others = shuffle(level.letters.filter((l) => l !== target));
    const distractors = others.slice(0, 2);
    const options = shuffle([target, ...distractors]) as [string, string, string];
    return {
      target,
      options,
      correctIndex: options.indexOf(target),
    };
  });
}

/** Bintang 1..3 berdasarkan jawaban benar (selalu minimal 1 bintang untuk menyemangati anak). */
export function starsForScore(score: number, total: number): number {
  if (total <= 0) return 1;
  if (score >= total) return 3;
  if (score >= Math.ceil(total * 0.6)) return 2;
  return 1;
}
