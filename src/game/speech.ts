import { INDONESIAN_LETTER_NAMES } from './alphabet';

/**
 * Mesin suara huruf bahasa Indonesia memakai Web Speech API.
 * Memilih suara berbahasa Indonesia (id-ID) bila tersedia, dengan fallback
 * yang tetap ramah untuk perangkat tanpa suara Indonesia.
 */
export class SpeechEngine {
  public available: boolean;

  constructor() {
    this.available =
      typeof window !== 'undefined' &&
      'speechSynthesis' in window &&
      typeof SpeechSynthesisUtterance !== 'undefined';

    if (this.available) {
      try {
        // Warm up the voice list so Indonesian voices are ready when needed.
        window.speechSynthesis.getVoices();
        window.speechSynthesis.addEventListener?.('voiceschanged', () => {
          window.speechSynthesis.getVoices();
        });
      } catch {
        // ignore
      }
    }
  }

  private pickVoice(): SpeechSynthesisVoice | null {
    if (!this.available) return null;
    try {
      const voices = window.speechSynthesis.getVoices();
      if (!voices || voices.length === 0) return null;
      return (
        voices.find((v) => v.lang.toLowerCase().startsWith('id')) ??
        voices.find((v) => v.lang.toLowerCase().startsWith('en')) ??
        voices[0]
      );
    } catch {
      return null;
    }
  }

  /** Mengucapkan nama huruf bahasa Indonesia, mis. "A" -> "a", "B" -> "Be'", "D" -> "De'". */
  public speakLetter(letter: string): void {
    let text = INDONESIAN_LETTER_NAMES[letter] ?? letter;
    const voice = this.pickVoice();
    const nonIndonesianVoice =
      voice !== null && !voice.lang.toLowerCase().startsWith('id');
    if (nonIndonesianVoice && letter === 'B') {
      // English TTS reads "Be'" as "bee/bi"; "beh" matches the intended "Be'" sound
      text = 'beh';
    } else if (nonIndonesianVoice && letter === 'D') {
      // English TTS reads "De'" as "dee/di"; "deh" matches the intended "De'" sound
      text = 'deh';
    }
    this.speak(text, 0.78, 1.15);
  }

  /** Mengucapkan kalimat pujian / koreksi singkat berbahasa Indonesia. */
  public speakPhrase(text: string): void {
    this.speak(text, 0.95, 1.1);
  }

  private speak(text: string, rate: number, pitch: number): void {
    if (!this.available) return;
    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'id-ID';
      u.rate = rate;
      u.pitch = pitch;
      u.volume = 1;
      const v = this.pickVoice();
      if (v) u.voice = v;
      window.speechSynthesis.speak(u);
    } catch {
      // ignore
    }
  }

  public stop(): void {
    if (!this.available) return;
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }

  /**
   * Unlock the speech audio session directly inside a user gesture (important
   * for iOS Safari). Speaks a silent space so the first real letter prompt works.
   */
  public prime(): void {
    if (!this.available) return;
    try {
      const u = new SpeechSynthesisUtterance(' ');
      u.volume = 0;
      u.lang = 'id-ID';
      window.speechSynthesis.speak(u);
    } catch {
      // ignore
    }
  }
}
