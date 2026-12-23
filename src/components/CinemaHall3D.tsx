import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  ArrowDownToLine,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Eye,
  Lightbulb,
  Maximize2,
  PanelLeft,
  PanelRight,
  Pin,
  RotateCcw,
  Sparkles,
  SunMedium,
  Video,
} from 'lucide-react';
import { formatCurrency } from '../lib/api.ts';
import { SEAT_ROWS, SEATS_PER_ROW, getRowTier } from '../lib/seats.ts';
import type { SeatTier } from '../types.ts';
import {
  createAcousticWallTexture,
  createBeamGradientTexture,
  createCarpetTexture,
  createRowLabelTexture,
  createVelvetBumpTexture,
  drawCinemaScreenCanvas,
} from './cinema3d/proceduralTextures.ts';
import {
  buildCinemaSeat,
  createSeatGeometryBank,
  createSeatMaterials,
  type SeatRig,
} from './cinema3d/seatGeometry.ts';

type OverviewPreset = 'overview' | 'topdown' | 'left' | 'right' | 'front' | 'balcony';
type CameraPreset = OverviewPreset | 'pov';
type LensMode = 'standard' | 'wide';

const DEFAULT_OVERVIEW_STORAGE_KEY = 'mm-3d-default-overview';

const OVERVIEW_PRESETS: Record<
  OverviewPreset,
  {
    label: string;
    pos: [number, number, number];
    target: [number, number, number];
    fov: number;
  }
> = {
  overview: {
    label: '3/4 View',
    pos: [10.8, 7.6, 10.6],
    target: [0, 1.85, -1.6],
    fov: 46,
  },
  topdown: {
    label: 'Top-Down',
    pos: [0, 17.5, 1.8],
    target: [0, 1.4, 1.0],
    fov: 52,
  },
  left: {
    label: 'Left Wing',
    pos: [-7.2, 5.8, 5.8],
    target: [0, 1.9, -1.8],
    fov: 50,
  },
  right: {
    label: 'Right Wing',
    pos: [7.2, 5.8, 5.8],
    target: [0, 1.9, -1.8],
    fov: 50,
  },
  front: {
    label: 'Stage',
    pos: [0, 3.3, -6.2],
    target: [0, 2.2, 4.2],
    fov: 48,
  },
  balcony: {
    label: 'Balcony',
    pos: [0, 8.2, 11.4],
    target: [0, 2.55, -5.2],
    fov: 48,
  },
};

const OVERVIEW_ORDER: OverviewPreset[] = [
  'overview',
  'topdown',
  'left',
  'right',
  'front',
  'balcony',
];

function isOverviewPreset(value: string | null): value is OverviewPreset {
  return value !== null && value in OVERVIEW_PRESETS;
}

function loadDefaultOverview(): OverviewPreset {
  try {
    const saved = localStorage.getItem(DEFAULT_OVERVIEW_STORAGE_KEY);
    if (isOverviewPreset(saved)) return saved;
  } catch {
    // ignore storage errors
  }
  return 'overview';
}

interface CinemaHall3DProps {
  movieTitle: string;
  theatreName: string;
  screenName: string;
  format: string;
  prices: Record<SeatTier, number>;
  selectedSeats: string[];
  unavailableSet: Set<string>;
  onToggleSeat: (seatId: string) => void;
  focusSeatRequest?: { seatId: string; key: number } | null;
}

interface HoveredSeatInfo {
  seatId: string;
  tier: SeatTier;
  price: number;
  status: 'available' | 'selected' | 'booked';
}

interface SeatSightlineInfo {
  seatId: string;
  distanceMeters: number;
  horizontalAngleDeg: number;
  verticalAngleDeg: number;
  screenFillPct: number;
  rating: 'Optimal Center' | 'Immersive Front' | 'Royal Lounge View' | 'Angled Side View' | 'Wide Side Seat';
  sideLabel: 'Center' | 'Left' | 'Right';
}

// Screen physical dimensions inside the 3D auditorium (meters)
const SCREEN_CENTER_Z = -8.4;
const SCREEN_CENTER_Y = 3.85;
const SCREEN_WIDTH_M = 13.4;

function computeSeatSightline(rig: SeatRig, fovDeg = 54): SeatSightlineInfo {
  const dx = rig.eyePosition.x;
  const dy = SCREEN_CENTER_Y - rig.eyePosition.y;
  const dz = rig.eyePosition.z - SCREEN_CENTER_Z;
  const distanceMeters = Math.sqrt(dx * dx + dy * dy + dz * dz);
  const horizontalAngleDeg = Math.round((Math.atan2(Math.abs(dx), dz) * 180) / Math.PI);
  const verticalAngleDeg = Math.round((Math.atan2(dy, Math.sqrt(dx * dx + dz * dz)) * 180) / Math.PI);

  // Horizontal angular width of the screen relative to a 16:9 viewport FOV
  const screenHalfSpanDeg = (Math.atan2(SCREEN_WIDTH_M / 2, Math.max(2, dz)) * 180) / Math.PI;
  const approxHorizontalFov = fovDeg * 1.48;
  const screenFillPct = Math.min(98, Math.max(28, Math.round(((screenHalfSpanDeg * 2) / approxHorizontalFov) * 100)));

  let rating: SeatSightlineInfo['rating'];
  if (rig.tier === 'Recliner' && horizontalAngleDeg <= 18) {
    rating = 'Royal Lounge View';
  } else if (horizontalAngleDeg <= 11 && rig.rowIdx >= 2 && rig.rowIdx <= 5) {
    rating = 'Optimal Center';
  } else if (rig.rowIdx <= 1 && horizontalAngleDeg <= 18) {
    rating = 'Immersive Front';
  } else if (horizontalAngleDeg >= 24) {
    rating = 'Wide Side Seat';
  } else {
    rating = 'Angled Side View';
  }

  const sideLabel: SeatSightlineInfo['sideLabel'] =
    Math.abs(dx) < 1.2 ? 'Center' : dx < 0 ? 'Left' : 'Right';

  return {
    seatId: rig.seatId,
    distanceMeters: Math.round(distanceMeters * 10) / 10,
    horizontalAngleDeg,
    verticalAngleDeg,
    screenFillPct,
    rating,
    sideLabel,
  };
}

// Pre-allocated math helpers (zero GC inside animation loop)
const _pointer = new THREE.Vector2();
const _raycaster = new THREE.Raycaster();
const _camGoalPos = new THREE.Vector3();
const _camGoalTarget = new THREE.Vector3();
const _accentColor = new THREE.Color();
const _accent2Color = new THREE.Color();

function readThemeColors(): { accent: string; accent2: string } {
  const cs = getComputedStyle(document.documentElement);
  return {
    accent: cs.getPropertyValue('--mm-accent').trim() || '#38BDF8',
    accent2: cs.getPropertyValue('--mm-accent-2').trim() || '#FBBF24',
  };
}

