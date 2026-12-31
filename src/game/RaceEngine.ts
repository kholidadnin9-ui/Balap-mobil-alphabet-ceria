import * as THREE from 'three';
import { CARS, getCarById, getTrackById } from './catalog';
import { buildDisneyCar, BuiltCar } from './carBuilder';
import { ParticleSystem } from './particles';
import { SoundEngine } from './soundEngine';
import { buildTrack, BuiltTrack } from './trackSystem';
import { ALPHABET_LEVELS, generateLevelQuestions, starsForScore } from './alphabet';
import { AlphabetGate, AlphabetGateSystem, buildAlphabetGates, LANE_D } from './alphabetGates';
import { SpeechEngine } from './speech';
import {
  AlphabetHudState,
  AlphabetQuestion,
  CameraMode,
  CarDefinition,
  CarId,
  ExternalInputState,
  GameMode,
  GamePhase,
  GameSettings,
  HudSnapshot,
  MiniMapCarDot,
  RaceStandingsEntry,
  TrackId,
} from './types';

interface RacerState {
  def: CarDefinition;
  car: BuiltCar;
  isPlayer: boolean;
  s: number; // normalized 0..1 position along spline
  progress: number; // continuous lap + s progress (starts slightly < 0 before finish line or near 0)
  lap: number; // 1-based current lap
  finished: boolean;
  finishTime: number;
  d: number; // lateral offset (+ right, - left)
  dVel: number;
  speed: number; // world units / sec
  steer: number; // smoothed -1 (left) .. +1 (right)
  headingOffset: number; // visual yaw slip angle
  boostTimer: number;
  padCooldown: number;
  stars: number;
  hopY: number;
  hopVel: number;
  hopSquash: number;
  happyTimer: number;
  // AI fields
  aiTargetD: number;
  aiLaneTimer: number;
  aiSkill: number;
  aiDustTimer: number;
}

export class RaceEngine {
  private container: HTMLElement;
  private onHudUpdate: (snapshot: HudSnapshot) => void;
  public readonly sound = new SoundEngine();

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private sunLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private envRT: THREE.WebGLRenderTarget | null = null;

  private skyMesh: THREE.Mesh | null = null;
  private cloudsGroup = new THREE.Group();
  private cloudItems: Array<{ mesh: THREE.Group; speed: number; radius: number; angle: number; y: number }> = [];

  private builtTrack: BuiltTrack | null = null;
  private particles = new ParticleSystem();
  private racers: RacerState[] = [];

  private selectedCarId: CarId = 'kilat';
  private selectedTrackId: TrackId = 'meadow';
  private phase: GamePhase = 'title';
  private settings: GameSettings;

  // === Alphabet learning mode state ===
  private mode: GameMode = 'race';
  private speech = new SpeechEngine();
  private alphabetGates: AlphabetGateSystem | null = null;
  private alphabetQuestions: AlphabetQuestion[] = [];
  private alphabetLevelIndex = 0;
  private alphabetQuestionIdx = 0;
  private alphabetScore = 0;
  private alphabetLane = 1;
  private alphabetCompleteTimer = -1;
  private alphabetFeedback: 'correct' | 'wrong' | null = null;
  private alphabetFeedbackText = '';
  private alphabetFeedbackKey = 0;
  private alphabetFeedbackGateIndex = -1;
  private alphabetFeedbackOptions: string[] = [];
  private alphabetFeedbackChosenLane = -1;
  private alphabetFeedbackCorrectLane = -1;
  private alphabetFeedbackTimer = 0;
  private alphabetPromptActive = false;
  private alphabetLaneCooldown = 0;
  private alphabetSpeed = 27;
  private resultConfettiTimer = 0;
  private pausedFrom: GamePhase = 'racing';
  private levelStarsBest: number[] = [0, 0, 0, 0, 0];

  // Input state
  private keys = new Set<string>();
  private extInput: ExternalInputState = {
    steerLeft: false,
    steerRight: false,
    wheelSteer: null,
    gas: false,
    brake: false,
    turbo: false,
  };
  private turboRequested = false;
  private gamepadConnected = false;
  private prevGamepadHorn = false;
  private prevGamepadTurbo = false;

  // Race timers & HUD state
  private simTime = 0;
  private elapsedRaceTime = 0;
  private countdownTimer = 0;
  private lastCountdownStep = -1;
  private turboCharge = 60; // Start with welcoming generous turbo charge!
  private playerTurboActive = false;
  private bannerMessage = '';
  private bannerKey = 0;
  private bannerTimer = 0;
  private victoryConfettiTimer = 0;

  // Camera smoothing
  private camPos = new THREE.Vector3(0, 10, 150);
  private camLook = new THREE.Vector3(0, 2, 130);
  private camInitialized = false;
  private smoothFov = 58;
  private camShake = 0;

  // Loop management
  private rafId = 0;
  private lastFrameMs = 0;
  private hudEmitAccum = 0;
  private disposed = false;
  private isLowPowerMobile = false;

  private resizeObserver: ResizeObserver | null = null;
  private boundKeyDown: (e: KeyboardEvent) => void;
  private boundKeyUp: (e: KeyboardEvent) => void;
  private boundResize: () => void;
  private boundGamepadChange: () => void;

  constructor(
    container: HTMLElement,
    initialSettings: GameSettings,
    onHudUpdate: (snapshot: HudSnapshot) => void
  ) {
    this.container = container;
    this.settings = { ...initialSettings };
    this.onHudUpdate = onHudUpdate;

    this.isLowPowerMobile =
      /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) ||
      Math.min(window.innerWidth, window.innerHeight) < 700;

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.isLowPowerMobile ? 1.5 : 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.16;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const canvas = this.renderer.domElement;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    canvas.style.touchAction = 'none';
    this.container.appendChild(canvas);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(58, 16 / 9, 0.5, 950);

