import * as THREE from 'three';
import { CarDefinition, TrackId } from './types';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

export function createRoadTextures(theme: TrackId): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const w = 512;
  const h = 512;
  const [c, ctx] = makeCanvas(w, h);
  const [bc, bctx] = makeCanvas(w, h);
  const [rc, rctx] = makeCanvas(w, h);

  // Warm sunlit Disney-realistic asphalt base (never harsh black)
  const baseColor =
    theme === 'canyon' ? '#58504b' : theme === 'beach' ? '#515a63' : '#4d545e';
  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, w, h);

  // Subtle horizontal gradient simulating slightly brighter crown in center
  const grad = ctx.createLinearGradient(0, 0, w, 0);
  grad.addColorStop(0, 'rgba(30,34,42,0.18)');
  grad.addColorStop(0.2, 'rgba(255,255,255,0.03)');
  grad.addColorStop(0.5, 'rgba(255,252,240,0.08)');
  grad.addColorStop(0.8, 'rgba(255,255,255,0.03)');
  grad.addColorStop(1, 'rgba(30,34,42,0.18)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle dual tire-wear lanes
  const drawLane = (cx: number) => {
    const lg = ctx.createLinearGradient(cx - 48, 0, cx + 48, 0);
    lg.addColorStop(0, 'rgba(0,0,0,0)');
    lg.addColorStop(0.5, 'rgba(25,28,34,0.14)');
    lg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = lg;
    ctx.fillRect(cx - 48, 0, 96, h);
  };
  drawLane(w * 0.31);
  drawLane(w * 0.69);

  // Bump & roughness base
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, w, h);
  rctx.fillStyle = '#c8c8c8';
  rctx.fillRect(0, 0, w, h);

  // Fine asphalt stone speckle grain (deterministic seed feel)
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 16000; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const s = 1 + rand() * 2.2;
    const bright = rand() > 0.5;
    ctx.fillStyle = bright ? 'rgba(255,250,242,0.08)' : 'rgba(18,22,28,0.11)';
    ctx.fillRect(x, y, s, s);
    const bv = Math.floor(95 + rand() * 75);
    bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bctx.fillRect(x, y, s, s);
    const rv = Math.floor(175 + rand() * 65);
    rctx.fillStyle = `rgb(${rv},${rv},${rv})`;
    rctx.fillRect(x, y, s, s);
  }

  // Edge solid crisp white lines
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(18, 0, 12, h);
  ctx.fillRect(w - 30, 0, 12, h);

  // Inner faint pastel accent pinstripe for Disney charm
  ctx.fillStyle =
    theme === 'canyon'
      ? 'rgba(251,191,36,0.45)'
      : theme === 'beach'
      ? 'rgba(56,189,248,0.45)'
      : 'rgba(250,204,21,0.45)';
  ctx.fillRect(34, 0, 4, h);
  ctx.fillRect(w - 38, 0, 4, h);

  // Warm cream/yellow dashed center line
  ctx.fillStyle = '#fef08a';
  const dashCount = 4;
  const step = h / dashCount;
  for (let i = 0; i < dashCount; i++) {
    ctx.beginPath();
    ctx.roundRect(w / 2 - 7, i * step + 18, 14, step - 46, 5);
    ctx.fill();
  }

  // Painted markings are slightly smoother/glossier
  rctx.fillStyle = '#858585';
  rctx.fillRect(18, 0, 12, h);
  rctx.fillRect(w - 30, 0, 12, h);

  const setup = (canvas: HTMLCanvasElement, isColor: boolean) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1, 56);
    tex.anisotropy = 8;
    if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };

  return {
    map: setup(c, true),
    bumpMap: setup(bc, false),
    roughnessMap: setup(rc, false),
  };
}

