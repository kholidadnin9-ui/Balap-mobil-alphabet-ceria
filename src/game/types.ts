export type GamePhase =
  | 'title'
  | 'countdown'
  | 'racing'
  | 'prayer'
  | 'paused'
  | 'victory'
  | 'alphabet'
  | 'levelComplete'
  | 'allComplete';

export type GameMode = 'race' | 'alphabet';

export type TrackId = 'meadow' | 'beach' | 'canyon';

export type CarId = 'kilat' | 'awan' | 'madu' | 'bintang';

export type SpeedMode = 'santai' | 'seru';

export type ControlStyle = 'arrows' | 'wheel';

export type CameraMode = 'normal' | 'close' | 'high';

export interface CarDefinition {
  id: CarId;
  name: string;
  number: string;
  tagline: string;
  bodyColor: string;
  secondaryColor: string;
  accentColor: string;
  rimColor: string;
  eyeColor: string;
  livery: 'lightning' | 'stripes' | 'starburst' | 'hearts';
  spoilerStyle: 'wing' | 'ducktail' | 'sport' | 'rounded';
  speedBonus: number;
  handlingBonus: number;
}

export interface TrackPoint {
  x: number;
  y: number;
  z: number;
}

export interface TrackDefinition {
  id: TrackId;
  name: string;
  badge: string;
  description: string;
  totalLaps: number;
  roadWidth: number;
  skyTop: string;
  skyMid: string;
  skyHorizon: string;
  fogColor: string;
  fogNear: number;
  fogFar: number;
  sunColor: string;
  groundColor: string;
  groundAccent: string;
  curbColorA: string;
  curbColorB: string;
  railColor: string;
  accentHex: string;
  waterColor?: string;
  waterLevel?: number;
  controlPoints: TrackPoint[];
  boostPositions: number[]; // normalized 0..1 spline s
}

export interface MiniMapCarDot {
  id: CarId;
  x: number; // normalized 0..100
  y: number; // normalized 0..100
  color: string;
  isPlayer: boolean;
}

export interface RaceStandingsEntry {
  id: CarId;
  name: string;
  color: string;
  position: number;
  isPlayer: boolean;
  stars: number;
}

export interface HudSnapshot {
  phase: GamePhase;
  countdownText: string; // '3', '2', '1', 'AYO!', ''
  speedKmh: number;
  lap: number;
  totalLaps: number;
  position: number;
  totalCars: number;
  stars: number;
  turboCharge: number; // 0..100
  turboActive: boolean;
  elapsedSeconds: number;
  bannerMessage: string;
  bannerKey: number;
  miniMapPath: string;
  miniMapDots: MiniMapCarDot[];
  curveHint: 'left' | 'right' | 'none';
  standings: RaceStandingsEntry[];
  gamepadConnected: boolean;
  mode: GameMode;
  alphabet: AlphabetHudState | null;
}

export interface GameSettings {
  speedMode: SpeedMode;
  autoGas: boolean;
  soundEnabled: boolean;
  musicEnabled: boolean;
  controlStyle: ControlStyle;
  cameraMode: CameraMode;
  showTouchControls: boolean;
}

export interface ExternalInputState {
  steerLeft: boolean;
  steerRight: boolean;
  wheelSteer: number | null; // -1..1 when dragging wheel
  gas: boolean;
  brake: boolean;
  turbo: boolean;
}

export interface AlphabetLevelDef {
  id: number;
  name: string;
  title: string;
  letters: string[];
  rangeLabel: string;
  color: string;
}

export interface AlphabetQuestion {
  target: string;
  options: [string, string, string];
  correctIndex: number;
}

export interface AlphabetHudState {
  levelIndex: number; // 0-based
  levelName: string;
  rangeLabel: string;
  questionIndex: number; // 1-based current question number
  questionCount: number;
  score: number;
  promptLetter: string; // revealed only when speech is unavailable
  speechAvailable: boolean;
  promptActive: boolean;
  options: string[]; // current gate's three letters (left, center, right)
  activeLane: number; // 0..2 lane the car is currently nearest to
  feedback: 'correct' | 'wrong' | null;
  feedbackText: string;
  feedbackKey: number;
  feedbackGateIndex: number; // gate index that was just answered for UI tint
  feedbackOptions: string[]; // letters shown on that gate
  feedbackChosenLane: number; // lane the child drove into
  feedbackCorrectLane: number; // correct option index
  levelStars: number[]; // best stars per level (length 5)
  totalStars: number;
  isLastLevel: boolean;
}
