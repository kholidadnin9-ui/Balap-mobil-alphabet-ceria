import * as THREE from 'three';
import { TrackDefinition } from './types';
import {
  createBoostPadTexture,
  createCheckerTexture,
  createChevronSignTexture,
  createCurbTexture,
  createRoadTextures,
  createTerrainTexture,
} from './textures';

export interface StarCollectible {
  id: number;
  s: number;
  d: number;
  worldPos: THREE.Vector3;
  mesh: THREE.Group;
  collectedLap: number; // -1 when active, or lap index when collected
  respawnTimer: number;
  phase: number;
}

export interface BoostPadItem {
  s: number;
  d: number;
  width: number;
  lengthS: number;
}

export interface TrackSample {
  s: number;
  pos: THREE.Vector3;
  tangent: THREE.Vector3;
  right: THREE.Vector3;
  curvature: number; // signed: + right turn, - left turn
}

export interface BuiltTrack {
  def: TrackDefinition;
  group: THREE.Group;
  curve: THREE.CatmullRomCurve3;
  totalLength: number;
  samples: TrackSample[];
  roadHalfWidth: number;
  maxLateral: number;
  stars: StarCollectible[];
  boostPads: BoostPadItem[];
  miniMapPath: string;
  worldToMiniMap: (x: number, z: number) => { x: number; y: number };
  sampleAtS: (s: number) => TrackSample;
  updateAnimated: (dt: number, time: number) => void;
  resetStars: () => void;
  dispose: () => void;
}

const SAMPLE_COUNT = 380;

function seededRandom(seedStart: number): () => number {
  let seed = seedStart;
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

function createStarShapeMesh(
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  ringMat: THREE.Material
): THREE.Group {
  const g = new THREE.Group();
  const star = new THREE.Mesh(geo, mat);
  star.castShadow = true;
  g.add(star);

  const halo = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.06, 6, 18), ringMat);
  halo.rotation.x = Math.PI / 2;
  halo.position.y = -0.82;
  g.add(halo);

  return g;
}

function createFivePointStarGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  const spikes = 5;
  const outer = 0.88;
  const inner = 0.42;
  for (let i = 0; i < spikes * 2; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = (i * Math.PI) / spikes + Math.PI / 2;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.24,
    bevelEnabled: true,
    bevelThickness: 0.12,
    bevelSize: 0.1,
    bevelSegments: 2,
  });
  geo.center();
  return geo;
}