    // Warm sunlit Pixar-style lighting rig!
    this.hemiLight = new THREE.HemisphereLight(0x9be2ff, 0x70b858, 1.18);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff5d6, 2.25);
    this.sunLight.castShadow = true;
    const shadowRes = this.isLowPowerMobile ? 1024 : 2048;
    this.sunLight.shadow.mapSize.set(shadowRes, shadowRes);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 210;
    const d = 48;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.03;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Subtle cool-warm opposite rim light so glossy car curves sparkle cleanly
    this.rimLight = new THREE.DirectionalLight(0xbae6fd, 0.68);
    this.rimLight.position.set(-80, 45, -70);
    this.scene.add(this.rimLight);

    this.scene.add(this.cloudsGroup);
    this.scene.add(this.particles.group);

    this.buildClouds();
    this.loadWorld(this.selectedTrackId, this.selectedCarId);

    // Events
    this.boundKeyDown = this.handleKeyDown.bind(this);
    this.boundKeyUp = this.handleKeyUp.bind(this);
    this.boundResize = this.handleResize.bind(this);
    this.boundGamepadChange = this.checkGamepads.bind(this);

    window.addEventListener('keydown', this.boundKeyDown, { passive: false });
    window.addEventListener('keyup', this.boundKeyUp);
    window.addEventListener('resize', this.boundResize);
    window.addEventListener('orientationchange', this.boundResize);
    window.addEventListener('gamepadconnected', this.boundGamepadChange);
    window.addEventListener('gamepaddisconnected', this.boundGamepadChange);

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(this.container);
    }

    this.sound.setSoundEnabled(this.settings.soundEnabled);
    this.sound.setMusicEnabled(this.settings.musicEnabled);

    // Load best stars per alphabet level
    try {
      const raw = localStorage.getItem('balap_ceria_alpha_stars');
      if (raw) {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr)) {
          this.levelStarsBest = [0, 1, 2, 3, 4].map((i) => Number(arr[i]) || 0);
        }
      }
    } catch {
      // ignore
    }

    this.handleResize();
    this.lastFrameMs = performance.now();
    this.emitHud();
    this.loop(this.lastFrameMs);
  }

  private buildSunlitEnvironmentMap(skyTop: string, skyHorizon: string, groundColor: string): void {
    if (this.envRT) {
      this.envRT.dispose();
      this.envRT = null;
    }
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    pmrem.compileEquirectangularShader();

    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(skyHorizon);

    // Bright upper sky hemisphere dome
    const domeGeo = new THREE.SphereGeometry(50, 24, 16);
    const domeMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      uniforms: {
        uTop: { value: new THREE.Color(skyTop) },
        uHor: { value: new THREE.Color(skyHorizon) },
        uGround: { value: new THREE.Color(groundColor) },
      },
      vertexShader: `
        varying vec3 vPos;
        void main() {
          vPos = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uTop;
        uniform vec3 uHor;
        uniform vec3 uGround;
        varying vec3 vPos;
        void main() {
          float y = vPos.y;
          vec3 col = y >= 0.0
            ? mix(uHor, uTop, pow(y, 0.55))
            : mix(uHor, uGround, pow(-y, 0.45));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    envScene.add(new THREE.Mesh(domeGeo, domeMat));

    // Bright emissive sun & soft studio-style cloud light cards for gorgeous Pixar clearcoat highlights!
    const sunOrb = new THREE.Mesh(
      new THREE.SphereGeometry(7, 12, 10),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(4.5, 4.2, 3.3) })
    );
    sunOrb.position.set(22, 26, 18);
    envScene.add(sunOrb);

    const softCardMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.9, 2.0, 2.2) });
    for (const [cx, cy, cz, sx, sy] of [
      [-24, 18, 12, 20, 8],
      [6, 22, -26, 24, 9],
      [-14, 14, -18, 16, 6],
    ]) {
      const card = new THREE.Mesh(new THREE.PlaneGeometry(sx, sy), softCardMat);
      card.position.set(cx, cy, cz);
      card.lookAt(0, 0, 0);
      envScene.add(card);
    }

    this.envRT = pmrem.fromScene(envScene, 0.04);
    this.scene.environment = this.envRT.texture;

    domeGeo.dispose();
    domeMat.dispose();
    sunOrb.geometry.dispose();
    (sunOrb.material as THREE.Material).dispose();
    softCardMat.dispose();
    pmrem.dispose();
  }

  private buildSkyDome(skyTop: string, skyMid: string, skyHorizon: string, sunColor: string): void {
    if (this.skyMesh) {
      this.scene.remove(this.skyMesh);
      this.skyMesh.geometry.dispose();
      (this.skyMesh.material as THREE.Material).dispose();
      this.skyMesh = null;
    }

    const geo = new THREE.SphereGeometry(680, 32, 20);
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uTop: { value: new THREE.Color(skyTop) },
        uMid: { value: new THREE.Color(skyMid) },
        uHorizon: { value: new THREE.Color(skyHorizon) },
        uSunColor: { value: new THREE.Color(sunColor) },
        uSunDir: { value: new THREE.Vector3(0.55, 0.56, 0.62).normalize() },
      },
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uTop;
        uniform vec3 uMid;
        uniform vec3 uHorizon;
        uniform vec3 uSunColor;
        uniform vec3 uSunDir;
        varying vec3 vDir;
        void main() {
          float h = clamp(vDir.y, 0.0, 1.0);
          vec3 sky = mix(uHorizon, uMid, smoothstep(0.0, 0.28, h));
          sky = mix(sky, uTop, smoothstep(0.24, 0.85, h));

          float sunDot = max(dot(normalize(vDir), uSunDir), 0.0);
          // Warm dreamy Pixar sunlit halo
          sky += uSunColor * pow(sunDot, 10.0) * 0.28;
          sky += uSunColor * pow(sunDot, 180.0) * 0.85;
          float disc = smoothstep(0.9965, 0.9982, sunDot);
          sky = mix(sky, vec3(1.0, 0.99, 0.92), disc);

          gl_FragColor = vec4(sky, 1.0);
        }
      `,
    });
    this.skyMesh = new THREE.Mesh(geo, mat);
    this.scene.add(this.skyMesh);
  }

  private buildClouds(): void {
    const cloudMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.92,
      metalness: 0.0,
      emissive: 0xfff8eb,
      emissiveIntensity: 0.18,
    });
    const puffGeo = new THREE.SphereGeometry(8, 12, 10);

    for (let i = 0; i < 16; i++) {
      const cg = new THREE.Group();
      const puffs = 4 + (i % 3);
      for (let p = 0; p < puffs; p++) {
        const m = new THREE.Mesh(puffGeo, cloudMat);
        const angle = (p / puffs) * Math.PI * 2;
        const spread = p === 0 ? 0 : 6.5 + (p % 2) * 3.5;
        m.position.set(Math.cos(angle) * spread * 1.4, p === 0 ? 2.5 : 0, Math.sin(angle) * spread * 0.7);
        const sc = p === 0 ? 1.25 : 0.72 + ((p * 3 + i) % 4) * 0.14;
        m.scale.set(sc * 1.25, sc * 0.72, sc);
        cg.add(m);
      }
      const radius = 210 + (i % 4) * 65;
      const angle = (i / 16) * Math.PI * 2;
      const y = 78 + (i % 5) * 16;
      const scale = 0.85 + (i % 3) * 0.38;
      cg.scale.setScalar(scale);
      cg.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
      this.cloudsGroup.add(cg);
      this.cloudItems.push({
        mesh: cg,
        speed: 0.008 + (i % 4) * 0.003,
        radius,
        angle,
        y,
      });
    }
  }

  public loadWorld(trackId: TrackId, carId: CarId): void {
    this.selectedTrackId = trackId;
    this.selectedCarId = carId;
    this.clearAlphabetGates();

    // Clean up previous track
    if (this.builtTrack) {
      this.scene.remove(this.builtTrack.group);
      this.builtTrack.dispose();
      this.builtTrack = null;
    }

    const tDef = getTrackById(trackId);
    this.builtTrack = buildTrack(tDef);
    this.scene.add(this.builtTrack.group);

    this.scene.fog = new THREE.Fog(tDef.fogColor, tDef.fogNear, tDef.fogFar);
    this.scene.background = new THREE.Color(tDef.skyHorizon);
    this.sunLight.color.set(tDef.sunColor);
    this.hemiLight.groundColor.set(tDef.groundColor);
    this.buildSkyDome(tDef.skyTop, tDef.skyMid, tDef.skyHorizon, tDef.sunColor);
    this.buildSunlitEnvironmentMap(tDef.skyTop, tDef.skyHorizon, tDef.groundColor);

    this.rebuildCars(carId);
    this.particles.clear();
    this.camInitialized = false;
    this.emitHud();
  }

  public selectCar(carId: CarId): void {
    if (this.selectedCarId === carId) return;
    this.selectedCarId = carId;
    this.sound.playClick();
    this.rebuildCars(carId);
    // Give newly picked car a cute greeting hop & smile!
    const player = this.getPlayer();
    if (player) {
      player.hopVel = 6.2;
      player.happyTimer = 1.2;
    }
    this.emitHud();
  }

  public selectTrack(trackId: TrackId): void {
    if (this.selectedTrackId === trackId) return;
    this.sound.playClick();
    this.loadWorld(trackId, this.selectedCarId);
  }

  private rebuildCars(playerCarId: CarId): void {
    for (const r of this.racers) {
      this.scene.remove(r.car.root);
      r.car.dispose();
    }
    this.racers = [];

    const playerDef = getCarById(playerCarId);
    const rivalDefs = CARS.filter((c) => c.id !== playerCarId);
    const orderedDefs = [playerDef, ...rivalDefs];

    // Grid layout (on title screen, hero car sits at s=0.012 framed right in front of the Start/Finish gantry!)
    const gridOffsets: Array<{ s: number; d: number; skill: number }> = [
      { s: 0.988, d: -2.6, skill: 1.0 },
      { s: 0.989, d: 2.6, skill: 0.96 },
      { s: 0.981, d: -2.6, skill: 0.91 },
      { s: 0.982, d: 2.6, skill: 0.86 },
    ];

    orderedDefs.forEach((def, idx) => {
      const car = buildDisneyCar(def);
      this.scene.add(car.root);
      const slot = gridOffsets[idx];
      const isTitleHero = idx === 0 && this.phase === 'title';
      const initS = isTitleHero ? 0.012 : this.phase === 'title' ? (0.94 - idx * 0.06) : slot.s;
      const racer: RacerState = {
        def,
        car,
        isPlayer: idx === 0,
        s: initS,
        progress: slot.s - 1, // e.g. -0.012 just before crossing s=0 start line
        lap: 1,
        finished: false,
        finishTime: 0,
        d: isTitleHero ? 0 : slot.d,
        dVel: 0,
        speed: 0,
        steer: 0,
        headingOffset: 0,
        boostTimer: 0,
        padCooldown: 0,
        stars: 0,
        hopY: 0,
        hopVel: 0,
        hopSquash: 0,
        happyTimer: 0,
        aiTargetD: slot.d,
        aiLaneTimer: 1.5 + idx * 0.8,
        aiSkill: slot.skill,
        aiDustTimer: 0,
      };
      this.racers.push(racer);
      this.syncRacerTransform(racer);
    });
  }

  public startRace(): void {
    this.sound.unlock();
    this.sound.playClick();
    this.clearAlphabetGates();
    this.extInput.wheelSteer = null;
    this.turboRequested = false;
    if (!this.builtTrack) return;

    // Tampilkan pengingat doa naik kendaraan darat SEBELUM lomba dimulai
    this.preparePrayer();
    return;
  }

  public preparePrayer(): void {
    this.phase = 'prayer';
    this.sound.updateEngine(0, false, false);
    this.emitHud();
  }

  public confirmPrayerAndStart(): void {
    this.sound.unlock();
    this.sound.playClick();
    if (!this.builtTrack) return;

    this.builtTrack.resetStars();
    this.particles.clear();
    this.phase = 'countdown';
    this.countdownTimer = 3.35;
    this.lastCountdownStep = 4;
    this.elapsedRaceTime = 0;
    this.turboCharge = 65;
    this.playerTurboActive = false;
    this.turboRequested = false;
    this.bannerMessage = '';
    this.bannerTimer = 0;

    // Place all 4 cars neatly on the sunny starting grid!
    const gridSlots: Array<{ s: number; d: number }> = [
      { s: 0.988, d: -2.8 }, // player left-front
      { s: 0.989, d: 2.8 }, // rival 1 right-front
      { s: 0.981, d: -2.8 }, // rival 2 left-back
      { s: 0.982, d: 2.8 }, // rival 3 right-back
    ];
    this.racers.forEach((r, idx) => {
      const slot = gridSlots[idx];
      r.s = slot.s;
      r.progress = slot.s - 1;
      r.lap = 1;
      r.finished = false;
      r.finishTime = 0;
      r.d = slot.d;
      r.dVel = 0;
      r.speed = 0;
      r.steer = 0;
      r.headingOffset = 0;
      r.boostTimer = 0;
      r.padCooldown = 0;
      r.stars = 0;
      r.hopY = 0;
      r.hopVel = 0;
      r.hopSquash = 0;
      r.happyTimer = 0.4;
      r.aiTargetD = slot.d;
      this.syncRacerTransform(r);
    });

    this.emitHud();
  }

  public returnToTitle(): void {
    this.sound.playClick();
    this.clearAlphabetGates();
    this.phase = 'title';
    this.sound.updateEngine(0, false, false);
    this.particles.clear();
    this.builtTrack?.resetStars();

    // Put player car hero-centered right in front of the grand rainbow gantry for showcase orbit
    this.racers.forEach((r, idx) => {
      r.s = idx === 0 ? 0.012 : 0.94 - idx * 0.06;
      r.d = idx === 0 ? 0 : idx % 2 === 0 ? -4.4 : 4.4;
      r.speed = 0;
      r.steer = 0;
      r.headingOffset = 0;
      r.boostTimer = 0;
      r.hopY = 0;
      r.hopVel = 0;
      r.happyTimer = 0;
      this.syncRacerTransform(r);
    });
    this.camInitialized = false;
    this.emitHud();
  }

  public togglePause(): void {
    if (this.phase === 'racing' || this.phase === 'alphabet') {
      this.pausedFrom = this.phase;
      this.phase = 'paused';
      this.sound.playClick();
      this.sound.updateEngine(0, false, false);
      this.speech.stop();
      this.emitHud();
    } else if (this.phase === 'paused') {
      this.phase = this.pausedFrom === 'alphabet' ? 'alphabet' : 'racing';
      this.sound.playClick();
      this.lastFrameMs = performance.now();
      this.emitHud();
    }
  }

  public updateSettings(partial: Partial<GameSettings>): void {
    this.settings = { ...this.settings, ...partial };
    if (partial.soundEnabled !== undefined) {
      this.sound.setSoundEnabled(partial.soundEnabled);
    }
    if (partial.musicEnabled !== undefined) {
      this.sound.setMusicEnabled(partial.musicEnabled);
    }
  }

  public cycleCamera(): CameraMode {
    const order: CameraMode[] = ['normal', 'high', 'close'];
    const next = order[(order.indexOf(this.settings.cameraMode) + 1) % order.length];
    this.settings.cameraMode = next;
    this.sound.playClick();
    return next;
  }

  public setExternalInput(partial: Partial<ExternalInputState>): void {
    Object.assign(this.extInput, partial);
    if (partial.turbo) {
      this.sound.unlock();
      this.turboRequested = true;
    }
  }

  public triggerTurbo(): void {
    this.sound.unlock();
    this.turboRequested = true;
  }

  public triggerHornHop(): void {
    this.sound.unlock();
    this.sound.playHorn();
    const player = this.getPlayer();
    if (!player) return;
    if (player.hopY <= 0.12) {
      player.hopVel = 8.4;
      player.hopSquash = 1.0;
    }
    player.happyTimer = 1.4;
    if (this.phase === 'racing') {
      this.showBanner('TIN-TIN! 😊');
    }

    // Nearby AI rivals happily bounce & smile back at the child!
    for (const r of this.racers) {
      if (r.isPlayer) continue;
      const dist = r.car.root.position.distanceTo(player.car.root.position);
      if (dist < 32) {
        if (r.hopY <= 0.15) r.hopVel = 6.8;
        r.happyTimer = 1.4;
      }
    }
  }

  // =====================================================================
  //  ALPHABET LEARNING MODE (endless-runner style, 3 letter gantries)
  // =====================================================================

  public getMode(): GameMode {
    return this.mode;
  }

  public setMode(mode: GameMode): void {
    this.mode = mode;
    if (mode === 'race') {
      this.clearAlphabetGates();
    }
    this.speech.stop();
    this.emitHud();
  }

  private clearAlphabetGates(): void {
    if (this.alphabetGates) {
      this.scene.remove(this.alphabetGates.group);
      this.alphabetGates.dispose();
      this.alphabetGates = null;
    }
    this.speech.stop();
  }

  private nearestLane(d: number): number {
    let best = 0;
    let bestDist = Infinity;
    LANE_D.forEach((ld, i) => {
      const dist = Math.abs(d - ld);
      if (dist < bestDist) {
        bestDist = dist;
        best = i;
      }
    });
    return best;
  }

  public startAlphabetLevel(levelIndex: number): void {
    this.sound.unlock();
    this.sound.playClick();
    this.speech.prime();
    this.clearAlphabetGates();
    this.extInput.wheelSteer = null;
    this.turboRequested = false;
    this.mode = 'alphabet';
    this.alphabetLevelIndex = Math.max(0, Math.min(ALPHABET_LEVELS.length - 1, levelIndex));
    const level = ALPHABET_LEVELS[this.alphabetLevelIndex];
    this.alphabetQuestions = generateLevelQuestions(level);
    if (!this.builtTrack) return;

    this.alphabetGates = buildAlphabetGates(this.builtTrack, this.alphabetQuestions);
    this.scene.add(this.alphabetGates.group);

    this.alphabetQuestionIdx = 0;
    this.alphabetScore = 0;
    this.alphabetLane = 1;
    this.alphabetCompleteTimer = -1;
    this.alphabetFeedback = null;
    this.alphabetFeedbackText = '';
    this.alphabetFeedbackGateIndex = -1;
    this.alphabetFeedbackOptions = [];
    this.alphabetFeedbackChosenLane = -1;
    this.alphabetFeedbackCorrectLane = -1;
    this.alphabetFeedbackTimer = 0;
    this.alphabetPromptActive = false;
    this.alphabetLaneCooldown = 0;
    this.resultConfettiTimer = 0;
    this.phase = 'alphabet';
    this.camInitialized = false;
    this.particles.clear();

    const player = this.getPlayer();
    if (player) {
      player.s = 0.02;
      player.progress = 0.02;
      player.d = 0;
      player.dVel = 0;
      player.speed = 0;
      player.steer = 0;
      player.headingOffset = 0;
      player.hopY = 0;
      player.hopVel = 0;
      player.happyTimer = 0.6;
      player.finished = false;
      player.lap = 1;
      this.syncRacerTransform(player);
    }
    this.racers.forEach((r, idx) => {
      if (idx === 0) return;
      r.s = 0.985 - idx * 0.012;
      r.progress = r.s - 1;
      r.d = idx % 2 === 0 ? -4.6 : 4.6;
      r.speed = 0;
      r.steer = 0;
      r.headingOffset = 0;
      r.hopY = 0;
      r.hopVel = 0;
      r.happyTimer = 0;
      this.syncRacerTransform(r);
    });
    this.emitHud();
  }

  public stepAlphabetLane(dir: -1 | 1): void {
    if (this.phase !== 'alphabet') return;
    const next = Math.max(0, Math.min(2, this.alphabetLane + dir));
    if (next !== this.alphabetLane) {
      this.alphabetLane = next;
      this.sound.playClick();
    }
  }

  public replayAlphabetPrompt(): void {
    if (this.phase !== 'alphabet' || !this.alphabetGates) return;
    const gate = this.alphabetGates.gates[this.alphabetQuestionIdx];
    if (gate && !gate.resolved) {
      this.speech.speakLetter(gate.question.target);
      this.showBanner('Dengar lagi! 🔊');
    }
  }

  public nextAlphabetLevel(): void {
    this.startAlphabetLevel(Math.min(ALPHABET_LEVELS.length - 1, this.alphabetLevelIndex + 1));
  }

  public replayAlphabetLevel(): void {
    this.startAlphabetLevel(this.alphabetLevelIndex);
  }

  public exitAlphabetToTitle(): void {
    this.clearAlphabetGates();
    this.returnToTitle();
  }

  private resolveAlphabetGate(gate: AlphabetGate): void {
    gate.resolved = true;
    const player = this.getPlayer();
    if (!player) return;
    const nearest = this.nearestLane(player.d);
    const correct = nearest === gate.question.correctIndex;
    const target = gate.question.target;

    // Warnai 3 papan di gapura: hijau untuk benar, merah untuk salah pilihan
    const gateIdx = this.alphabetQuestionIdx;
    this.alphabetGates?.markGateAnswer(gateIdx, nearest, gate.question.correctIndex);
    this.alphabetFeedbackGateIndex = gateIdx;
    this.alphabetFeedbackOptions = [...gate.question.options];
    this.alphabetFeedbackChosenLane = nearest;
    this.alphabetFeedbackCorrectLane = gate.question.correctIndex;
    this.alphabetFeedbackTimer = 2.1;

    if (correct) {
      this.alphabetScore++;
      this.alphabetFeedback = 'correct';
      this.alphabetFeedbackText = `BAROKALLAHU! ✨ HEBAT! ITU HURUF ${target}!`;
      player.happyTimer = 2.2;
      player.hopVel = Math.max(player.hopVel, 5.5);
      this.sound.playStar();
      this.speech.speakPhrase(`Barokallahu! Hebat! Huruf ${target}!`);
      this.particles.emitStarBurst(
        player.car.root.position.clone().add(new THREE.Vector3(0, 2, 0))
      );
      this.particles.emitConfettiBurst(
        player.car.root.position.clone().add(new THREE.Vector3(0, 4, 0)),
        28,
        10
      );
    } else {
      this.alphabetFeedback = 'wrong';
      this.alphabetFeedbackText = `Tetap semangat, coba lagi ya! Yang benar huruf ${target}!`;
      player.happyTimer = 0.9;
      this.sound.playBoing();
      this.speech.speakPhrase(`Tetap semangat, coba lagi ya! Yang benar huruf ${target}!`);
    }
    this.alphabetFeedbackKey++;
    this.alphabetPromptActive = false;
    this.alphabetQuestionIdx++;
    if (this.alphabetQuestionIdx >= this.alphabetGates!.gates.length) {
      this.alphabetCompleteTimer = 2.2;
    }
    this.emitHud();
  }

  private finishAlphabetLevel(): void {
    const total = this.alphabetQuestions.length;
    const stars = starsForScore(this.alphabetScore, total);
    if (stars > this.levelStarsBest[this.alphabetLevelIndex]) {
      this.levelStarsBest[this.alphabetLevelIndex] = stars;
      try {
        localStorage.setItem('balap_ceria_alpha_stars', JSON.stringify(this.levelStarsBest));
      } catch {
        // ignore
      }
    }
    this.speech.stop();
    this.sound.playVictory();
    const player = this.getPlayer();
    if (player) {
      player.happyTimer = 99;
      this.particles.emitConfettiBurst(
        player.car.root.position.clone().add(new THREE.Vector3(0, 4, 0)),
        70,
        14
      );
    }
    this.phase =
      this.alphabetLevelIndex >= ALPHABET_LEVELS.length - 1 ? 'allComplete' : 'levelComplete';
    this.camInitialized = false;
    this.resultConfettiTimer = 0.4;
    this.emitHud();
  }

  private stepAlphabet(dt: number): void {
    const track = this.builtTrack;
    const player = this.getPlayer();
    if (!track || !player || !this.alphabetGates) return;
    const gates = this.alphabetGates.gates;

    // Gamepad lane stepping (with cooldown so holding doesn't skip lanes)
    this.alphabetLaneCooldown = Math.max(0, this.alphabetLaneCooldown - dt);
    const gp = this.readGamepad();
    if (this.alphabetLaneCooldown <= 0) {
      if (gp.steer < -0.6) {
        this.stepAlphabetLane(-1);
        this.alphabetLaneCooldown = 0.3;
      } else if (gp.steer > 0.6) {
        this.stepAlphabetLane(1);
        this.alphabetLaneCooldown = 0.3;
      }
    }

    // Endless-runner auto forward motion
    const completing = this.alphabetCompleteTimer >= 0;
    const targetSpeed = completing ? 0 : this.alphabetSpeed;
    player.speed = THREE.MathUtils.lerp(player.speed, targetSpeed, Math.min(1, dt * 2.2));
    const ds = (player.speed * dt) / track.totalLength;
    player.progress += ds;
    player.s = ((player.progress % 1) + 1) % 1;

    // Lateral lane control (arrows step lanes; drag-wheel steers continuously)
    let targetD: number;
    if (this.extInput.wheelSteer !== null) {
      targetD = THREE.MathUtils.clamp(this.extInput.wheelSteer * 5.4, -6.4, 6.4);
      this.alphabetLane = this.nearestLane(player.d);
    } else {
      targetD = LANE_D[this.alphabetLane];
    }
    const prevD = player.d;
    player.d = THREE.MathUtils.lerp(player.d, targetD, Math.min(1, dt * 6.5));
    const dVel = (player.d - prevD) / Math.max(dt, 0.0001);
    player.steer = THREE.MathUtils.clamp(dVel / 14, -1, 1);
    player.headingOffset = THREE.MathUtils.lerp(
      player.headingOffset,
      -player.steer * 0.14,
      Math.min(1, dt * 8)
    );

    // Move the car along the winding track every frame
    this.syncRacerTransform(player);

    // Drift dust when carving lanes
    if (Math.abs(player.steer) > 0.5 && player.speed > 12 && Math.random() < dt * 14) {
      const smp = track.sampleAtS(player.s);
      const rear = player.car.root.position.clone().addScaledVector(smp.tangent, -2);
      this.particles.emitDust(rear, 1);
    }

    this.stepHopPhysics(player, dt);
    player.car.updateVisuals({
      dt,
      time: this.simTime,
      speed: player.speed,
      steerAngle: player.steer,
      isBoosting: false,
      isBraking: false,
      hopHeight: player.hopY,
      hopSquash: player.hopSquash,
      happyTimer: player.happyTimer,
    });

    // Parked rivals smile & idle
    for (let i = 1; i < this.racers.length; i++) {
      const r = this.racers[i];
      this.stepHopPhysics(r, dt);
      r.car.updateVisuals({
        dt,
        time: this.simTime,
        speed: 0,
        steerAngle: Math.sin(this.simTime * 1.5 + i) * 0.2,
        isBoosting: false,
        isBraking: false,
        hopHeight: r.hopY,
        hopSquash: r.hopSquash,
        happyTimer: r.happyTimer,
      });
    }

    this.alphabetGates.update(dt, this.simTime);
    if (this.alphabetFeedbackTimer > 0) {
      this.alphabetFeedbackTimer -= dt;
      if (this.alphabetFeedbackTimer <= 0) {
        this.alphabetFeedback = null;
        this.alphabetFeedbackGateIndex = -1;
      }
    }
    this.sound.updateEngine(player.speed / 40, true, false);

    // Current gate: prompt audio when approaching, evaluate when crossing
    const gate = gates[this.alphabetQuestionIdx];
    if (gate && !gate.resolved) {
      const distUnits = (gate.s - player.progress) * track.totalLength;
      if (!gate.prompted && distUnits <= this.alphabetGates.promptDistance) {
        gate.prompted = true;
        this.alphabetPromptActive = true;
        this.speech.speakLetter(gate.question.target);
        this.showBanner('Dengar hurufnya! 🔊');
      }
      if (player.progress >= gate.s) {
        this.resolveAlphabetGate(gate);
      }
    }

    // Completion countdown
    if (this.alphabetCompleteTimer >= 0) {
      this.alphabetCompleteTimer -= dt;
      if (this.alphabetCompleteTimer <= 0) {
        this.alphabetCompleteTimer = -1;
        this.finishAlphabetLevel();
      }
    }

    this.updateAlphabetCamera(dt);
  }

  private updateAlphabetCamera(dt: number): void {
    const player = this.getPlayer();
    if (!player || !this.builtTrack) return;
    const smp = this.builtTrack.sampleAtS(player.s);
    const ahead = this.builtTrack.sampleAtS(player.s + 0.03);
    const carPos = player.car.root.position;
    const isPortrait = this.camera.aspect < 0.85;
    let backDist = 13.2;
    let upHeight = 7.6;
    const lookAhead = 24;
    const baseFov = isPortrait ? 70 : 60;
    if (isPortrait) {
      backDist += 2.5;
      upHeight += 1.6;
    }
    const desiredPos = carPos
      .clone()
      .addScaledVector(smp.tangent, -backDist)
      .addScaledVector(smp.right, player.steer * 0.6);
    desiredPos.y = carPos.y + upHeight;
    const lookPt = carPos
      .clone()
      .lerp(ahead.pos.clone().addScaledVector(ahead.right, player.d * 0.4), 0.6)
      .addScaledVector(smp.tangent, lookAhead * 0.3);
    lookPt.y = Math.max(carPos.y + 2.2, ahead.pos.y + 3.2);

    if (!this.camInitialized) {
      this.camPos.copy(desiredPos);
      this.camLook.copy(lookPt);
      this.camInitialized = true;
    } else {
      this.camPos.lerp(desiredPos, Math.min(1, dt * 6));
      this.camLook.lerp(lookPt, Math.min(1, dt * 8));
    }
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);
    this.setFov(baseFov, dt);
  }

  private stepAlphabetResult(dt: number): void {
    const player = this.getPlayer();
    if (!player || !this.builtTrack) return;
    player.speed = THREE.MathUtils.lerp(player.speed, 0, Math.min(1, dt * 3));
    if (player.hopY <= 0.01 && Math.sin(this.simTime * 4) > 0.9) {
      player.hopVel = 6;
    }
    this.stepHopPhysics(player, dt);
    this.syncRacerTransform(player);
    player.car.updateVisuals({
      dt,
      time: this.simTime,
      speed: player.speed,
      steerAngle: Math.sin(this.simTime * 3) * 0.4,
      isBoosting: false,
      isBraking: false,
      hopHeight: player.hopY,
      hopSquash: player.hopSquash,
      happyTimer: 5,
      forceMood: 'happy',
    });
    if (this.alphabetGates) this.alphabetGates.update(dt, this.simTime);

    this.resultConfettiTimer -= dt;
    if (this.resultConfettiTimer <= 0) {
      this.resultConfettiTimer = 1.3;
      this.particles.emitConfettiBurst(
        player.car.root.position.clone().add(new THREE.Vector3(0, 4, 0)),
        30,
        10
      );
    }

    const target = player.car.root.position;
    const isPortrait = this.camera.aspect < 0.85;
    const rad = isPortrait ? 11.5 : 9.5;
    const angle = this.simTime * 0.6;
    const desiredPos = new THREE.Vector3(
      target.x + Math.cos(angle) * rad,
      target.y + 3.8,
      target.z + Math.sin(angle) * rad
    );
    const desiredLook = new THREE.Vector3(target.x, target.y + 1.3, target.z);
    this.camPos.lerp(desiredPos, Math.min(1, dt * 3.8));
    this.camLook.lerp(desiredLook, Math.min(1, dt * 4.8));
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);
    this.setFov(isPortrait ? 58 : 50, dt);
  }

  private showBanner(msg: string): void {
    this.bannerMessage = msg;
    this.bannerKey++;
    this.bannerTimer = 1.45;
  }

  private getPlayer(): RacerState | undefined {
    return this.racers[0];
  }

  private handleKeyDown(e: KeyboardEvent): void {
    const code = e.code;
    if (
      ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(code)
    ) {
      e.preventDefault();
    }
    this.sound.unlock();
    this.keys.add(code);

    if (code === 'Space' && !e.repeat) {
      this.turboRequested = true;
    }
    if ((code === 'KeyH' || code === 'ShiftLeft' || code === 'ShiftRight') && !e.repeat) {
      this.triggerHornHop();
    }
    if ((code === 'Escape' || code === 'KeyP') && !e.repeat) {
      if (
        this.phase === 'racing' ||
        this.phase === 'alphabet' ||
        this.phase === 'paused'
      ) {
        this.togglePause();
      }
    }
    if (code === 'KeyC' && !e.repeat && this.phase === 'racing') {
      this.cycleCamera();
    }
    // Alphabet mode keyboard controls
    if (this.phase === 'alphabet' && !e.repeat) {
      if (code === 'ArrowLeft' || code === 'KeyA') {
        this.stepAlphabetLane(-1);
      } else if (code === 'ArrowRight' || code === 'KeyD') {
        this.stepAlphabetLane(1);
      } else if (code === 'Space') {
        this.replayAlphabetPrompt();
      }
    }
  }

  private handleKeyUp(e: KeyboardEvent): void {
    this.keys.delete(e.code);
  }

  private checkGamepads(): void {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    this.gamepadConnected = Array.from(pads).some((p) => p !== null);
  }

  private readGamepad(): { steer: number; gas: boolean; brake: boolean; turbo: boolean; horn: boolean } {
    if (!navigator.getGamepads) {
      return { steer: 0, gas: false, brake: false, turbo: false, horn: false };
    }
    const pads = navigator.getGamepads();
    let activePad: Gamepad | null = null;
    for (const p of pads) {
      if (p) {
        activePad = p;
        break;
      }
    }
    this.gamepadConnected = activePad !== null;
    if (!activePad) {
      return { steer: 0, gas: false, brake: false, turbo: false, horn: false };
    }
    let steer = activePad.axes[0] ?? 0;
    if (Math.abs(steer) < 0.14) steer = 0;
    if (activePad.buttons[14]?.pressed) steer = -1;
    if (activePad.buttons[15]?.pressed) steer = 1;
    const gas = Boolean(activePad.buttons[7]?.pressed || activePad.buttons[0]?.pressed);
    const brake = Boolean(activePad.buttons[6]?.pressed);
    const turbo = Boolean(activePad.buttons[2]?.pressed || activePad.buttons[5]?.pressed || activePad.buttons[0]?.pressed && this.settings.autoGas);
    const horn = Boolean(activePad.buttons[1]?.pressed || activePad.buttons[3]?.pressed);

    if (horn && !this.prevGamepadHorn) {
      this.triggerHornHop();
    }
    if (turbo && !this.prevGamepadTurbo) {
      this.turboRequested = true;
    }
    this.prevGamepadHorn = horn;
    this.prevGamepadTurbo = turbo;
    return { steer, gas, brake, turbo, horn };
  }

  private handleResize(): void {
    if (this.disposed) return;
    const w = Math.max(1, this.container.clientWidth || window.innerWidth);
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  private loop = (nowMs: number): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.loop);

    const rawDt = (nowMs - this.lastFrameMs) / 1000;
    this.lastFrameMs = nowMs;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));

    if (this.phase !== 'paused') {
      this.stepSimulation(dt);
    }

    this.renderer.render(this.scene, this.camera);

    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.065) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }
  };

  private stepSimulation(dt: number): void {
    this.simTime += dt;
    if (!this.builtTrack) return;

    // Gentle cloud drift
    for (const c of this.cloudItems) {
      c.angle += c.speed * dt;
      c.mesh.position.set(Math.cos(c.angle) * c.radius, c.y, Math.sin(c.angle) * c.radius);
    }

    this.builtTrack.updateAnimated(dt, this.simTime);
    this.particles.update(dt);

    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) this.bannerMessage = '';
    }

    if (this.camShake > 0) {
      this.camShake = Math.max(0, this.camShake - dt * 2.8);
    }

    // Phase-specific simulation
    if (this.phase === 'title' || this.phase === 'prayer') {
      this.stepTitleShowcase(dt);
    } else if (this.phase === 'countdown') {
      this.stepCountdown(dt);
    } else if (this.phase === 'racing') {
      this.stepRacing(dt);
    } else if (this.phase === 'alphabet') {
      this.stepAlphabet(dt);
    } else if (this.phase === 'levelComplete' || this.phase === 'allComplete') {
      this.stepAlphabetResult(dt);
    } else if (this.phase === 'victory') {
      this.stepVictory(dt);
    }

    // Update dynamic follow shadow camera centered on player car
    const player = this.getPlayer();
    if (player) {
      const pp = player.car.root.position;
      this.sunLight.position.set(pp.x + 56, pp.y + 72, pp.z + 48);
      this.sunLight.target.position.copy(pp);
      this.sunLight.target.updateMatrixWorld();
    }
  }

  private stepHopPhysics(r: RacerState, dt: number): void {
    if (r.hopY > 0 || r.hopVel > 0) {
      r.hopY += r.hopVel * dt;
      r.hopVel -= 26 * dt;
      if (r.hopY <= 0) {
        r.hopY = 0;
        r.hopVel = 0;
        r.hopSquash = -0.65; // cute squash on landing!
        this.particles.emitDust(r.car.root.position, 2);
      } else {
        r.hopSquash = THREE.MathUtils.lerp(r.hopSquash, Math.min(0.8, r.hopVel * 0.09), Math.min(1, dt * 12));
      }
    } else {
      r.hopSquash = THREE.MathUtils.lerp(r.hopSquash, 0, Math.min(1, dt * 11));
    }
    if (r.happyTimer > 0) r.happyTimer = Math.max(0, r.happyTimer - dt);
  }

  private stepTitleShowcase(dt: number): void {
    const player = this.getPlayer();
    if (!player || !this.builtTrack) return;

    this.stepHopPhysics(player, dt);
    const gaze = Math.sin(this.simTime * 0.95) * 0.65;
    player.car.updateVisuals({
      dt,
      time: this.simTime,
      speed: 0,
      steerAngle: gaze * 0.45,
      isBoosting: false,
      isBraking: false,
      hopHeight: player.hopY,
      hopSquash: player.hopSquash,
      happyTimer: player.happyTimer,
    });

    // Background rivals idle playfully and look around!
    for (let i = 1; i < this.racers.length; i++) {
      const r = this.racers[i];
      this.stepHopPhysics(r, dt);
      r.s = (r.s + (15 * dt) / this.builtTrack.totalLength) % 1;
      const laneSide = i % 2 === 0 ? -1 : 1;
      r.d = laneSide * (4.8 + Math.sin(this.simTime * 0.7 + i * 2) * 1.1);
      this.syncRacerTransform(r);
      r.car.updateVisuals({
        dt,
        time: this.simTime,
        speed: 14,
        steerAngle: Math.cos(this.simTime * 0.6 + i * 2) * 0.2,
        isBoosting: false,
        isBraking: false,
        hopHeight: r.hopY,
        hopSquash: r.hopSquash,
        happyTimer: 0,
      });
    }

    // Sweeping front-3/4 Disney hero orbit camera showcasing the eyes & smiling grille!
    const target = player.car.root.position;
    const isPortrait = this.camera.aspect < 0.85;
    const dist = isPortrait ? 10.2 : 8.1;
    const height = isPortrait ? 3.3 : 2.75;
    // Slowly sway across the cute front 3/4 view so the smiling face, eyes & rainbow gantry shine!
    const smp = this.builtTrack.sampleAtS(player.s);
    const baseAngle = Math.atan2(smp.tangent.z, smp.tangent.x);
    const sway = Math.sin(this.simTime * 0.32 + 0.5) * 0.62;
    const camAngle = baseAngle + sway;

    const desiredPos = new THREE.Vector3(
      target.x + Math.cos(camAngle) * dist,
      target.y + height + Math.sin(this.simTime * 0.5) * 0.22,
      target.z + Math.sin(camAngle) * dist
    );
    // Look slightly low so the hero car rests comfortably above the bottom picker dock
    const desiredLook = new THREE.Vector3(
      target.x,
      target.y + (isPortrait ? 0.45 : 0.62),
      target.z
    );

    if (!this.camInitialized) {
      this.camPos.copy(desiredPos);
      this.camLook.copy(desiredLook);
      this.camInitialized = true;
    } else {
      this.camPos.lerp(desiredPos, Math.min(1, dt * 4.2));
      this.camLook.lerp(desiredLook, Math.min(1, dt * 5.0));
    }

    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);
    this.setFov(isPortrait ? 56 : 48, dt);
    this.sound.updateEngine(0, false, false);
  }

  private stepCountdown(dt: number): void {
    if (!this.builtTrack) return;
    this.countdownTimer -= dt;
    const step = Math.ceil(this.countdownTimer);
    if (step !== this.lastCountdownStep && step >= 0 && step <= 3) {
      this.lastCountdownStep = step;
      if (step === 0) {
        this.sound.playCountdown(true);
        this.phase = 'racing';
        this.showBanner('AYO MELESAT! 🚀');
        // Joyful launch dust & little bounce for all 4 cars!
        for (const r of this.racers) {
          r.hopVel = 3.6;
          r.happyTimer = 0.8;
          this.particles.emitDust(r.car.root.position, 4);
        }
        this.emitHud();
      } else {
        this.sound.playCountdown(false);
        const p = this.getPlayer();
        if (p) {
          p.hopSquash = -0.35; // rev crouch!
          this.particles.emitDust(p.car.root.position, 2);
        }
        this.emitHud();
      }
    }

    for (const r of this.racers) {
      this.stepHopPhysics(r, dt);
      r.car.updateVisuals({
        dt,
        time: this.simTime,
        speed: 0,
        steerAngle: Math.sin(this.simTime * 2.5 + (r.isPlayer ? 0 : 1.5)) * 0.25,
        isBoosting: false,
        isBraking: false,
        hopHeight: r.hopY,
        hopSquash: r.hopSquash,
        happyTimer: r.happyTimer,
        forceMood: this.countdownTimer < 0.7 ? 'excited' : undefined,
      });
    }

    this.updateChaseCamera(dt, false);
    this.sound.updateEngine(0.25 + (3 - Math.max(0, this.countdownTimer)) * 0.14, true, false);
  }

  private stepRacing(dt: number): void {
    const track = this.builtTrack;
    if (!track) return;

    this.elapsedRaceTime += dt;
    const gp = this.readGamepad();
    const isSantai = this.settings.speedMode === 'santai';

    const player = this.getPlayer()!;
    const totalLaps = track.def.totalLaps;

    // Gentle passive turbo recharge so a 6-year-old ALWAYS gets to tap TURBO often!
    if (!this.playerTurboActive) {
      this.turboCharge = Math.min(100, this.turboCharge + dt * (isSantai ? 7.0 : 5.5));
    }

    // Activate TURBO when requested and >= 35% charge
    if (this.turboRequested) {
      this.turboRequested = false;
      if (!this.playerTurboActive && this.turboCharge >= 35) {
        this.playerTurboActive = true;
        player.boostTimer = Math.max(player.boostTimer, 1.5 + (this.turboCharge / 100) * 1.4);
        this.sound.playBoost();
        this.camShake = 0.35;
        this.showBanner('TURBO!! ⚡');
      }
    }

    // Update each racer
    for (const r of this.racers) {
      const smp = track.sampleAtS(r.s);
      if (r.padCooldown > 0) r.padCooldown = Math.max(0, r.padCooldown - dt);

      if (r.isPlayer) {
        // Combine keyboard, touch arrow buttons, touch drag wheel, and gamepad
        let targetSteer = 0;
        const leftHeld = this.keys.has('ArrowLeft') || this.keys.has('KeyA') || this.extInput.steerLeft;
        const rightHeld = this.keys.has('ArrowRight') || this.keys.has('KeyD') || this.extInput.steerRight;

        if (this.extInput.wheelSteer !== null) {
          targetSteer = THREE.MathUtils.clamp(this.extInput.wheelSteer, -1, 1);
        } else if (Math.abs(gp.steer) > 0.05) {
          targetSteer = gp.steer;
        } else {
          if (leftHeld) targetSteer -= 1;
          if (rightHeld) targetSteer += 1;
        }

        const keyGas = this.keys.has('ArrowUp') || this.keys.has('KeyW') || this.extInput.gas || gp.gas;
        const keyBrake = this.keys.has('ArrowDown') || this.keys.has('KeyS') || this.extInput.brake || gp.brake;
        const gasOn = this.settings.autoGas ? !keyBrake : keyGas;
        const isBraking = keyBrake;

        const baseMaxSpeed = (isSantai ? 44 : 58) * r.def.speedBonus;
        const isBoosting = r.boostTimer > 0;
        if (isBoosting) {
          r.boostTimer -= dt;
          if (this.playerTurboActive) {
            this.turboCharge = Math.max(0, this.turboCharge - dt * 36);
            if (r.boostTimer <= 0 || this.turboCharge <= 0) {
              this.playerTurboActive = false;
            }
          }
        }

        const targetMax = isBoosting ? baseMaxSpeed * 1.42 : baseMaxSpeed;
        const accel = isBoosting ? 58 : isSantai ? 24 : 30;

        if (isBraking) {
          r.speed = Math.max(8, r.speed - 36 * dt);
        } else if (gasOn) {
          if (r.speed < targetMax) {
            r.speed = Math.min(targetMax, r.speed + accel * dt);
          } else {
            // Smooth gentle coast-down from boost
            r.speed = THREE.MathUtils.lerp(r.speed, targetMax, Math.min(1, dt * 3.0));
          }
        } else {
          r.speed = Math.max(0, r.speed - 14 * dt);
        }

        // Smooth responsive steering
        r.steer = THREE.MathUtils.lerp(r.steer, targetSteer, Math.min(1, dt * 11));

        const steerStrength = (isSantai ? 20.5 : 24.5) * r.def.handlingBonus;
        const speedFactor = THREE.MathUtils.clamp(r.speed / 22, 0.25, 1.15);

        // Mild playful centrifugal drift push on sharp winding curves (gentle for 6yo!)
        const driftPush = -smp.curvature * r.speed * (isSantai ? 1.8 : 3.2);

        // Comforting gentle curve assist in Santai mode if child isn't actively steering opposite
        let assist = 0;
        if (isSantai && Math.abs(targetSteer) < 0.08) {
          // Gently steer back toward road interior when drifting near outer wall
          if (Math.abs(r.d) > track.roadHalfWidth * 0.58) {
            assist = -Math.sign(r.d) * (Math.abs(r.d) - track.roadHalfWidth * 0.58) * 2.1;
          }
        }

        const desiredDVel = r.steer * steerStrength * speedFactor + driftPush + assist;
        r.dVel = THREE.MathUtils.lerp(r.dVel, desiredDVel, Math.min(1, dt * 9));
        r.d += r.dVel * dt;

        // Soft cushioned bounce off colorful guardrails — NEVER flips or gets stuck!
        if (Math.abs(r.d) > track.maxLateral) {
          const sign = Math.sign(r.d);
          r.d = sign * track.maxLateral;
          if (Math.sign(r.dVel) === sign && Math.abs(r.dVel) > 2.2) {
            r.dVel = -sign * Math.max(4.5, Math.abs(r.dVel) * 0.45);
            r.speed = Math.max(18, r.speed * 0.94);
            this.sound.playBoing();
            this.particles.emitBoingSparks(r.car.root.position.clone().add(new THREE.Vector3(0, 0.9, 0)));
          } else {
            r.dVel = -sign * 1.5;
          }
        }

        // Visual slip yaw angle for realistic drifting arc feel!
        const targetHeading = THREE.MathUtils.clamp(-r.dVel / Math.max(18, r.speed) * 0.85, -0.34, 0.34);
        r.headingOffset = THREE.MathUtils.lerp(r.headingOffset, targetHeading, Math.min(1, dt * 10));

        // Emit cute white drift dust puffs when carving winding turns or riding striped curbs!
        const onCurb = Math.abs(r.d) > track.roadHalfWidth - 0.6;
        if ((Math.abs(r.steer) > 0.65 || onCurb) && r.speed > 20 && Math.random() < dt * 18) {
          const rearPos = r.car.root.position.clone().addScaledVector(smp.tangent, -2.0);
          this.particles.emitDust(rearPos, 1, onCurb ? 0xfef9c3 : 0xf8fafc);
        }

        // Rainbow sparkles trailing behind during TURBO!
        if (isBoosting && Math.random() < dt * 42) {
          const tail = r.car.root.position
            .clone()
            .addScaledVector(smp.tangent, -2.5)
            .add(new THREE.Vector3(0, 0.48, 0));
          this.particles.emitTurboSparkle(tail, smp.tangent.clone().negate());
        }

        // Update gentle engine purr audio
        this.sound.updateEngine(r.speed / baseMaxSpeed, true, isBoosting);

        this.stepHopPhysics(r, dt);
        r.car.updateVisuals({
          dt,
          time: this.simTime,
          speed: r.speed,
          steerAngle: r.steer,
          isBoosting,
          isBraking,
          hopHeight: r.hopY,
          hopSquash: r.hopSquash,
          happyTimer: r.happyTimer,
        });
      } else {
        // === FRIENDLY EXPRESSIVE AI RIVAL ===
        r.aiLaneTimer -= dt;
        if (r.aiLaneTimer <= 0) {
          r.aiLaneTimer = 1.8 + Math.random() * 2.4;
          const curveApex = THREE.MathUtils.clamp(smp.curvature * 180, -4.5, 4.5);
          r.aiTargetD = THREE.MathUtils.clamp(
            curveApex + (Math.random() - 0.5) * 8.5,
            -track.roadHalfWidth * 0.68,
            track.roadHalfWidth * 0.68
          );
        }

        // Gentle rubber-banding so all 4 Disney cars keep a thrilling, fun, kid-winnable pack!
        const basePlayerSpeed = isSantai ? 44 : 58;
        const deltaProg = r.progress - player.progress; // >0 means AI is ahead of player
        let paceFactor = r.aiSkill * (isSantai ? 0.9 : 0.96);

        if (deltaProg > 0.08) {
          // AI politely waits up when far ahead so a 6-year-old can catch up and overtake!
          paceFactor *= isSantai ? 0.78 : 0.84;
        } else if (deltaProg > 0.025) {
          paceFactor *= isSantai ? 0.86 : 0.92;
        } else if (deltaProg < -0.1) {
          // Gently keep pack lively behind player
          paceFactor *= 1.12;
        }

        // Extra friendly final stretch in Santai mode
        if (isSantai && player.progress > totalLaps - 0.35 && deltaProg > 0.01) {
          paceFactor *= 0.86;
        }

        const isBoosting = r.boostTimer > 0;
        if (isBoosting) r.boostTimer -= dt;
        const aiTargetSpeed = basePlayerSpeed * paceFactor * (isBoosting ? 1.24 : 1.0);
        r.speed = THREE.MathUtils.lerp(r.speed, aiTargetSpeed, Math.min(1, dt * 2.6));

        const dErr = r.aiTargetD - r.d;
        const desiredVel = THREE.MathUtils.clamp(dErr * 2.8, -11, 11);
        r.dVel = THREE.MathUtils.lerp(r.dVel, desiredVel, Math.min(1, dt * 5));
        r.d = THREE.MathUtils.clamp(r.d + r.dVel * dt, -track.maxLateral + 0.8, track.maxLateral - 0.8);
        r.steer = THREE.MathUtils.clamp(r.dVel / 14, -0.8, 0.8);
        r.headingOffset = THREE.MathUtils.lerp(r.headingOffset, -r.steer * 0.2, Math.min(1, dt * 8));

        if (isBoosting && Math.random() < dt * 16) {
          const tail = r.car.root.position.clone().addScaledVector(smp.tangent, -2.4);
          tail.y += 0.5;
          this.particles.emitTurboSparkle(tail, smp.tangent.clone().negate());
        }

        this.stepHopPhysics(r, dt);
        r.car.updateVisuals({
          dt,
          time: this.simTime,
          speed: r.speed,
          steerAngle: r.steer,
          isBoosting,
          isBraking: false,
          hopHeight: r.hopY,
          hopSquash: r.hopSquash,
          happyTimer: r.happyTimer,
        });
      }

      // Advance curvilinear spline position s
      const prevProg = r.progress;
      const ds = (r.speed * dt) / track.totalLength;
      r.progress += ds;
      r.s = ((r.progress % 1) + 1) % 1;

      // Lap crossing check (crossing integer boundaries 1.0, 2.0, ...)
      const prevLapInt = Math.floor(Math.max(0, prevProg));
      const newLapInt = Math.floor(Math.max(0, r.progress));
      if (newLapInt > prevLapInt && r.progress >= 0.99) {
        if (!r.finished) {
          if (newLapInt >= totalLaps) {
            r.finished = true;
            r.finishTime = this.elapsedRaceTime;
            r.happyTimer = 10;
            if (r.isPlayer) {
              this.triggerVictory();
            }
          } else {
            r.lap = newLapInt + 1;
            if (r.isPlayer) {
              const isFinal = r.lap === totalLaps;
              this.sound.playLap(isFinal);
              this.showBanner(isFinal ? 'PUTARAN TERAKHIR! 🌟' : `PUTARAN ${r.lap}!`);
              this.particles.emitConfettiBurst(
                r.car.root.position.clone().add(new THREE.Vector3(0, 4, 0)),
                45,
                13
              );
              r.happyTimer = 1.5;
              // Respawn any collected stars on new lap!
              for (const st of track.stars) {
                st.collectedLap = -1;
                st.respawnTimer = 0;
                st.mesh.visible = true;
              }
            }
          }
        }
      }

      // Rainbow Boost Pad check
      if (r.padCooldown <= 0) {
        for (const pad of track.boostPads) {
          let diffS = Math.abs(r.s - pad.s);
          if (diffS > 0.5) diffS = 1 - diffS;
          if (diffS < pad.lengthS && Math.abs(r.d - pad.d) < pad.width) {
            r.boostTimer = Math.max(r.boostTimer, 1.75);
            r.padCooldown = 1.0;
            if (r.isPlayer) {
              this.turboCharge = Math.min(100, this.turboCharge + 18);
              this.sound.playBoost();
              this.camShake = 0.25;
              this.showBanner('WUUUSSHH!! 🌈');
              r.happyTimer = 0.9;
            }
            break;
          }
        }
      }

      // Golden Star pickup check (generous kid-friendly magnet radius!)
      if (r.isPlayer) {
        for (const st of track.stars) {
          if (!st.mesh.visible) continue;
          let diffS = Math.abs(r.s - st.s);
          if (diffS > 0.5) diffS = 1 - diffS;
          if (diffS < 0.0085 && Math.abs(r.d - st.d) < 3.4) {
            st.mesh.visible = false;
            st.collectedLap = r.lap;
            st.respawnTimer = 12;
            r.stars++;
            this.turboCharge = Math.min(100, this.turboCharge + 18);
            this.sound.playStar();
            this.particles.emitStarBurst(st.worldPos);
            if (r.stars > 0 && r.stars % 10 === 0) {
              this.showBanner(`HEBAT! ⭐ ${r.stars} BINTANG!`);
              r.happyTimer = 1.0;
            }
          }
        }
      }

      this.syncRacerTransform(r);
    }

    // Gentle friendly bumper-car separation so cars never overlap through each other
    for (let i = 0; i < this.racers.length; i++) {
      for (let j = i + 1; j < this.racers.length; j++) {
        const a = this.racers[i];
        const b = this.racers[j];
        let diffS = (a.s - b.s) * track.totalLength;
        if (diffS > track.totalLength * 0.5) diffS -= track.totalLength;
        if (diffS < -track.totalLength * 0.5) diffS += track.totalLength;
        const diffD = a.d - b.d;

        if (Math.abs(diffS) < 4.5 && Math.abs(diffD) < 2.85) {
          const pushDir = diffD >= 0 ? 1 : -1;
          const overlap = (2.85 - Math.abs(diffD)) * 0.5;
          a.d = THREE.MathUtils.clamp(a.d + pushDir * overlap, -track.maxLateral, track.maxLateral);
          b.d = THREE.MathUtils.clamp(b.d - pushDir * overlap, -track.maxLateral, track.maxLateral);
          a.dVel += pushDir * 3.5;
          b.dVel -= pushDir * 3.5;
          if (a.isPlayer || b.isPlayer) {
            this.sound.playBoing();
          }
          this.syncRacerTransform(a);
          this.syncRacerTransform(b);
        }
      }
    }

    this.updateChaseCamera(dt, player.boostTimer > 0);
  }

  private triggerVictory(): void {
    this.phase = 'victory';
    this.playerTurboActive = false;
    this.sound.updateEngine(0, false, false);
    this.sound.playVictory();
    this.victoryConfettiTimer = 0.05;

    const player = this.getPlayer();
    if (player) {
      player.hopVel = 9.2;
      player.happyTimer = 99;
      this.particles.emitConfettiBurst(
        player.car.root.position.clone().add(new THREE.Vector3(0, 3, 0)),
        90,
        15
      );
    }
    this.emitHud();
  }

  private stepVictory(dt: number): void {
    const player = this.getPlayer();
    if (!player || !this.builtTrack) return;

    // Gentle celebratory coast down & joyful repeated bounces!
    player.speed = THREE.MathUtils.lerp(player.speed, 0, Math.min(1, dt * 1.8));
    player.s = (player.s + (player.speed * dt) / this.builtTrack.totalLength) % 1;
    player.d = THREE.MathUtils.lerp(player.d, 0, Math.min(1, dt * 1.5));
    player.headingOffset = THREE.MathUtils.lerp(player.headingOffset, 0, Math.min(1, dt * 3));
    if (player.hopY <= 0.01 && Math.sin(this.simTime * 4.2) > 0.92) {
      player.hopVel = 6.2;
    }
    this.stepHopPhysics(player, dt);
    this.syncRacerTransform(player);
    player.car.updateVisuals({
      dt,
      time: this.simTime,
      speed: player.speed,
      steerAngle: Math.sin(this.simTime * 3.2) * 0.4,
      isBoosting: false,
      isBraking: false,
      hopHeight: player.hopY,
      hopSquash: player.hopSquash,
      happyTimer: 5,
      forceMood: 'happy',
    });

    // Continuous festive 3D confetti bursts around the happy hero car!
    this.victoryConfettiTimer -= dt;
    if (this.victoryConfettiTimer <= 0) {
      this.victoryConfettiTimer = 1.15;
      this.particles.emitConfettiBurst(
        player.car.root.position.clone().add(new THREE.Vector3(0, 4.5, 0)),
        36,
        12
      );
    }

    // Rivals slow down smiling nearby
    for (let i = 1; i < this.racers.length; i++) {
      const r = this.racers[i];
      r.speed = THREE.MathUtils.lerp(r.speed, 0, Math.min(1, dt * 2.2));
      r.s = (r.s + (r.speed * dt) / this.builtTrack.totalLength) % 1;
      this.stepHopPhysics(r, dt);
      this.syncRacerTransform(r);
      r.car.updateVisuals({
        dt,
        time: this.simTime,
        speed: r.speed,
        steerAngle: 0,
        isBoosting: false,
        isBraking: false,
        hopHeight: r.hopY,
        hopSquash: r.hopSquash,
        happyTimer: 5,
        forceMood: 'happy',
      });
    }

    // Glorious orbiting victory hero camera showing the grinning car & confetti!
    const target = player.car.root.position;
    const isPortrait = this.camera.aspect < 0.85;
    const rad = isPortrait ? 11.2 : 9.2;
    const angle = this.simTime * 0.65;
    const desiredPos = new THREE.Vector3(
      target.x + Math.cos(angle) * rad,
      target.y + 3.6 + Math.sin(this.simTime * 1.1) * 0.4,
      target.z + Math.sin(angle) * rad
    );
    const desiredLook = new THREE.Vector3(target.x, target.y + 1.3, target.z);
    this.camPos.lerp(desiredPos, Math.min(1, dt * 3.8));
    this.camLook.lerp(desiredLook, Math.min(1, dt * 4.8));
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);
    this.setFov(isPortrait ? 58 : 50, dt);
  }

  private syncRacerTransform(r: RacerState): void {
    if (!this.builtTrack) return;
    const smp = this.builtTrack.sampleAtS(r.s);
    const worldPos = smp.pos.clone().addScaledVector(smp.right, r.d);
    worldPos.y += 0.05;
    r.car.root.position.copy(worldPos);

    // Build orthonormal right-handed frame: +Z = forward (tangent), +Y = slope up, +X = left (-right)
    const left = smp.right.clone().negate();
    const fwd = smp.tangent.clone().normalize();
    const orthoUp = new THREE.Vector3().crossVectors(fwd, left).normalize();
    const basis = new THREE.Matrix4().makeBasis(left, orthoUp, fwd);
    const q = new THREE.Quaternion().setFromRotationMatrix(basis);

    if (Math.abs(r.headingOffset) > 0.0001) {
      const yawQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), r.headingOffset);
      q.multiply(yawQ);
    }
    r.car.root.quaternion.copy(q);
  }

  private updateChaseCamera(dt: number, isBoosting: boolean): void {
    const player = this.getPlayer();
    if (!player || !this.builtTrack) return;

    const smp = this.builtTrack.sampleAtS(player.s);
    const aheadSmp = this.builtTrack.sampleAtS(player.s + 0.022);
    const carPos = player.car.root.position;
    const isPortrait = this.camera.aspect < 0.85;

    let backDist = 10.6;
    let upHeight = 4.65;
    let lookAhead = 14;
    let baseFov = isPortrait ? 68 : 56;

    if (this.settings.cameraMode === 'close') {
      backDist = 7.9;
      upHeight = 3.45;
      lookAhead = 16;
      baseFov = isPortrait ? 65 : 54;
    } else if (this.settings.cameraMode === 'high') {
      backDist = 14.2;
      upHeight = 8.4;
      lookAhead = 20;
      baseFov = isPortrait ? 70 : 58;
    }

    if (isPortrait) {
      backDist += 2.3;
      upHeight += 1.45;
    }

    const boostPull = isBoosting ? 1.15 : 0;
    const desiredPos = carPos
      .clone()
      .addScaledVector(smp.tangent, -(backDist + boostPull))
      .addScaledVector(smp.right, player.steer * 0.9);
    desiredPos.y = carPos.y + upHeight;

    // Look nicely ahead around the winding curve so kids always see upcoming turns clearly!
    const lookPt = carPos
      .clone()
      .lerp(aheadSmp.pos.clone().addScaledVector(aheadSmp.right, player.d * 0.5), 0.65)
      .addScaledVector(smp.tangent, lookAhead * 0.35);
    lookPt.y = Math.max(carPos.y + 1.5, aheadSmp.pos.y + 1.6);

    if (!this.camInitialized) {
      this.camPos.copy(desiredPos);
      this.camLook.copy(lookPt);
      this.camInitialized = true;
    } else {
      this.camPos.lerp(desiredPos, Math.min(1, dt * 7.2));
      this.camLook.lerp(lookPt, Math.min(1, dt * 9.0));
    }

    const shakeX = this.camShake > 0 ? (Math.random() - 0.5) * this.camShake * 0.38 : 0;
    const shakeY = this.camShake > 0 ? (Math.random() - 0.5) * this.camShake * 0.38 : 0;
    this.camera.position.set(this.camPos.x + shakeX, this.camPos.y + shakeY, this.camPos.z);
    this.camera.lookAt(this.camLook);

    this.setFov(baseFov + (isBoosting ? 9 : 0), dt);
  }

  private setFov(target: number, dt: number): void {
    this.smoothFov = THREE.MathUtils.lerp(this.smoothFov, target, Math.min(1, dt * 6));
    if (Math.abs(this.camera.fov - this.smoothFov) > 0.05) {
      this.camera.fov = this.smoothFov;
      this.camera.updateProjectionMatrix();
    }
  }

  private getSortedStandings(): RaceStandingsEntry[] {
    const sorted = [...this.racers].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.progress - a.progress;
    });
    return sorted.map((r, i) => ({
      id: r.def.id,
      name: r.def.name,
      color: r.def.bodyColor,
      position: i + 1,
      isPlayer: r.isPlayer,
      stars: r.stars,
    }));
  }

  private emitHud(): void {
    const track = this.builtTrack;
    const player = this.getPlayer();
    if (!track || !player) return;

    const standings = this.getSortedStandings();
    const playerPos = standings.find((s) => s.isPlayer)?.position ?? 1;

    const miniMapDots: MiniMapCarDot[] = this.racers.map((r) => {
      const p = track.worldToMiniMap(r.car.root.position.x, r.car.root.position.z);
      return {
        id: r.def.id,
        x: p.x,
        y: p.y,
        color: r.def.bodyColor,
        isPlayer: r.isPlayer,
      };
    });

    // Upcoming winding curve arrow helper for 6-year-olds
    let curveHint: 'left' | 'right' | 'none' = 'none';
    if (this.phase === 'racing') {
      const ahead = track.sampleAtS(player.s + 0.036);
      if (ahead.curvature > 0.0125) curveHint = 'right';
      else if (ahead.curvature < -0.0125) curveHint = 'left';
    }

    let countdownText = '';
    if (this.phase === 'countdown') {
      const n = Math.ceil(this.countdownTimer);
      countdownText = n >= 1 ? String(Math.min(3, n)) : 'AYO!';
    }

    // Alphabet learning HUD state
    const levelDef = ALPHABET_LEVELS[this.alphabetLevelIndex];
    const gates = this.alphabetGates?.gates ?? [];
    const currentGate = gates[Math.min(this.alphabetQuestionIdx, Math.max(0, gates.length - 1))];
    const totalStars = this.levelStarsBest.reduce((a, b) => a + b, 0);
    const alphabet: AlphabetHudState = {
      levelIndex: this.alphabetLevelIndex,
      levelName: levelDef.name,
      rangeLabel: levelDef.rangeLabel,
      questionIndex: Math.min(
        this.alphabetQuestionIdx + 1,
        this.alphabetQuestions.length || 1
      ),
      questionCount: this.alphabetQuestions.length,
      score: this.alphabetScore,
      promptLetter: currentGate && !currentGate.resolved ? currentGate.question.target : '',
      speechAvailable: this.speech.available,
      promptActive: this.alphabetPromptActive,
      options: currentGate ? [...currentGate.question.options] : [],
      activeLane: this.nearestLane(player.d),
      feedback: this.alphabetFeedback,
      feedbackText: this.alphabetFeedbackText,
      feedbackKey: this.alphabetFeedbackKey,
      feedbackGateIndex: this.alphabetFeedbackGateIndex,
      feedbackOptions: [...this.alphabetFeedbackOptions],
      feedbackChosenLane: this.alphabetFeedbackChosenLane,
      feedbackCorrectLane: this.alphabetFeedbackCorrectLane,
      levelStars: [...this.levelStarsBest],
      totalStars,
      isLastLevel: this.alphabetLevelIndex >= ALPHABET_LEVELS.length - 1,
    };

    this.onHudUpdate({
      phase: this.phase,
      countdownText,
      speedKmh: Math.round(player.speed * 2.15),
      lap: Math.min(player.lap, track.def.totalLaps),
      totalLaps: track.def.totalLaps,
      position: playerPos,
      totalCars: this.racers.length,
      stars: player.stars,
      turboCharge: Math.round(this.turboCharge),
      turboActive: player.boostTimer > 0,
      elapsedSeconds: this.elapsedRaceTime,
      bannerMessage: this.bannerMessage,
      bannerKey: this.bannerKey,
      miniMapPath: track.miniMapPath,
      miniMapDots,
      curveHint,
      standings,
      gamepadConnected: this.gamepadConnected,
      mode: this.mode,
      alphabet,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('keydown', this.boundKeyDown);
    window.removeEventListener('keyup', this.boundKeyUp);
    window.removeEventListener('resize', this.boundResize);
    window.removeEventListener('orientationchange', this.boundResize);
    window.removeEventListener('gamepadconnected', this.boundGamepadChange);
    window.removeEventListener('gamepaddisconnected', this.boundGamepadChange);
    this.resizeObserver?.disconnect();

    this.sound.dispose();
    this.clearAlphabetGates();
    this.particles.dispose();
    this.builtTrack?.dispose();
    for (const r of this.racers) r.car.dispose();
    if (this.skyMesh) {
      this.skyMesh.geometry.dispose();
      (this.skyMesh.material as THREE.Material).dispose();
    }
    this.envRT?.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
