import * as THREE from 'three';
import type { SeatTier } from '../../types.ts';

export interface SeatGeometryBank {
  pedestalBase: THREE.BufferGeometry;
  stanchion: THREE.BufferGeometry;
  cushionStd: THREE.BufferGeometry;
  cushionRec: THREE.BufferGeometry;
  backStd: THREE.BufferGeometry;
  backRec: THREE.BufferGeometry;
  headrest: THREE.BufferGeometry;
  armrest: THREE.BufferGeometry;
  cupHolder: THREE.BufferGeometry;
  ledBar: THREE.BufferGeometry;
  footrest: THREE.BufferGeometry;
  hitboxStd: THREE.BufferGeometry;
  hitboxRec: THREE.BufferGeometry;
  dispose: () => void;
}

export interface SeatRig {
  seatId: string;
  row: string;
  rowIdx: number;
  num: number;
  tier: SeatTier;
  isRecliner: boolean;
  root: THREE.Group;
  body: THREE.Group;
  backPivot: THREE.Group;
  footrestPivot: THREE.Group | null;
  ledMesh: THREE.Mesh;
  hitbox: THREE.Mesh;
  baseY: number;
  // Dynamic animation state (exponentially damped per frame)
  introOffsetY: number;
  currentLift: number;
  currentRecline: number;
  currentFootrest: number;
  currentLedIntensity: number;
  // World position reference for "View from Seat" POV camera
  eyePosition: THREE.Vector3;
}

function makeRoundedRectShape(w: number, h: number, r: number): THREE.Shape {
  const s = new THREE.Shape();
  const hw = w / 2;
  const hh = h / 2;
  const cr = Math.min(r, hw, hh);
  s.moveTo(-hw + cr, -hh);
  s.lineTo(hw - cr, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + cr);
  s.lineTo(hw, hh - cr);
  s.quadraticCurveTo(hw, hh, hw - cr, hh);
  s.lineTo(-hw + cr, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - cr);
  s.lineTo(-hw, -hh + cr);
  s.quadraticCurveTo(-hw, -hh, -hw + cr, -hh);
  return s;
}

/**
 * Shared procedural geometries for all 96 cinema seats (beveled cushions, pedestals,
 * armrests, cupholders, headrest bolsters, LED under-strips, recliner footrests).
 */