export function buildTrack(def: TrackDefinition): BuiltTrack {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const trackRes = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const rand = seededRandom(def.id === 'meadow' ? 101 : def.id === 'beach' ? 202 : 303);

  // Build smooth closed 3D spline
  const pts = def.controlPoints.map((p) => new THREE.Vector3(p.x, p.y, p.z));
  const curve = new THREE.CatmullRomCurve3(pts, true, 'centripetal', 0.5);
  const totalLength = curve.getLength();
  const roadHalfWidth = def.roadWidth * 0.5;
  const maxLateral = roadHalfWidth + 1.05; // allows riding onto beveled colorful curbs, softly blocked before guardrail

  const up = new THREE.Vector3(0, 1, 0);
  const samples: TrackSample[] = [];
  for (let i = 0; i < SAMPLE_COUNT; i++) {
    const s = i / SAMPLE_COUNT;
    const pos = curve.getPointAt(s);
    const tangent = curve.getTangentAt(s).normalize();
    const flatTan = new THREE.Vector3(tangent.x, 0, tangent.z).normalize();
    const right = new THREE.Vector3().crossVectors(flatTan, up).normalize();
    samples.push({ s, pos, tangent, right, curvature: 0 });
  }

  // Compute signed curvature per sample (+ = curving right, - = curving left)
  const stepDist = totalLength / SAMPLE_COUNT;
  for (let i = 0; i < SAMPLE_COUNT; i++) {
    const prev = samples[(i - 4 + SAMPLE_COUNT) % SAMPLE_COUNT];
    const next = samples[(i + 4) % SAMPLE_COUNT];
    const dt = new THREE.Vector3().subVectors(next.tangent, prev.tangent);
    const signed = dt.dot(samples[i].right) / (stepDist * 8);
    samples[i].curvature = signed;
  }

  const sampleAtS = (rawS: number): TrackSample => {
    const s = ((rawS % 1) + 1) % 1;
    const f = s * SAMPLE_COUNT;
    const i0 = Math.floor(f) % SAMPLE_COUNT;
    const i1 = (i0 + 1) % SAMPLE_COUNT;
    const t = f - Math.floor(f);
    const a = samples[i0];
    const b = samples[i1];
    const pos = new THREE.Vector3().lerpVectors(a.pos, b.pos, t);
    const tangent = new THREE.Vector3().lerpVectors(a.tangent, b.tangent, t).normalize();
    const flatTan = new THREE.Vector3(tangent.x, 0, tangent.z).normalize();
    const right = new THREE.Vector3().crossVectors(flatTan, up).normalize();
    const curvature = THREE.MathUtils.lerp(a.curvature, b.curvature, t);
    return { s, pos, tangent, right, curvature };
  };

  // Helper: build continuous ribbon along closed spline
  const buildRibbonGeometry = (
    offsetLeft: number,
    offsetRight: number,
    yLeft: number,
    yRight: number,
    vScale = 1
  ): THREE.BufferGeometry => {
    const count = SAMPLE_COUNT + 1;
    const positions = new Float32Array(count * 2 * 3);
    const uvs = new Float32Array(count * 2 * 2);
    const indices: number[] = [];

    for (let i = 0; i <= SAMPLE_COUNT; i++) {
      const smp = samples[i % SAMPLE_COUNT];
      const v = (i / SAMPLE_COUNT) * vScale;
      const pL = smp.pos.clone().addScaledVector(smp.right, offsetLeft);
      pL.y += yLeft;
      const pR = smp.pos.clone().addScaledVector(smp.right, offsetRight);
      pR.y += yRight;

      const idx = i * 2;
      positions[idx * 3] = pL.x;
      positions[idx * 3 + 1] = pL.y;
      positions[idx * 3 + 2] = pL.z;

      positions[(idx + 1) * 3] = pR.x;
      positions[(idx + 1) * 3 + 1] = pR.y;
      positions[(idx + 1) * 3 + 2] = pR.z;

      uvs[idx * 2] = 0;
      uvs[idx * 2 + 1] = v;
      uvs[(idx + 1) * 2] = 1;
      uvs[(idx + 1) * 2 + 1] = v;

      if (i < SAMPLE_COUNT) {
        const a = idx;
        const b = idx + 1;
        const c = idx + 2;
        const d = idx + 3;
        // Upward (+Y) right-handed winding: (b - a) x (c - a) = right x tangent = +up
        indices.push(a, b, c);
        indices.push(b, d, c);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return trackRes(geo);
  };

  // === 1. ROAD ASPHALT MESH ===
  const roadTex = createRoadTextures(def.id);
  trackRes(roadTex.map);
  trackRes(roadTex.bumpMap);
  trackRes(roadTex.roughnessMap);

  const roadGeo = buildRibbonGeometry(-roadHalfWidth, roadHalfWidth, 0.04, 0.04, 1);
  const roadMat = trackRes(
    new THREE.MeshStandardMaterial({
      map: roadTex.map,
      bumpMap: roadTex.bumpMap,
      bumpScale: 0.04,
      roughnessMap: roadTex.roughnessMap,
      roughness: 0.85,
      metalness: 0.04,
    })
  );
  const roadMesh = new THREE.Mesh(roadGeo, roadMat);
  roadMesh.receiveShadow = true;
  group.add(roadMesh);

  // === 2. BEVELED COLORFUL RUMBLE CURBS ===
  const curbTex = trackRes(createCurbTexture(def.curbColorA, def.curbColorB));
  const curbMat = trackRes(
    new THREE.MeshStandardMaterial({
      map: curbTex,
      roughness: 0.42,
      metalness: 0.05,
    })
  );
  const curbW = 1.65;
  const leftCurbGeo = buildRibbonGeometry(-roadHalfWidth - curbW, -roadHalfWidth + 0.08, 0.14, 0.05, 1);
  const rightCurbGeo = buildRibbonGeometry(roadHalfWidth - 0.08, roadHalfWidth + curbW, 0.05, 0.14, 1);
  const leftCurb = new THREE.Mesh(leftCurbGeo, curbMat);
  const rightCurb = new THREE.Mesh(rightCurbGeo, curbMat);
  leftCurb.receiveShadow = true;
  rightCurb.receiveShadow = true;
  group.add(leftCurb, rightCurb);

  // === 3. GRASSY/SANDY SHOULDER EMBANKMENT SKIRTS (No floating roads!) ===
  const terrainTex = trackRes(createTerrainTexture(def.id, def.groundColor, def.groundAccent));
  const shoulderMat = trackRes(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(def.groundAccent),
      roughness: 0.92,
      metalness: 0.0,
    })
  );
  const skirtMat = trackRes(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(def.groundColor).multiplyScalar(0.88),
      roughness: 0.95,
      metalness: 0.0,
    })
  );

  // Flat friendly shoulder outside curbs
  const shL = new THREE.Mesh(
    buildRibbonGeometry(-roadHalfWidth - curbW - 3.6, -roadHalfWidth - curbW + 0.05, -0.02, 0.13, 1),
    shoulderMat
  );
  const shR = new THREE.Mesh(
    buildRibbonGeometry(roadHalfWidth + curbW - 0.05, roadHalfWidth + curbW + 3.6, 0.13, -0.02, 1),
    shoulderMat
  );
  shL.receiveShadow = true;
  shR.receiveShadow = true;
  group.add(shL, shR);

  // Sloped bank descending cleanly down beneath terrain
  const bankL = new THREE.Mesh(
    buildRibbonGeometry(-roadHalfWidth - curbW - 14.5, -roadHalfWidth - curbW - 3.4, -7.5, -0.01, 1),
    skirtMat
  );
  const bankR = new THREE.Mesh(
    buildRibbonGeometry(roadHalfWidth + curbW + 3.4, roadHalfWidth + curbW + 14.5, -0.01, -7.5, 1),
    skirtMat
  );
  bankL.receiveShadow = true;
  bankR.receiveShadow = true;
  group.add(bankL, bankR);

  // === 4. SOFT CUSHIONED GUARDRAIL POSTS & TOP RAILS ===
  const railDist = roadHalfWidth + curbW + 1.1;
  const railTubeMat = trackRes(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(def.railColor),
      roughness: 0.28,
      metalness: 0.12,
      clearcoat: 0.65,
    })
  );
  const railWhiteMat = trackRes(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.35,
    })
  );

  for (const side of [-1, 1]) {
    const railPts: THREE.Vector3[] = [];
    for (let i = 0; i < SAMPLE_COUNT; i += 2) {
      const smp = samples[i];
      const p = smp.pos.clone().addScaledVector(smp.right, side * railDist);
      p.y += 0.85;
      railPts.push(p);
    }
    const rCurve = new THREE.CatmullRomCurve3(railPts, true);
    const rGeo = trackRes(new THREE.TubeGeometry(rCurve, 220, 0.17, 6, true));
    const rMesh = new THREE.Mesh(rGeo, railTubeMat);
    rMesh.castShadow = false;
    rMesh.receiveShadow = true;
    group.add(rMesh);

    const lowPts = railPts.map((p) => new THREE.Vector3(p.x, p.y - 0.36, p.z));
    const lowCurve = new THREE.CatmullRomCurve3(lowPts, true);
    const lowGeo = trackRes(new THREE.TubeGeometry(lowCurve, 200, 0.11, 5, true));
    group.add(new THREE.Mesh(lowGeo, railWhiteMat));
  }

  // Instanced cute rounded fence posts with colorful caps
  const postStep = 4;
  const postCount = Math.floor(SAMPLE_COUNT / postStep) * 2;
  const postGeo = trackRes(new THREE.CylinderGeometry(0.18, 0.22, 1.15, 8));
  const capGeo = trackRes(new THREE.SphereGeometry(0.24, 8, 8));
  const postMesh = new THREE.InstancedMesh(postGeo, railWhiteMat, postCount);
  const capMat = trackRes(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.25 }));
  const capMesh = new THREE.InstancedMesh(capGeo, capMat, postCount);
  const postColors = [0xff4d6d, 0xffbe0b, 0x38bdf8, 0x4ade80, 0xc084fc];
  const dummy = new THREE.Object3D();
  let pi = 0;
  for (let i = 0; i < SAMPLE_COUNT; i += postStep) {
    const smp = samples[i];
    for (const side of [-1, 1]) {
      if (pi >= postCount) break;
      const p = smp.pos.clone().addScaledVector(smp.right, side * railDist);
      dummy.position.set(p.x, p.y + 0.56, p.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      postMesh.setMatrixAt(pi, dummy.matrix);

      dummy.position.set(p.x, p.y + 1.15, p.z);
      dummy.updateMatrix();
      capMesh.setMatrixAt(pi, dummy.matrix);
      capMesh.setColorAt(pi, new THREE.Color(postColors[(i / postStep) % postColors.length]));
      pi++;
    }
  }
  if (capMesh.instanceColor) capMesh.instanceColor.needsUpdate = true;
  group.add(postMesh, capMesh);

  // === 5. SCULPTED ROLLING WORLD TERRAIN (Smoothly dipped under road & lake!) ===
  const terrainSize = 860;
  const terrainSegs = 88;
  const tGeo = trackRes(new THREE.PlaneGeometry(terrainSize, terrainSize, terrainSegs, terrainSegs));
  tGeo.rotateX(-Math.PI / 2);

  // Downsampled track samples for fast nearest-distance height evaluation
  const checkSamples: TrackSample[] = [];
  for (let i = 0; i < SAMPLE_COUNT; i += 3) checkSamples.push(samples[i]);

  const computeNearestTrack = (x: number, z: number): { dist: number; y: number } => {
    let minD2 = Infinity;
    let ny = 0;
    for (let i = 0; i < checkSamples.length; i++) {
      const sp = checkSamples[i].pos;
      const dx = x - sp.x;
      const dz = z - sp.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < minD2) {
        minD2 = d2;
        ny = sp.y;
      }
    }
    return { dist: Math.sqrt(minD2), y: ny };
  };

  const tPos = tGeo.attributes.position;
  for (let i = 0; i < tPos.count; i++) {
    const vx = tPos.getX(i);
    const vz = tPos.getZ(i);
    const { dist, y: ty } = computeNearestTrack(vx, vz);

    const radial = Math.hypot(vx, vz);
    const rolling =
      Math.sin(vx * 0.018) * Math.cos(vz * 0.017) * 5.2 +
      Math.sin(vx * 0.042 + vz * 0.031) * 2.1;

    let naturalH = rolling + (def.id === 'canyon' ? 2.5 : def.id === 'beach' ? -0.4 : 0.8);

    // Inner valley scenic lake / lagoon / oasis
    if (radial < 88) {
      const lakeFactor = Math.cos((radial / 88) * (Math.PI / 2));
      naturalH -= lakeFactor * (def.id === 'beach' ? 8.5 : 7.5);
    }

    // Outer beach ocean dip on one side OR distant scenic Disney rolling hills
    if (def.id === 'beach') {
      if (radial > 205) {
        const edgeFade = Math.min(1, (radial - 205) / 70);
        naturalH = THREE.MathUtils.lerp(naturalH, -5.8, edgeFade);
      }
    } else if (radial > 195) {
      const rim = Math.min(1, (radial - 195) / 145);
      const peakScale = def.id === 'canyon' ? 42 : 34;
      const mtn = (0.55 + 0.45 * Math.sin(Math.atan2(vz, vx) * 6 + radial * 0.01)) * peakScale;
      naturalH += rim * rim * mtn;
    }

    // Blend seamlessly underneath the track roadbed so terrain never clips asphalt!
    const safeInner = roadHalfWidth + 10.5;
    const safeOuter = roadHalfWidth + 32;
    let finalY: number;
    if (dist <= safeInner) {
      finalY = ty - 2.6;
    } else if (dist < safeOuter) {
      const u = (dist - safeInner) / (safeOuter - safeInner);
      const smooth = u * u * (3 - 2 * u);
      finalY = THREE.MathUtils.lerp(ty - 1.6, naturalH, smooth);
    } else {
      finalY = naturalH;
    }

    tPos.setY(i, finalY);
  }
  tGeo.computeVertexNormals();

  const terrainMat = trackRes(
    new THREE.MeshStandardMaterial({
      map: terrainTex,
      roughness: 0.92,
      metalness: 0.02,
    })
  );
  const terrainMesh = new THREE.Mesh(tGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  group.add(terrainMesh);

  // === 6. SPARKLING SUNLIT WATER PLANE ===
  let waterMesh: THREE.Mesh | null = null;
  if (def.waterColor !== undefined && def.waterLevel !== undefined) {
    const waterSize = def.id === 'beach' ? 1100 : 210;
    const waterGeo = trackRes(new THREE.CircleGeometry(waterSize * 0.5, 48));
    waterGeo.rotateX(-Math.PI / 2);
    const waterMat = trackRes(
      new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(def.waterColor),
        roughness: 0.14,
        metalness: 0.08,
        clearcoat: 1.0,
        clearcoatRoughness: 0.08,
        transparent: true,
        opacity: 0.88,
      })
    );
    waterMesh = new THREE.Mesh(waterGeo, waterMat);
    waterMesh.position.y = def.waterLevel;
    group.add(waterMesh);
  }

  // === 7. START / FINISH CHECKERED STRIP & GRAND DISNEY FESTIVAL GANTRY ===
  const s0 = sampleAtS(0);
  // Right-handed orthonormal basis: +X = left (-right), +Y = up, +Z = forward
  const alignAtSample = (obj: THREE.Object3D, smp: TrackSample, followSlope = false) => {
    obj.position.copy(smp.pos);
    const left = smp.right.clone().negate();
    if (followSlope) {
      const fwd = smp.tangent.clone().normalize();
      const orthoUp = new THREE.Vector3().crossVectors(fwd, left).normalize();
      const m = new THREE.Matrix4().makeBasis(left, orthoUp, fwd);
      obj.quaternion.setFromRotationMatrix(m);
    } else {
      const flatFwd = new THREE.Vector3(smp.tangent.x, 0, smp.tangent.z).normalize();
      const m = new THREE.Matrix4().makeBasis(left, up, flatFwd);
      obj.quaternion.setFromRotationMatrix(m);
    }
  };

  const stripTex = trackRes(createCheckerTexture());
  const stripMesh = new THREE.Mesh(
    trackRes(new THREE.PlaneGeometry(def.roadWidth - 0.4, 4.6)),
    trackRes(
      new THREE.MeshStandardMaterial({
        map: stripTex,
        roughness: 0.55,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      })
    )
  );
  const stripHolder = new THREE.Group();
  alignAtSample(stripHolder, s0, true);
  stripMesh.rotation.x = -Math.PI / 2;
  stripMesh.position.y = 0.08;
  stripHolder.add(stripMesh);
  group.add(stripHolder);

  // Grand arched Start/Finish gantry with spinning pinwheels!
  const gantry = new THREE.Group();
  alignAtSample(gantry, s0);
  const pillarX = roadHalfWidth + 2.4;
  const pillarGeo = trackRes(new THREE.CylinderGeometry(0.68, 0.85, 11.2, 12));
  const pillarMat = trackRes(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.28,
      clearcoat: 0.6,
    })
  );
  const spireMat = trackRes(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(def.curbColorA),
      roughness: 0.25,
      clearcoat: 0.8,
    })
  );
  const pinwheels: THREE.Object3D[] = [];
  const bladeColors = [0xff4d6d, 0xffbe0b, 0x4ade80, 0x38bdf8, 0xc084fc];
  const bladeGeo = trackRes(new THREE.ConeGeometry(0.55, 1.9, 4));
  bladeGeo.translate(0, 0.95, 0);

  for (const sx of [-pillarX, pillarX]) {
    const p = new THREE.Mesh(pillarGeo, pillarMat);
    p.position.set(sx, 5.5, 0);
    p.castShadow = true;
    gantry.add(p);

    // Colorful decorative rings on gantry towers
    for (const ry of [2.4, 5.2, 8.0]) {
      const ring = new THREE.Mesh(trackRes(new THREE.TorusGeometry(0.76, 0.16, 8, 16)), spireMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(sx, ry, 0);
      gantry.add(ring);
    }

    // Castle-like cute pointed turret roof cap
    const turret = new THREE.Mesh(trackRes(new THREE.ConeGeometry(1.15, 2.5, 12)), spireMat);
    turret.position.set(sx, 12.2, 0);
    turret.castShadow = true;
    gantry.add(turret);

    // Giant spinning colorful pinwheels on both sides of the gantry (for racers & title showcase!)
    for (const pz of [-1.05, 1.05]) {
      const pw = new THREE.Group();
      pw.position.set(sx, 10.6, pz);
      for (let b = 0; b < 5; b++) {
        const bm = trackRes(new THREE.MeshStandardMaterial({ color: bladeColors[b], roughness: 0.3 }));
        const blade = new THREE.Mesh(bladeGeo, bm);
        blade.rotation.z = (b / 5) * Math.PI * 2;
        pw.add(blade);
      }
      const centerBtn = new THREE.Mesh(
        trackRes(new THREE.SphereGeometry(0.32, 10, 8)),
        trackRes(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2 }))
      );
      pw.add(centerBtn);
      gantry.add(pw);
      pinwheels.push(pw);
    }
  }

  // Top checkered rainbow FINISH banner board (double sided!)
  const bannerTex = trackRes(createCheckerTexture('★ FINISH ★'));
  const bannerGeo = trackRes(new THREE.BoxGeometry(pillarX * 2 + 0.8, 3.1, 0.6));
  const bannerMat = trackRes(new THREE.MeshStandardMaterial({ map: bannerTex, roughness: 0.35 }));
  const bannerSideMat = trackRes(new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.35 }));
  const banner = new THREE.Mesh(bannerGeo, [
    bannerSideMat,
    bannerSideMat,
    bannerSideMat,
    bannerSideMat,
    bannerMat,
    bannerMat,
  ]);
  banner.position.set(0, 9.5, 0);
  banner.castShadow = true;
  gantry.add(banner);
  group.add(gantry);

  // === 8. RAINBOW ANIMATED BOOST PADS ===
  const boostTex = trackRes(createBoostPadTexture());
  const boostMat = trackRes(
    new THREE.MeshStandardMaterial({
      map: boostTex,
      emissiveMap: boostTex,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.52,
      roughness: 0.2,
      polygonOffset: true,
      polygonOffsetFactor: -3,
    })
  );
  const boostPads: BoostPadItem[] = [];
  const boostPadW = 5.4;
  const boostPadLen = 11.5;
  const boostGeo = trackRes(new THREE.PlaneGeometry(boostPadW, boostPadLen));
  boostGeo.rotateX(-Math.PI / 2);

  def.boostPositions.forEach((bs, idx) => {
    const lateral = idx % 2 === 0 ? -2.2 : 2.2;
    const smp = sampleAtS(bs);
    const holder = new THREE.Group();
    alignAtSample(holder, smp, true);
    const pad = new THREE.Mesh(boostGeo, boostMat);
    // Local +X is left (-right), so -lateral places pad at smp.pos + smp.right * lateral
    pad.position.set(-lateral, 0.09, 0);
    // Rotate pad so upward chevron UV points toward +Z (forward direction!)
    pad.rotation.y = Math.PI;
    holder.add(pad);
    group.add(holder);

    boostPads.push({
      s: bs,
      d: lateral,
      width: boostPadW * 0.68,
      lengthS: (boostPadLen * 0.65) / totalLength,
    });
  });

  // === 9. FLOATING SPINNING GOLDEN STARS ALONG WINDING RACING LINE ===
  const starGeo = trackRes(createFivePointStarGeometry());
  const starMat = trackRes(
    new THREE.MeshPhysicalMaterial({
      color: 0xffd000,
      emissive: 0xffa200,
      emissiveIntensity: 0.42,
      metalness: 0.65,
      roughness: 0.16,
      clearcoat: 1.0,
    })
  );
  const haloMat = trackRes(
    new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.55,
    })
  );

  const stars: StarCollectible[] = [];
  const clusterCount = 12;
  let starId = 0;
  for (let c = 0; c < clusterCount; c++) {
    const baseS = (c + 0.45) / clusterCount;
    const centerSmp = sampleAtS(baseS);
    // Guide kids smoothly toward the inside apex of winding turns!
    let guideD = THREE.MathUtils.clamp(centerSmp.curvature * 240, -roadHalfWidth * 0.52, roadHalfWidth * 0.52);
    if (Math.abs(guideD) < 1.2) {
      guideD = c % 2 === 0 ? -2.8 : 2.8;
    }
    for (let k = -1; k <= 1; k++) {
      const ss = (baseS + k * 0.011 + 1) % 1;
      const smp = sampleAtS(ss);
      const dd = guideD;
      const worldPos = smp.pos.clone().addScaledVector(smp.right, dd);
      worldPos.y += 1.45;
      const mesh = createStarShapeMesh(starGeo, starMat, haloMat);
      mesh.position.copy(worldPos);
      group.add(mesh);

      stars.push({
        id: starId++,
        s: ss,
        d: dd,
        worldPos,
        mesh,
        collectedLap: -1,
        respawnTimer: 0,
        phase: c * 0.9 + k * 0.45,
      });
    }
  }

  // === 10. CURVE CHEVRON WARNING SIGNS (Automatically placed outside winding bends!) ===
  const chevRightTex = trackRes(createChevronSignTexture(true));
  const chevLeftTex = trackRes(createChevronSignTexture(false));
  const signGeo = trackRes(new THREE.BoxGeometry(3.4, 1.7, 0.22));
  const signPostGeo = trackRes(new THREE.CylinderGeometry(0.14, 0.16, 2.4, 6));
  const signBackMat = trackRes(new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.4 }));
  const signRightMat = trackRes(new THREE.MeshStandardMaterial({ map: chevRightTex, roughness: 0.35 }));
  const signLeftMat = trackRes(new THREE.MeshStandardMaterial({ map: chevLeftTex, roughness: 0.35 }));

  let lastSignIdx = -20;
  for (let i = 0; i < SAMPLE_COUNT; i += 6) {
    const smp = samples[i];
    if (Math.abs(smp.curvature) > 0.0115 && i - lastSignIdx >= 11) {
      lastSignIdx = i;
      const turningRight = smp.curvature > 0;
      // Place sign on the OUTSIDE of the bend so approaching driver sees it head-on!
      const outside = turningRight ? -1 : 1;
      const holder = new THREE.Group();
      const pos = smp.pos.clone().addScaledVector(smp.right, outside * (railDist + 1.8));
      holder.position.copy(pos);

      const post = new THREE.Mesh(signPostGeo, railWhiteMat);
      post.position.y = 1.2;
      holder.add(post);

      const faceMat = turningRight ? signRightMat : signLeftMat;
      const board = new THREE.Mesh(signGeo, [
        signBackMat,
        signBackMat,
        signBackMat,
        signBackMat,
        faceMat,
        faceMat,
      ]);
      board.position.y = 2.75;
      board.castShadow = true;
      holder.add(board);

      // Face slightly back toward approaching cars
      const approachPt = samples[(i - 8 + SAMPLE_COUNT) % SAMPLE_COUNT].pos;
      holder.lookAt(approachPt.x, pos.y, approachPt.z);
      group.add(holder);
    }
  }

  // === 11. OVERHEAD SCENIC ARCHES (Rainbow Balloons / Surf Arch / Sandstone Canyon Arches!) ===
  const buildRainbowBalloonArch = (sVal: number) => {
    const smp = sampleAtS(sVal);
    const holder = new THREE.Group();
    alignAtSample(holder, smp);
    const span = roadHalfWidth + 3.2;
    const count = 17;
    const bGeo = trackRes(new THREE.SphereGeometry(1.28, 12, 10));
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1);
      const a = t * Math.PI;
      const x = Math.cos(a) * span;
      const y = Math.sin(a) * 11.5 + 0.8;
      const col = postColors[i % postColors.length];
      const mat = trackRes(
        new THREE.MeshPhysicalMaterial({
          color: col,
          roughness: 0.18,
          clearcoat: 1.0,
          clearcoatRoughness: 0.08,
        })
      );
      const b = new THREE.Mesh(bGeo, mat);
      b.position.set(x, y, (i % 2 === 0 ? 1 : -1) * 0.25);
      b.scale.set(1.05, 1.0, 1.0);
      b.castShadow = true;
      holder.add(b);
    }
    group.add(holder);
  };

  const buildCanyonRockArch = (sVal: number) => {
    const smp = sampleAtS(sVal);
    const holder = new THREE.Group();
    alignAtSample(holder, smp);
    const archGeo = trackRes(new THREE.TorusGeometry(roadHalfWidth + 4.4, 2.9, 9, 18, Math.PI));
    const archMat = trackRes(
      new THREE.MeshStandardMaterial({
        color: 0xd96b38,
        roughness: 0.9,
        flatShading: true,
      })
    );
    const arch = new THREE.Mesh(archGeo, archMat);
    arch.scale.set(1.0, 0.82, 1.35);
    arch.position.y = -0.8;
    arch.castShadow = true;
    arch.receiveShadow = true;
    holder.add(arch);

    // Colorful fiesta pennant triangles hanging gently beneath the arch!
    const flagGeo = trackRes(new THREE.ConeGeometry(0.55, 1.15, 3));
    flagGeo.rotateX(Math.PI);
    for (let f = -5; f <= 5; f++) {
      const fm = trackRes(new THREE.MeshStandardMaterial({ color: postColors[Math.abs(f) % postColors.length], roughness: 0.4 }));
      const flag = new THREE.Mesh(flagGeo, fm);
      flag.position.set(f * 1.65, 8.6 + (f * f) * 0.06, 0);
      holder.add(flag);
    }
    group.add(holder);
  };

  if (def.id === 'canyon') {
    buildCanyonRockArch(0.28);
    buildCanyonRockArch(0.56);
    buildCanyonRockArch(0.82);
  } else {
    buildRainbowBalloonArch(0.33);
    buildRainbowBalloonArch(0.67);
  }

  // === 12. FLOATING HOT AIR BALLOONS IN THE SUNNY SKY ===
  const balloons: Array<{ obj: THREE.Group; baseY: number; speed: number; phase: number }> = [];
  const balloonPalette = [
    [0xff4d6d, 0xfef08a],
    [0x38bdf8, 0xffffff],
    [0xc084fc, 0xfde047],
    [0x4ade80, 0xfb923c],
    [0xff85a1, 0x7dd3fc],
    [0xfbbf24, 0xef4444],
  ];
  const envGeo = trackRes(new THREE.SphereGeometry(5.6, 16, 14));
  const envBotGeo = trackRes(new THREE.ConeGeometry(4.2, 4.2, 14));
  envBotGeo.rotateX(Math.PI);
  const basketGeo = trackRes(new THREE.BoxGeometry(2.1, 1.7, 2.1));
  const basketMat = trackRes(new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.85 }));

  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2 + 0.35;
    const rad = i % 2 === 0 ? 70 + rand() * 35 : 195 + rand() * 45;
    const bg = new THREE.Group();
    const [c1, c2] = balloonPalette[i % balloonPalette.length];

    const envMat = trackRes(
      new THREE.MeshPhysicalMaterial({ color: c1, roughness: 0.35, clearcoat: 0.3 })
    );
    const bandMat = trackRes(
      new THREE.MeshPhysicalMaterial({ color: c2, roughness: 0.35, clearcoat: 0.3 })
    );
    const env = new THREE.Mesh(envGeo, envMat);
    env.scale.set(1, 1.12, 1);
    bg.add(env);

    const band = new THREE.Mesh(trackRes(new THREE.TorusGeometry(5.52, 0.72, 8, 22)), bandMat);
    band.rotation.x = Math.PI / 2;
    bg.add(band);

    const bot = new THREE.Mesh(envBotGeo, bandMat);
    bot.position.y = -5.6;
    bg.add(bot);

    const basket = new THREE.Mesh(basketGeo, basketMat);
    basket.position.y = -9.4;
    bg.add(basket);

    const by = 42 + rand() * 24;
    bg.position.set(Math.cos(angle) * rad, by, Math.sin(angle) * rad);
    group.add(bg);
    balloons.push({ obj: bg, baseY: by, speed: 0.55 + rand() * 0.45, phase: rand() * Math.PI * 2 });
  }

  // === 13. THEME-SPECIFIC STORYBOOK SCENERY ===
  const spinningObjects: Array<{ obj: THREE.Object3D; axis: 'x' | 'y' | 'z'; rate: number }> = [];
  const boats: Array<{ obj: THREE.Group; basePos: THREE.Vector3; phase: number; orbitR: number }> = [];

  const getSafeTerrainSpot = (
    minTrackDist: number,
    maxTrackDist: number,
    avoidWater = true
  ): THREE.Vector3 | null => {
    for (let attempt = 0; attempt < 24; attempt++) {
      const si = Math.floor(rand() * SAMPLE_COUNT);
      const smp = samples[si];
      const side = rand() > 0.5 ? 1 : -1;
      const offset = minTrackDist + rand() * (maxTrackDist - minTrackDist);
      const px = smp.pos.x + smp.right.x * side * offset;
      const pz = smp.pos.z + smp.right.z * side * offset;

      // Ensure not too close to ANY part of the winding loop
      const near = computeNearestTrack(px, pz);
      if (near.dist < minTrackDist - 1.5) continue;

      const radial = Math.hypot(px, pz);
      if (avoidWater && radial < 68) continue;
      if (avoidWater && def.id === 'beach' && radial > 202) continue;

      // Estimate terrain Y at (px, pz)
      const rolling =
        Math.sin(px * 0.018) * Math.cos(pz * 0.017) * 5.2 +
        Math.sin(px * 0.042 + pz * 0.031) * 2.1;
      let y = rolling + (def.id === 'canyon' ? 2.5 : def.id === 'beach' ? -0.4 : 0.8);
      if (radial < 88) {
        y -= Math.cos((radial / 88) * (Math.PI / 2)) * (def.id === 'beach' ? 8.5 : 7.5);
      }
      if (avoidWater && def.waterLevel !== undefined && y < def.waterLevel + 0.6) continue;

      const safeInner = roadHalfWidth + 10.5;
      const safeOuter = roadHalfWidth + 32;
      if (near.dist < safeOuter) {
        const u = Math.max(0, (near.dist - safeInner) / (safeOuter - safeInner));
        const smooth = u * u * (3 - 2 * u);
        y = THREE.MathUtils.lerp(near.y - 1.2, y, smooth);
      }
      return new THREE.Vector3(px, y, pz);
    }
    return null;
  };

  if (def.id === 'meadow') {
    // Fluffy Pixar storybook trees (emerald, lime, cherry blossom)
    const trunkMat = trackRes(new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.9 }));
    const foliageMats = [
      trackRes(new THREE.MeshStandardMaterial({ color: 0x2ea043, roughness: 0.72 })),
      trackRes(new THREE.MeshStandardMaterial({ color: 0x4cc946, roughness: 0.7 })),
      trackRes(new THREE.MeshStandardMaterial({ color: 0x238636, roughness: 0.75 })),
      trackRes(new THREE.MeshStandardMaterial({ color: 0xff8fab, roughness: 0.65 })), // cheerful cherry blossom!
    ];
    const trunkGeo = trackRes(new THREE.CylinderGeometry(0.42, 0.68, 3.6, 8));
    const puffGeo = trackRes(new THREE.IcosahedronGeometry(2.4, 2));
    const pineGeo = trackRes(new THREE.ConeGeometry(2.6, 4.8, 9));

    for (let i = 0; i < 68; i++) {
      const spot = getSafeTerrainSpot(roadHalfWidth + 10, roadHalfWidth + 62);
      if (!spot) continue;
      const tree = new THREE.Group();
      const sc = 0.85 + rand() * 0.9;
      const isPine = i % 3 === 0;
      const tr = new THREE.Mesh(trunkGeo, trunkMat);
      tr.position.y = 1.6;
      tr.castShadow = i < 28;
      tree.add(tr);

      if (isPine) {
        const fm = foliageMats[i % 2 === 0 ? 0 : 2];
        for (let l = 0; l < 3; l++) {
          const c = new THREE.Mesh(pineGeo, fm);
          c.position.y = 3.6 + l * 2.1;
          const ls = 1 - l * 0.24;
          c.scale.set(ls, ls * 0.95, ls);
          c.castShadow = i < 22;
          tree.add(c);
        }
      } else {
        const isBlossom = i % 7 === 0;
        const fm = isBlossom ? foliageMats[3] : foliageMats[i % 3];
        const main = new THREE.Mesh(puffGeo, fm);
        main.position.y = 4.6;
        main.castShadow = i < 26;
        tree.add(main);
        for (let p = 0; p < 3; p++) {
          const pa = (p / 3) * Math.PI * 2 + rand();
          const sub = new THREE.Mesh(puffGeo, fm);
          sub.scale.setScalar(0.66);
          sub.position.set(Math.cos(pa) * 1.45, 3.9 + rand() * 0.8, Math.sin(pa) * 1.45);
          tree.add(sub);
        }
      }
      tree.position.set(spot.x, spot.y - 0.35, spot.z);
      tree.scale.setScalar(sc);
      group.add(tree);
    }

    // Adorable pastel storybook cottages
    const wallColors = [0xfff8dc, 0xffedd5, 0xe0f2fe, 0xfce7f3];
    const roofColors = [0xef4444, 0x3b82f6, 0xf97316, 0xec4899];
    const winMat = trackRes(
      new THREE.MeshStandardMaterial({ color: 0xfef9c3, emissive: 0xfde047, emissiveIntensity: 0.45 })
    );
    const doorMat = trackRes(new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.8 }));

    for (let i = 0; i < 8; i++) {
      const spot = getSafeTerrainSpot(roadHalfWidth + 16, roadHalfWidth + 46);
      if (!spot) continue;
      const house = new THREE.Group();
      const wm = trackRes(new THREE.MeshStandardMaterial({ color: wallColors[i % wallColors.length], roughness: 0.7 }));
      const rm = trackRes(new THREE.MeshStandardMaterial({ color: roofColors[i % roofColors.length], roughness: 0.55 }));
      const base = new THREE.Mesh(trackRes(new THREE.BoxGeometry(6.8, 4.6, 5.8)), wm);
      base.position.y = 2.3;
      base.castShadow = true;
      house.add(base);

      const roof = new THREE.Mesh(trackRes(new THREE.ConeGeometry(5.6, 3.8, 4)), rm);
      roof.rotation.y = Math.PI / 4;
      roof.position.y = 6.4;
      roof.scale.set(1.06, 1, 0.94);
      roof.castShadow = true;
      house.add(roof);

      const door = new THREE.Mesh(trackRes(new THREE.BoxGeometry(1.4, 2.4, 0.2)), doorMat);
      door.position.set(0, 1.2, 2.95);
      house.add(door);

      for (const wx of [-2, 2]) {
        const w = new THREE.Mesh(trackRes(new THREE.BoxGeometry(1.2, 1.2, 0.2)), winMat);
        w.position.set(wx, 2.7, 2.95);
        house.add(w);
      }

      house.position.set(spot.x, spot.y - 0.5, spot.z);
      house.lookAt(0, spot.y, 0);
      group.add(house);
    }

    // Charming tall spinning wooden Windmill near the north-west inner vista!
    const wmGroup = new THREE.Group();
    const wmPos = new THREE.Vector3(-68, 2.5, -52);
    const wmTower = new THREE.Mesh(
      trackRes(new THREE.CylinderGeometry(2.8, 4.4, 15, 10)),
      trackRes(new THREE.MeshStandardMaterial({ color: 0xfffbeb, roughness: 0.65 }))
    );
    wmTower.position.y = 7.5;
    wmTower.castShadow = true;
    wmGroup.add(wmTower);

    const wmDome = new THREE.Mesh(
      trackRes(new THREE.ConeGeometry(3.5, 4.2, 10)),
      trackRes(new THREE.MeshStandardMaterial({ color: 0xe63946, roughness: 0.5 }))
    );
    wmDome.position.y = 16.8;
    wmGroup.add(wmDome);

    const sails = new THREE.Group();
    sails.position.set(0, 13.5, 3.2);
    const sailMat = trackRes(new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.45 }));
    const armMat = trackRes(new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.8 }));
    for (let s = 0; s < 4; s++) {
      const sg = new THREE.Group();
      sg.rotation.z = (s * Math.PI) / 2;
      const arm = new THREE.Mesh(trackRes(new THREE.BoxGeometry(0.45, 9.6, 0.35)), armMat);
      arm.position.y = 4.8;
      sg.add(arm);
      const cloth = new THREE.Mesh(trackRes(new THREE.BoxGeometry(2.2, 6.8, 0.14)), sailMat);
      cloth.position.set(1.15, 5.8, 0.1);
      sg.add(cloth);
      sails.add(sg);
    }
    wmGroup.add(sails);
    wmGroup.position.copy(wmPos);
    wmGroup.rotation.y = 0.55;
    group.add(wmGroup);
    spinningObjects.push({ obj: sails, axis: 'z', rate: 0.9 });

    // Cheerful giant wildflowers along roadside shoulder
    const flGeo = trackRes(new THREE.SphereGeometry(0.48, 7, 6));
    const flMat = trackRes(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 }));
    const flowerCount = 140;
    const flMesh = new THREE.InstancedMesh(flGeo, flMat, flowerCount);
    const flColors = [0xfef08a, 0xff8fab, 0xffffff, 0x7dd3fc, 0xfdba74, 0xd8b4fe];
    for (let i = 0; i < flowerCount; i++) {
      const smp = samples[Math.floor((i / flowerCount) * SAMPLE_COUNT)];
      const side = i % 2 === 0 ? 1 : -1;
      const dist = railDist + 1.8 + rand() * 3.8;
      dummy.position.set(
        smp.pos.x + smp.right.x * side * dist,
        smp.pos.y + 0.18,
        smp.pos.z + smp.right.z * side * dist
      );
      dummy.scale.set(1, 0.65, 1);
      dummy.rotation.set(0, rand() * 6, 0);
      dummy.updateMatrix();
      flMesh.setMatrixAt(i, dummy.matrix);
      flMesh.setColorAt(i, new THREE.Color(flColors[i % flColors.length]));
    }
    if (flMesh.instanceColor) flMesh.instanceColor.needsUpdate = true;
    group.add(flMesh);
  } else if (def.id === 'beach') {
    // Leaning glossy tropical palm trees
    const trunkMat = trackRes(new THREE.MeshStandardMaterial({ color: 0xb07d4f, roughness: 0.85 }));
    const frondMat = trackRes(new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.58 }));
    const cocoMat = trackRes(new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.8 }));
    const segGeo = trackRes(new THREE.CylinderGeometry(0.36, 0.48, 1.9, 8));
    const frondGeo = trackRes(new THREE.SphereGeometry(1.9, 8, 6));
    frondGeo.scale(0.42, 0.15, 1.65);

    for (let i = 0; i < 62; i++) {
      const spot = getSafeTerrainSpot(roadHalfWidth + 8, roadHalfWidth + 46);
      if (!spot) continue;
      const palm = new THREE.Group();
      const lean = 0.12 + rand() * 0.18;
      let curY = 0;
      let curZ = 0;
      for (let s = 0; s < 5; s++) {
        const seg = new THREE.Mesh(segGeo, trunkMat);
        seg.position.set(0, curY + 0.9, curZ);
        seg.rotation.x = lean * (s * 0.45);
        const sc = 1 - s * 0.1;
        seg.scale.set(sc, 1, sc);
        seg.castShadow = i < 20;
        palm.add(seg);
        curY += 1.68;
        curZ += Math.sin(lean * s * 0.45) * 1.3;
      }
      const crown = new THREE.Group();
      crown.position.set(0, curY + 0.2, curZ);
      for (let f = 0; f < 6; f++) {
        const fg = new THREE.Group();
        fg.rotation.y = (f / 6) * Math.PI * 2 + rand() * 0.3;
        const fr = new THREE.Mesh(frondGeo, frondMat);
        fr.position.set(0, 0.2, 2.4);
        fr.rotation.x = 0.42;
        fg.add(fr);
        crown.add(fg);
      }
      for (let c = 0; c < 3; c++) {
        const a = (c / 3) * Math.PI * 2;
        const coco = new THREE.Mesh(trackRes(new THREE.SphereGeometry(0.32, 7, 6)), cocoMat);
        coco.position.set(Math.cos(a) * 0.42, -0.35, Math.sin(a) * 0.42);
        crown.add(coco);
      }
      palm.add(crown);
      palm.position.set(spot.x, spot.y - 0.3, spot.z);
      palm.rotation.y = rand() * Math.PI * 2;
      palm.scale.setScalar(0.9 + rand() * 0.65);
      group.add(palm);
    }

    // Bright colorful beach umbrellas!
    const umbColors = [0xff4d6d, 0x38bdf8, 0xfbbf24, 0x4ade80, 0xc084fc];
    const poleGeo = trackRes(new THREE.CylinderGeometry(0.09, 0.09, 3.6, 6));
    const canopyGeo = trackRes(new THREE.ConeGeometry(2.7, 1.35, 8));
    for (let i = 0; i < 20; i++) {
      const spot = getSafeTerrainSpot(roadHalfWidth + 8, roadHalfWidth + 32);
      if (!spot) continue;
      const umb = new THREE.Group();
      const pole = new THREE.Mesh(poleGeo, railWhiteMat);
      pole.position.y = 1.8;
      umb.add(pole);
      const cm = trackRes(new THREE.MeshStandardMaterial({ color: umbColors[i % umbColors.length], roughness: 0.4 }));
      const can = new THREE.Mesh(canopyGeo, cm);
      can.position.y = 3.5;
      can.castShadow = true;
      umb.add(can);
      umb.position.set(spot.x, spot.y - 0.2, spot.z);
      umb.rotation.z = (rand() - 0.5) * 0.28;
      group.add(umb);
    }

    // Iconic tall red-and-white striped Coastal Lighthouse!
    const lh = new THREE.Group();
    const redMat = trackRes(new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.38 }));
    for (let b = 0; b < 5; b++) {
      const rBot = 4.4 - b * 0.42;
      const rTop = 4.4 - (b + 1) * 0.42;
      const band = new THREE.Mesh(
        trackRes(new THREE.CylinderGeometry(rTop, rBot, 4.4, 16)),
        b % 2 === 0 ? railWhiteMat : redMat
      );
      band.position.y = 2.2 + b * 4.4;
      band.castShadow = true;
      lh.add(band);
    }
    const lamp = new THREE.Mesh(
      trackRes(new THREE.CylinderGeometry(1.9, 1.9, 2.8, 12)),
      trackRes(new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfde047, emissiveIntensity: 1.5 }))
    );
    lamp.position.y = 23.4;
    lh.add(lamp);
    const lhCap = new THREE.Mesh(trackRes(new THREE.ConeGeometry(2.8, 3.6, 12)), redMat);
    lhCap.position.y = 26.6;
    lh.add(lhCap);
    // Small sandy island under lighthouse inside the bay
    const island = new THREE.Mesh(
      trackRes(new THREE.CylinderGeometry(14, 22, 4.5, 16)),
      shoulderMat
    );
    island.position.y = -1.8;
    lh.add(island);
    lh.position.set(42, -1.2, 24);
    group.add(lh);

    // Cute bobbing white sailboats floating in the turquoise lagoon!
    const hullColors = [0xff4d6d, 0x2563eb, 0xfbbf24, 0x10b981];
    for (let i = 0; i < 5; i++) {
      const boat = new THREE.Group();
      const hull = new THREE.Mesh(
        trackRes(new THREE.BoxGeometry(2.6, 1.2, 5.8)),
        trackRes(new THREE.MeshStandardMaterial({ color: hullColors[i % hullColors.length], roughness: 0.35 }))
      );
      hull.position.y = 0.4;
      boat.add(hull);
      const mast = new THREE.Mesh(trackRes(new THREE.CylinderGeometry(0.1, 0.1, 6.2, 6)), railWhiteMat);
      mast.position.y = 3.6;
      boat.add(mast);
      const sailShape = new THREE.Shape();
      sailShape.moveTo(0, 0);
      sailShape.lineTo(0, 5.2);
      sailShape.lineTo(3.4, 0.6);
      sailShape.closePath();
      const sail = new THREE.Mesh(
        trackRes(new THREE.ShapeGeometry(sailShape)),
        trackRes(new THREE.MeshStandardMaterial({ color: 0xffffff, side: THREE.DoubleSide, roughness: 0.45 }))
      );
      sail.rotation.y = Math.PI / 2;
      sail.position.set(0, 1.2, 0.1);
      boat.add(sail);
      const angle = (i / 5) * Math.PI * 2;
      const bp = new THREE.Vector3(Math.cos(angle) * 32 - 18, def.waterLevel ?? -2, Math.sin(angle) * 32 - 12);
      boat.position.copy(bp);
      group.add(boat);
      boats.push({ obj: boat, basePos: bp, phase: i * 1.4, orbitR: 6 + i * 1.5 });
    }
  } else {
    // CANYON (Lembah Mentari — warm Pixar Radiator Springs sunlit style!)
    const rockColors = [0xd96b38, 0xc7512c, 0xe88d4f, 0xb84426];
    for (let i = 0; i < 24; i++) {
      const isOuter = i < 16;
      const angle = (i / (isOuter ? 16 : 8)) * Math.PI * 2 + rand() * 0.25;
      const rad = isOuter ? 196 + rand() * 75 : 58 + rand() * 28;
      const mx = Math.cos(angle) * rad;
      const mz = Math.sin(angle) * rad;
      if (computeNearestTrack(mx, mz).dist < roadHalfWidth + 18) continue;

      const mesa = new THREE.Group();
      const tiers = 2 + Math.floor(rand() * 2);
      let hAcc = 0;
      const baseR = (isOuter ? 16 : 9) + rand() * 11;
      for (let t = 0; t < tiers; t++) {
        const th = (isOuter ? 10 : 6) + rand() * 8;
        const rB = baseR * (1 - t * 0.22);
        const rT = rB * 0.78;
        const mat = trackRes(
          new THREE.MeshStandardMaterial({
            color: rockColors[(i + t) % rockColors.length],
            roughness: 0.9,
            flatShading: true,
          })
        );
        const tierMesh = new THREE.Mesh(trackRes(new THREE.CylinderGeometry(rT, rB, th, 9)), mat);
        tierMesh.position.y = hAcc + th * 0.5;
        tierMesh.rotation.y = rand() * Math.PI;
        tierMesh.scale.set(1 + rand() * 0.35, 1, 0.85 + rand() * 0.35);
        mesa.add(tierMesh);
        hAcc += th * 0.92;
      }
      mesa.position.set(mx, -2, mz);
      group.add(mesa);
    }

    // Friendly rounded saguaro cacti with bright pink desert blossoms!
    const cactusMat = trackRes(new THREE.MeshStandardMaterial({ color: 0x3b9c49, roughness: 0.72 }));
    const bloomMat = trackRes(new THREE.MeshStandardMaterial({ color: 0xff5c8a, roughness: 0.4 }));
    const mainCacGeo = trackRes(new THREE.CapsuleGeometry(0.55, 3.8, 5, 8));
    const armCacGeo = trackRes(new THREE.CapsuleGeometry(0.36, 1.5, 4, 8));

    for (let i = 0; i < 46; i++) {
      const spot = getSafeTerrainSpot(roadHalfWidth + 9, roadHalfWidth + 52);
      if (!spot) continue;
      const cac = new THREE.Group();
      const body = new THREE.Mesh(mainCacGeo, cactusMat);
      body.position.y = 2.3;
      body.castShadow = i < 18;
      cac.add(body);

      const leftArm = new THREE.Mesh(armCacGeo, cactusMat);
      leftArm.position.set(-0.92, 2.7, 0);
      leftArm.rotation.z = 0.25;
      cac.add(leftArm);

      const rightArm = new THREE.Mesh(armCacGeo, cactusMat);
      rightArm.position.set(0.92, 2.2, 0);
      rightArm.rotation.z = -0.25;
      cac.add(rightArm);

      // Cute pink flower cap on top!
      const flower = new THREE.Mesh(trackRes(new THREE.SphereGeometry(0.38, 7, 6)), bloomMat);
      flower.position.y = 4.7;
      cac.add(flower);

      cac.position.set(spot.x, spot.y - 0.3, spot.z);
      cac.rotation.y = rand() * Math.PI * 2;
      cac.scale.setScalar(0.85 + rand() * 0.75);
      group.add(cac);
    }
  }

  // === 14. MINI-MAP NORMALIZED SVG PATH ===
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const smp of samples) {
    if (smp.pos.x < minX) minX = smp.pos.x;
    if (smp.pos.x > maxX) maxX = smp.pos.x;
    if (smp.pos.z < minZ) minZ = smp.pos.z;
    if (smp.pos.z > maxZ) maxZ = smp.pos.z;
  }
  const pad = 12;
  const spanX = Math.max(1, maxX - minX);
  const spanZ = Math.max(1, maxZ - minZ);
  const scale = (100 - pad * 2) / Math.max(spanX, spanZ);
  const offsetX = (100 - spanX * scale) * 0.5;
  const offsetZ = (100 - spanZ * scale) * 0.5;

  const worldToMiniMap = (x: number, z: number) => ({
    x: (x - minX) * scale + offsetX,
    y: (z - minZ) * scale + offsetZ,
  });

  const pathParts: string[] = [];
  for (let i = 0; i < SAMPLE_COUNT; i += 4) {
    const p = worldToMiniMap(samples[i].pos.x, samples[i].pos.z);
    pathParts.push(`${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`);
  }
  pathParts.push('Z');
  const miniMapPath = pathParts.join(' ');

  const resetStars = () => {
    for (const st of stars) {
      st.collectedLap = -1;
      st.respawnTimer = 0;
      st.mesh.visible = true;
      st.mesh.scale.setScalar(1);
    }
  };

  const updateAnimated = (dt: number, time: number) => {
    // Scroll glowing boost pad chevrons forward!
    boostTex.offset.y -= dt * 2.1;

    // Spin gantry pinwheels
    for (let i = 0; i < pinwheels.length; i++) {
      pinwheels[i].rotation.z += dt * (i === 0 ? 1.8 : -1.8);
    }

    // Windmill / theme spinners
    for (const sp of spinningObjects) {
      sp.obj.rotation[sp.axis] += dt * sp.rate;
    }

    // Bob hot air balloons gracefully
    for (const b of balloons) {
      b.obj.position.y = b.baseY + Math.sin(time * b.speed + b.phase) * 3.2;
      b.obj.rotation.y += dt * 0.14;
    }

    // Gentle boat drift on beach lagoon
    for (const bt of boats) {
      const a = time * 0.22 + bt.phase;
      bt.obj.position.x = bt.basePos.x + Math.cos(a) * bt.orbitR;
      bt.obj.position.z = bt.basePos.z + Math.sin(a) * bt.orbitR;
      bt.obj.rotation.y = -a;
      bt.obj.rotation.z = Math.sin(time * 2.1 + bt.phase) * 0.06;
    }

    // Gentle water shimmer heave
    if (waterMesh && def.waterLevel !== undefined) {
      waterMesh.position.y = def.waterLevel + Math.sin(time * 1.4) * 0.12;
    }

    // Spin & gently float golden stars
    for (const st of stars) {
      if (!st.mesh.visible) {
        if (st.respawnTimer > 0) {
          st.respawnTimer -= dt;
          if (st.respawnTimer <= 0) {
            st.collectedLap = -1;
            st.mesh.visible = true;
          }
        }
        continue;
      }
      st.mesh.rotation.y = time * 2.3 + st.phase;
      st.mesh.position.y = st.worldPos.y + Math.sin(time * 3.4 + st.phase) * 0.26;
    }
  };

  return {
    def,
    group,
    curve,
    totalLength,
    samples,
    roadHalfWidth,
    maxLateral,
    stars,
    boostPads,
    miniMapPath,
    worldToMiniMap,
    sampleAtS,
    updateAnimated,
    resetStars,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