export function createCurbTexture(colorA: string, colorB: string): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 256);
  ctx.fillStyle = colorA;
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = colorB;
  ctx.fillRect(0, 128, 128, 128);

  // Subtle painted edge shading for 3D tactile bevel feel
  const g = ctx.createLinearGradient(0, 0, 128, 0);
  g.addColorStop(0, 'rgba(0,0,0,0.18)');
  g.addColorStop(0.25, 'rgba(255,255,255,0.2)');
  g.addColorStop(0.75, 'rgba(255,255,255,0.08)');
  g.addColorStop(1, 'rgba(0,0,0,0.22)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 256);

  // Subtle seam lines
  ctx.fillStyle = 'rgba(0,0,0,0.12)';
  ctx.fillRect(0, 126, 128, 4);
  ctx.fillRect(0, 252, 128, 4);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 130);
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createTerrainTexture(theme: TrackId, baseHex: string, accentHex: string): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 512);

  let seed = theme === 'meadow' ? 42 : theme === 'beach' ? 99 : 202;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Soft painterly patches (Pixar matte illustration look)
  for (let i = 0; i < 160; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const r = 18 + rand() * 54;
    const rg = ctx.createRadialGradient(x, y, 2, x, y, r);
    const useAccent = rand() > 0.38;
    rg.addColorStop(0, useAccent ? accentHex : baseHex);
    rg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.globalAlpha = 0.25 + rand() * 0.22;
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  if (theme === 'meadow') {
    // Soft grass strokes & tiny sunlit daisies
    for (let i = 0; i < 2400; i++) {
      const x = rand() * 512;
      const y = rand() * 512;
      ctx.fillStyle = rand() > 0.45 ? 'rgba(190,242,100,0.22)' : 'rgba(22,101,52,0.14)';
      ctx.fillRect(x, y, 2, 6 + rand() * 5);
    }
    for (let i = 0; i < 75; i++) {
      const x = rand() * 512;
      const y = rand() * 512;
      const colors = ['#ffffff', '#fef08a', '#fbcfe8', '#bae6fd'];
      ctx.fillStyle = colors[Math.floor(rand() * colors.length)];
      ctx.beginPath();
      ctx.arc(x, y, 2.2 + rand() * 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (theme === 'beach') {
    // Soft wind-rippled golden sand
    ctx.strokeStyle = 'rgba(255, 248, 220, 0.28)';
    ctx.lineWidth = 5;
    for (let y = 0; y < 512; y += 22) {
      ctx.beginPath();
      for (let x = 0; x <= 512; x += 32) {
        const wy = y + Math.sin((x / 512) * Math.PI * 4 + y) * 4;
        if (x === 0) ctx.moveTo(x, wy);
        else ctx.lineTo(x, wy);
      }
      ctx.stroke();
    }
    for (let i = 0; i < 1800; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.2)' : 'rgba(180,120,40,0.1)';
      ctx.fillRect(rand() * 512, rand() * 512, 2, 2);
    }
  } else {
    // Warm canyon terracotta strata bands & fine pebbles
    ctx.fillStyle = 'rgba(180, 75, 32, 0.14)';
    for (let y = 0; y < 512; y += 36) {
      ctx.fillRect(0, y, 512, 10 + rand() * 10);
    }
    for (let i = 0; i < 1600; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255,230,190,0.18)' : 'rgba(120,45,18,0.14)';
      ctx.fillRect(rand() * 512, rand() * 512, 2.5, 2.5);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(22, 22);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createCheckerTexture(withText?: string): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 128);
  const cols = 16;
  const rows = 4;
  const cw = c.width / cols;
  const ch = c.height / rows;
  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      ctx.fillStyle = (r + col) % 2 === 0 ? '#ffffff' : '#1e293b';
      ctx.fillRect(col * cw, r * ch, cw, ch);
    }
  }
  if (withText) {
    // Bright cheerful rainbow top & bottom trim
    const rg = ctx.createLinearGradient(0, 0, c.width, 0);
    rg.addColorStop(0, '#ff4d6d');
    rg.addColorStop(0.25, '#fbbf24');
    rg.addColorStop(0.5, '#4ade80');
    rg.addColorStop(0.75, '#38bdf8');
    rg.addColorStop(1, '#c084fc');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, c.width, 16);
    ctx.fillRect(0, c.height - 16, c.width, 16);

    // Pill backing for crisp readable text
    ctx.fillStyle = '#0ea5e9';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.roundRect(108, 22, c.width - 216, c.height - 44, 24);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 48px Fredoka, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0,0,0,0.35)';
    ctx.shadowBlur = 4;
    ctx.shadowOffsetY = 3;
    ctx.fillText(withText, c.width / 2, c.height / 2 + 2);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createBoostPadTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 512);
  const bg = ctx.createLinearGradient(0, 0, 256, 0);
  bg.addColorStop(0, '#ff3d71');
  bg.addColorStop(0.25, '#ffbe0b');
  bg.addColorStop(0.5, '#00f5d4');
  bg.addColorStop(0.75, '#38bdf8');
  bg.addColorStop(1, '#c084fc');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 512);

  // Side white neon borders
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.fillRect(0, 0, 14, 512);
  ctx.fillRect(242, 0, 14, 512);

  // Glowing forward chevrons (pointing upward in UV)
  for (let i = 0; i < 4; i++) {
    const cy = i * 128 + 64;
    ctx.strokeStyle = 'rgba(255,255,255,0.96)';
    ctx.lineWidth = 24;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(42, cy + 32);
    ctx.lineTo(128, cy - 30);
    ctx.lineTo(214, cy + 32);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(254,240,138,0.85)';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(42, cy + 32);
    ctx.lineTo(128, cy - 30);
    ctx.lineTo(214, cy + 32);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createChevronSignTexture(pointRight: boolean): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 128);
  ctx.fillStyle = '#fbbf24';
  ctx.fillRect(0, 0, 256, 128);

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 12;
  ctx.strokeRect(6, 6, 244, 116);

  ctx.save();
  if (!pointRight) {
    ctx.translate(256, 0);
    ctx.scale(-1, 1);
  }
  ctx.strokeStyle = '#ef4444';
  ctx.lineWidth = 22;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const ox of [72, 152]) {
    ctx.beginPath();
    ctx.moveTo(ox - 24, 30);
    ctx.lineTo(ox + 22, 64);
    ctx.lineTo(ox - 24, 98);
    ctx.stroke();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createTireBumpTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 256);
  ctx.fillStyle = '#555555';
  ctx.fillRect(0, 0, 128, 256);
  ctx.strokeStyle = '#e5e5e5';
  ctx.lineWidth = 10;
  for (let y = -16; y < 280; y += 26) {
    ctx.beginPath();
    ctx.moveTo(10, y);
    ctx.lineTo(64, y + 14);
    ctx.lineTo(118, y);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 3);
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 128);
  const g = ctx.createRadialGradient(64, 64, 16, 64, 64, 60);
  g.addColorStop(0, 'rgba(15, 25, 45, 0.56)');
  g.addColorStop(0.65, 'rgba(15, 25, 45, 0.28)');
  g.addColorStop(1, 'rgba(15, 25, 45, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

export function createCarNumberBadgeTexture(car: CarDefinition): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.clearRect(0, 0, 256, 256);

  // Subtle decorative stripe behind badge
  ctx.fillStyle = car.secondaryColor;
  if (car.livery === 'lightning') {
    ctx.beginPath();
    ctx.moveTo(8, 148);
    ctx.lineTo(120, 74);
    ctx.lineTo(102, 126);
    ctx.lineTo(248, 84);
    ctx.lineTo(132, 176);
    ctx.lineTo(150, 130);
    ctx.closePath();
    ctx.fill();
  } else if (car.livery === 'starburst') {
    ctx.save();
    ctx.translate(128, 128);
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? 116 : 64;
      const a = (i * Math.PI) / 5 - Math.PI / 2;
      if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  } else if (car.livery === 'hearts') {
    ctx.fillStyle = car.accentColor;
    for (const [sx, sy, sr] of [
      [42, 72, 22],
      [216, 78, 20],
      [48, 192, 18],
      [212, 188, 22],
    ]) {
      drawStar(ctx, sx, sy, 5, sr, sr * 0.45);
    }
  } else {
    ctx.fillRect(0, 96, 256, 26);
    ctx.fillRect(0, 134, 256, 26);
  }

  // Glossy white circular number roundel
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = car.secondaryColor;
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(128, 128, 72, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = car.bodyColor;
  ctx.font = 'bold 82px Fredoka, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(car.number, 128, 133);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function drawStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  spikes: number,
  outerR: number,
  innerR: number
): void {
  let rot = (Math.PI / 2) * 3;
  const step = Math.PI / spikes;
  ctx.beginPath();
  ctx.moveTo(cx, cy - outerR);
  for (let i = 0; i < spikes; i++) {
    ctx.lineTo(cx + Math.cos(rot) * outerR, cy + Math.sin(rot) * outerR);
    rot += step;
    ctx.lineTo(cx + Math.cos(rot) * innerR, cy + Math.sin(rot) * innerR);
    rot += step;
  }
  ctx.closePath();
  ctx.fill();
}

export type EyeMood = 'normal' | 'happy' | 'excited' | 'blink';

export class EyeCanvasController {
  public readonly texture: THREE.CanvasTexture;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private bodyColor: string;
  private irisColor: string;
  private lastKey = '';

  constructor(bodyColor: string, irisColor: string) {
    const [c, ctx] = makeCanvas(512, 224);
    this.canvas = c;
    this.ctx = ctx;
    this.bodyColor = bodyColor;
    this.irisColor = irisColor;
    this.texture = new THREE.CanvasTexture(c);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.draw(0, 'normal', 0);
  }

  public draw(lookX: number, mood: EyeMood, blinkAmount: number): void {
    // Quantize slightly so we only upload texture when noticeably changed
    const qLook = Math.round(lookX * 14) / 14;
    const qBlink = Math.round(blinkAmount * 8) / 8;
    const key = `${qLook}|${mood}|${qBlink}`;
    if (key === this.lastKey) return;
    this.lastKey = key;

    const { ctx, canvas } = this;
    const w = canvas.width;
    const h = canvas.height;

    // Creamy-white glossy Pixar windshield eye background with subtle sky tint
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#eef7ff');
    bg.addColorStop(0.55, '#ffffff');
    bg.addColorStop(1, '#dce9f5');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Soft dark rubber windshield gasket border
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 14;
    ctx.strokeRect(4, 4, w - 8, h - 8);

    // Subtle soft divider shadow between left and right eyes
    const divGrad = ctx.createLinearGradient(w / 2 - 22, 0, w / 2 + 22, 0);
    divGrad.addColorStop(0, 'rgba(148,163,184,0)');
    divGrad.addColorStop(0.5, 'rgba(148,163,184,0.38)');
    divGrad.addColorStop(1, 'rgba(148,163,184,0)');
    ctx.fillStyle = divGrad;
    ctx.fillRect(w / 2 - 22, 0, 44, h);

    const centers = [w * 0.31, w * 0.69];
    const cy = h * 0.54;

    if (mood === 'happy') {
      // Joyful laughing squinted arc eyes ^_^
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 18;
      ctx.lineCap = 'round';
      for (const cx of centers) {
        ctx.beginPath();
        ctx.arc(cx, cy + 28, 52, Math.PI * 1.15, Math.PI * 1.85);
        ctx.stroke();
      }
      // Rosy cute blush ovals below
      ctx.fillStyle = 'rgba(255, 112, 150, 0.35)';
      for (const cx of centers) {
        ctx.beginPath();
        ctx.ellipse(cx + (cx < w / 2 ? -42 : 42), cy + 44, 28, 13, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      // Rich realistic-stylized Pixar irises
      const shiftX = qLook * 44;
      const irisR = mood === 'excited' ? 56 : 50;
      const pupilR = mood === 'excited' ? 30 : 25;

      for (const baseCx of centers) {
        const cx = baseCx + shiftX;

        // Soft drop shadow around iris
        ctx.fillStyle = 'rgba(15, 23, 42, 0.14)';
        ctx.beginPath();
        ctx.arc(cx, cy + 4, irisR + 4, 0, Math.PI * 2);
        ctx.fill();

        // Dark outer limbal ring
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(cx, cy, irisR, 0, Math.PI * 2);
        ctx.fill();

        // Vibrant iris gradient
        const ig = ctx.createRadialGradient(cx, cy + 12, 8, cx, cy, irisR - 4);
        ig.addColorStop(0, '#ffffff');
        ig.addColorStop(0.25, this.irisColor);
        ig.addColorStop(0.85, this.irisColor);
        ig.addColorStop(1, '#0f172a');
        ctx.fillStyle = ig;
        ctx.beginPath();
        ctx.arc(cx, cy, irisR - 4, 0, Math.PI * 2);
        ctx.fill();

        // Bright lower crescent glow in iris (classic Pixar eye depth)
        ctx.fillStyle = 'rgba(255,255,255,0.28)';
        ctx.beginPath();
        ctx.arc(cx, cy + 14, irisR * 0.62, 0.15 * Math.PI, 0.85 * Math.PI);
        ctx.fill();

        // Deep glossy black pupil
        ctx.fillStyle = '#070b14';
        ctx.beginPath();
        ctx.arc(cx, cy, pupilR, 0, Math.PI * 2);
        ctx.fill();

        if (mood === 'excited') {
          // Sparkling golden star inside each eye during TURBO!
          ctx.fillStyle = '#fef08a';
          drawStar(ctx, cx - 10, cy - 10, 4, 18, 6);
        }

        // Large bright primary glossy catchlight
        ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
        ctx.beginPath();
        ctx.ellipse(cx - 18, cy - 19, 15, 11, -0.4, 0, Math.PI * 2);
        ctx.fill();

        // Secondary bottom-right catchlight
        ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
        ctx.beginPath();
        ctx.arc(cx + 16, cy + 16, 6.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Subtle upper eyelid painted in the car's glossy body color (classic Disney Cars look!)
    const baseLid = mood === 'excited' ? 0.12 : 0.24;
    const lidY = h * (baseLid + qBlink * 0.82);

    const lidGrad = ctx.createLinearGradient(0, 0, 0, lidY + 12);
    lidGrad.addColorStop(0, this.bodyColor);
    lidGrad.addColorStop(0.85, this.bodyColor);
    lidGrad.addColorStop(1, 'rgba(0,0,0,0.28)');

    // Eyelid shadow cast onto sclera
    ctx.fillStyle = 'rgba(30, 41, 59, 0.18)';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(w, 0);
    ctx.lineTo(w, lidY + 14);
    ctx.quadraticCurveTo(w * 0.5, lidY - (mood === 'excited' ? 20 : 8) + 14, 0, lidY + 14);
    ctx.closePath();
    ctx.fill();

    // Actual painted car eyelid
    ctx.fillStyle = lidGrad;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(w, 0);
    ctx.lineTo(w, lidY);
    ctx.quadraticCurveTo(w * 0.5, lidY - (mood === 'excited' ? 24 : 10), 0, lidY);
    ctx.closePath();
    ctx.fill();

    // Soft glass reflection streak across entire windshield
    ctx.save();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.beginPath();
    ctx.moveTo(48, 0);
    ctx.lineTo(132, 0);
    ctx.lineTo(64, h);
    ctx.lineTo(-10, h);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    this.texture.needsUpdate = true;
  }

  public dispose(): void {
    this.texture.dispose();
  }
}