export function createSeatGeometryBank(): SeatGeometryBank {
  // Base steel footplate
  const pedestalBase = new THREE.BoxGeometry(0.56, 0.035, 0.44);

  // Side stanchion column supporting seat frame
  const stanchion = new THREE.BoxGeometry(0.06, 0.34, 0.36);

  // Beveled Standard / Gold / Silver seat cushion
  const cushionShapeStd = makeRoundedRectShape(0.62, 0.56, 0.08);
  const cushionStd = new THREE.ExtrudeGeometry(cushionShapeStd, {
    depth: 0.11,
    bevelEnabled: true,
    bevelThickness: 0.035,
    bevelSize: 0.025,
    bevelSegments: 2,
  });
  cushionStd.rotateX(Math.PI / 2);
  cushionStd.center();

  // Wider plush Royal Recliner seat cushion
  const cushionShapeRec = makeRoundedRectShape(0.70, 0.62, 0.10);
  const cushionRec = new THREE.ExtrudeGeometry(cushionShapeRec, {
    depth: 0.13,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.03,
    bevelSegments: 2,
  });
  cushionRec.rotateX(Math.PI / 2);
  cushionRec.center();

  // Beveled backrest (Standard)
  const backShapeStd = makeRoundedRectShape(0.60, 0.68, 0.11);
  const backStd = new THREE.ExtrudeGeometry(backShapeStd, {
    depth: 0.10,
    bevelEnabled: true,
    bevelThickness: 0.032,
    bevelSize: 0.025,
    bevelSegments: 2,
  });
  backStd.translate(0, 0.34, -0.05);

  // Taller plush backrest (Royal Recliner)
  const backShapeRec = makeRoundedRectShape(0.68, 0.80, 0.13);
  const backRec = new THREE.ExtrudeGeometry(backShapeRec, {
    depth: 0.12,
    bevelEnabled: true,
    bevelThickness: 0.042,
    bevelSize: 0.03,
    bevelSegments: 2,
  });
  backRec.translate(0, 0.40, -0.06);

  // Headrest pillow bolster
  const headrest = new THREE.CylinderGeometry(0.085, 0.085, 0.48, 12);
  headrest.rotateZ(Math.PI / 2);

  // Sculpted armrest
  const armrestShape = makeRoundedRectShape(0.095, 0.48, 0.03);
  const armrest = new THREE.ExtrudeGeometry(armrestShape, {
    depth: 0.055,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.01,
    bevelSegments: 2,
  });
  armrest.rotateX(Math.PI / 2);
  armrest.center();

  // Metallic cupholder ring on right armrest
  const cupHolder = new THREE.TorusGeometry(0.036, 0.008, 8, 16);
  cupHolder.rotateX(Math.PI / 2);

  // Glowing front under-seat LED bar
  const ledBar = new THREE.BoxGeometry(0.50, 0.022, 0.028);

  // Motorized recliner footrest
  const footrestShape = makeRoundedRectShape(0.64, 0.30, 0.06);
  const footrest = new THREE.ExtrudeGeometry(footrestShape, {
    depth: 0.075,
    bevelEnabled: true,
    bevelThickness: 0.022,
    bevelSize: 0.018,
    bevelSegments: 2,
  });
  footrest.rotateX(Math.PI / 2);
  footrest.translate(0, -0.11, 0.15);

  // Simplified invisible raycast hitboxes on layer 1
  const hitboxStd = new THREE.BoxGeometry(0.84, 1.15, 0.84);
  hitboxStd.translate(0, 0.575, 0);
  const hitboxRec = new THREE.BoxGeometry(0.92, 1.32, 0.94);
  hitboxRec.translate(0, 0.66, 0);

  return {
    pedestalBase,
    stanchion,
    cushionStd,
    cushionRec,
    backStd,
    backRec,
    headrest,
    armrest,
    cupHolder,
    ledBar,
    footrest,
    hitboxStd,
    hitboxRec,
    dispose: () => {
      pedestalBase.dispose();
      stanchion.dispose();
      cushionStd.dispose();
      cushionRec.dispose();
      backStd.dispose();
      backRec.dispose();
      headrest.dispose();
      armrest.dispose();
      cupHolder.dispose();
      ledBar.dispose();
      footrest.dispose();
      hitboxStd.dispose();
      hitboxRec.dispose();
    },
  };
}

export interface SeatMaterials {
  metalFrame: THREE.MeshStandardMaterial;
  chromeRing: THREE.MeshStandardMaterial;
  armrestPad: THREE.MeshStandardMaterial;
  upholsterySilver: THREE.MeshPhysicalMaterial;
  upholsteryGold: THREE.MeshPhysicalMaterial;
  upholsteryRecliner: THREE.MeshPhysicalMaterial;
  upholsterySelected: THREE.MeshPhysicalMaterial;
  upholsteryBooked: THREE.MeshStandardMaterial;
  upholsteryHovered: THREE.MeshPhysicalMaterial;
  hitboxMat: THREE.MeshBasicMaterial;
  dispose: () => void;
}

