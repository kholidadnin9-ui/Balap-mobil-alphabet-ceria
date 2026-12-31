import * as THREE from 'three';
import { CarDefinition } from './types';
import {
  createCarNumberBadgeTexture,
  createContactShadowTexture,
  createTireBumpTexture,
  EyeCanvasController,
  EyeMood,
} from './textures';

export interface BuiltCar {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  wheelSpinGroups: THREE.Group[];
  frontWheelSteerPivots: THREE.Group[];
  flameGroup: THREE.Group;
  flameInnerMeshes: THREE.Mesh[];
  flameOuterMeshes: THREE.Mesh[];
  tailLightMat: THREE.MeshStandardMaterial;
  eyes: EyeCanvasController;
  shadowMesh: THREE.Mesh;
  updateVisuals: (params: {
    dt: number;
    time: number;
    speed: number;
    steerAngle: number; // negative left, positive right
    isBoosting: boolean;
    isBraking: boolean;
    hopHeight: number;
    hopSquash: number;
    happyTimer: number;
    forceMood?: EyeMood;
  }) => void;
  dispose: () => void;
}

let sharedTireBump: THREE.CanvasTexture | null = null;
let sharedShadowTex: THREE.CanvasTexture | null = null;

function getSharedTireBump(): THREE.CanvasTexture {
  if (!sharedTireBump) sharedTireBump = createTireBumpTexture();
  return sharedTireBump;
}

function getSharedShadowTex(): THREE.CanvasTexture {
  if (!sharedShadowTex) sharedShadowTex = createContactShadowTexture();
  return sharedShadowTex;
}

