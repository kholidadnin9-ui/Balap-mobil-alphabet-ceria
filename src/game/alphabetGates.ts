import * as THREE from 'three';
import { BuiltTrack } from './trackSystem';
import { AlphabetQuestion } from './types';

export interface AlphabetGate {
  s: number;
  question: AlphabetQuestion;
  group: THREE.Group;
  boards: THREE.Group[];
  prompted: boolean;
  resolved: boolean;
  phase: number;
}

export interface AlphabetGateSystem {
  group: THREE.Group;
  gates: AlphabetGate[];
  promptDistance: number;
  markGateAnswer: (gateIndex: number, chosenLane: number, correctLane: number) => void;
  update: (dt: number, time: number) => void;
  dispose: () => void;
}

export const LANE_D = [-5.2, 0, 5.2];
// Semua 3 papan jawaban memakai warna yang SAMA agar tidak mengecoh pemain!
const OPTION_BOARD_COLOR = 0x3b82f6; // biru cerah seragam
const OPTION_FRAME_COLOR = 0xffffff; // bingkai putih seragam

const letterTexCache = new Map<string, THREE.CanvasTexture>();
let rainbowTex: THREE.CanvasTexture | null = null;

function getRainbowTexture(): THREE.CanvasTexture {
  if (rainbowTex) return rainbowTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const colors = ['#ff4d6d', '#ffbe0b', '#4ade80', '#38bdf8', '#c084fc', '#fb923c'];
  const bandW = c.width / colors.length;
  colors.forEach((col, i) => {
    ctx.fillStyle = col;
    ctx.fillRect(i * bandW, 0, bandW + 1, c.height);
  });
  // soft top highlight for glossy carnival beam
  const g = ctx.createLinearGradient(0, 0, 0, c.height);
  g.addColorStop(0, 'rgba(255,255,255,0.45)');
  g.addColorStop(0.5, 'rgba(255,255,255,0)');
  g.addColorStop(1, 'rgba(0,0,0,0.12)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, c.width, c.height);
  rainbowTex = new THREE.CanvasTexture(c);
  rainbowTex.wrapS = THREE.RepeatWrapping;
  rainbowTex.wrapT = THREE.ClampToEdgeWrapping;
  rainbowTex.repeat.set(3, 1);
  rainbowTex.colorSpace = THREE.SRGBColorSpace;
  return rainbowTex;
}

/** Huruf kapital besar + huruf kecil, putih dengan outline navy agar kontras di papan warna. */
function getLetterTexture(letter: string): THREE.CanvasTexture {
  const cached = letterTexCache.get(letter);
  if (cached) return cached;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 384;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, c.width, c.height);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Huruf kapital besar
  ctx.font = '900 250px Fredoka, sans-serif';
  ctx.lineWidth = 24;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#0f2a4a';
  ctx.strokeText(letter, 256, 150);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(letter, 256, 150);

  // Huruf kecil (soft yellow) di bawahnya
  const lower = letter.toLowerCase();
  ctx.font = '900 120px Fredoka, sans-serif';
  ctx.lineWidth = 16;
  ctx.strokeStyle = '#0f2a4a';
  ctx.strokeText(lower, 256, 308);
  ctx.fillStyle = '#fef08a';
  ctx.fillText(lower, 256, 308);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  letterTexCache.set(letter, tex);
  return tex;
}