export function createSeatMaterials(
  velvetBump: THREE.CanvasTexture,
  accentHex: string,
  accent2Hex: string
): SeatMaterials {
  const metalFrame = new THREE.MeshStandardMaterial({
    color: 0x161b26,
    metalness: 0.86,
    roughness: 0.28,
  });

  const chromeRing = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    metalness: 0.94,
    roughness: 0.16,
  });

  const armrestPad = new THREE.MeshStandardMaterial({
    color: 0x1c2130,
    metalness: 0.08,
    roughness: 0.62,
  });

  const upholsterySilver = new THREE.MeshPhysicalMaterial({
    color: 0x26344f,
    roughness: 0.84,
    metalness: 0.04,
    sheen: 0.65,
    sheenRoughness: 0.6,
    sheenColor: new THREE.Color(0x64748b),
    bumpMap: velvetBump,
    bumpScale: 0.012,
  });

  const upholsteryGold = new THREE.MeshPhysicalMaterial({
    color: 0x382a59,
    roughness: 0.82,
    metalness: 0.05,
    sheen: 0.72,
    sheenRoughness: 0.52,
    sheenColor: new THREE.Color(accentHex),
    bumpMap: velvetBump,
    bumpScale: 0.014,
  });

  const upholsteryRecliner = new THREE.MeshPhysicalMaterial({
    color: 0x4b1d34,
    roughness: 0.55,
    metalness: 0.08,
    sheen: 0.8,
    sheenRoughness: 0.42,
    sheenColor: new THREE.Color(accent2Hex),
    clearcoat: 0.18,
    clearcoatRoughness: 0.55,
    bumpMap: velvetBump,
    bumpScale: 0.01,
  });

  const upholsterySelected = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(accentHex),
    emissive: new THREE.Color(accentHex),
    emissiveIntensity: 0.32,
    roughness: 0.48,
    metalness: 0.12,
    sheen: 0.85,
    sheenRoughness: 0.4,
    sheenColor: new THREE.Color(0xffffff),
  });

  const upholsteryHovered = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(accent2Hex),
    emissive: new THREE.Color(accent2Hex),
    emissiveIntensity: 0.24,
    roughness: 0.52,
    metalness: 0.1,
    sheen: 0.75,
    sheenRoughness: 0.45,
    sheenColor: new THREE.Color(0xffffff),
  });

  const upholsteryBooked = new THREE.MeshStandardMaterial({
    color: 0x1a1d26,
    roughness: 0.9,
    metalness: 0.02,
  });

  const hitboxMat = new THREE.MeshBasicMaterial({
    visible: false,
  });

  return {
    metalFrame,
    chromeRing,
    armrestPad,
    upholsterySilver,
    upholsteryGold,
    upholsteryRecliner,
    upholsterySelected,
    upholsteryBooked,
    upholsteryHovered,
    hitboxMat,
    dispose: () => {
      metalFrame.dispose();
      chromeRing.dispose();
      armrestPad.dispose();
      upholsterySilver.dispose();
      upholsteryGold.dispose();
      upholsteryRecliner.dispose();
      upholsterySelected.dispose();
      upholsteryBooked.dispose();
      upholsteryHovered.dispose();
      hitboxMat.dispose();
    },
  };
}

/**
 * Builds a single multi-part cinema armchair (grounded bottom-center at y=0, facing -Z toward screen).
 */