function createLicensePlateTexture(car: CarDefinition): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 96;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.roundRect(4, 4, 248, 88, 18);
  ctx.fill();
  ctx.strokeStyle = car.secondaryColor;
  ctx.lineWidth = 8;
  ctx.stroke();

  ctx.fillStyle = car.bodyColor;
  ctx.font = 'bold 46px Fredoka, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`★ ${car.number} ★`, 128, 50);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSmileGrilleTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 96;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 96);

  // Dark mouth recess smile shape
  ctx.fillStyle = '#1f2937';
  ctx.beginPath();
  ctx.moveTo(22, 26);
  ctx.quadraticCurveTo(128, 12, 234, 26);
  ctx.quadraticCurveTo(212, 86, 128, 86);
  ctx.quadraticCurveTo(44, 86, 22, 26);
  ctx.closePath();
  ctx.fill();

  // Bright cheerful Disney curved white smile teeth inside top of mouth
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(38, 30);
  ctx.quadraticCurveTo(128, 22, 218, 30);
  ctx.quadraticCurveTo(198, 66, 128, 66);
  ctx.quadraticCurveTo(58, 66, 38, 30);
  ctx.closePath();
  ctx.fill();

  // Cute glossy silver lip rim
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(22, 26);
  ctx.quadraticCurveTo(128, 12, 234, 26);
  ctx.quadraticCurveTo(212, 86, 128, 86);
  ctx.quadraticCurveTo(44, 86, 22, 26);
  ctx.closePath();
  ctx.stroke();

  // Subtle cute tongue hint at bottom
  ctx.fillStyle = '#fb7185';
  ctx.beginPath();
  ctx.ellipse(128, 74, 28, 7, 0, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildDisneyCar(car: CarDefinition): BuiltCar {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  // Glossy Pixar automotive clearcoat enamel paint!
  const paintMat = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(car.bodyColor),
      metalness: 0.28,
      roughness: 0.2,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      reflectivity: 1.0,
    })
  );

  const secondaryMat = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(car.secondaryColor),
      metalness: 0.22,
      roughness: 0.22,
      clearcoat: 0.95,
      clearcoatRoughness: 0.08,
    })
  );

  const accentMat = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(car.accentColor),
      metalness: 0.15,
      roughness: 0.24,
      clearcoat: 0.9,
      clearcoatRoughness: 0.08,
    })
  );

  const chromeMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf1f5f9,
      metalness: 0.92,
      roughness: 0.14,
    })
  );

  const darkTrimMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      metalness: 0.2,
      roughness: 0.55,
    })
  );

  const glassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x1e3a5f,
      metalness: 0.18,
      roughness: 0.08,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
      reflectivity: 1.0,
      side: THREE.DoubleSide,
    })
  );

  const headLightMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xfffbeb,
      emissive: 0xfef08a,
      emissiveIntensity: 1.4,
      roughness: 0.1,
    })
  );

  const tailLightMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xff2a3c,
      emissive: 0xff1e2d,
      emissiveIntensity: 1.35,
      roughness: 0.14,
    })
  );

  // Soft contact shadow directly under the car
  const shadowGeo = track(new THREE.PlaneGeometry(3.45, 5.4));
  const shadowMat = track(
    new THREE.MeshBasicMaterial({
      map: getSharedShadowTex(),
      transparent: true,
      depthWrite: false,
      opacity: 0.72,
    })
  );
  const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = 0.04;
  root.add(shadowMesh);

  // === 1. SCULPTED LOWER CHASSIS (Side profile extruded along X) ===
  // In Shape: x = local Z (front = +2.2, back = -2.1), y = local Y height
  const chassisShape = new THREE.Shape();
  chassisShape.moveTo(-2.05, 0.36);
  chassisShape.quadraticCurveTo(-2.18, 0.78, -1.96, 1.08); // plump rounded rear bumper & deck
  chassisShape.lineTo(-1.12, 1.18); // rear trunk line
  chassisShape.quadraticCurveTo(-0.5, 1.24, 0.65, 1.12); // beltline
  chassisShape.quadraticCurveTo(1.62, 1.06, 2.08, 0.8); // swooping friendly hood
  chassisShape.quadraticCurveTo(2.26, 0.56, 2.06, 0.34); // cute rounded front nose/chin
  chassisShape.lineTo(-2.05, 0.36);

  const chassisGeo = track(
    new THREE.ExtrudeGeometry(chassisShape, {
      depth: 1.88,
      bevelEnabled: true,
      bevelSegments: 5,
      steps: 1,
      bevelSize: 0.24,
      bevelThickness: 0.24,
    })
  );
  // Extrude goes along +Z; rotate Y by -PI/2 so shape X -> +Z (wait: (x,y,z) rotY(-PI/2) => (-z, y, x))
  // Let's center depth first so z in [-0.94, +0.94] -> after rotY(-PI/2), X is centered!
  chassisGeo.translate(0, 0, -0.94);
  chassisGeo.rotateY(-Math.PI / 2);

  const chassisMesh = new THREE.Mesh(chassisGeo, paintMat);
  chassisMesh.castShadow = true;
  chassisMesh.receiveShadow = true;
  bodyGroup.add(chassisMesh);

  // Underbody dark chassis belly tray
  const bellyGeo = track(new THREE.BoxGeometry(1.9, 0.22, 3.85));
  const bellyMesh = new THREE.Mesh(bellyGeo, darkTrimMat);
  bellyMesh.position.set(0, 0.32, 0);
  bodyGroup.add(bellyMesh);

  // Side skirts with secondary racing color
  const skirtGeo = track(new THREE.CapsuleGeometry(0.11, 1.35, 4, 8));
  skirtGeo.rotateX(Math.PI / 2);
  for (const sx of [-1.14, 1.14]) {
    const skirt = new THREE.Mesh(skirtGeo, secondaryMat);
    skirt.position.set(sx, 0.37, -0.02);
    skirt.castShadow = true;
    bodyGroup.add(skirt);
  }

  // === 2. PLUMP FLARED WHEEL-ARCH FENDERS (Pixar Lightning McQueen curves!) ===
  const fenderGeo = track(new THREE.SphereGeometry(0.68, 18, 14));
  fenderGeo.scale(0.62, 0.78, 1.18);
  const wheelPositions: Array<[number, number, boolean]> = [
    [1.06, 1.24, true], // Front Left (+X, +Z)
    [-1.06, 1.24, true], // Front Right (-X, +Z)
    [1.1, -1.16, false], // Rear Left
    [-1.1, -1.16, false], // Rear Right
  ];
  for (const [wx, wz, isFront] of wheelPositions) {
    const fender = new THREE.Mesh(fenderGeo, paintMat);
    fender.position.set(wx * 0.96, isFront ? 0.68 : 0.74, wz);
    if (!isFront) fender.scale.set(1.08, 1.12, 1.08);
    fender.castShadow = true;
    fender.receiveShadow = true;
    bodyGroup.add(fender);

    // Inner dark wheel well cavity
    const wellGeo = track(new THREE.CylinderGeometry(0.56, 0.56, 0.5, 16));
    wellGeo.rotateZ(Math.PI / 2);
    const well = new THREE.Mesh(wellGeo, darkTrimMat);
    well.position.set(wx * 0.88, 0.5, wz);
    bodyGroup.add(well);
  }

  // === 3. SCULPTED ROUNDED CABIN ROOF ===
  const cabinShape = new THREE.Shape();
  cabinShape.moveTo(-1.32, 1.08);
  cabinShape.quadraticCurveTo(-0.88, 1.88, -0.22, 1.94); // graceful fastback rear slope
  cabinShape.quadraticCurveTo(0.28, 1.96, 0.52, 1.78); // soft rounded roof crown
  cabinShape.lineTo(1.05, 1.06); // expressive windshield slope!
  cabinShape.closePath();

  const cabinGeo = track(
    new THREE.ExtrudeGeometry(cabinShape, {
      depth: 1.42,
      bevelEnabled: true,
      bevelSegments: 5,
      steps: 1,
      bevelSize: 0.19,
      bevelThickness: 0.19,
    })
  );
  cabinGeo.translate(0, 0, -0.71);
  cabinGeo.rotateY(-Math.PI / 2);

  const cabinMesh = new THREE.Mesh(cabinGeo, paintMat);
  cabinMesh.castShadow = true;
  cabinMesh.receiveShadow = true;
  bodyGroup.add(cabinMesh);

  // Glossy Hood & Roof Racing Stripes (exact clearance above beveled shell!)
  const stripeMat = secondaryMat;
  if (car.livery === 'stripes') {
    for (const ox of [-0.25, 0.25]) {
      const hs = new THREE.Mesh(track(new THREE.BoxGeometry(0.22, 0.045, 0.96)), stripeMat);
      hs.position.set(ox, 1.29, 1.54);
      hs.rotation.x = 0.25;
      bodyGroup.add(hs);

      const rs = new THREE.Mesh(track(new THREE.BoxGeometry(0.22, 0.045, 0.82)), stripeMat);
      rs.position.set(ox, 2.14, -0.02);
      bodyGroup.add(rs);
    }
  } else {
    const hs = new THREE.Mesh(track(new THREE.BoxGeometry(0.58, 0.045, 0.92)), stripeMat);
    hs.position.set(0, 1.29, 1.54);
    hs.rotation.x = 0.25;
    bodyGroup.add(hs);
  }

  // Badge texture for Roof + Side doors + Hood accent
  const badgeTex = track(createCarNumberBadgeTexture(car));
  const badgeMat = track(
    new THREE.MeshBasicMaterial({
      map: badgeTex,
      transparent: true,
      polygonOffset: true,
      polygonOffsetFactor: -3,
    })
  );

  // Roof badge (easy for kids to recognize their car from behind!)
  const roofBadge = new THREE.Mesh(track(new THREE.PlaneGeometry(0.92, 0.92)), badgeMat);
  roofBadge.rotation.x = -Math.PI / 2;
  roofBadge.rotation.z = Math.PI;
  roofBadge.position.set(0, 2.165, -0.04);
  bodyGroup.add(roofBadge);

  // Side door roundels (+X left and -X right, sitting cleanly outside ±1.18 bevel)
  const sideGeo = track(new THREE.PlaneGeometry(0.98, 0.74));
  const leftBadge = new THREE.Mesh(sideGeo, badgeMat);
  leftBadge.rotation.y = Math.PI / 2;
  leftBadge.position.set(1.205, 0.86, 0.04);
  bodyGroup.add(leftBadge);

  const rightBadge = new THREE.Mesh(sideGeo, badgeMat);
  rightBadge.rotation.y = -Math.PI / 2;
  rightBadge.position.set(-1.205, 0.86, 0.04);
  bodyGroup.add(rightBadge);

  // === 4. ANIMATED EXPRESSIVE PIXAR WINDSHIELD EYES! ===
  const eyes = track(new EyeCanvasController(car.bodyColor, car.eyeColor));
  // Gently curved glass pane wrapping flush onto the beveled cabin front slope
  const eyeGeo = track(new THREE.PlaneGeometry(1.5, 0.74, 14, 4));
  const posAttr = eyeGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const y = posAttr.getY(i);
    const bulge = Math.cos((x / 0.84) * (Math.PI / 2)) * 0.13 - Math.abs(y) * 0.025;
    posAttr.setZ(i, bulge);
  }
  eyeGeo.computeVertexNormals();

  const eyeMat = track(
    new THREE.MeshPhysicalMaterial({
      map: eyes.texture,
      roughness: 0.12,
      metalness: 0.02,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
    })
  );
  const eyeMesh = new THREE.Mesh(eyeGeo, eyeMat);
  eyeMesh.position.set(0, 1.56, 0.96);
  eyeMesh.rotation.x = -0.635;
  bodyGroup.add(eyeMesh);

  // Side tinted glossy windows
  const sideWinShape = new THREE.Shape();
  sideWinShape.moveTo(-0.82, 0);
  sideWinShape.quadraticCurveTo(-0.45, 0.48, 0.16, 0.48);
  sideWinShape.lineTo(0.56, 0);
  sideWinShape.closePath();
  const sideWinGeo = track(new THREE.ShapeGeometry(sideWinShape));

  const leftWin = new THREE.Mesh(sideWinGeo, glassMat);
  leftWin.rotation.y = Math.PI / 2;
  leftWin.scale.x = -1;
  leftWin.position.set(0.915, 1.32, -0.02);
  bodyGroup.add(leftWin);

  const rightWin = new THREE.Mesh(sideWinGeo, glassMat);
  rightWin.rotation.y = -Math.PI / 2;
  rightWin.position.set(-0.915, 1.32, -0.02);
  bodyGroup.add(rightWin);

  // Glossy curved rear window (beautiful reflection in chase camera!)
  const rearWinGeo = track(new THREE.PlaneGeometry(1.38, 0.68, 8, 2));
  const rwPos = rearWinGeo.attributes.position;
  for (let i = 0; i < rwPos.count; i++) {
    const x = rwPos.getX(i);
    rwPos.setZ(i, Math.cos((x / 0.78) * (Math.PI / 2)) * 0.1);
  }
  rearWinGeo.computeVertexNormals();
  const rearWin = new THREE.Mesh(rearWinGeo, glassMat);
  rearWin.rotation.order = 'YXZ';
  rearWin.position.set(0, 1.71, -1.16);
  rearWin.rotation.y = Math.PI;
  rearWin.rotation.x = -0.76;
  bodyGroup.add(rearWin);

  // Cute rounded painted side mirrors
  const mirrorCapGeo = track(new THREE.SphereGeometry(0.14, 12, 10));
  mirrorCapGeo.scale(1.15, 0.78, 0.85);
  const mirrorStalkGeo = track(new THREE.CylinderGeometry(0.035, 0.04, 0.22, 8));
  mirrorStalkGeo.rotateZ(Math.PI / 2);
  for (const sx of [-1, 1]) {
    const stalk = new THREE.Mesh(mirrorStalkGeo, darkTrimMat);
    stalk.position.set(sx * 0.99, 1.32, 0.56);
    bodyGroup.add(stalk);

    const cap = new THREE.Mesh(mirrorCapGeo, paintMat);
    cap.position.set(sx * 1.14, 1.35, 0.55);
    cap.castShadow = true;
    bodyGroup.add(cap);
  }

  // === 5. SMILING FRONT BUMPER & SPARKLING HEADLIGHTS ===
  const smileTex = track(createSmileGrilleTexture());
  const smileGeo = track(new THREE.PlaneGeometry(1.22, 0.44, 8, 2));
  const sp = smileGeo.attributes.position;
  for (let i = 0; i < sp.count; i++) {
    const x = sp.getX(i);
    sp.setZ(i, Math.cos((x / 0.72) * (Math.PI / 2)) * 0.09);
  }
  smileGeo.computeVertexNormals();
  const smileMesh = new THREE.Mesh(
    smileGeo,
    track(
      new THREE.MeshStandardMaterial({
        map: smileTex,
        transparent: true,
        roughness: 0.25,
        metalness: 0.1,
      })
    )
  );
  smileMesh.position.set(0, 0.56, 2.43);
  smileMesh.rotation.x = -0.04;
  bodyGroup.add(smileMesh);

  // Cute round front headlights with gleaming chrome bezels
  const hlRimGeo = track(new THREE.TorusGeometry(0.24, 0.05, 12, 22));
  const hlLensGeo = track(new THREE.SphereGeometry(0.22, 16, 12));
  hlLensGeo.scale(1, 0.86, 0.55);
  for (const sx of [-0.72, 0.72]) {
    const rim = new THREE.Mesh(hlRimGeo, chromeMat);
    rim.position.set(sx, 0.91, 2.32);
    rim.rotation.y = sx * 0.22;
    rim.rotation.x = -0.24;
    bodyGroup.add(rim);

    const lens = new THREE.Mesh(hlLensGeo, headLightMat);
    lens.position.set(sx, 0.91, 2.3);
    lens.rotation.y = sx * 0.22;
    lens.rotation.x = -0.24;
    bodyGroup.add(lens);
  }

  // Cheerful front cheek chrome bumper accents
  const cheekGeo = track(new THREE.CapsuleGeometry(0.055, 0.28, 4, 8));
  cheekGeo.rotateZ(Math.PI / 2);
  for (const sx of [-0.88, 0.88]) {
    const cheek = new THREE.Mesh(cheekGeo, chromeMat);
    cheek.position.set(sx, 0.44, 2.34);
    cheek.rotation.y = sx * 0.28;
    bodyGroup.add(cheek);
  }

  // === 6. REAR SPOILER (Unique playful style per car!) ===
  if (car.spoilerStyle === 'wing' || car.spoilerStyle === 'sport') {
    const pillarGeo = track(new THREE.BoxGeometry(0.11, 0.46, 0.34));
    for (const sx of [-0.66, 0.66]) {
      const p = new THREE.Mesh(pillarGeo, secondaryMat);
      p.position.set(sx, 1.48, -1.9);
      p.rotation.x = -0.22;
      p.castShadow = true;
      bodyGroup.add(p);
    }
    const wingGeo = track(new THREE.BoxGeometry(2.12, 0.12, 0.48));
    const wing = new THREE.Mesh(wingGeo, car.spoilerStyle === 'wing' ? paintMat : secondaryMat);
    wing.position.set(0, 1.72, -1.98);
    wing.rotation.x = 0.14;
    wing.castShadow = true;
    bodyGroup.add(wing);

    // Side endplates
    const plateGeo = track(new THREE.BoxGeometry(0.08, 0.3, 0.56));
    for (const sx of [-1.07, 1.07]) {
      const plate = new THREE.Mesh(plateGeo, accentMat);
      plate.position.set(sx, 1.73, -1.98);
      plate.castShadow = true;
      bodyGroup.add(plate);
    }
  } else if (car.spoilerStyle === 'ducktail') {
    const duckGeo = track(new THREE.CapsuleGeometry(0.14, 1.72, 6, 12));
    duckGeo.rotateZ(Math.PI / 2);
    const duck = new THREE.Mesh(duckGeo, secondaryMat);
    duck.position.set(0, 1.38, -2.02);
    duck.castShadow = true;
    bodyGroup.add(duck);

    // Cute mini roof antenna with golden star ball
    const ant = new THREE.Mesh(track(new THREE.CylinderGeometry(0.025, 0.03, 0.48, 6)), chromeMat);
    ant.position.set(0, 2.34, -0.58);
    ant.rotation.x = -0.25;
    bodyGroup.add(ant);
    const ball = new THREE.Mesh(track(new THREE.SphereGeometry(0.09, 10, 10)), accentMat);
    ball.position.set(0, 2.58, -0.64);
    bodyGroup.add(ball);
  } else {
    // Rounded arch bubbly spoiler (Pink Bintang)
    const archGeo = track(new THREE.TorusGeometry(0.88, 0.11, 10, 24, Math.PI * 0.72));
    const arch = new THREE.Mesh(archGeo, secondaryMat);
    arch.position.set(0, 1.15, -1.96);
    arch.rotation.z = Math.PI * 0.14;
    arch.rotation.x = -0.26;
    arch.scale.set(1.16, 0.68, 1);
    arch.castShadow = true;
    bodyGroup.add(arch);

    // Tiny glossy star ornament on top of spoiler
    const starBall = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.15, 0)), accentMat);
    starBall.position.set(0, 1.82, -2.06);
    bodyGroup.add(starBall);
  }

  // === 7. REAR TAILLIGHTS, LICENSE PLATE & DUAL CHROME EXHAUSTS ===
  const tlRimGeo = track(new THREE.TorusGeometry(0.2, 0.04, 10, 18));
  const tlLensGeo = track(new THREE.SphereGeometry(0.18, 12, 10));
  tlLensGeo.scale(1.1, 0.85, 0.42);
  for (const sx of [-0.72, 0.72]) {
    const rim = new THREE.Mesh(tlRimGeo, chromeMat);
    rim.position.set(sx, 0.95, -2.35);
    bodyGroup.add(rim);

    const lens = new THREE.Mesh(tlLensGeo, tailLightMat);
    lens.position.set(sx, 0.95, -2.34);
    bodyGroup.add(lens);
  }

  // Rear chrome bumper bar
  const rearBarGeo = track(new THREE.CapsuleGeometry(0.09, 1.66, 4, 10));
  rearBarGeo.rotateZ(Math.PI / 2);
  const rearBar = new THREE.Mesh(rearBarGeo, chromeMat);
  rearBar.position.set(0, 0.48, -2.36);
  bodyGroup.add(rearBar);

  // Rear number license plate
  const plateTex = track(createLicensePlateTexture(car));
  const plateMesh = new THREE.Mesh(
    track(new THREE.PlaneGeometry(0.88, 0.34)),
    track(new THREE.MeshBasicMaterial({ map: plateTex, transparent: true }))
  );
  plateMesh.rotation.y = Math.PI;
  plateMesh.position.set(0, 0.84, -2.38);
  bodyGroup.add(plateMesh);

  // Dual polished exhaust pipes + glowing TURBO flames
  const exhaustGeo = track(new THREE.CylinderGeometry(0.11, 0.13, 0.42, 12));
  exhaustGeo.rotateX(Math.PI / 2);
  const flameGroup = new THREE.Group();
  bodyGroup.add(flameGroup);
  const flameOuterMeshes: THREE.Mesh[] = [];
  const flameInnerMeshes: THREE.Mesh[] = [];

  const outerFlameGeo = track(new THREE.ConeGeometry(0.22, 1.5, 10));
  outerFlameGeo.rotateX(-Math.PI / 2);
  outerFlameGeo.translate(0, 0, -0.75);
  const outerFlameMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );

  const innerFlameGeo = track(new THREE.ConeGeometry(0.12, 1.05, 8));
  innerFlameGeo.rotateX(-Math.PI / 2);
  innerFlameGeo.translate(0, 0, -0.52);
  const innerFlameMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );

  for (const sx of [-0.46, 0.46]) {
    const pipe = new THREE.Mesh(exhaustGeo, chromeMat);
    pipe.position.set(sx, 0.38, -2.26);
    bodyGroup.add(pipe);

    const ofm = new THREE.Mesh(outerFlameGeo, outerFlameMat);
    ofm.position.set(sx, 0.38, -2.42);
    flameGroup.add(ofm);
    flameOuterMeshes.push(ofm);

    const ifm = new THREE.Mesh(innerFlameGeo, innerFlameMat);
    ifm.position.set(sx, 0.38, -2.42);
    flameGroup.add(ifm);
    flameInnerMeshes.push(ifm);
  }
  flameGroup.visible = false;

  // === 8. CHUNKY REALISTIC-STYLIZED WHEELS ===
  const tireMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x262930,
      roughness: 0.82,
      metalness: 0.05,
      bumpMap: getSharedTireBump(),
      bumpScale: 0.06,
    })
  );
  const rimPaintMat = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(car.rimColor),
      metalness: 0.65,
      roughness: 0.2,
      clearcoat: 0.8,
    })
  );

  const wheelSpinGroups: THREE.Group[] = [];
  const frontWheelSteerPivots: THREE.Group[] = [];

  const tireGeo = track(new THREE.CylinderGeometry(0.49, 0.49, 0.46, 22));
  tireGeo.rotateZ(Math.PI / 2);
  const sidewallGeo = track(new THREE.TorusGeometry(0.36, 0.13, 10, 22));
  sidewallGeo.rotateY(Math.PI / 2);
  const rimDishGeo = track(new THREE.CylinderGeometry(0.31, 0.31, 0.48, 18));
  rimDishGeo.rotateZ(Math.PI / 2);
  const spokeGeo = track(new THREE.BoxGeometry(0.51, 0.09, 0.56));
  const hubGeo = track(new THREE.SphereGeometry(0.11, 10, 8));

  for (const [wx, wz, isFront] of wheelPositions) {
    const pivot = new THREE.Group();
    pivot.position.set(wx, 0.49, wz);
    root.add(pivot);

    const spinGroup = new THREE.Group();
    pivot.add(spinGroup);

    const tire = new THREE.Mesh(tireGeo, tireMat);
    tire.castShadow = true;
    tire.receiveShadow = true;
    spinGroup.add(tire);

    // Plump rounded sidewall rings for authentic Pixar toy-real rubber feel
    const swOut = new THREE.Mesh(sidewallGeo, tireMat);
    swOut.position.x = wx > 0 ? 0.14 : -0.14;
    spinGroup.add(swOut);

    const rim = new THREE.Mesh(rimDishGeo, rimPaintMat);
    spinGroup.add(rim);

    // 5-spoke playful glossy wheel star
    for (let s = 0; s < 3; s++) {
      const spoke = new THREE.Mesh(spokeGeo, chromeMat);
      spoke.rotation.x = (s * Math.PI) / 3;
      spinGroup.add(spoke);
    }

    const hub = new THREE.Mesh(hubGeo, paintMat);
    hub.scale.set(0.5, 1, 1);
    hub.position.x = wx > 0 ? 0.25 : -0.25;
    spinGroup.add(hub);

    wheelSpinGroups.push(spinGroup);
    if (isFront) {
      frontWheelSteerPivots.push(pivot);
    }
  }

  // Individual randomized blinking phase so all 4 cars feel alive and distinct!
  let blinkTimer = 1.4 + Math.random() * 2.8;
  let blinkProgress = 0;
  let smoothRoll = 0;
  let smoothPitch = 0;
  let smoothLook = 0;

  const updateVisuals: BuiltCar['updateVisuals'] = ({
    dt,
    time,
    speed,
    steerAngle,
    isBoosting,
    isBraking,
    hopHeight,
    hopSquash,
    happyTimer,
    forceMood,
  }) => {
    // Rotate all 4 wheels according to forward distance
    const wheelRadius = 0.49;
    const dAngle = (speed * dt) / wheelRadius;
    for (const wg of wheelSpinGroups) {
      wg.rotation.x += dAngle;
    }

    // Steer front wheels (+steerAngle means turning right => clockwise from above => negative Y rotation)
    const visualSteer = Math.max(-0.48, Math.min(0.48, -steerAngle * 0.55));
    for (const fp of frontWheelSteerPivots) {
      fp.rotation.y = visualSteer;
    }

    // Playful Pixar outward suspension roll, acceleration squat & idle breathing!
    const idleBounce = Math.sin(time * 5.2 + (car.number.charCodeAt(0) || 0)) * (speed < 2 ? 0.028 : 0.012);
    const targetRoll = THREE.MathUtils.clamp(-steerAngle * (0.07 + Math.min(speed / 60, 1) * 0.11), -0.17, 0.17);
    const targetPitch = isBoosting ? -0.075 : isBraking ? 0.065 : -Math.min(speed / 120, 0.03);

    smoothRoll = THREE.MathUtils.lerp(smoothRoll, targetRoll, Math.min(1, dt * 10));
    smoothPitch = THREE.MathUtils.lerp(smoothPitch, targetPitch, Math.min(1, dt * 8));

    bodyGroup.position.y = hopHeight + idleBounce;
    bodyGroup.rotation.z = smoothRoll;
    bodyGroup.rotation.x = smoothPitch;

    // Squash & stretch during cute horn hop!
    const sy = 1 + hopSquash * 0.16;
    const sxz = 1 - hopSquash * 0.08;
    bodyGroup.scale.set(sxz, sy, sxz);

    // Subtle shadow shrink when hopping into the air
    const shadowScale = Math.max(0.7, 1 - hopHeight * 0.14);
    shadowMesh.scale.set(shadowScale, shadowScale, 1);
    shadowMat.opacity = Math.max(0.32, 0.72 - hopHeight * 0.16);

    // Keep wheels loosely connected when hopping
    for (let i = 0; i < wheelSpinGroups.length; i++) {
      const parentPivot = wheelSpinGroups[i].parent;
      if (parentPivot) {
        parentPivot.position.y = 0.49 + hopHeight * 0.85;
      }
    }

    // Taillight brightness
    tailLightMat.emissiveIntensity = isBraking ? 3.2 : isBoosting ? 2.4 : 1.3;

    // Turbo flames flicker & rainbow tint!
    flameGroup.visible = isBoosting;
    if (isBoosting) {
      const flick = 0.85 + Math.sin(time * 55) * 0.28;
      const hue = (time * 1.4) % 1;
      outerFlameMat.color.setHSL(hue, 0.95, 0.6);
      for (const f of flameOuterMeshes) {
        f.scale.set(0.95 + Math.random() * 0.18, 0.95 + Math.random() * 0.18, flick * 1.25);
      }
      for (const f of flameInnerMeshes) {
        f.scale.set(1, 1, flick * 1.05);
      }
    }

    // Blink logic
    blinkTimer -= dt;
    if (blinkTimer <= 0) {
      blinkProgress += dt * 9.5;
      if (blinkProgress >= Math.PI) {
        blinkProgress = 0;
        blinkTimer = 2.4 + Math.random() * 3.4;
      }
    }
    const blinkAmount = blinkProgress > 0 ? Math.sin(blinkProgress) : 0;

    // Eyes gaze toward turning direction!
    // Facing +Z, plane viewed from +Z has canvas left = -X (car's right) and canvas right = +X (car's left)
    const targetLook = THREE.MathUtils.clamp(-steerAngle * 0.95, -0.85, 0.85);
    smoothLook = THREE.MathUtils.lerp(smoothLook, targetLook, Math.min(1, dt * 8));

    let mood: EyeMood = forceMood ?? 'normal';
    if (!forceMood) {
      if (happyTimer > 0) mood = 'happy';
      else if (isBoosting) mood = 'excited';
    }
    eyes.draw(smoothLook, mood, mood === 'happy' ? 0 : blinkAmount);
  };

  return {
    root,
    bodyGroup,
    wheelSpinGroups,
    frontWheelSteerPivots,
    flameGroup,
    flameInnerMeshes,
    flameOuterMeshes,
    tailLightMat,
    eyes,
    shadowMesh,
    updateVisuals,
    dispose: () => {
      for (const d of disposables) {
        d.dispose();
      }
    },
  };
}