export function buildAlphabetGates(
  track: BuiltTrack,
  questions: AlphabetQuestion[]
): AlphabetGateSystem {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const trackRes = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };
  const up = new THREE.Vector3(0, 1, 0);
  const roadHalf = track.roadHalfWidth;
  const pillarX = roadHalf + 2.3;

  // Shared geometry & materials
  const pillarGeo = trackRes(new THREE.CylinderGeometry(0.5, 0.64, 8.4, 12));
  const pillarMat = trackRes(
    new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.3, clearcoat: 0.6 })
  );
  const ringGeo = trackRes(new THREE.TorusGeometry(0.64, 0.15, 8, 16));
  const accentColors = [0x38bdf8, 0xfbbf24, 0x38bdf8];
  const ringMats = accentColors.map((c) =>
    trackRes(new THREE.MeshStandardMaterial({ color: c, roughness: 0.3 }))
  );
  const capGeo = trackRes(new THREE.ConeGeometry(0.98, 1.9, 12));
  const beamGeo = trackRes(new THREE.BoxGeometry(pillarX * 2 + 1.2, 0.85, 0.85));
  const beamMat = trackRes(
    new THREE.MeshStandardMaterial({ map: getRainbowTexture(), roughness: 0.35 })
  );
  const frameGeo = trackRes(new THREE.BoxGeometry(5.2, 3.9, 0.26));
  const frameMat = trackRes(
    new THREE.MeshPhysicalMaterial({ color: OPTION_FRAME_COLOR, roughness: 0.25, clearcoat: 0.7 })
  );
  const panelGeo = trackRes(new THREE.BoxGeometry(4.9, 3.6, 0.3));
  // Material seragam untuk ketiga papan — hanya berubah saat dinilai (hijau/merah)
  const panelMat = trackRes(
    new THREE.MeshPhysicalMaterial({
      color: OPTION_BOARD_COLOR,
      roughness: 0.22,
      clearcoat: 0.8,
      clearcoatRoughness: 0.1,
    })
  );
  const letterGeo = trackRes(new THREE.PlaneGeometry(4.4, 3.1));
  const letterMats = new Map<string, THREE.MeshBasicMaterial>();
  const rodGeo = trackRes(new THREE.CylinderGeometry(0.07, 0.07, 0.7, 6));
  const rodMat = trackRes(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 }));
  const balloonGeo = trackRes(new THREE.SphereGeometry(0.55, 12, 10));
  const balloonMats = [0xff4d6d, 0xffbe0b, 0x38bdf8, 0x4ade80, 0xc084fc].map((c) =>
    trackRes(new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.2, clearcoat: 1 }))
  );

  const getLetterMat = (letter: string): THREE.MeshBasicMaterial => {
    let m = letterMats.get(letter);
    if (!m) {
      m = trackRes(
        new THREE.MeshBasicMaterial({
          map: getLetterTexture(letter),
          transparent: true,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      letterMats.set(letter, m);
    }
    return m;
  };

  const gates: AlphabetGate[] = [];
  const n = questions.length;
  const startS = 0.12;
  const endS = 0.92;
  const spacing = n > 1 ? (endS - startS) / (n - 1) : 0;
  const spacingUnits = spacing * track.totalLength;
  const promptDistance = Math.min(88, Math.max(52, spacingUnits * 0.5));

  questions.forEach((q, i) => {
    const s = n > 1 ? startS + i * spacing : 0.5;
    const smp = track.sampleAtS(s);
    const gateGroup = new THREE.Group();
    const left = smp.right.clone().negate();
    const flatFwd = new THREE.Vector3(smp.tangent.x, 0, smp.tangent.z).normalize();
    const basis = new THREE.Matrix4().makeBasis(left, up, flatFwd);
    gateGroup.position.copy(smp.pos);
    gateGroup.quaternion.setFromRotationMatrix(basis);

    // Pillars, rings, caps, balloons
    for (const sx of [-pillarX, pillarX]) {
      const p = new THREE.Mesh(pillarGeo, pillarMat);
      p.position.set(sx, 4.2, 0);
      p.castShadow = true;
      gateGroup.add(p);
      [2.2, 4.4, 6.6].forEach((ry, ri) => {
        const ring = new THREE.Mesh(ringGeo, ringMats[ri % 3]);
        ring.rotation.x = Math.PI / 2;
        ring.position.set(sx, ry, 0);
        gateGroup.add(ring);
      });
      const cap = new THREE.Mesh(capGeo, ringMats[sx < 0 ? 0 : 2]);
      cap.position.set(sx, 9.3, 0);
      gateGroup.add(cap);
      for (let b = 0; b < 3; b++) {
        const bal = new THREE.Mesh(balloonGeo, balloonMats[(b + (sx < 0 ? 0 : 2)) % 5]);
        const a = (b / 3) * Math.PI * 2;
        bal.position.set(sx + Math.cos(a) * 0.72, 10.6 + (b % 2) * 0.5, Math.sin(a) * 0.72);
        gateGroup.add(bal);
      }
    }

    // Rainbow beam
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.set(0, 8.1, 0);
    beam.castShadow = true;
    gateGroup.add(beam);

    // Three hanging letter boards (left, center, right)
    const boards: THREE.Group[] = [];
    q.options.forEach((letter, lane) => {
      const board = new THREE.Group();
      const lx = -LANE_D[lane]; // local +X = left = -right
      board.position.set(lx, 5.5, 0);

      const frame = new THREE.Mesh(frameGeo, frameMat);
      board.add(frame);
      const panel = new THREE.Mesh(panelGeo, panelMat);
      panel.position.z = 0.02;
      board.add(panel);

      const letterMat = getLetterMat(letter);
      const letterFront = new THREE.Mesh(letterGeo, letterMat);
      letterFront.position.z = 0.2;
      board.add(letterFront);
      const letterBack = new THREE.Mesh(letterGeo, letterMat);
      letterBack.position.z = -0.2;
      letterBack.rotation.y = Math.PI;
      board.add(letterBack);

      for (const rx of [-1.6, 1.6]) {
        const rod = new THREE.Mesh(rodGeo, rodMat);
        rod.position.set(rx, 2.3, 0);
        board.add(rod);
      }

      gateGroup.add(board);
      boards.push(board);
    });

    group.add(gateGroup);
    gates.push({ s, question: q, group: gateGroup, boards, prompted: false, resolved: false, phase: i * 1.3 });
  });

  /** Warnai jawaban: hijau untuk yang benar, merah untuk jalur yang dipilih saat salah. */
  const markGateAnswer = (gateIndex: number, chosenLane: number, correctLane: number): void => {
    const gate = gates[gateIndex];
    if (!gate) return;
    gate.boards.forEach((board, lane) => {
      // Setiap papan punya 2 child: frame(0), panel(1)
      const panel = board.children[1] as THREE.Mesh | undefined;
      if (!panel) return;
      const mat = panel.material as THREE.MeshPhysicalMaterial;
      if (lane === correctLane) {
        mat.color.setHex(0x16a34a); // HIJAU = jawaban benar
        mat.emissive.setHex(0x15803d);
        mat.emissiveIntensity = 0.4;
      } else if (lane === chosenLane && chosenLane !== correctLane) {
        mat.color.setHex(0xdc2626); // MERAH = jawaban salah yang dipilih
        mat.emissive.setHex(0x991b1b);
        mat.emissiveIntensity = 0.4;
      }
    });
  };

  const update = (_dt: number, time: number) => {
    for (const g of gates) {
      g.boards.forEach((b, bi) => {
        b.rotation.z = Math.sin(time * 1.4 + g.phase + bi) * 0.035;
        b.position.y = 5.5 + Math.sin(time * 1.8 + g.phase + bi) * 0.08;
      });
    }
  };

  return {
    group,
    gates,
    promptDistance,
    markGateAnswer,
    update,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