export function buildCinemaSeat(
  bank: SeatGeometryBank,
  mats: SeatMaterials,
  params: {
    seatId: string;
    row: string;
    rowIdx: number;
    num: number;
    tier: SeatTier;
    x: number;
    y: number;
    z: number;
    yaw: number;
  }
): { rig: SeatRig; ledMaterial: THREE.MeshStandardMaterial } {
  const { seatId, row, rowIdx, num, tier, x, y, z, yaw } = params;
  const isRecliner = tier === 'Recliner';

  const root = new THREE.Group();
  root.position.set(x, y, z);
  root.rotation.y = yaw;

  const body = new THREE.Group();
  root.add(body);

  const halfSpan = isRecliner ? 0.36 : 0.32;
  const baseMat =
    tier === 'Recliner'
      ? mats.upholsteryRecliner
      : tier === 'Gold'
      ? mats.upholsteryGold
      : mats.upholsterySilver;

  // 1. Brushed steel pedestal footplate (flush on floor y=0)
  const foot = new THREE.Mesh(bank.pedestalBase, mats.metalFrame);
  foot.position.set(0, 0.0175, 0.02);
  foot.receiveShadow = true;
  body.add(foot);

  // 2. Dual steel stanchion legs
  const leftLeg = new THREE.Mesh(bank.stanchion, mats.metalFrame);
  leftLeg.position.set(-halfSpan, 0.2, 0.02);
  leftLeg.castShadow = true;
  const rightLeg = new THREE.Mesh(bank.stanchion, mats.metalFrame);
  rightLeg.position.set(halfSpan, 0.2, 0.02);
  rightLeg.castShadow = true;
  body.add(leftLeg, rightLeg);

  // 3. Contoured beveled seat cushion
  const cushion = new THREE.Mesh(
    isRecliner ? bank.cushionRec : bank.cushionStd,
    baseMat
  );
  cushion.name = 'upholstery';
  cushion.position.set(0, isRecliner ? 0.39 : 0.36, -0.02);
  cushion.castShadow = true;
  cushion.receiveShadow = true;
  body.add(cushion);

  // 4. Reclining backrest pivot (faces -Z, so reclining tilts top toward +Z via rotation.x < 0)
  const backPivot = new THREE.Group();
  backPivot.position.set(0, isRecliner ? 0.39 : 0.36, isRecliner ? 0.27 : 0.23);
  backPivot.rotation.x = isRecliner ? -0.18 : -0.11;
  body.add(backPivot);

  const backrest = new THREE.Mesh(isRecliner ? bank.backRec : bank.backStd, baseMat);
  backrest.name = 'upholstery';
  backrest.castShadow = true;
  backrest.receiveShadow = true;
  backPivot.add(backrest);

  // 5. Headrest pillow bolster
  const headrest = new THREE.Mesh(bank.headrest, baseMat);
  headrest.name = 'upholstery';
  headrest.position.set(0, isRecliner ? 0.72 : 0.60, -0.075);
  headrest.castShadow = true;
  backPivot.add(headrest);

  // 6. Sculpted armrests + metallic cupholder ring
  const leftArm = new THREE.Mesh(bank.armrest, mats.armrestPad);
  leftArm.position.set(-halfSpan, isRecliner ? 0.54 : 0.50, -0.02);
  leftArm.castShadow = true;
  const rightArm = new THREE.Mesh(bank.armrest, mats.armrestPad);
  rightArm.position.set(halfSpan, isRecliner ? 0.54 : 0.50, -0.02);
  rightArm.castShadow = true;
  body.add(leftArm, rightArm);

  const cupRing = new THREE.Mesh(bank.cupHolder, mats.chromeRing);
  cupRing.position.set(halfSpan, (isRecliner ? 0.54 : 0.50) + 0.045, -0.20);
  body.add(cupRing);

  // 7. LED indicator strip along front underside of seat cushion (facing screen? Also visible on top front edge!)
  const ledMaterial = new THREE.MeshStandardMaterial({
    color: 0x0b1220,
    emissive: new THREE.Color(tier === 'Recliner' ? 0xfbbf24 : 0x38bdf8),
    emissiveIntensity: tier === 'Recliner' ? 0.35 : 0.08,
    roughness: 0.25,
    metalness: 0.2,
  });
  const ledMesh = new THREE.Mesh(bank.ledBar, ledMaterial);
  ledMesh.position.set(0, isRecliner ? 0.34 : 0.31, -0.34);
  body.add(ledMesh);

  // 8. Motorized footrest on Royal Recliner rows G & H
  let footrestPivot: THREE.Group | null = null;
  if (isRecliner) {
    footrestPivot = new THREE.Group();
    footrestPivot.position.set(0, 0.31, -0.33);
    footrestPivot.rotation.x = 0.08;
    const footMesh = new THREE.Mesh(bank.footrest, baseMat);
    footMesh.name = 'upholstery';
    footMesh.castShadow = true;
    footrestPivot.add(footMesh);
    body.add(footrestPivot);
  }

  // 9. Invisible simplified proxy hitbox on Layer 1 for zero-lag raycasting
  const hitbox = new THREE.Mesh(
    isRecliner ? bank.hitboxRec : bank.hitboxStd,
    mats.hitboxMat
  );
  hitbox.layers.set(1);
  hitbox.userData.seatId = seatId;
  root.add(hitbox);

  // Compute world eye position slightly above the seated cushion for "View from Seat" POV
  const eyeLocal = new THREE.Vector3(0, isRecliner ? 1.18 : 1.12, 0.05);
  root.updateMatrixWorld(true);
  const eyePosition = eyeLocal.applyMatrix4(root.matrixWorld);

  return {
    rig: {
      seatId,
      row,
      rowIdx,
      num,
      tier,
      isRecliner,
      root,
      body,
      backPivot,
      footrestPivot,
      ledMesh,
      hitbox,
      baseY: y,
      introOffsetY: -0.95 - rowIdx * 0.14,
      currentLift: 0,
      currentRecline: isRecliner ? -0.18 : -0.11,
      currentFootrest: 0.08,
      currentLedIntensity: tier === 'Recliner' ? 0.35 : 0.08,
      eyePosition,
    },
    ledMaterial,
  };
}