function detectSoftwareWebGL(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function CinemaHall3D({
  movieTitle,
  theatreName,
  screenName,
  format,
  prices,
  selectedSeats,
  unavailableSet,
  onToggleSeat,
  focusSeatRequest,
}: CinemaHall3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglError, setWebglError] = useState(false);
  const [defaultOverview, setDefaultOverview] = useState<OverviewPreset>(loadDefaultOverview);
  const [activePreset, setActivePreset] = useState<CameraPreset>(loadDefaultOverview);
  const [lensMode, setLensMode] = useState<LensMode>('standard');
  const [autoPovOnSelect, setAutoPovOnSelect] = useState(true);
  const [autoOrbit, setAutoOrbit] = useState(false);
  const [houseLightsOn, setHouseLightsOn] = useState(false);
  const [dockOpen, setDockOpen] = useState(true);
  const [hoveredSeat, setHoveredSeat] = useState<HoveredSeatInfo | null>(null);
  const [povSeatLabel, setPovSeatLabel] = useState<string>('E6');
  const [sightline, setSightline] = useState<SeatSightlineInfo | null>(null);

  // Keep fresh props in refs so WebGL lifecycle never tears down on React state updates
  const selectedRef = useRef<Set<string>>(new Set(selectedSeats));
  const unavailableRef = useRef<Set<string>>(unavailableSet);
  const pricesRef = useRef<Record<SeatTier, number>>(prices);
  const onToggleSeatRef = useRef(onToggleSeat);
  const metaRef = useRef({ movieTitle, theatreName, screenName, format });
  const autoOrbitRef = useRef(autoOrbit);
  const autoPovRef = useRef(autoPovOnSelect);
  const houseLightsRef = useRef(houseLightsOn);
  const lensModeRef = useRef<LensMode>(lensMode);
  const initialOverviewRef = useRef<OverviewPreset>(defaultOverview);
  const sceneControlRef = useRef<{
    goToPreset: (preset: CameraPreset, seatId?: string) => void;
    updateLens: (mode: LensMode) => void;
    replayIntro: () => void;
    syncSeatMaterials: () => void;
  } | null>(null);

  useEffect(() => {
    selectedRef.current = new Set(selectedSeats);
    sceneControlRef.current?.syncSeatMaterials();
  }, [selectedSeats]);

  useEffect(() => {
    unavailableRef.current = unavailableSet;
    sceneControlRef.current?.syncSeatMaterials();
  }, [unavailableSet]);

  useEffect(() => {
    pricesRef.current = prices;
  }, [prices]);

  useEffect(() => {
    onToggleSeatRef.current = onToggleSeat;
  }, [onToggleSeat]);

  useEffect(() => {
    metaRef.current = { movieTitle, theatreName, screenName, format };
  }, [movieTitle, theatreName, screenName, format]);

  useEffect(() => {
    autoOrbitRef.current = autoOrbit;
  }, [autoOrbit]);

  useEffect(() => {
    autoPovRef.current = autoPovOnSelect;
  }, [autoPovOnSelect]);

  useEffect(() => {
    houseLightsRef.current = houseLightsOn;
  }, [houseLightsOn]);

  useEffect(() => {
    lensModeRef.current = lensMode;
    sceneControlRef.current?.updateLens(lensMode);
  }, [lensMode]);

  // Allow parent to trigger "View from seat" fly-to smoothly
  useEffect(() => {
    if (!focusSeatRequest) return;
    setActivePreset('pov');
    setAutoOrbit(false);
    setPovSeatLabel(focusSeatRequest.seatId);
    sceneControlRef.current?.goToPreset('pov', focusSeatRequest.seatId);
  }, [focusSeatRequest]);

  // Keyboard shortcut 'H' to toggle HUD dock
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) {
        return;
      }
      if (e.key === 'h' || e.key === 'H') {
        setDockOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      const testCanvas = document.createElement('canvas');
      if (!testCanvas.getContext('webgl2') && !testCanvas.getContext('webgl')) {
        setWebglError(true);
        return;
      }
      const isSoftwareGlInit = detectSoftwareWebGL();
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGlInit,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError(true);
      return;
    }

    const isSoftwareGl = detectSoftwareWebGL();
    const initW = Math.max(container.clientWidth, 320);
    const initH = Math.max(container.clientHeight, 360);

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(initW, initH);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    // Scene & horizon-matched fog
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x060a14);
    scene.fog = new THREE.FogExp2(0x060a14, 0.022);

    // Mandatory studio environment reflections (RoomEnvironment)
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmremGenerator.dispose();

    // Camera (opens at user's saved default overview angle)
    const initView = OVERVIEW_PRESETS[initialOverviewRef.current] || OVERVIEW_PRESETS.overview;
    const camera = new THREE.PerspectiveCamera(initView.fov, initW / initH, 0.1, 100);
    camera.position.set(initView.pos[0], initView.pos[1], initView.pos[2]);

    // OrbitControls
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(initView.target[0], initView.target[1], initView.target[2]);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.065;
    controls.minDistance = 0.8;
    controls.maxDistance = 24;
    controls.maxPolarAngle = Math.PI * 0.495;
    controls.minPolarAngle = 0.12;
    controls.autoRotate = false;
    controls.autoRotateSpeed = 0.85;
    controls.update();

    // Read theme colors
    let themeColors = readThemeColors();
    _accentColor.set(themeColors.accent);
    _accent2Color.set(themeColors.accent2);

    // Procedural Textures
    const carpetTex = createCarpetTexture(maxAniso);
    const wallTex = createAcousticWallTexture(maxAniso);
    const velvetBump = createVelvetBumpTexture();
    const beamTex = createBeamGradientTexture();
    const rowBadgeTextures: THREE.CanvasTexture[] = [];
    const disposableGeos: THREE.BufferGeometry[] = [];
    const disposableMats: THREE.Material[] = [];

    // Dynamic Cinema Screen Canvas Texture
    const screenCanvas = document.createElement('canvas');
    screenCanvas.width = 1024;
    screenCanvas.height = 440;
    const screenCtx = screenCanvas.getContext('2d')!;
    drawCinemaScreenCanvas(screenCtx, screenCanvas.width, screenCanvas.height, {
      ...metaRef.current,
      accentHex: themeColors.accent,
      accent2Hex: themeColors.accent2,
      elapsed: 0,
    });
    const screenTex = new THREE.CanvasTexture(screenCanvas);
    screenTex.colorSpace = THREE.SRGBColorSpace;
    screenTex.anisotropy = Math.min(8, maxAniso);

    // --- LIGHTING RIG (Warm/Cool Studio Contrast, <= 3 shadow casters) ---
    const hemiLight = new THREE.HemisphereLight(0x9ec5fe, 0x1e1628, 0.92);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff0d4, 1.35);
    keyLight.position.set(8, 13, 6);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 36;
    keyLight.shadow.camera.left = -12;
    keyLight.shadow.camera.right = 12;
    keyLight.shadow.camera.top = 12;
    keyLight.shadow.camera.bottom = -12;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x7dd3fc, 0.65);
    rimLight.position.set(-9, 7, -11);
    scene.add(rimLight);

    // Screen bounce glow illuminating front seating rows
    const screenBounce = new THREE.PointLight(new THREE.Color(themeColors.accent), 8.5, 22, 1.3);
    screenBounce.position.set(0, 3.2, -6.2);
    scene.add(screenBounce);

    // Warm wall sconce lights along side walls (dimmed in Showtime mode, brightened in House mode)
    const sconceLights: THREE.PointLight[] = [];
    const sconcePositions: [number, number, number][] = [
      [-8.6, 3.6, -2.5],
      [8.6, 3.6, -2.5],
      [-8.6, 4.9, 3.8],
      [8.6, 4.9, 3.8],
    ];
    for (const [sx, sy, sz] of sconcePositions) {
      const pl = new THREE.PointLight(0xffcb88, 2.2, 14, 1.5);
      pl.position.set(sx, sy, sz);
      scene.add(pl);
      sconceLights.push(pl);
    }

    // --- AUDITORIUM ARCHITECTURE ---
    const hallWidth = 17.6;
    const screenZ = -8.4;

    const floorMat = new THREE.MeshStandardMaterial({
      map: carpetTex,
      roughness: 0.92,
      metalness: 0.04,
    });
    const wallMat = new THREE.MeshStandardMaterial({
      map: wallTex,
      roughness: 0.78,
      metalness: 0.14,
    });
    const trimMetalMat = new THREE.MeshStandardMaterial({
      color: 0x1b2333,
      roughness: 0.34,
      metalness: 0.82,
    });
    const stepLedMat = new THREE.MeshStandardMaterial({
      color: 0x0b1220,
      emissive: new THREE.Color(themeColors.accent),
      emissiveIntensity: 0.85,
      roughness: 0.25,
      metalness: 0.15,
    });
    const sconceMat = new THREE.MeshStandardMaterial({
      color: 0xfff3df,
      emissive: 0xffb86c,
      emissiveIntensity: 0.85,
      roughness: 0.2,
    });
    disposableMats.push(floorMat, wallMat, trimMetalMat, stepLedMat, sconceMat);

    // Base auditorium floor extending under stage & screen
    const baseFloorGeo = new THREE.BoxGeometry(hallWidth + 1.2, 0.3, 22);
    const baseFloor = new THREE.Mesh(baseFloorGeo, floorMat);
    baseFloor.position.set(0, -0.15, -0.2);
    baseFloor.receiveShadow = true;
    scene.add(baseFloor);
    disposableGeos.push(baseFloorGeo);

    // Curved Cinema Screen Assembly (cylinder arc segment facing +Z toward seats)
    const screenGroup = new THREE.Group();
    screenGroup.position.set(0, 3.85, screenZ + 1.8);
    scene.add(screenGroup);

    const screenRadius = 24;
    const screenArc = 0.56; // ~13.4m wide gentle IMAX curve
    const screenHeight = 5.4;
    const screenGeo = new THREE.CylinderGeometry(
      screenRadius,
      screenRadius,
      screenHeight,
      48,
      1,
      true,
      Math.PI - screenArc / 2,
      screenArc
    );
    // Flip UV horizontally so inner concave side reads left-to-right cleanly!
    const uvAttr = screenGeo.attributes.uv;
    for (let i = 0; i < uvAttr.count; i++) {
      uvAttr.setX(i, 1 - uvAttr.getX(i));
    }
    const screenMat = new THREE.MeshBasicMaterial({
      map: screenTex,
      side: THREE.BackSide,
    });
    const screenMesh = new THREE.Mesh(screenGeo, screenMat);
    // Shift so center of concave arc sits near local z = -1.8
    screenMesh.position.set(0, 0, screenRadius - 1.8);
    screenGroup.add(screenMesh);
    disposableGeos.push(screenGeo);
    disposableMats.push(screenMat);

    // Screen matte frame backing
    const screenBackGeo = new THREE.BoxGeometry(14.4, 5.95, 0.25);
    const screenBack = new THREE.Mesh(screenBackGeo, trimMetalMat);
    screenBack.position.set(0, 3.85, screenZ - 0.65);
    scene.add(screenBack);
    disposableGeos.push(screenBackGeo);

    // Screen bottom stage ledge with subtle accent LED bar
    const stageGeo = new THREE.BoxGeometry(15.2, 0.55, 2.6);
    const stageMesh = new THREE.Mesh(stageGeo, floorMat);
    stageMesh.position.set(0, 0.275, screenZ + 1.1);
    stageMesh.receiveShadow = true;
    scene.add(stageMesh);
    disposableGeos.push(stageGeo);

    const stageLedGeo = new THREE.BoxGeometry(13.8, 0.04, 0.06);
    const stageLed = new THREE.Mesh(stageLedGeo, stepLedMat);
    stageLed.position.set(0, 0.56, screenZ + 2.38);
    scene.add(stageLed);
    disposableGeos.push(stageLedGeo);

    // Volumetric projection beam cone (subtle, additive, depthWrite: false)
    const beamGeo = new THREE.ConeGeometry(6.8, 17.5, 28, 1, true);
    const beamMat = new THREE.MeshBasicMaterial({
      map: beamTex,
      color: new THREE.Color(themeColors.accent),
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const beamMesh = new THREE.Mesh(beamGeo, beamMat);
    beamMesh.position.set(0, 4.95, 0.8);
    beamMesh.rotation.x = Math.PI * 0.525;
    beamMesh.scale.set(1.0, 1.0, 0.42);
    scene.add(beamMesh);
    disposableGeos.push(beamGeo);
    disposableMats.push(beamMat);

    // Floating dust particles inside projector light cone
    const dustCount = 90;
    const dustPositions = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i++) {
      dustPositions[i * 3] = (Math.random() - 0.5) * 11;
      dustPositions[i * 3 + 1] = 2.6 + Math.random() * 4.4;
      dustPositions[i * 3 + 2] = -7 + Math.random() * 14;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
    const dustMat = new THREE.PointsMaterial({
      color: 0xe0f2fe,
      size: 0.06,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const dustPoints = new THREE.Points(dustGeo, dustMat);
    scene.add(dustPoints);
    disposableGeos.push(dustGeo);
    disposableMats.push(dustMat);

    // Side Acoustic Walls (cut open cleanly along top/back so camera never clips inside a dark box)
    const wallGeo = new THREE.BoxGeometry(0.32, 7.6, 20);
    const leftWall = new THREE.Mesh(wallGeo, wallMat);
    leftWall.position.set(-hallWidth / 2, 3.8, -0.4);
    leftWall.receiveShadow = true;
    const rightWall = new THREE.Mesh(wallGeo, wallMat);
    rightWall.position.set(hallWidth / 2, 3.8, -0.4);
    rightWall.receiveShadow = true;
    scene.add(leftWall, rightWall);
    disposableGeos.push(wallGeo);

    // Wall sconces fixtures along both acoustic walls
    const sconceGeo = new THREE.CylinderGeometry(0.11, 0.08, 0.72, 12);
    for (const [sx, sy, sz] of sconcePositions) {
      const fixture = new THREE.Mesh(sconceGeo, sconceMat);
      fixture.position.set(sx < 0 ? sx + 0.14 : sx - 0.14, sy, sz);
      scene.add(fixture);
    }
    disposableGeos.push(sconceGeo);

    // --- TIERED STADIUM RISERS & SEATS (8 rows A–H × 12 seats) ---
    const seatBank = createSeatGeometryBank();
    const seatMats = createSeatMaterials(velvetBump, themeColors.accent, themeColors.accent2);

    const seatRigs: SeatRig[] = [];
    const seatRigMap = new Map<string, SeatRig>();
    const seatLedMats = new Map<string, THREE.MeshStandardMaterial>();
    const hitboxes: THREE.Mesh[] = [];

    const firstRowZ = -3.4;
    const rowSpacing = 1.48;
    const riserStepH = 0.42;
    const seatSpacing = 0.94;
    const centerAisleGap = 1.45;

    const riserLedLeftGeo = new THREE.BoxGeometry(6.1, 0.032, 0.045);
    const riserLedCenterGeo = new THREE.BoxGeometry(1.15, 0.025, 0.045);
    const rowBadgeGeo = new THREE.PlaneGeometry(0.46, 0.46);
    disposableGeos.push(riserLedLeftGeo, riserLedCenterGeo, rowBadgeGeo);

    const tierFloorTint = new THREE.MeshStandardMaterial({
      color: 0x161224,
      roughness: 0.92,
      metalness: 0.04,
    });
    disposableMats.push(tierFloorTint);

    for (let rIdx = 0; rIdx < SEAT_ROWS.length; rIdx++) {
      const row = SEAT_ROWS[rIdx];
      const tier = getRowTier(row);
      const isRecliner = tier === 'Recliner';
      const stepHeight = 0.25 + rIdx * riserStepH + (isRecliner ? 0.14 : 0);
      const rowZ = firstRowZ + rIdx * (rowSpacing + (isRecliner ? 0.20 : 0));

      // Tiered stadium riser slab extending back to cover the step beneath this row
      const slabDepth = rIdx === SEAT_ROWS.length - 1 ? 2.4 : rowSpacing + (isRecliner ? 0.22 : 0.05);
      const slabGeo = new THREE.BoxGeometry(hallWidth - 0.35, stepHeight, slabDepth);
      const slabMesh = new THREE.Mesh(slabGeo, isRecliner ? tierFloorTint : floorMat);
      slabMesh.position.set(0, stepHeight / 2, rowZ + 0.15);
      slabMesh.receiveShadow = true;
      scene.add(slabMesh);
      disposableGeos.push(slabGeo);

      // Glowing LED step nose strip on front edge of riser (left, right, and center aisle)
      const noseZ = rowZ - slabDepth / 2 + 0.16;
      const ledLeft = new THREE.Mesh(riserLedLeftGeo, stepLedMat);
      ledLeft.position.set(-4.35, stepHeight + 0.012, noseZ);
      const ledRight = new THREE.Mesh(riserLedLeftGeo, stepLedMat);
      ledRight.position.set(4.35, stepHeight + 0.012, noseZ);
      const ledMid = new THREE.Mesh(riserLedCenterGeo, stepLedMat);
      ledMid.position.set(0, stepHeight + 0.012, noseZ);
      scene.add(ledLeft, ledRight, ledMid);

      // Row letter badge on the central aisle floor
      const rowTex = createRowLabelTexture(row, isRecliner ? themeColors.accent2 : themeColors.accent);
      rowBadgeTextures.push(rowTex);
      const badgeMat = new THREE.MeshBasicMaterial({
        map: rowTex,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
      disposableMats.push(badgeMat);
      const badgeMesh = new THREE.Mesh(rowBadgeGeo, badgeMat);
      badgeMesh.rotation.x = -Math.PI / 2;
      badgeMesh.position.set(0, stepHeight + 0.018, rowZ);
      scene.add(badgeMesh);

      // 12 chairs across the row with subtle ergonomic amphitheater curvature facing screen
      for (let cIdx = 0; cIdx < SEATS_PER_ROW; cIdx++) {
        const num = cIdx + 1;
        const seatId = `${row}${num}`;
        const sideOffset = cIdx < 6 ? -1 : 1;
        const idxFromAisle = cIdx < 6 ? 5 - cIdx : cIdx - 6;
        const x =
          sideOffset * (centerAisleGap / 2 + 0.55 + idxFromAisle * (seatSpacing + (isRecliner ? 0.08 : 0)));
        // Gentle curved bowl push-forward at outer seats
        const curvePullZ = -Math.pow(Math.abs(x) / 7.5, 2) * 0.62;
        const yaw = -Math.atan2(x, 11.5 - rIdx * 0.4) * 0.55;

        const { rig, ledMaterial } = buildCinemaSeat(seatBank, seatMats, {
          seatId,
          row,
          rowIdx: rIdx,
          num,
          tier,
          x,
          y: stepHeight,
          z: rowZ + curvePullZ,
          yaw,
        });

        scene.add(rig.root);
        seatRigs.push(rig);
        seatRigMap.set(seatId, rig);
        seatLedMats.set(seatId, ledMaterial);
        hitboxes.push(rig.hitbox);
      }
    }

    // Raycaster configured strictly on Layer 1 proxy hitboxes
    _raycaster.layers.set(1);

    let hoveredSeatId: string | null = null;
    let pointerDownPos: { x: number; y: number } | null = null;
    let lastHoverCheck = 0;

    // Smooth material state sync
    const syncSeatMaterials = () => {
      const selSet = selectedRef.current;
      const unavailSet = unavailableRef.current;

      for (const rig of seatRigs) {
        const isSelected = selSet.has(rig.seatId);
        const isBooked = unavailSet.has(rig.seatId);
        const isHovered = hoveredSeatId === rig.seatId && !isBooked;

        const targetMat = isBooked
          ? seatMats.upholsteryBooked
          : isSelected
          ? seatMats.upholsterySelected
          : isHovered
          ? seatMats.upholsteryHovered
          : rig.tier === 'Recliner'
          ? seatMats.upholsteryRecliner
          : rig.tier === 'Gold'
          ? seatMats.upholsteryGold
          : seatMats.upholsterySilver;

        rig.body.traverse((obj) => {
          if (obj instanceof THREE.Mesh && obj.name === 'upholstery') {
            if (obj.material !== targetMat) obj.material = targetMat;
          }
        });

        const ledMat = seatLedMats.get(rig.seatId);
        if (ledMat) {
          if (isBooked) {
            ledMat.emissive.setHex(0x1f2433);
          } else if (isSelected) {
            ledMat.emissive.copy(_accentColor);
          } else if (isHovered) {
            ledMat.emissive.copy(_accent2Color);
          } else {
            ledMat.emissive.copy(rig.isRecliner ? _accent2Color : _accentColor);
          }
        }
      }
    };

    syncSeatMaterials();

    // Camera preset fly-to state (includes smooth FOV damping so POV shows full curved screen!)
    let flyActive = false;
    let basePresetFov = initView.fov;
    let targetFov = lensModeRef.current === 'wide' ? Math.min(76, initView.fov + 10) : initView.fov;

    const computeLensFov = (base: number, mode: LensMode) =>
      mode === 'wide' ? Math.min(76, base + 10) : base;

    const goToPreset = (preset: CameraPreset, seatId?: string) => {
      if (preset === 'pov') {
        const chosenId =
          seatId ||
          Array.from(selectedRef.current).slice(-1)[0] ||
          'E6';
        const rig = seatRigMap.get(chosenId) || seatRigMap.get('E6') || seatRigs[0];
        if (rig) {
          setPovSeatLabel(rig.seatId);
          // Slightly wider realistic cinema FOV in closer rows so edges of the curved screen stay visible
          basePresetFov = rig.rowIdx <= 1 ? 66 : rig.rowIdx <= 3 ? 58 : 52;
          targetFov = computeLensFov(basePresetFov, lensModeRef.current);
          // Position eye slightly above and behind the backrest pivot looking directly at screen center
          _camGoalPos.set(rig.eyePosition.x, rig.eyePosition.y + 0.08, rig.eyePosition.z + 0.14);
          _camGoalTarget.set(0, SCREEN_CENTER_Y - 0.18, screenZ + 0.25);
          setSightline(computeSeatSightline(rig, targetFov));
        }
      } else {
        const cfg = OVERVIEW_PRESETS[preset];
        _camGoalPos.set(cfg.pos[0], cfg.pos[1], cfg.pos[2]);
        _camGoalTarget.set(cfg.target[0], cfg.target[1], cfg.target[2]);
        basePresetFov = cfg.fov;
        targetFov = computeLensFov(basePresetFov, lensModeRef.current);
        setSightline(null);
      }
      flyActive = true;
    };

    const updateLens = (mode: LensMode) => {
      targetFov = computeLensFov(basePresetFov, mode);
    };

    const replayIntro = () => {
      for (const rig of seatRigs) {
        rig.introOffsetY = -0.95 - rig.rowIdx * 0.14;
      }
    };

    sceneControlRef.current = { goToPreset, updateLens, replayIntro, syncSeatMaterials };

    // Cancel scripted camera fly-to when user takes control
    const onControlStart = () => {
      flyActive = false;
      if (autoOrbitRef.current) {
        setAutoOrbit(false);
        autoOrbitRef.current = false;
      }
    };
    controls.addEventListener('start', onControlStart);

    // Pointer hover & click handlers
    const dom = renderer.domElement;
    const getHitSeatId = (clientX: number, clientY: number): string | null => {
      const rect = dom.getBoundingClientRect();
      _pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      _pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      _raycaster.setFromCamera(_pointer, camera);
      const hits = _raycaster.intersectObjects(hitboxes, false);
      if (hits.length > 0) {
        return String(hits[0].object.userData.seatId || '');
      }
      return null;
    };

    const onPointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - lastHoverCheck < 35) return;
      lastHoverCheck = now;

      const hitId = getHitSeatId(e.clientX, e.clientY);
      if (hitId !== hoveredSeatId) {
        hoveredSeatId = hitId;
        if (hitId) {
          const rig = seatRigMap.get(hitId);
          if (rig) {
            const isBooked = unavailableRef.current.has(hitId);
            const isSelected = selectedRef.current.has(hitId);
            dom.style.cursor = isBooked ? 'not-allowed' : 'pointer';
            setHoveredSeat({
              seatId: hitId,
              tier: rig.tier,
              price: pricesRef.current[rig.tier],
              status: isBooked ? 'booked' : isSelected ? 'selected' : 'available',
            });
          }
        } else {
          dom.style.cursor = 'grab';
          setHoveredSeat(null);
        }
        syncSeatMaterials();
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!pointerDownPos) return;
      const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      pointerDownPos = null;
      if (dist > 6) return; // User was orbiting/dragging, ignore click

      const hitId = getHitSeatId(e.clientX, e.clientY);
      if (hitId && !unavailableRef.current.has(hitId)) {
        const wasSelected = selectedRef.current.has(hitId);
        onToggleSeatRef.current(hitId);
        // Auto-fly straight into the newly selected seat's POV so the user sees exact screen visibility!
        if (!wasSelected && autoPovRef.current) {
          setAutoOrbit(false);
          autoOrbitRef.current = false;
          setActivePreset('pov');
          goToPreset('pov', hitId);
        }
      }
    };

    const onPointerLeave = () => {
      if (hoveredSeatId) {
        hoveredSeatId = null;
        setHoveredSeat(null);
        dom.style.cursor = 'grab';
        syncSeatMaterials();
      }
    };

    dom.style.cursor = 'grab';
    dom.addEventListener('pointermove', onPointerMove);
    dom.addEventListener('pointerdown', onPointerDown);
    dom.addEventListener('pointerup', onPointerUp);
    dom.addEventListener('pointerleave', onPointerLeave);

    // Observe theme changes so 3D LEDs/selected seats match live theme switcher
    const themeObserver = new MutationObserver(() => {
      themeColors = readThemeColors();
      _accentColor.set(themeColors.accent);
      _accent2Color.set(themeColors.accent2);
      seatMats.upholsterySelected.color.copy(_accentColor);
      seatMats.upholsterySelected.emissive.copy(_accentColor);
      seatMats.upholsteryHovered.color.copy(_accent2Color);
      seatMats.upholsteryHovered.emissive.copy(_accent2Color);
      stepLedMat.emissive.copy(_accentColor);
      beamMat.color.copy(_accentColor);
      screenBounce.color.copy(_accentColor);
      syncSeatMaterials();
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });

    // Responsive ResizeObserver
    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(entry.contentRect.width, 300);
        const h = Math.max(entry.contentRect.height, 340);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      }
    });
    resizeObserver.observe(container);

    // Pre-warm shaders once on hardware GPU
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // --- ANIMATION LOOP (with Software WebGL afterDraw pacing) ---
    let frameId = 0;
    let disposed = false;
    let prevTime = performance.now();
    let elapsed = 0;
    let lastScreenRedraw = 0;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || !gl.fenceSync) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const delta = Math.min(0.05, (now - prevTime) / 1000);
      prevTime = now;
      elapsed += delta;

      // 1. Animate dynamic movie screen projection canvas (~10fps for crisp low overhead)
      if (now - lastScreenRedraw > 100) {
        lastScreenRedraw = now;
        drawCinemaScreenCanvas(screenCtx, screenCanvas.width, screenCanvas.height, {
          ...metaRef.current,
          accentHex: themeColors.accent,
          accent2Hex: themeColors.accent2,
          elapsed,
        });
        screenTex.needsUpdate = true;
      }

      // 2. Smoothly dim/brighten house lights
      const houseTarget = houseLightsRef.current ? 1 : 0;
      keyLight.intensity = THREE.MathUtils.damp(keyLight.intensity, houseTarget ? 2.1 : 1.15, 4.5, delta);
      hemiLight.intensity = THREE.MathUtils.damp(hemiLight.intensity, houseTarget ? 1.45 : 0.78, 4.5, delta);
      const sconceTarget = houseTarget ? 7.0 : 2.1;
      for (const pl of sconceLights) {
        pl.intensity = THREE.MathUtils.damp(pl.intensity, sconceTarget, 4.5, delta);
      }
      sconceMat.emissiveIntensity = THREE.MathUtils.damp(
        sconceMat.emissiveIntensity,
        houseTarget ? 1.6 : 0.75,
        4.5,
        delta
      );
      beamMat.opacity = THREE.MathUtils.damp(beamMat.opacity, houseTarget ? 0.08 : 0.24, 4.0, delta);
      screenBounce.intensity = 7.8 + Math.sin(elapsed * 1.4) * 1.1;

      // 3. Subtle dust drift inside projector beam
      dustPoints.position.x = Math.sin(elapsed * 0.22) * 0.25;
      dustPoints.position.y = Math.cos(elapsed * 0.17) * 0.15;

      // 4. Animate all 96 composite seats (opening cascade, hover lift, selection recline, recliner footrest, LED pulse)
      const selSet = selectedRef.current;
      const unavailSet = unavailableRef.current;

      for (const rig of seatRigs) {
        // Staggered entrance wave cascade from front to back
        const delayGate = rig.rowIdx * 0.08;
        if (elapsed > delayGate && rig.introOffsetY < -0.002) {
          rig.introOffsetY = THREE.MathUtils.damp(rig.introOffsetY, 0, 5.8, delta);
          if (Math.abs(rig.introOffsetY) < 0.002) rig.introOffsetY = 0;
        }

        const isSelected = selSet.has(rig.seatId);
        const isBooked = unavailSet.has(rig.seatId);
        const isHovered = hoveredSeatId === rig.seatId && !isBooked;

        const targetLift = isSelected ? 0.14 : isHovered ? 0.09 : 0;
        const targetRecline = rig.isRecliner
          ? isSelected
            ? -0.48
            : isHovered
            ? -0.32
            : -0.18
          : isSelected
          ? -0.26
          : isHovered
          ? -0.18
          : -0.11;
        const targetFootrest = rig.isRecliner
          ? isSelected
            ? -0.82
            : isHovered
            ? -0.42
            : 0.08
          : 0;
        const targetLed = isBooked
          ? 0.03
          : isSelected
          ? 1.55 + Math.sin(elapsed * 3.2) * 0.3
          : isHovered
          ? 1.25
          : rig.isRecliner
          ? 0.36
          : 0.08;

        rig.currentLift = THREE.MathUtils.damp(rig.currentLift, targetLift, 9.5, delta);
        rig.currentRecline = THREE.MathUtils.damp(rig.currentRecline, targetRecline, 7.5, delta);
        rig.currentFootrest = THREE.MathUtils.damp(rig.currentFootrest, targetFootrest, 6.8, delta);
        rig.currentLedIntensity = THREE.MathUtils.damp(rig.currentLedIntensity, targetLed, 9.0, delta);

        rig.body.position.y = rig.introOffsetY + rig.currentLift;
        rig.backPivot.rotation.x = rig.currentRecline;
        if (rig.footrestPivot) {
          rig.footrestPivot.rotation.x = rig.currentFootrest;
        }

        const ledMat = seatLedMats.get(rig.seatId);
        if (ledMat) ledMat.emissiveIntensity = rig.currentLedIntensity;
      }

      // 5. Smooth camera preset fly-to, FOV framing & auto-orbit
      controls.autoRotate = !isSoftwareGl && autoOrbitRef.current && !flyActive;
      if (Math.abs(camera.fov - targetFov) > 0.08) {
        camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, 4.6, delta);
        camera.updateProjectionMatrix();
      }
      if (flyActive) {
        camera.position.x = THREE.MathUtils.damp(camera.position.x, _camGoalPos.x, 4.6, delta);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, _camGoalPos.y, 4.6, delta);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, _camGoalPos.z, 4.6, delta);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, _camGoalTarget.x, 4.8, delta);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, _camGoalTarget.y, 4.8, delta);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, _camGoalTarget.z, 4.8, delta);

        if (
          camera.position.distanceTo(_camGoalPos) < 0.04 &&
          controls.target.distanceTo(_camGoalTarget) < 0.04
        ) {
          camera.position.copy(_camGoalPos);
          controls.target.copy(_camGoalTarget);
          flyActive = false;
        }
      }

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      themeObserver.disconnect();
      resizeObserver.disconnect();
      controls.removeEventListener('start', onControlStart);
      controls.dispose();
      dom.removeEventListener('pointermove', onPointerMove);
      dom.removeEventListener('pointerdown', onPointerDown);
      dom.removeEventListener('pointerup', onPointerUp);
      dom.removeEventListener('pointerleave', onPointerLeave);
      sceneControlRef.current = null;

      // Dispose all GPU resources cleanly
      seatBank.dispose();
      seatMats.dispose();
      seatLedMats.forEach((m) => m.dispose());
      disposableGeos.forEach((g) => g.dispose());
      disposableMats.forEach((m) => m.dispose());
      rowBadgeTextures.forEach((t) => t.dispose());
      carpetTex.dispose();
      wallTex.dispose();
      velvetBump.dispose();
      beamTex.dispose();
      screenTex.dispose();
      envTarget.dispose();
      renderer.dispose();
    };
  }, []);

  if (webglError) {
    return (
      <div className="flex h-[460px] flex-col items-center justify-center rounded-xl border border-[var(--mm-border)] bg-[var(--mm-bg-deep)] p-6 text-center">
        <Video className="h-8 w-8 text-[var(--mm-accent)]" />
        <p className="mt-3 text-sm font-semibold text-[var(--mm-text)]">
          Interactive 3D view is unavailable on this browser
        </p>
        <p className="mt-1 max-w-sm text-xs text-[var(--mm-text-muted)]">
          Switch to the <strong>3D Grid</strong> or <strong>Flat</strong> view above to select your seats.
        </p>
      </div>
    );
  }

  const triggerPreset = (preset: CameraPreset) => {
    setActivePreset(preset);
    if (preset === 'pov') {
      const targetId = selectedSeats[selectedSeats.length - 1] || 'E6';
      setPovSeatLabel(targetId);
      sceneControlRef.current?.goToPreset('pov', targetId);
    } else {
      sceneControlRef.current?.goToPreset(preset);
    }
  };

  const saveDefaultOverview = (preset: OverviewPreset) => {
    setDefaultOverview(preset);
    try {
      localStorage.setItem(DEFAULT_OVERVIEW_STORAGE_KEY, preset);
    } catch {
      // ignore storage errors
    }
  };

  const cycleSelectedPov = (dir: -1 | 1) => {
    if (selectedSeats.length === 0) return;
    const idx = Math.max(0, selectedSeats.indexOf(povSeatLabel));
    const nextSeat = selectedSeats[(idx + dir + selectedSeats.length) % selectedSeats.length];
    setActivePreset('pov');
    setPovSeatLabel(nextSeat);
    sceneControlRef.current?.goToPreset('pov', nextSeat);
  };

  const isActiveOverview = activePreset !== 'pov';
  const overviewIcons: Record<OverviewPreset, typeof Video> = {
    overview: Video,
    topdown: ArrowDownToLine,
    left: PanelLeft,
    right: PanelRight,
    front: Sparkles,
    balcony: SunMedium,
  };

  return (
    <div className="relative h-[470px] sm:h-[520px] w-full overflow-hidden rounded-xl border border-[var(--mm-border-strong)] bg-[#060a14] select-none">
      {/* Dedicated isolated WebGL canvas mount */}
      <div ref={mountRef} className="h-full w-full" />

      {/* Minimal Top-Left Auditorium Spec, Seat Sightline & Hover Readout (no backdrop-filter over WebGL) */}
      <div className="pointer-events-none absolute left-3 right-3 top-3 flex flex-wrap items-start justify-between gap-2">
        <div className="pointer-events-auto flex flex-wrap items-center gap-2 max-w-full">
          <div className="rounded-lg border border-white/12 bg-[rgba(5,9,20,0.88)] px-3 py-1.5 text-[11px] text-[var(--mm-text)]">
            <span className="font-mono font-semibold text-[var(--mm-accent-2)]">{format}</span>
            <span className="mx-1.5 text-[var(--mm-text-subtle)]">·</span>
            <span>{screenName}</span>
            {activePreset === 'pov' && (
              <>
                <span className="mx-1.5 text-[var(--mm-text-subtle)]">·</span>
                <span className="font-mono text-[var(--mm-accent)]">View from {povSeatLabel}</span>
              </>
            )}
          </div>

          {activePreset === 'pov' && sightline && (
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 rounded-lg border border-[var(--mm-accent)]/55 bg-[rgba(5,9,20,0.92)] px-3 py-1.5 text-[11px] text-[var(--mm-text)]">
              <span className="font-semibold text-[var(--mm-accent-2)]">{sightline.rating}</span>
              <span className="text-[var(--mm-text-subtle)]">·</span>
              <span className="font-mono tabular-nums">{sightline.distanceMeters}m away</span>
              <span className="text-[var(--mm-text-subtle)]">·</span>
              <span className="font-mono tabular-nums">
                {sightline.horizontalAngleDeg}° {sightline.sideLabel}
              </span>
              <span className="text-[var(--mm-text-subtle)]">·</span>
              <span className="font-mono tabular-nums text-[var(--mm-accent)]">
                {sightline.screenFillPct}% screen fill
              </span>
            </div>
          )}

          {hoveredSeat && (
            <div className="rounded-lg border border-[var(--mm-accent-2)]/60 bg-[rgba(5,9,20,0.92)] px-3 py-1.5 text-[11px] text-[var(--mm-text)]">
              <span className="font-mono font-semibold text-[var(--mm-accent)]">{hoveredSeat.seatId}</span>
              <span className="mx-1.5 text-[var(--mm-text-subtle)]">·</span>
              <span>{hoveredSeat.tier === 'Recliner' ? 'Royal Recliner' : hoveredSeat.tier}</span>
              <span className="mx-1.5 text-[var(--mm-text-subtle)]">·</span>
              <span className="font-mono tabular-nums text-[var(--mm-accent-2)]">
                {formatCurrency(hoveredSeat.price)}
              </span>
              <span className="ml-2 text-[var(--mm-text-muted)]">
                {hoveredSeat.status === 'booked'
                  ? 'Booked'
                  : hoveredSeat.status === 'selected'
                  ? 'Click to remove'
                  : autoPovOnSelect
                  ? 'Click to select & view screen'
                  : 'Click to select'}
              </span>
            </div>
          )}
        </div>

        {/* One-tap Back to Overview & Seat Cycling when in POV mode */}
        {activePreset === 'pov' && (
          <div className="pointer-events-auto flex items-center gap-1.5">
            {selectedSeats.length > 1 && (
              <div className="inline-flex items-center rounded-lg border border-white/14 bg-[rgba(5,9,20,0.9)] p-0.5">
                <button
                  type="button"
                  onClick={() => cycleSelectedPov(-1)}
                  aria-label="Previous selected seat view"
                  className="rounded px-1.5 py-1 text-[var(--mm-text-muted)] hover:text-[var(--mm-text)] cursor-pointer"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <span className="px-1.5 font-mono text-[10px] text-[var(--mm-text)]">{povSeatLabel}</span>
                <button
                  type="button"
                  onClick={() => cycleSelectedPov(1)}
                  aria-label="Next selected seat view"
                  className="rounded px-1.5 py-1 text-[var(--mm-text-muted)] hover:text-[var(--mm-text)] cursor-pointer"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={() => triggerPreset(defaultOverview)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--mm-accent)]/60 bg-[rgba(5,9,20,0.92)] px-3 py-1.5 text-[11px] font-semibold text-[var(--mm-text)] hover:bg-[var(--mm-accent-soft)] cursor-pointer"
            >
              <Video className="h-3 w-3 text-[var(--mm-accent)]" />
              Back to {OVERVIEW_PRESETS[defaultOverview].label}
            </button>
          </div>
        )}
      </div>

      {/* Unified Collapsible Bottom Control Dock (Zero Viewport Occlusion, no backdrop-filter) */}
      <div className="absolute bottom-3 left-1/2 z-10 flex w-[95%] max-w-[820px] -translate-x-1/2 flex-col items-center">
        <button
          type="button"
          onClick={() => setDockOpen((prev) => !prev)}
          title="Press H to toggle controls"
          className="mb-1 inline-flex items-center gap-1 rounded-t-md border border-b-0 border-white/15 bg-[rgba(8,13,26,0.92)] px-3 py-1 text-[10px] font-medium text-[var(--mm-text-muted)] hover:text-[var(--mm-text)] cursor-pointer"
        >
          {dockOpen ? (
            <>
              <ChevronDown className="h-3 w-3" />
              Hide 3D Controls
            </>
          ) : (
            <>
              <ChevronUp className="h-3 w-3" />
              Show 3D Controls
            </>
          )}
        </button>

        {dockOpen && (
          <div className="flex w-full flex-col gap-1.5 rounded-xl border border-white/14 bg-[rgba(8,13,26,0.94)] px-2.5 py-2 shadow-2xl">
            {/* Row 1: Overview Angle Presets + Seat POV */}
            <div className="flex flex-wrap items-center justify-center gap-1.5">
              {OVERVIEW_ORDER.map((id) => {
                const Icon = overviewIcons[id];
                const active = activePreset === id;
                const isDefault = defaultOverview === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => triggerPreset(id)}
                    title={isDefault ? `${OVERVIEW_PRESETS[id].label} (Default Overview)` : `Switch to ${OVERVIEW_PRESETS[id].label}`}
                    className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer"
                    style={{
                      borderColor: active ? 'var(--mm-accent)' : 'rgba(255,255,255,0.1)',
                      backgroundColor: active ? 'var(--mm-accent-soft)' : 'rgba(255,255,255,0.03)',
                      color: active ? 'var(--mm-text)' : 'var(--mm-text-muted)',
                    }}
                  >
                    <Icon className="h-3 w-3" />
                    {OVERVIEW_PRESETS[id].label}
                    {isDefault && <Pin className="h-2.5 w-2.5 text-[var(--mm-accent-2)]" />}
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => triggerPreset('pov')}
                className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer"
                style={{
                  borderColor: activePreset === 'pov' ? 'var(--mm-accent)' : 'rgba(255,255,255,0.1)',
                  backgroundColor: activePreset === 'pov' ? 'var(--mm-accent-soft)' : 'rgba(255,255,255,0.03)',
                  color: activePreset === 'pov' ? 'var(--mm-text)' : 'var(--mm-text-muted)',
                }}
              >
                <Eye className="h-3 w-3" />
                {selectedSeats.length > 0 ? `Seat ${selectedSeats[selectedSeats.length - 1]} POV` : 'Seat POV'}
              </button>
            </div>

            {/* Row 2: Default Pin, Lens, Auto-POV, Orbit, Lighting & Wave */}
            <div className="flex flex-wrap items-center justify-center gap-1.5 border-t border-white/10 pt-1.5">
              {isActiveOverview && (
                <button
                  type="button"
                  onClick={() => saveDefaultOverview(activePreset)}
                  disabled={defaultOverview === activePreset}
                  title="Remember this angle as your default overview when opening 3D view"
                  className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer disabled:cursor-default"
                  style={{
                    borderColor: defaultOverview === activePreset ? 'var(--mm-accent-2)' : 'rgba(255,255,255,0.1)',
                    backgroundColor: defaultOverview === activePreset ? 'var(--mm-accent-2-soft)' : 'rgba(255,255,255,0.03)',
                    color: defaultOverview === activePreset ? 'var(--mm-accent-2)' : 'var(--mm-text-muted)',
                  }}
                >
                  <Pin className="h-3 w-3" />
                  {defaultOverview === activePreset ? 'Default Overview' : 'Set as Default'}
                </button>
              )}

              <button
                type="button"
                onClick={() => setLensMode((prev) => (prev === 'standard' ? 'wide' : 'standard'))}
                title="Switch between standard and wide cinema lens"
                className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer"
                style={{
                  borderColor: lensMode === 'wide' ? 'var(--mm-accent)' : 'rgba(255,255,255,0.1)',
                  backgroundColor: lensMode === 'wide' ? 'var(--mm-accent-soft)' : 'rgba(255,255,255,0.03)',
                  color: lensMode === 'wide' ? 'var(--mm-text)' : 'var(--mm-text-muted)',
                }}
              >
                <Maximize2 className="h-3 w-3" />
                {lensMode === 'wide' ? 'Wide Lens' : 'Std Lens'}
              </button>

              <button
                type="button"
                onClick={() => setAutoPovOnSelect((prev) => !prev)}
                title="Automatically jump to Seat View when you click a seat"
                className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer"
                style={{
                  borderColor: autoPovOnSelect ? 'var(--mm-accent)' : 'rgba(255,255,255,0.1)',
                  backgroundColor: autoPovOnSelect ? 'var(--mm-accent-soft)' : 'rgba(255,255,255,0.03)',
                  color: autoPovOnSelect ? 'var(--mm-text)' : 'var(--mm-text-muted)',
                }}
              >
                <Eye className="h-3 w-3" />
                Auto-POV
              </button>

              <button
                type="button"
                onClick={() => setAutoOrbit((prev) => !prev)}
                className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer"
                style={{
                  borderColor: autoOrbit ? 'var(--mm-accent-2)' : 'rgba(255,255,255,0.1)',
                  backgroundColor: autoOrbit ? 'var(--mm-accent-2-soft)' : 'rgba(255,255,255,0.03)',
                  color: autoOrbit ? 'var(--mm-text)' : 'var(--mm-text-muted)',
                }}
              >
                <RotateCcw className="h-3 w-3" />
                Orbit
              </button>

              <button
                type="button"
                onClick={() => setHouseLightsOn((prev) => !prev)}
                className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer"
                style={{
                  borderColor: houseLightsOn ? 'var(--mm-accent-2)' : 'rgba(255,255,255,0.1)',
                  backgroundColor: houseLightsOn ? 'var(--mm-accent-2-soft)' : 'rgba(255,255,255,0.03)',
                  color: houseLightsOn ? 'var(--mm-text)' : 'var(--mm-text-muted)',
                }}
              >
                <Lightbulb className="h-3 w-3" />
                {houseLightsOn ? 'House Lights' : 'Showtime'}
              </button>

              <button
                type="button"
                onClick={() => sceneControlRef.current?.replayIntro()}
                className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[11px] font-medium text-[var(--mm-text-muted)] hover:border-[var(--mm-accent)] hover:text-[var(--mm-text)] transition-colors whitespace-nowrap cursor-pointer"
              >
                <Sparkles className="h-3 w-3" />
                Wave
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
