import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import {
  LANE_X,
  ROAD_HALF,
  RUN_LENGTH,
  type GateOp,
  type MapDef,
  type MapId,
  type RunPlan,
} from './Rules';

export interface GateView {
  readonly group: THREE.Group;
  readonly film: THREE.Mesh;
  readonly filmMaterial: THREE.MeshBasicMaterial;
  readonly frameMaterial: THREE.MeshStandardMaterial;
  readonly accentMaterial: THREE.MeshBasicMaterial;
  readonly label: THREE.Mesh;
  /** 同一次路书里的门：wide 门有两扇，共享这个索引 */
  planIndex: number;
  distance: number;
  x: number;
  halfWidth: number;
  op: GateOp;
  active: boolean;
  flash: number;
}

export interface PickupView {
  readonly group: THREE.Group;
  readonly stack: THREE.Group;
  distance: number;
  x: number;
  active: boolean;
}

const ROAD_LENGTH = RUN_LENGTH + 300;
const ROAD_WIDTH = ROAD_HALF * 2;
const ROAD_CENTER_Z = -(ROAD_LENGTH / 2) + 30;

/** 三套地图共用一套几何，只切换色板与少量专属道具 */
interface Palette {
  skyTop: string; skyMid: string; skyLow: string; skyHorizon: string;
  fog: number; fogNear: number; fogFar: number;
  hemiSky: number; hemiGround: number; hemiIntensity: number;
  ambient: number; fill: number; fillIntensity: number; sunLight: number; sunIntensity: number;
  sand: number; sandDark: number;
  cyan: number; pink: number; gold: number;
  road: string; roadLine: string; rumbleA: string; rumbleB: string;
  rail: number; railWeb: number; railGlow: number; post: number; reflector: number;
  mesa: number[]; mesaTop: number; ridgeNear: number; ridgeFar: number;
  rocks: number[]; cacti: number[]; leaves: number[]; trunk: number; nut: number;
  cloud: number; cloudOpacity: number; horizonGlow: number; cityTint: number;
  starCount: number; starOpacity: number; auroraOpacity: number;
  smileSun: boolean; bunting: boolean; balloons: boolean;
}

const PALETTES: Record<MapId, Palette> = {
  desert: {
    skyTop: '#62bdf2', skyMid: '#a8ddf7', skyLow: '#dff2fb', skyHorizon: '#ffe7bb',
    fog: 0xffe9c8, fogNear: 360, fogFar: 1250,
    hemiSky: 0xfff6e2, hemiGround: 0x9c7054, hemiIntensity: 1.55,
    ambient: 0.34, fill: 0xbfe0ff, fillIntensity: 0.5, sunLight: 0xfff0c4, sunIntensity: 1.9,
    sand: 0xf2cb95, sandDark: 0xdda96d, cyan: 0x62d7e6, pink: 0xff96c4, gold: 0xffc94f,
    road: '#4a4a50', roadLine: '#f1e6cf', rumbleA: '#ef8f7a', rumbleB: '#fff5dc',
    rail: 0x9aa7b5, railWeb: 0x748497, railGlow: 0xd9f7ff, post: 0x68778a, reflector: 0xffe6a6,
    mesa: [0xd98a68, 0xe6a276, 0xc97c62, 0xf0b182, 0xd18a6b, 0xe3a077], mesaTop: 0xf7c99a,
    ridgeNear: 0xc78fa2, ridgeFar: 0xa98bb3,
    rocks: [0xc9896b, 0xb3735f, 0xdfa77c], cacti: [0x63b96b, 0x76c878, 0x54a86a],
    leaves: [0x83cf7a, 0x9bd98a, 0x6fbf79], trunk: 0x9c714a, nut: 0xa2784d,
    cloud: 0xffffff, cloudOpacity: 0.42, horizonGlow: 0xffd39a, cityTint: 0xb9a4dd,
    starCount: 80, starOpacity: 0.35, auroraOpacity: 0.13,
    smileSun: true, bunting: true, balloons: true,
  },
  candy: {
    skyTop: '#ff9ec4', skyMid: '#ffd0e4', skyLow: '#fff0f8', skyHorizon: '#fff8dc',
    fog: 0xffe6f2, fogNear: 320, fogFar: 1150,
    hemiSky: 0xfff0f8, hemiGround: 0xc995b5, hemiIntensity: 1.7,
    ambient: 0.4, fill: 0xffd6f0, fillIntensity: 0.5, sunLight: 0xfff6d8, sunIntensity: 1.8,
    sand: 0xffd9e8, sandDark: 0xf5b8d2, cyan: 0x8ed9ff, pink: 0xff8fc2, gold: 0xffc94f,
    road: '#6b5b78', roadLine: '#fff8e8', rumbleA: '#ff9ec4', rumbleB: '#fff3c8',
    rail: 0xc8a8d8, railWeb: 0xa98abb, railGlow: 0xffe9a8, post: 0xd9b6c9, reflector: 0xfff0a8,
    mesa: [0xf3b8d0, 0xffd0e0, 0xe9a7c5, 0xffe0ec, 0xf0bdd5, 0xffd8e5], mesaTop: 0xfff0f6,
    ridgeNear: 0xd9a7d0, ridgeFar: 0xbfa8e0,
    rocks: [0xf2b8cc, 0xe0a0be, 0xffd0dd], cacti: [0x8bd6a8, 0x9ce0b5, 0x74c99b],
    leaves: [0xa8e6b0, 0xb9efc0, 0x92dca4], trunk: 0xd8b48a, nut: 0xc99a82,
    cloud: 0xffffff, cloudOpacity: 0.6, horizonGlow: 0xffc8e4, cityTint: 0xffc4e0,
    starCount: 30, starOpacity: 0.25, auroraOpacity: 0.16,
    smileSun: true, bunting: true, balloons: true,
  },
  neon: {
    skyTop: '#100826', skyMid: '#3f1454', skyLow: '#a62f6b', skyHorizon: '#ff7a55',
    fog: 0xd06a72, fogNear: 260, fogFar: 1050,
    hemiSky: 0xffb0c8, hemiGround: 0x351a3f, hemiIntensity: 1.25,
    ambient: 0.22, fill: 0x8a7aff, fillIntensity: 0.7, sunLight: 0xffc890, sunIntensity: 2.2,
    sand: 0xc9825a, sandDark: 0xa35f42, cyan: 0x4fe6ff, pink: 0xff5bb0, gold: 0xffd45c,
    road: '#2b2a31', roadLine: '#f1e6cf', rumbleA: '#b8403c', rumbleB: '#efe1c6',
    rail: 0x51485d, railWeb: 0x393244, railGlow: 0x7cf4ff, post: 0x2c2838, reflector: 0xffc857,
    mesa: [0x8c4a42, 0xa15a4a, 0x7d403d, 0xb06a52, 0x874343, 0x9c594a], mesaTop: 0xc2795b,
    ridgeNear: 0x7d4054, ridgeFar: 0x543350,
    rocks: [0x8a5142, 0x6d413b, 0xa2604a], cacti: [0x3d7a4a, 0x4b8a54, 0x356b46],
    leaves: [0x4e9c58, 0x65ad62, 0x3d8b52], trunk: 0x6a4a32, nut: 0x7b5636,
    cloud: 0xffb0b8, cloudOpacity: 0.16, horizonGlow: 0xff5a3a, cityTint: 0xb9a4dd,
    starCount: 280, starOpacity: 0.9, auroraOpacity: 0.18,
    smileSun: false, bunting: false, balloons: false,
  },
};

let THEME_ID: MapId = 'desert';
let SKY_TOP = PALETTES.desert.skyTop;
let SKY_MID = PALETTES.desert.skyMid;
let SKY_LOW = PALETTES.desert.skyLow;
let SKY_HORIZON = PALETTES.desert.skyHorizon;
let SAND = PALETTES.desert.sand;
let SAND_DARK = PALETTES.desert.sandDark;
let CYAN = PALETTES.desert.cyan;
let PINK = PALETTES.desert.pink;
let GOLD = PALETTES.desert.gold;
let ROAD_BASE = PALETTES.desert.road;
let ROAD_LINE = PALETTES.desert.roadLine;
let RUMBLE_A = PALETTES.desert.rumbleA;
let RUMBLE_B = PALETTES.desert.rumbleB;
let RAIL = PALETTES.desert.rail;
let RAIL_WEB = PALETTES.desert.railWeb;
let RAIL_GLOW = PALETTES.desert.railGlow;
let POST_COLOR = PALETTES.desert.post;
let REFLECTOR = PALETTES.desert.reflector;
let MESA_COLORS = PALETTES.desert.mesa;
let MESA_TOP = PALETTES.desert.mesaTop;
let RIDGE_NEAR = PALETTES.desert.ridgeNear;
let RIDGE_FAR = PALETTES.desert.ridgeFar;
let ROCK_COLORS = PALETTES.desert.rocks;
let CACTUS_COLORS = PALETTES.desert.cacti;
let LEAF_COLORS = PALETTES.desert.leaves;
let TRUNK_COLOR = PALETTES.desert.trunk;
let NUT_COLOR = PALETTES.desert.nut;
let CLOUD_COLOR = PALETTES.desert.cloud;
let CLOUD_OPACITY = PALETTES.desert.cloudOpacity;
let HORIZON_GLOW = PALETTES.desert.horizonGlow;
let CITY_TINT = PALETTES.desert.cityTint;
let STAR_COUNT = PALETTES.desert.starCount;
let STAR_OPACITY = PALETTES.desert.starOpacity;
let AURORA_OPACITY = PALETTES.desert.auroraOpacity;
let SMILE_SUN = PALETTES.desert.smileSun;
let SHOW_BUNTING = PALETTES.desert.bunting;
let SHOW_BALLOONS = PALETTES.desert.balloons;

function applyPalette(theme: MapDef): void {
  const p = PALETTES[theme.id];
  THEME_ID = theme.id;
  SKY_TOP = p.skyTop; SKY_MID = p.skyMid; SKY_LOW = p.skyLow; SKY_HORIZON = p.skyHorizon;
  SAND = p.sand; SAND_DARK = p.sandDark; CYAN = p.cyan; PINK = p.pink; GOLD = p.gold;
  ROAD_BASE = p.road; ROAD_LINE = p.roadLine; RUMBLE_A = p.rumbleA; RUMBLE_B = p.rumbleB;
  RAIL = p.rail; RAIL_WEB = p.railWeb; RAIL_GLOW = p.railGlow; POST_COLOR = p.post; REFLECTOR = p.reflector;
  MESA_COLORS = p.mesa; MESA_TOP = p.mesaTop; RIDGE_NEAR = p.ridgeNear; RIDGE_FAR = p.ridgeFar;
  ROCK_COLORS = p.rocks; CACTUS_COLORS = p.cacti; LEAF_COLORS = p.leaves; TRUNK_COLOR = p.trunk; NUT_COLOR = p.nut;
  CLOUD_COLOR = p.cloud; CLOUD_OPACITY = p.cloudOpacity; HORIZON_GLOW = p.horizonGlow; CITY_TINT = p.cityTint;
  STAR_COUNT = p.starCount; STAR_OPACITY = p.starOpacity; AURORA_OPACITY = p.auroraOpacity;
  SMILE_SUN = p.smileSun; SHOW_BUNTING = p.bunting; SHOW_BALLOONS = p.balloons;
}

function themePlateColor(): number {
  return THEME_ID === 'neon' ? 0x191522 : THEME_ID === 'candy' ? 0xd98ab4 : 0x4d5a72;
}

function themeFrameColor(): number {
  return THEME_ID === 'neon' ? 0x57465c : THEME_ID === 'candy' ? 0xfff0f8 : 0xd9e3ec;
}

function themeBaseColor(): number {
  return THEME_ID === 'neon' ? 0x2a2230 : THEME_ID === 'candy' ? 0xe0a8c8 : 0x7d7f97;
}

function themeDiscColor(): number {
  return THEME_ID === 'neon' ? 0x3a2e3c : THEME_ID === 'candy' ? 0xffd6e8 : 0xa8a6bd;
}

function themePostColor(): number {
  return THEME_ID === 'neon' ? 0x3a3038 : THEME_ID === 'candy' ? 0xe6b4cd : 0x7d8496;
}

function themeCanopyColor(): number {
  return THEME_ID === 'neon' ? 0x33283f : THEME_ID === 'candy' ? 0xff9ec4 : 0x5aa9c4;
}

/**
 * 静态场景：天空、沙漠、公路、护栏、路边景物、起点/终点转盘、门和钞票的池。
 * 车流在 GtFortune 里管理；这里只管不动的世界。
 */
export class Track {
  private readonly scene: THREE.Scene;
  private readonly sceneLights: THREE.Object3D[] = [];
  readonly group = new THREE.Group();
  readonly gates: GateView[] = [];
  readonly pickups: PickupView[] = [];
  readonly sunLight: THREE.DirectionalLight;
  readonly startTurntable: THREE.Group;
  readonly finishTurntable: THREE.Group;

  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];
  private readonly textures: THREE.Texture[] = [];
  private readonly filmMaterials: THREE.MeshBasicMaterial[] = [];
  private readonly frameMaterials: THREE.MeshStandardMaterial[] = [];
  private readonly accentMaterials: THREE.MeshBasicMaterial[] = [];
  private readonly startArch: THREE.Group;
  private readonly pickupMaterials: THREE.Material[] = [];
  private readonly gatePostGeometry: THREE.BufferGeometry;
  private readonly gateBeamGeometry: THREE.BufferGeometry;
  private readonly gateFilmGeometry: THREE.PlaneGeometry;
  private readonly gateLabelGeometry: THREE.PlaneGeometry;
  private readonly glowTexture: THREE.Texture;
  private readonly labelCache = new Map<string, THREE.MeshBasicMaterial>();
  private readonly skyGroup = new THREE.Group();
  private readonly auroras: THREE.Sprite[] = [];
  private readonly balloons: THREE.Group[] = [];
  private readonly beaconPositions: number[] = [];
  private dust: THREE.Points | null = null;
  private dustBase: Float32Array | null = null;
  private dustPhase: Float32Array | null = null;
  private scanTexture: THREE.Texture | null = null;
  private garageSpin = 0;

  constructor(scene: THREE.Scene, theme: MapDef) {
    applyPalette(theme);
    const p = PALETTES[theme.id];
    this.scene = scene;
    scene.add(this.group);
    scene.background = new THREE.Color(SKY_MID);
    scene.fog = new THREE.Fog(p.fog, p.fogNear, p.fogFar);

    // ---------- 灯光：按地图色板切换 ----------
    this.group.add(new THREE.HemisphereLight(p.hemiSky, p.hemiGround, p.hemiIntensity));
    const ambient = new THREE.AmbientLight(0xffffff, p.ambient);
    const fillLight = new THREE.DirectionalLight(p.fill, p.fillIntensity);
    fillLight.position.set(-38, 30, -34);
    this.sceneLights.push(ambient, fillLight);
    scene.add(ambient, fillLight);
    this.sunLight = new THREE.DirectionalLight(p.sunLight, p.sunIntensity);
    this.sunLight.position.set(40, 60, 40);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.left = -28;
    this.sunLight.shadow.camera.right = 28;
    this.sunLight.shadow.camera.top = 34;
    this.sunLight.shadow.camera.bottom = -18;
    this.sunLight.shadow.camera.near = 1;
    this.sunLight.shadow.camera.far = 160;
    this.sunLight.shadow.bias = -0.0006;
    this.sceneLights.push(this.sunLight, this.sunLight.target);
    scene.add(this.sunLight, this.sunLight.target);

    // ---------- 天空 ----------
    this.glowTexture = this.makeGlowTexture();
    this.scanTexture = this.makeScanTexture();
    this.group.add(this.skyGroup);
    const skyTexture = this.makeSkyTexture();
    const skyGeometry = new THREE.SphereGeometry(1400, 24, 14);
    const skyMaterial = new THREE.MeshBasicMaterial({ map: skyTexture, side: THREE.BackSide, fog: false });
    const sky = new THREE.Mesh(skyGeometry, skyMaterial);
    this.track(skyGeometry, skyMaterial);
    this.skyGroup.add(sky);

    const sun = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.glowTexture,
        color: p.smileSun ? 0xfff1bd : 0xffcf8a, transparent: true, opacity: p.smileSun ? 0.5 : 0.38,
        depthWrite: false,
        fog: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    sun.scale.setScalar(300);
    sun.position.set(180, 92, -1248);
    this.skyGroup.add(sun);

    for (let i = 0; i < 5; i++) {
      const cloud = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: this.glowTexture, color: CLOUD_COLOR, transparent: true, opacity: CLOUD_OPACITY, depthWrite: false, fog: false }),
      );
      const side = i % 2 === 0 ? -1 : 1;
      cloud.position.set(side * (110 + i * 34), 130 + (i % 3) * 30, -420 - i * 170);
      cloud.scale.set(170 + i * 16, 34 + (i % 3) * 9, 1);
      this.skyGroup.add(cloud);
    }

    this.buildSkyExtras();
    if (SHOW_BALLOONS) this.buildBalloons();

    // ---------- 地面与公路 ----------
    const groundGeometry = new THREE.PlaneGeometry(900, ROAD_LENGTH + 900);
    const groundMaterial = new THREE.MeshStandardMaterial({ color: SAND, roughness: 0.98, metalness: 0 });
    const ground = new THREE.Mesh(groundGeometry, groundMaterial);
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(0, -0.04, ROAD_CENTER_Z);
    ground.receiveShadow = true;
    this.track(groundGeometry, groundMaterial);
    this.group.add(ground);

    // 路两侧颜色深一点的沙带，增加层次
    for (const side of [-1, 1]) {
      const stripGeometry = new THREE.PlaneGeometry(26, ROAD_LENGTH + 200);
      const stripMaterial = new THREE.MeshStandardMaterial({ color: SAND_DARK, roughness: 1 });
      const strip = new THREE.Mesh(stripGeometry, stripMaterial);
      strip.rotation.x = -Math.PI / 2;
      strip.position.set(side * (ROAD_HALF + 14), -0.02, ROAD_CENTER_Z);
      this.track(stripGeometry, stripMaterial);
      this.group.add(strip);
    }

    const roadTexture = this.makeRoadTexture();
    roadTexture.wrapT = THREE.RepeatWrapping;
    roadTexture.repeat.set(1, ROAD_LENGTH / 30);
    roadTexture.anisotropy = 4;
    const roadGeometry = new THREE.PlaneGeometry(ROAD_WIDTH, ROAD_LENGTH);
    const roadMaterial = new THREE.MeshStandardMaterial({ map: roadTexture, roughness: 0.9, metalness: 0.05 });
    const road = new THREE.Mesh(roadGeometry, roadMaterial);
    road.rotation.x = -Math.PI / 2;
    road.position.set(0, 0, ROAD_CENTER_Z);
    road.receiveShadow = true;
    this.track(roadGeometry, roadMaterial);
    this.group.add(road);

    // 护栏：W 型梁 + 反光柱帽 + 灯带，路面补上减速带和反光道钉
    this.buildGuardrails();
    this.buildRoadDetails();

    // 地貌与路侧设施：台地、山脊、仙人掌、棕榈、广告牌、充电站、金币雕塑、远景城市
    this.buildDesert();
    this.buildNeonProps();
    if (SHOW_BUNTING) this.buildBunting();
    this.buildBillboards();
    this.buildThemeProps();
    this.buildRoadsideStations();
    this.buildCashMonuments();
    this.buildCityscape();

    // ---------- 起点与终点的转盘 ----------
    this.startTurntable = this.buildTurntable(0);
    this.finishTurntable = this.buildTurntable(-RUN_LENGTH - 6);
    this.group.add(this.startTurntable, this.finishTurntable);
    const archColor = THEME_ID === 'candy' ? PINK : GOLD;
    this.startArch = this.buildArch(-60, '发财公路', archColor);
    this.buildArch(-RUN_LENGTH + 2, '终点', THEME_ID === 'candy' ? 0xffb0d0 : 0xffcf6a, true);

    // ---------- 门和钞票的池 ----------
    this.gatePostGeometry = new RoundedBoxGeometry(0.28, 4.4, 0.34, 3, 0.07);
    this.gateBeamGeometry = new RoundedBoxGeometry(3.7, 0.32, 0.42, 3, 0.08);
    this.gateFilmGeometry = new THREE.PlaneGeometry(3.0, 3.9);
    this.gateLabelGeometry = new THREE.PlaneGeometry(3.15, 1.55);
    const gateFootGeometry = new THREE.CylinderGeometry(0.38, 0.5, 0.3, 12);
    const gateCapGeometry = new RoundedBoxGeometry(0.44, 0.26, 0.5, 2, 0.05);
    const gateStripGeometry = new THREE.BoxGeometry(0.06, 3.9, 0.06);
    const gatePlateGeometry = new RoundedBoxGeometry(3.55, 1.95, 0.14, 3, 0.08);
    const gateStudGeometry = new THREE.SphereGeometry(0.075, 10, 8);
    this.geometries.push(
      this.gatePostGeometry, this.gateBeamGeometry, this.gateFilmGeometry, this.gateLabelGeometry,
      gateFootGeometry, gateCapGeometry, gateStripGeometry, gatePlateGeometry, gateStudGeometry,
    );
    const plateMaterial = new THREE.MeshStandardMaterial({ color: themePlateColor(), metalness: 0.5, roughness: 0.4 });
    this.materials.push(plateMaterial);

    const postGeometry = this.gatePostGeometry;
    const beamGeometry = this.gateBeamGeometry;
    for (let i = 0; i < 32; i++) {
      const filmMaterial = new THREE.MeshBasicMaterial({
        color: 0x68dcae,
        map: this.scanTexture,
        transparent: true,
        opacity: 0.18,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      this.filmMaterials.push(filmMaterial);
      const frameMaterial = new THREE.MeshStandardMaterial({ color: 0x241c2e, metalness: 0.65, roughness: 0.32 });
      const accentMaterial = new THREE.MeshBasicMaterial({ color: 0x68dcae, toneMapped: false });
      this.frameMaterials.push(frameMaterial);
      this.accentMaterials.push(accentMaterial);
      const group = new THREE.Group();
      for (const side of [-1, 1]) {
        const foot = new THREE.Mesh(gateFootGeometry, frameMaterial);
        foot.position.set(side * 1.62, 0.15, 0);
        const post = new THREE.Mesh(postGeometry, frameMaterial);
        post.position.set(side * 1.62, 2.2, 0);
        const cap = new THREE.Mesh(gateCapGeometry, frameMaterial);
        cap.position.set(side * 1.62, 4.5, 0);
        const strip = new THREE.Mesh(gateStripGeometry, accentMaterial);
        strip.position.set(side * 1.46, 2.2, 0.18);
        group.add(foot, post, cap, strip);
      }
      const beam = new THREE.Mesh(beamGeometry, frameMaterial);
      beam.position.set(0, 4.55, 0);
      const film = new THREE.Mesh(this.gateFilmGeometry, filmMaterial);
      film.position.set(0, 2.15, 0);
      const plate = new THREE.Mesh(gatePlateGeometry, plateMaterial);
      plate.position.set(0, 5.25, 0);
      const label = new THREE.Mesh(this.gateLabelGeometry, this.labelMaterial('×2', 'good'));
      label.position.set(0, 5.25, 0.09);
      label.renderOrder = 3;
      group.add(beam, film, plate, label);
      for (const x of [-1.1, 0, 1.1]) {
        const stud = new THREE.Mesh(gateStudGeometry, accentMaterial);
        stud.position.set(x, 4.55, 0.23);
        group.add(stud);
      }
      group.visible = false;
      this.group.add(group);
      this.gates.push({
        group,
        film,
        filmMaterial,
        frameMaterial,
        accentMaterial,
        label,
        planIndex: -1,
        distance: 0,
        x: 0,
        halfWidth: 1.4,
        op: { kind: 'mul', factor: 1, delta: 0, label: '×2', tone: 'good' },
        active: false,
        flash: 0,
      });
    }

    // 钞票池：带面额的钞票捆、封条、金币和柔光
    const billGeometry = new THREE.BoxGeometry(0.92, 0.055, 0.54);
    const strapGeometry = new RoundedBoxGeometry(0.22, 0.38, 0.58, 2, 0.03);
    const coinGeometry = new THREE.CylinderGeometry(0.18, 0.18, 0.05, 18);
    coinGeometry.rotateX(Math.PI / 2);
    this.geometries.push(billGeometry, strapGeometry, coinGeometry);
    const billMaterial = new THREE.MeshStandardMaterial({
      map: this.makeBillTexture(),
      color: 0xd8ffe2,
      emissive: 0x1e7a34,
      emissiveIntensity: 0.45,
      roughness: 0.55,
      metalness: 0.05,
    });
    const strapMaterial = new THREE.MeshStandardMaterial({ color: 0xf5efd6, roughness: 0.5, metalness: 0.1 });
    const coinMaterial = new THREE.MeshStandardMaterial({
      color: GOLD, emissive: 0xa86614, emissiveIntensity: 0.4, metalness: 0.85, roughness: 0.25,
    });
    const haloMaterial = new THREE.SpriteMaterial({
      map: this.glowTexture, color: 0x63ff9a, transparent: true, opacity: 0.42,
      depthWrite: false, blending: THREE.AdditiveBlending,
    });
    this.pickupMaterials.push(billMaterial, strapMaterial, coinMaterial, haloMaterial);
    this.materials.push(billMaterial, strapMaterial, coinMaterial, haloMaterial);
    for (let i = 0; i < 26; i++) {
      const stack = new THREE.Group();
      for (let layer = 0; layer < 5; layer++) {
        const bill = new THREE.Mesh(billGeometry, billMaterial);
        bill.position.set((layer - 2) * 0.022, 0.22 + layer * 0.07, (layer - 2) * 0.018);
        bill.rotation.y = (layer - 2) * 0.05;
        stack.add(bill);
      }
      const strap = new THREE.Mesh(strapGeometry, strapMaterial);
      strap.position.set(0, 0.4, 0);
      stack.add(strap);
      for (const side of [-1, 1]) {
        const coin = new THREE.Mesh(coinGeometry, coinMaterial);
        coin.position.set(side * 0.32, 0.78 + side * 0.06, 0);
        coin.rotation.y = side * 0.35;
        stack.add(coin);
      }
      const halo = new THREE.Sprite(haloMaterial);
      halo.position.y = 0.42;
      halo.scale.set(2.2, 1.5, 1);
      stack.add(halo);
      const group = new THREE.Group();
      group.add(stack);
      group.visible = false;
      this.group.add(group);
      this.pickups.push({ group, stack, distance: 0, x: 0, active: false });
    }
  }

  /** 按本局路书摆门和钞票；先全部隐藏 */
  reset(plan: RunPlan): void {
    for (const gate of this.gates) {
      gate.active = false;
      gate.flash = 0;
      gate.group.visible = false;
    }
    for (const pickup of this.pickups) {
      pickup.active = false;
      pickup.group.visible = false;
    }
    const gateSlots = this.gates;
    let cursor = 0;
    plan.gates.forEach((gatePlan, index) => {
      const lanes = gatePlan.wide ? [gatePlan.laneA, gatePlan.laneA + 1] : [gatePlan.laneA, gatePlan.laneB];
      const ops = gatePlan.wide ? [gatePlan.opA, gatePlan.opA] : [gatePlan.opA, gatePlan.opB];
      lanes.forEach((lane, laneIndex) => {
        const view = gateSlots[cursor++];
        if (!view) return;
        const op = ops[laneIndex] ?? gatePlan.opA;
        const x = LANE_X[lane] ?? 0;
        view.planIndex = index;
        view.distance = gatePlan.distance;
        view.x = x;
        view.halfWidth = 1.38;
        view.op = op;
        view.active = true;
        view.flash = 0;
        view.group.position.set(x, 0, -gatePlan.distance);
        view.group.visible = true;
        view.label.material = this.labelMaterial(op.label, op.tone);
        const good = op.tone === 'good';
        view.filmMaterial.color.setHex(good ? 0x68dcae : 0xff9a8b);
        view.filmMaterial.opacity = 0.18;
        view.accentMaterial.color.setHex(good ? 0x9bf0cf : 0xffb0a2);
        view.frameMaterial.color.setHex(good ? 0x1d4a3a : 0x4a1d24);
        view.frameMaterial.emissive.setHex(good ? 0x0f6a45 : 0x6a1f2a);
        view.frameMaterial.emissiveIntensity = 0.55;
      });
    });
    plan.pickups.forEach((pickupPlan, index) => {
      const view = this.pickups[index];
      if (!view) return;
      const x = LANE_X[pickupPlan.lane] ?? 0;
      view.distance = pickupPlan.distance;
      view.x = x;
      view.active = true;
      view.group.position.set(x, 0, -pickupPlan.distance);
      view.group.visible = true;
    });
  }

  update(dt: number, elapsed: number, playerDistance: number, garage: boolean): void {
    this.garageSpin += dt * (garage ? 0.3 : 0);
    this.startTurntable.rotation.y = this.garageSpin;
    this.finishTurntable.rotation.y += dt * 0.3;

    // 天空跟着玩家走，保证 1500 米全程都有落日和星空
    this.skyGroup.position.z = -playerDistance;
    if (this.scanTexture) this.scanTexture.offset.y = elapsed * 0.22;
    for (let i = 0; i < this.auroras.length; i++) {
      const aurora = this.auroras[i];
      if (!aurora) continue;
      const baseX = typeof aurora.userData.baseX === 'number' ? aurora.userData.baseX : 0;
      aurora.position.x = baseX + Math.sin(elapsed * 0.25 + i * 1.7) * 36;
      const material = aurora.material;
      if (material instanceof THREE.SpriteMaterial) {
        material.opacity = AURORA_OPACITY + (SMILE_SUN ? 0.04 : 0.07) * Math.sin(elapsed * 0.45 + i * 2.1);
      }
    }
    for (let i = 0; i < this.balloons.length; i++) {
      const balloon = this.balloons[i];
      const baseY = typeof balloon.userData.baseY === 'number' ? balloon.userData.baseY : 0;
      balloon.position.y = baseY + Math.sin(elapsed * 0.5 + i * 1.4) * 6;
    }
    if (this.dust && this.dustBase && this.dustPhase) {
      const position = this.dust.geometry.getAttribute('position') as THREE.BufferAttribute;
      const array = position.array as Float32Array;
      const base = this.dustBase;
      const phase = this.dustPhase;
      for (let i = 0; i < phase.length; i++) {
        const p = phase[i] ?? 0;
        array[i * 3] = (base[i * 3] ?? 0) + Math.sin(elapsed * 0.45 + p) * 1.3;
        array[i * 3 + 1] = (base[i * 3 + 1] ?? 0) + Math.sin(elapsed * 0.7 + p * 1.3) * 0.9;
      }
      position.needsUpdate = true;
    }

    for (const gate of this.gates) {
      if (!gate.active) continue;
      if (gate.group.position.z > -playerDistance + 8) {
        gate.group.visible = false;
        gate.active = false;
        continue;
      }
      if (gate.flash > 0) {
        gate.flash = Math.max(0, gate.flash - dt * 2.2);
        gate.filmMaterial.opacity = 0.18 + Math.sin(gate.flash * Math.PI) * 0.38;
      }
    }
    for (const pickup of this.pickups) {
      if (!pickup.active) continue;
      if (pickup.group.position.z > -playerDistance + 4) {
        pickup.group.visible = false;
        pickup.active = false;
        continue;
      }
      pickup.stack.rotation.y = elapsed * 1.6 + pickup.distance;
      pickup.stack.position.y = Math.sin(elapsed * 2.4 + pickup.distance) * 0.12;
    }
  }

  /** 回车库：隐藏起步拱门，把转台摆到一个好看的 3/4 角度 */
  enterGarage(): void {
    this.garageSpin = 0.55;
    this.startTurntable.rotation.y = this.garageSpin;
    this.startArch.visible = false;
  }

  /** 出发：起步拱门重新出现 */
  leaveGarage(): void {
    this.startArch.visible = true;
  }

  /** 让太阳的阴影视锥跟着车走 */
  follow(x: number, z: number): void {
    this.sunLight.position.set(x + 34, 58, z + 26);
    this.sunLight.target.position.set(x, 0, z - 8);
    this.sunLight.target.updateMatrixWorld();
  }

  flashGate(gate: GateView): void {
    gate.flash = 1;
  }

  dispose(): void {
    this.scene.remove(this.group, ...this.sceneLights);
    for (const texture of this.textures) texture.dispose();
    for (const geometry of this.geometries) geometry.dispose();
    for (const material of this.materials) material.dispose();
    for (const material of this.labelCache.values()) material.dispose();
    for (const material of this.filmMaterials) material.dispose();
    for (const material of this.frameMaterials) material.dispose();
    for (const material of this.accentMaterials) material.dispose();
    this.labelCache.clear();
  }

  private track<T extends THREE.BufferGeometry>(geometry: T, material?: THREE.Material): T {
    this.geometries.push(geometry);
    if (material) this.materials.push(material);
    return geometry;
  }

  private labelMaterial(label: string, tone: GateOp['tone']): THREE.MeshBasicMaterial {
    const key = `${tone}:${label}`;
    const cached = this.labelCache.get(key);
    if (cached) return cached;
    const texture = this.makeGateLabelTexture(label, tone);
    const material = new THREE.MeshBasicMaterial({
      map: texture,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.labelCache.set(key, material);
    return material;
  }

  private makeSkyTexture(): THREE.Texture {
    const canvas = document.createElement('canvas');
    canvas.width = 8;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const gradient = ctx.createLinearGradient(0, 0, 0, 512);
      gradient.addColorStop(0, SKY_TOP);
      gradient.addColorStop(0.4, SKY_MID);
      gradient.addColorStop(0.68, SKY_LOW);
      gradient.addColorStop(0.86, SKY_HORIZON);
      gradient.addColorStop(1, '#fff6dc');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, 8, 512);
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    this.textures.push(texture);
    return texture;
  }

  private makeGlowTexture(): THREE.Texture {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const gradient = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
      gradient.addColorStop(0, 'rgba(255,255,255,1)');
      gradient.addColorStop(0.35, 'rgba(255,255,255,0.55)');
      gradient.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, 128, 128);
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    this.textures.push(texture);
    return texture;
  }

  /** 晴朗天空里的卡通太阳：柔和光芒 + 微笑 */
  private makeSunTexture(): THREE.Texture {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, 256, 256);
      if (!SMILE_SUN) {
        const synth = ctx.createLinearGradient(0, 20, 0, 236);
        synth.addColorStop(0, '#fff2b0');
        synth.addColorStop(0.35, '#ffcf4a');
        synth.addColorStop(0.7, '#ff7a3a');
        synth.addColorStop(1, '#ff2f7a');
        ctx.fillStyle = synth;
        ctx.beginPath();
        ctx.arc(128, 128, 112, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalCompositeOperation = 'destination-out';
        for (let y = 96; y < 236; y += 12) ctx.fillRect(0, y, 256, 2 + (y - 96) * 0.06);
        const texture = new THREE.CanvasTexture(canvas);
        texture.colorSpace = THREE.SRGBColorSpace;
        this.textures.push(texture);
        return texture;
      }
      ctx.translate(128, 128);
      ctx.fillStyle = 'rgba(255,214,92,0.85)';
      for (let i = 0; i < 12; i++) {
        ctx.rotate((Math.PI * 2) / 12);
        ctx.beginPath();
        ctx.moveTo(-7, -84);
        ctx.lineTo(7, -84);
        ctx.lineTo(0, -118);
        ctx.closePath();
        ctx.fill();
      }
      const gradient = ctx.createRadialGradient(-18, -26, 12, 0, 0, 92);
      gradient.addColorStop(0, '#fff8c9');
      gradient.addColorStop(0.6, '#ffd866');
      gradient.addColorStop(1, '#ffb84d');
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.arc(0, 0, 88, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#a96a2c';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(-22, -8, 5, 0, Math.PI * 2);
      ctx.arc(22, -8, 5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 6, 28, 0.25 * Math.PI, 0.75 * Math.PI);
      ctx.stroke();
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    this.textures.push(texture);
    return texture;
  }

  /** 中间亮、两边透明，用来铺霓虹光带 */
  private makeStripTexture(): THREE.Texture {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 8;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const gradient = ctx.createLinearGradient(0, 0, 64, 0);
      gradient.addColorStop(0, 'rgba(255,255,255,0)');
      gradient.addColorStop(0.5, 'rgba(255,255,255,1)');
      gradient.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, 64, 8);
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    this.textures.push(texture);
    return texture;
  }

  /** 全息门膜：细网格 + 扫描线，配合 offset.y 滚动 */
  private makeScanTexture(): THREE.Texture {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, 64, 128);
      ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      ctx.lineWidth = 1;
      for (let x = 8; x < 64; x += 16) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, 128);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(255,255,255,0.62)';
      for (let y = 2; y < 128; y += 16) ctx.fillRect(0, y, 64, 2);
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      for (let y = 9; y < 128; y += 16) ctx.fillRect(0, y, 64, 1);
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(1, 3);
    texture.colorSpace = THREE.SRGBColorSpace;
    this.textures.push(texture);
    return texture;
  }

  private makeRoadTexture(): THREE.Texture {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const random = mulberry32(48019);
      ctx.fillStyle = ROAD_BASE;
      ctx.fillRect(0, 0, 512, 512);
      // 两道被轮胎磨亮的车辙
      for (const x of [150, 356]) {
        const track = ctx.createLinearGradient(x - 38, 0, x + 38, 0);
        track.addColorStop(0, 'rgba(90,86,96,0)');
        track.addColorStop(0.5, 'rgba(255,255,255,0.08)');
        track.addColorStop(1, 'rgba(90,86,96,0)');
        ctx.fillStyle = track;
        ctx.fillRect(x - 38, 0, 76, 512);
      }
      // 补丁和细裂纹
      for (let i = 0; i < 14; i++) {
        ctx.fillStyle = `rgba(72,70,80,${0.12 + random() * 0.14})`;
        const x = 40 + random() * 432;
        const y = random() * 512;
        roundRect(ctx, x, y, 18 + random() * 54, 10 + random() * 30, 6);
        ctx.fill();
      }
      ctx.strokeStyle = 'rgba(40,40,48,0.3)';
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 24; i++) {
        let x = 30 + random() * 450;
        let y = random() * 512;
        ctx.beginPath();
        ctx.moveTo(x, y);
        for (let step = 0; step < 4; step++) {
          x += (random() - 0.5) * 26;
          y += 10 + random() * 22;
          ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      // 细碎颗粒
      for (let i = 0; i < 1600; i++) {
        const shade = 78 + Math.floor(random() * 30);
        ctx.fillStyle = `rgba(${shade},${shade},${shade + 6},0.4)`;
        ctx.fillRect(random() * 512, random() * 512, 2, 2);
      }
      // 车道边线（世界 ±6.4m → 画布 22 / 490）
      ctx.fillStyle = ROAD_LINE;
      ctx.fillRect(20, 0, 6, 512);
      ctx.fillRect(486, 0, 6, 512);
      // 车道分隔虚线：三条，边角略带磨损
      for (const x of [139, 256, 373]) {
        ctx.fillStyle = 'rgba(239,228,204,0.92)';
        for (let y = 0; y < 512; y += 128) ctx.fillRect(x - 3, y + 6, 6, 58);
      }
      // 路肩
      ctx.fillStyle = 'rgba(92,64,52,0.6)';
      ctx.fillRect(0, 0, 16, 512);
      ctx.fillRect(496, 0, 16, 512);
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    this.textures.push(texture);
    return texture;
  }

  /** 红白相间的震荡减速带 */
  private makeRumbleTexture(): THREE.Texture {
    const canvas = document.createElement('canvas');
    canvas.width = 16;
    canvas.height = 32;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = RUMBLE_A;
      ctx.fillRect(0, 0, 16, 32);
      ctx.fillStyle = RUMBLE_B;
      ctx.fillRect(0, 0, 16, 16);
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(1, ROAD_LENGTH / 3);
    texture.colorSpace = THREE.SRGBColorSpace;
    this.textures.push(texture);
    return texture;
  }

  private makeGateLabelTexture(label: string, tone: GateOp['tone']): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, 512, 256);
      const good = tone === 'good';
      ctx.fillStyle = 'rgba(38, 58, 82, 0.88)';
      roundRect(ctx, 16, 28, 480, 200, 34);
      ctx.fill();
      ctx.lineWidth = 8;
      ctx.strokeStyle = good ? '#3ddc97' : '#ff6b5d';
      roundRect(ctx, 16, 28, 480, 200, 34);
      ctx.stroke();
      ctx.fillStyle = good ? '#dcffe9' : '#ffe0da';
      ctx.font = '700 112px system-ui, "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, 256, 132);
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    this.textures.push(texture);
    return texture;
  }

  private makeTextTexture(text: string, background: string, color: string, sub?: string): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = background;
      roundRect(ctx, 8, 8, 496, 240, 26);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 5;
      roundRect(ctx, 8, 8, 496, 240, 26);
      ctx.stroke();
      ctx.fillStyle = color;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '800 86px system-ui, "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText(text, 256, sub ? 108 : 132);
      if (sub) {
        ctx.font = '600 42px system-ui, "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.fillStyle = 'rgba(255,255,255,0.82)';
        ctx.fillText(sub, 256, 190);
      }
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    this.textures.push(texture);
    return texture;
  }

  /** 钞票正面的面额与花纹 */
  private makeBillTexture(): THREE.Texture {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 160;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#56c96f';
      ctx.fillRect(0, 0, 256, 160);
      ctx.strokeStyle = 'rgba(230,255,220,0.75)';
      ctx.lineWidth = 3;
      roundRect(ctx, 8, 8, 240, 144, 14);
      ctx.stroke();
      ctx.lineWidth = 1;
      roundRect(ctx, 15, 15, 226, 130, 10);
      ctx.stroke();
      ctx.fillStyle = 'rgba(20,90,42,0.55)';
      ctx.beginPath();
      ctx.ellipse(128, 80, 64, 46, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#eaffd8';
      ctx.font = '700 58px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('$100', 128, 82);
      ctx.font = '600 20px system-ui, "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText('发财公路', 128, 128);
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    this.textures.push(texture);
    return texture;
  }

  /** 硬币 / 徽章上的符号 */
  private makeSymbolTexture(symbol: string, color: string): THREE.Texture {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, 128, 128);
      ctx.fillStyle = color;
      ctx.font = '800 88px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(symbol, 64, 68);
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    this.textures.push(texture);
    return texture;
  }

  /** 远景楼宇的窗户，用一张贴图重复铺满整栋楼 */
  private makeWindowTexture(): THREE.Texture {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const neon = THEME_ID === 'neon';
      ctx.fillStyle = neon ? '#271a3d' : '#eadff5';
      ctx.fillRect(0, 0, 64, 128);
      const random = mulberry32(7331);
      for (let y = 8; y < 128; y += 14) {
        for (let x = 6; x < 64; x += 12) {
          const lit = random();
          ctx.fillStyle = neon
            ? (lit > 0.72 ? '#ffd58a' : lit > 0.48 ? '#7b5bb5' : '#1b1330')
            : (lit > 0.72 ? '#ffb8d8' : lit > 0.48 ? '#a9d8ff' : '#fff0c0');
          ctx.fillRect(x, y, 7, 8);
        }
      }
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.colorSpace = THREE.SRGBColorSpace;
    this.textures.push(texture);
    return texture;
  }

  /** 天空元素：卡通太阳、少量星光、糖果行星、柔和彩带和地平线辉光 */
  private buildSkyExtras(): void {
    const sunGeometry = new THREE.PlaneGeometry(300, 300);
    const sunMaterial = new THREE.MeshBasicMaterial({ map: this.makeSunTexture(), transparent: true, depthWrite: false, fog: false });
    const sunDisc = new THREE.Mesh(sunGeometry, sunMaterial);
    sunDisc.position.set(220, 135, -1238);
    sunDisc.scale.setScalar(0.82);
    this.track(sunGeometry, sunMaterial);
    this.skyGroup.add(sunDisc);

    const starGeometry = new THREE.BufferGeometry();
    const starCount = STAR_COUNT;
    const starPositions = new Float32Array(starCount * 3);
    const starColors = new Float32Array(starCount * 3);
    const random = mulberry32(20270101);
    for (let i = 0; i < starCount; i++) {
      const angle = random() * Math.PI * 2;
      const height = 160 + random() * 1020;
      const radius = Math.sqrt(Math.max(0, 1250 * 1250 - height * height));
      starPositions[i * 3] = Math.cos(angle) * radius;
      starPositions[i * 3 + 1] = height;
      starPositions[i * 3 + 2] = Math.sin(angle) * radius;
      const warm = random() > 0.78;
      starColors[i * 3] = warm ? 1 : 0.62;
      starColors[i * 3 + 1] = warm ? 0.82 : 0.9;
      starColors[i * 3 + 2] = 1;
    }
    starGeometry.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    starGeometry.setAttribute('color', new THREE.BufferAttribute(starColors, 3));
    const starMaterial = new THREE.PointsMaterial({
      size: 6,
      map: this.glowTexture,
      vertexColors: true,
      transparent: true,
      opacity: STAR_OPACITY,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
      fog: false,
    });
    this.track(starGeometry, starMaterial);
    this.skyGroup.add(new THREE.Points(starGeometry, starMaterial));

    // 环形行星
    const planetGeometry = new THREE.SphereGeometry(85, 32, 20);
    const planetMaterial = new THREE.MeshBasicMaterial({
      color: THEME_ID === 'neon' ? 0x5a3a80 : THEME_ID === 'candy' ? 0xffc4e0 : 0xc7a6e8, fog: false,
    });
    const planet = new THREE.Mesh(planetGeometry, planetMaterial);
    planet.position.set(-560, 360, -1150);
    const ringGeometry = new THREE.RingGeometry(115, 178, 64);
    const ringMaterial = new THREE.MeshBasicMaterial({
      color: THEME_ID === 'neon' ? 0xff7ab8 : PINK,
      transparent: true,
      opacity: THEME_ID === 'neon' ? 0.5 : 0.38,
      side: THREE.DoubleSide,
      depthWrite: false,
      fog: false,
    });
    const ring = new THREE.Mesh(ringGeometry, ringMaterial);
    ring.position.copy(planet.position);
    ring.rotation.set(Math.PI / 2.35, 0, 0.32);
    const planetGlow = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: this.glowTexture, color: THEME_ID === 'neon' ? 0x8a6aff : 0xffe4f2, transparent: true, opacity: THEME_ID === 'neon' ? 0.22 : 0.14, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }),
    );
    planetGlow.position.copy(planet.position);
    planetGlow.scale.setScalar(360);
    this.track(planetGeometry, planetMaterial);
    this.track(ringGeometry, ringMaterial);
    this.skyGroup.add(planet, ring, planetGlow);

    // 极光带
    const auroraColors = THEME_ID === 'neon'
      ? [0x57e6ff, 0xff5bb0, 0x9a6bff]
      : [0x9ee9ff, 0xffc2e0, 0xffe0a8];
    for (let i = 0; i < 3; i++) {
      const aurora = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: this.glowTexture, color: auroraColors[i], transparent: true, opacity: AURORA_OPACITY, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }),
      );
      aurora.position.set(-650 + i * 520, 380 + i * 70, -1080 - i * 60);
      aurora.scale.set(680 + i * 120, 70 + i * 16, 1);
      aurora.userData.baseX = aurora.position.x;
      this.auroras.push(aurora);
      this.skyGroup.add(aurora);
    }

    const horizonGlow = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: this.glowTexture, color: HORIZON_GLOW, transparent: true, opacity: SMILE_SUN ? 0.18 : 0.3, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }),
    );
    horizonGlow.position.set(0, 46, -1300);
    horizonGlow.scale.set(2200, 400, 1);
    this.skyGroup.add(horizonGlow);
  }

  /** 热气球球囊的竖条纹 */
  private makeBalloonTexture(): THREE.Texture {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const colors = ['#ff9eb5', '#ffd88a', '#9fe3d0', '#a9c8ff', '#fff1c8'];
      const width = canvas.width / colors.length;
      colors.forEach((color, index) => {
        ctx.fillStyle = color;
        ctx.fillRect(index * width, 0, width + 1, canvas.height);
      });
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    this.textures.push(texture);
    return texture;
  }

  /** 天空里的热气球，跟着天空组走，全程都能看到 */
  private buildBalloons(): void {
    const envelopeGeometry = new THREE.SphereGeometry(10, 18, 12);
    const basketGeometry = new THREE.CylinderGeometry(2.1, 1.7, 3.2, 10);
    const ropeGeometry = new THREE.CylinderGeometry(0.07, 0.07, 6, 5);
    const envelopeMaterial = new THREE.MeshBasicMaterial({ map: this.makeBalloonTexture(), fog: false });
    const basketMaterial = new THREE.MeshStandardMaterial({ color: 0xb98555, roughness: 0.9, fog: false });
    const ropeMaterial = new THREE.MeshBasicMaterial({ color: 0x8d6f5a, fog: false });
    this.track(envelopeGeometry, envelopeMaterial);
    this.track(basketGeometry, basketMaterial);
    this.track(ropeGeometry, ropeMaterial);
    const spots = [
      { x: -210, y: 210, z: -980, scale: 1 },
      { x: 260, y: 165, z: -1120, scale: 0.8 },
      { x: -120, y: 280, z: -1240, scale: 0.65 },
    ];
    spots.forEach((spot) => {
      const group = new THREE.Group();
      const envelope = new THREE.Mesh(envelopeGeometry, envelopeMaterial);
      envelope.scale.set(1, 1.15, 1);
      const basket = new THREE.Mesh(basketGeometry, basketMaterial);
      basket.position.y = -14;
      group.add(envelope, basket);
      for (const x of [-2, 2]) {
        for (const z of [-2, 2]) {
          const rope = new THREE.Mesh(ropeGeometry, ropeMaterial);
          rope.position.set(x, -9.5, z);
          group.add(rope);
        }
      }
      group.position.set(spot.x, spot.y, spot.z);
      group.scale.setScalar(spot.scale);
      group.userData.baseY = spot.y;
      this.balloons.push(group);
      this.skyGroup.add(group);
    });
  }

  /** 横跨公路的彩旗，给直路加一点游乐园的轻松感 */
  private buildBunting(): void {
    const flagGeometry = new THREE.BufferGeometry();
    flagGeometry.setAttribute('position', new THREE.Float32BufferAttribute([
      -0.26, 0, 0, 0.26, 0, 0, 0, -0.62, 0,
    ], 3));
    flagGeometry.computeVertexNormals();
    const flagMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide });
    const lineGeometry = new THREE.BoxGeometry(15.6, 0.025, 0.025);
    const lineMaterial = new THREE.MeshBasicMaterial({ color: 0xfff4d8 });
    const poleGeometry = new THREE.CylinderGeometry(0.09, 0.12, 6.8, 8);
    const poleMaterial = new THREE.MeshStandardMaterial({ color: 0xe9f1f6, metalness: 0.3, roughness: 0.6 });
    this.track(flagGeometry, flagMaterial);
    this.track(lineGeometry, lineMaterial);
    this.track(poleGeometry, poleMaterial);
    const spans = 13;
    const flagsPerSpan = 11;
    const flags = new THREE.InstancedMesh(flagGeometry, flagMaterial, spans * flagsPerSpan);
    const colors = [0xff9eb5, 0xffd88a, 0x9fe3d0, 0xa9c8ff, 0xfff1c8];
    const dummy = new THREE.Object3D();
    let index = 0;
    for (let span = 0; span < spans; span++) {
      const z = 20 - span * 140;
      const line = new THREE.Mesh(lineGeometry, lineMaterial);
      line.position.set(0, 6.7, z);
      this.group.add(line);
      for (const side of [-1, 1]) {
        const pole = new THREE.Mesh(poleGeometry, poleMaterial);
        pole.position.set(side * 7.8, 3.4, z);
        this.group.add(pole);
      }
      for (let i = 0; i < flagsPerSpan; i++) {
        dummy.position.set(-7 + i * 1.4, 6.68, z + 0.02);
        dummy.rotation.set(0, 0, Math.sin(i * 2.1) * 0.08);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        flags.setMatrixAt(index, dummy.matrix);
        flags.setColorAt(index, new THREE.Color(colors[(i + span) % colors.length]));
        index++;
      }
    }
    flags.instanceMatrix.needsUpdate = true;
    if (flags.instanceColor) flags.instanceColor.needsUpdate = true;
    this.group.add(flags);
  }

  /** 路缘柔光、路边灯柱、台地信标、浮尘 */
  private buildNeonProps(): void {
    const edgeGlowGeometry = new THREE.PlaneGeometry(0.8, ROAD_LENGTH);
    const edgeGlowMaterial = new THREE.MeshBasicMaterial({
      map: this.makeStripTexture(),
      color: CYAN,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const edgeLineGeometry = new THREE.BoxGeometry(0.055, 0.02, ROAD_LENGTH);
    const edgeLineMaterial = new THREE.MeshBasicMaterial({ color: 0xc8fbff });
    this.track(edgeGlowGeometry, edgeGlowMaterial);
    this.track(edgeLineGeometry, edgeLineMaterial);
    for (const side of [-1, 1]) {
      const glow = new THREE.Mesh(edgeGlowGeometry, edgeGlowMaterial);
      glow.rotation.x = -Math.PI / 2;
      glow.position.set(side * 6.45, 0.045, ROAD_CENTER_Z);
      this.group.add(glow);
      const line = new THREE.Mesh(edgeLineGeometry, edgeLineMaterial);
      line.position.set(side * 6.45, 0.03, ROAD_CENTER_Z);
      this.group.add(line);
    }

    // 路边全息塔
    const random = mulberry32(5150);
    const towerCount = 18;
    const poleGeometry = new THREE.CylinderGeometry(0.13, 0.26, 8, 6);
    const poleMaterial = new THREE.MeshStandardMaterial({ color: 0x2a2438, metalness: 0.7, roughness: 0.35 });
    const bandGeometry = new THREE.CylinderGeometry(0.36, 0.36, 0.16, 14, 1, true);
    const bandMaterial = new THREE.MeshBasicMaterial({ color: 0x9be8f2 });
    const bandMaterial2 = new THREE.MeshBasicMaterial({ color: 0xffc2e0 });
    this.track(poleGeometry, poleMaterial);
    this.track(bandGeometry, bandMaterial);
    this.materials.push(bandMaterial2);
    const poles = new THREE.InstancedMesh(poleGeometry, poleMaterial, towerCount);
    const bands = new THREE.InstancedMesh(bandGeometry, bandMaterial, towerCount);
    const bands2 = new THREE.InstancedMesh(bandGeometry, bandMaterial2, towerCount);
    const dummy = new THREE.Object3D();
    const pylonTops: number[] = [];
    for (let i = 0; i < towerCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const x = side * (10.2 + random() * 2.6);
      const z = 40 - i * 96;
      const height = 7.4 + random() * 2.6;
      dummy.position.set(x, height / 2, z);
      dummy.scale.set(1, height / 8, 1);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      poles.setMatrixAt(i, dummy.matrix);
      dummy.position.set(x, height * 0.72, z);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      bands.setMatrixAt(i, dummy.matrix);
      dummy.position.set(x, height * 0.5, z);
      dummy.updateMatrix();
      bands2.setMatrixAt(i, dummy.matrix);
      pylonTops.push(x, height + 0.3, z);
    }
    poles.instanceMatrix.needsUpdate = true;
    bands.instanceMatrix.needsUpdate = true;
    bands2.instanceMatrix.needsUpdate = true;
    this.group.add(poles, bands, bands2);

    // 塔顶与台地信标：一次 Points 画完
    const beaconGeometry = new THREE.BufferGeometry();
    const beaconData = [...this.beaconPositions, ...pylonTops];
    beaconGeometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(beaconData), 3));
    const beaconMaterial = new THREE.PointsMaterial({
      size: 5.5,
      map: this.glowTexture,
      color: 0x9ef7ff,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
      fog: false,
    });
    this.track(beaconGeometry, beaconMaterial);
    this.group.add(new THREE.Points(beaconGeometry, beaconMaterial));

    // 浮尘
    const dustCount = 260;
    const dustPositions = new Float32Array(dustCount * 3);
    const dustBase = new Float32Array(dustCount * 3);
    const dustPhase = new Float32Array(dustCount);
    for (let i = 0; i < dustCount; i++) {
      const side = random() > 0.5 ? -1 : 1;
      const x = side * (7.5 + random() * 34);
      const y = 0.4 + random() * 13;
      const z = 40 - random() * (ROAD_LENGTH - 20);
      dustPositions[i * 3] = x;
      dustPositions[i * 3 + 1] = y;
      dustPositions[i * 3 + 2] = z;
      dustBase[i * 3] = x;
      dustBase[i * 3 + 1] = y;
      dustBase[i * 3 + 2] = z;
      dustPhase[i] = random() * Math.PI * 2;
    }
    const dustGeometry = new THREE.BufferGeometry();
    dustGeometry.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
    const dustMaterial = new THREE.PointsMaterial({
      size: 0.34,
      map: this.glowTexture,
      color: 0xffd2a0,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    });
    this.track(dustGeometry, dustMaterial);
    this.dust = new THREE.Points(dustGeometry, dustMaterial);
    this.dustBase = dustBase;
    this.dustPhase = dustPhase;
    this.group.add(this.dust);
  }

  /** 路肩震荡带与嵌入路面的反光道钉 */
  private buildRoadDetails(): void {
    const rumbleGeometry = new THREE.PlaneGeometry(0.34, ROAD_LENGTH);
    const rumbleMaterial = new THREE.MeshStandardMaterial({ map: this.makeRumbleTexture(), roughness: 0.85 });
    this.track(rumbleGeometry, rumbleMaterial);
    for (const side of [-1, 1]) {
      const rumble = new THREE.Mesh(rumbleGeometry, rumbleMaterial);
      rumble.rotation.x = -Math.PI / 2;
      rumble.position.set(side * (ROAD_HALF - 0.34), 0.012, ROAD_CENTER_Z);
      this.group.add(rumble);
    }

    const studGeometry = new THREE.BoxGeometry(0.13, 0.04, 0.3);
    const studMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
    this.track(studGeometry, studMaterial);
    const lanes = [-6.55, -3.2, 0, 3.2, 6.55];
    const rows = Math.floor(ROAD_LENGTH / 18);
    const studs = new THREE.InstancedMesh(studGeometry, studMaterial, lanes.length * rows);
    const dummy = new THREE.Object3D();
    const white = new THREE.Color(0xfff2c8);
    const cyan = new THREE.Color(0x8df2ff);
    let index = 0;
    for (let row = 0; row < rows; row++) {
      for (const x of lanes) {
        dummy.position.set(x, 0.035, 22 - row * 18);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        studs.setMatrixAt(index, dummy.matrix);
        studs.setColorAt(index, Math.abs(x) > 6 ? cyan : white);
        index++;
      }
    }
    studs.instanceMatrix.needsUpdate = true;
    if (studs.instanceColor) studs.instanceColor.needsUpdate = true;
    this.group.add(studs);
  }

  private buildGuardrails(): void {
    const x = ROAD_HALF + 0.18;
    // W 型护栏：上唇、内凹腹板、下唇叠出立体折面
    const lipGeometry = new THREE.BoxGeometry(0.3, 0.1, ROAD_LENGTH);
    const webGeometry = new THREE.BoxGeometry(0.17, 0.22, ROAD_LENGTH);
    const glowGeometry = new THREE.BoxGeometry(0.08, 0.07, ROAD_LENGTH);
    const railMaterial = new THREE.MeshStandardMaterial({ color: RAIL, metalness: 0.5, roughness: 0.4 });
    const webMaterial = new THREE.MeshStandardMaterial({ color: RAIL_WEB, metalness: 0.45, roughness: 0.5 });
    const glowMaterial = new THREE.MeshBasicMaterial({ color: RAIL_GLOW, toneMapped: false });
    this.track(lipGeometry, railMaterial);
    this.track(webGeometry, webMaterial);
    this.track(glowGeometry, glowMaterial);
    for (const side of [-1, 1]) {
      for (const [geometry, material, y] of [
        [lipGeometry, railMaterial, 0.85],
        [webGeometry, webMaterial, 0.68],
        [lipGeometry, railMaterial, 0.51],
        [glowGeometry, glowMaterial, 0.93],
      ] as const) {
        const beam = new THREE.Mesh(geometry, material);
        beam.position.set(side * x, y, ROAD_CENTER_Z);
        if (material === railMaterial) beam.receiveShadow = true;
        this.group.add(beam);
      }
    }

    const postGeometry = new RoundedBoxGeometry(0.17, 1.05, 0.17, 2, 0.03);
    const footGeometry = new THREE.BoxGeometry(0.3, 0.1, 0.34);
    const braceGeometry = new THREE.BoxGeometry(0.09, 0.09, 0.72);
    const reflectorGeometry = new RoundedBoxGeometry(0.16, 0.14, 0.06, 2, 0.02);
    const postMaterial = new THREE.MeshStandardMaterial({ color: POST_COLOR, metalness: 0.45, roughness: 0.5 });
    const reflectorMaterial = new THREE.MeshBasicMaterial({ color: REFLECTOR, toneMapped: false });
    this.track(postGeometry, postMaterial);
    this.track(footGeometry);
    this.track(braceGeometry);
    this.track(reflectorGeometry, reflectorMaterial);
    const count = Math.floor(ROAD_LENGTH / 12);
    const posts = new THREE.InstancedMesh(postGeometry, postMaterial, count * 2);
    const feet = new THREE.InstancedMesh(footGeometry, postMaterial, count * 2);
    const braces = new THREE.InstancedMesh(braceGeometry, postMaterial, count * 2);
    const reflectors = new THREE.InstancedMesh(reflectorGeometry, reflectorMaterial, count * 2);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
      for (let side = 0; side < 2; side++) {
        const id = i * 2 + side;
        const px = (side === 0 ? -1 : 1) * x;
        const pz = 20 - i * 12;
        dummy.position.set(px, 0.52, pz);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        posts.setMatrixAt(id, dummy.matrix);
        dummy.position.set(px, 0.06, pz);
        dummy.updateMatrix();
        feet.setMatrixAt(id, dummy.matrix);
        dummy.position.set(px + (side === 0 ? 0.16 : -0.16), 0.3, pz);
        dummy.rotation.set(0, 0, side === 0 ? -0.85 : 0.85);
        dummy.updateMatrix();
        braces.setMatrixAt(id, dummy.matrix);
        dummy.position.set(px + (side === 0 ? 0.17 : -0.17), 0.74, pz);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        reflectors.setMatrixAt(id, dummy.matrix);
      }
    }
    for (const mesh of [posts, feet, braces, reflectors]) {
      mesh.instanceMatrix.needsUpdate = true;
      this.group.add(mesh);
    }
  }

  private buildDesert(): void {
    const random = mulberry32(20261207);
    const dummy = new THREE.Object3D();

    // 分层台地：三个岩层变体交替，远处还有两排山脊
    const mesaMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 });
    this.materials.push(mesaMaterial);
    const mesaLimit = 6;
    const mesas = [0, 1, 2].map((variant) => {
      const geometry = makeMesaGeometry(variant, MESA_COLORS, MESA_TOP);
      this.geometries.push(geometry);
      const mesh = new THREE.InstancedMesh(geometry, mesaMaterial, mesaLimit);
      mesh.count = 0;
      return mesh;
    });
    for (let i = 0; i < 18; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const x = side * (70 + random() * 190);
      const z = 80 - random() * (RUN_LENGTH + 260);
      const height = 18 + random() * 44;
      const width = 26 + random() * 52;
      const mesh = mesas[i % mesas.length];
      const id = mesh.count++;
      dummy.position.set(x, height / 2 - 1, z);
      dummy.scale.set(width, height, width * (0.7 + random() * 0.6));
      dummy.rotation.set(0, random() * Math.PI, 0);
      dummy.updateMatrix();
      mesh.setMatrixAt(id, dummy.matrix);
      this.beaconPositions.push(x, height + 1.2, z);
    }
    for (const mesh of mesas) {
      mesh.instanceMatrix.needsUpdate = true;
      this.group.add(mesh);
    }

    const ridgeGeometry = new THREE.ConeGeometry(1, 1, 6);
    ridgeGeometry.translate(0, 0.5, 0);
    const ridgeMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, flatShading: true, roughness: 1 });
    this.track(ridgeGeometry, ridgeMaterial);
    const ridges = new THREE.InstancedMesh(ridgeGeometry, ridgeMaterial, 26);
    const ridgeNear = new THREE.Color(RIDGE_NEAR);
    const ridgeFar = new THREE.Color(RIDGE_FAR);
    for (let i = 0; i < 26; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const far = i > 13;
      // 山脊底半径最大 210，中心至少离路中心 430，避免锥体穿到路面和护栏
      dummy.position.set(side * (430 + random() * 320), -2, -260 - random() * (RUN_LENGTH + 500));
      dummy.scale.set(120 + random() * 90, 65 + random() * 75, 120 + random() * 80);
      dummy.rotation.set(0, random() * Math.PI, 0);
      dummy.updateMatrix();
      ridges.setMatrixAt(i, dummy.matrix);
      ridges.setColorAt(i, far ? ridgeFar : ridgeNear);
    }
    ridges.instanceMatrix.needsUpdate = true;
    if (ridges.instanceColor) ridges.instanceColor.needsUpdate = true;
    this.group.add(ridges);

    // 岩石：两种多面体混排，带轻微色差
    const rockShapes = [new THREE.DodecahedronGeometry(1, 0), new THREE.IcosahedronGeometry(1, 0)];
    const rockMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, flatShading: true, roughness: 0.95 });
    this.materials.push(rockMaterial);
    const rocks = rockShapes.map((geometry) => {
      this.geometries.push(geometry);
      const mesh = new THREE.InstancedMesh(geometry, rockMaterial, 48);
      mesh.count = 0;
      return mesh;
    });
    const rockColors = ROCK_COLORS.map((hex) => new THREE.Color(hex));
    for (let i = 0; i < 96; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const x = side * (8.6 + random() * 28);
      const z = 40 - random() * (RUN_LENGTH + 180);
      const scale = 0.3 + random() * 1.7;
      const mesh = rocks[i % rocks.length];
      const id = mesh.count++;
      dummy.position.set(x, scale * 0.42, z);
      dummy.scale.set(scale * (0.8 + random() * 0.9), scale * (0.5 + random() * 0.5), scale * (0.8 + random() * 0.7));
      dummy.rotation.set(random() * Math.PI, random() * Math.PI, random() * Math.PI);
      dummy.updateMatrix();
      mesh.setMatrixAt(id, dummy.matrix);
      mesh.setColorAt(id, rockColors[Math.floor(random() * rockColors.length)]);
    }
    for (const mesh of rocks) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      this.group.add(mesh);
    }

    // 仙人掌：圆头主干 + 两条上举的手臂，少量顶花
    const cactusGeometry = new THREE.CapsuleGeometry(0.19, 1, 4, 10);
    const cactusMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82, flatShading: true });
    this.track(cactusGeometry, cactusMaterial);
    const cacti = new THREE.InstancedMesh(cactusGeometry, cactusMaterial, 34 * 3);
    const flowerGeometry = new THREE.SphereGeometry(0.12, 8, 6);
    const flowerMaterial = new THREE.MeshBasicMaterial({ color: 0xff78b6 });
    this.track(flowerGeometry, flowerMaterial);
    const flowers = new THREE.InstancedMesh(flowerGeometry, flowerMaterial, 34);
    flowers.count = 0;
    const cactusColors = CACTUS_COLORS.map((hex) => new THREE.Color(hex));
    for (let i = 0; i < 34; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const x = side * (10 + random() * 28);
      const z = 30 - random() * (RUN_LENGTH + 160);
      const height = 1.5 + random() * 2.4;
      const bodyCenter = 0.19 + height * 0.69;
      const bodyTop = bodyCenter + height * 0.69;
      const shade = cactusColors[Math.floor(random() * cactusColors.length)];
      const base = i * 3;
      dummy.position.set(x, bodyCenter, z);
      dummy.scale.set(1, height, 1);
      dummy.rotation.set(0, random() * Math.PI, 0);
      dummy.updateMatrix();
      cacti.setMatrixAt(base, dummy.matrix);
      cacti.setColorAt(base, shade);
      dummy.position.set(x + 0.46, bodyTop * 0.62, z);
      dummy.scale.set(0.68, height * 0.38, 0.68);
      dummy.rotation.set(0, 0, -0.62);
      dummy.updateMatrix();
      cacti.setMatrixAt(base + 1, dummy.matrix);
      cacti.setColorAt(base + 1, shade);
      dummy.position.set(x - 0.42, bodyTop * 0.54, z);
      dummy.scale.set(0.62, height * 0.32, 0.62);
      dummy.rotation.set(0, 0, 0.66);
      dummy.updateMatrix();
      cacti.setMatrixAt(base + 2, dummy.matrix);
      cacti.setColorAt(base + 2, shade);
      if (random() > 0.55) {
        dummy.position.set(x, bodyTop + 0.1, z);
        dummy.scale.set(1, 1, 1);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        flowers.setMatrixAt(flowers.count++, dummy.matrix);
      }
    }
    cacti.instanceMatrix.needsUpdate = true;
    if (cacti.instanceColor) cacti.instanceColor.needsUpdate = true;
    flowers.instanceMatrix.needsUpdate = true;
    this.group.add(cacti, flowers);

    // 棕榈：分段锥度树干 + 弧形叶片 + 椰果
    const trunkGeometry = new THREE.CylinderGeometry(0.12, 0.29, 5.4, 9);
    const trunkMaterial = new THREE.MeshStandardMaterial({ color: TRUNK_COLOR, roughness: 0.9, flatShading: true });
    this.track(trunkGeometry, trunkMaterial);
    const leafGeometry = makeFrondGeometry();
    const leafMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, side: THREE.DoubleSide, flatShading: true });
    this.track(leafGeometry, leafMaterial);
    const nutGeometry = new THREE.IcosahedronGeometry(0.2, 0);
    const nutMaterial = new THREE.MeshStandardMaterial({ color: NUT_COLOR, roughness: 1 });
    this.track(nutGeometry, nutMaterial);
    const palms = 18;
    const trunks = new THREE.InstancedMesh(trunkGeometry, trunkMaterial, palms);
    const leaves = new THREE.InstancedMesh(leafGeometry, leafMaterial, palms * 7);
    const nuts = new THREE.InstancedMesh(nutGeometry, nutMaterial, palms * 3);
    const leafColors = LEAF_COLORS.map((hex) => new THREE.Color(hex));
    for (let i = 0; i < palms; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const x = side * (9.6 + random() * 6);
      const z = -10 - (i / palms) * (RUN_LENGTH + 120) - random() * 20;
      const lean = (random() - 0.5) * 0.22;
      dummy.position.set(x, 2.7, z);
      dummy.rotation.set(0, random() * Math.PI, lean);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);
      for (let leaf = 0; leaf < 7; leaf++) {
        const angle = (leaf / 7) * Math.PI * 2 + random() * 0.3;
        dummy.position.set(x, 5.35, z);
        dummy.rotation.order = 'YXZ';
        dummy.rotation.set(Math.PI / 2 - 0.25 - random() * 0.22, angle, lean);
        dummy.scale.set(0.85 + random() * 0.35, 0.9 + random() * 0.32, 1);
        dummy.updateMatrix();
        leaves.setMatrixAt(i * 7 + leaf, dummy.matrix);
        leaves.setColorAt(i * 7 + leaf, leafColors[Math.floor(random() * leafColors.length)]);
      }
      for (let nut = 0; nut < 3; nut++) {
        const angle = (nut / 3) * Math.PI * 2;
        dummy.position.set(x + Math.cos(angle) * 0.22, 5.18, z + Math.sin(angle) * 0.22);
        dummy.rotation.set(0, angle, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        nuts.setMatrixAt(i * 3 + nut, dummy.matrix);
      }
    }
    trunks.instanceMatrix.needsUpdate = true;
    leaves.instanceMatrix.needsUpdate = true;
    nuts.instanceMatrix.needsUpdate = true;
    if (leaves.instanceColor) leaves.instanceColor.needsUpdate = true;
    this.group.add(trunks, leaves, nuts);
  }

  private buildBillboards(): void {
    const slogans = [
      { title: '身价翻倍', sub: '就在下一扇门', bg: '#7a5cc0', fg: '#fff3b0' },
      { title: '发财公路', sub: '限速：想多快就多快', bg: '#4a9fc4', fg: '#e8fbff' },
      { title: '下一站 · 首富', sub: '1500 米后见', bg: '#d2789b', fg: '#fff0d0' },
      { title: '慢车让道', sub: '别跟钱过不去', bg: '#d0a251', fg: '#fff6d8' },
      { title: '过了这村', sub: '还有下一村', bg: '#69a96d', fg: '#f0ffd8' },
      { title: '车库在等你', sub: '8 辆超跑 · 集齐算你狠', bg: '#9a7ac2', fg: '#ffe4f7' },
    ];
    const panelGeometry = new RoundedBoxGeometry(5.9, 3.0, 0.2, 3, 0.08);
    const postGeometry = new RoundedBoxGeometry(0.24, 4.6, 0.24, 2, 0.04);
    const braceGeometry = new THREE.BoxGeometry(0.1, 0.1, 3.4);
    const lampGeometry = new THREE.BoxGeometry(0.65, 0.14, 0.26);
    const faceGeometry = new THREE.PlaneGeometry(5.4, 2.6);
    const borderGeometry = new THREE.PlaneGeometry(5.7, 2.9);
    const panelMaterial = new THREE.MeshStandardMaterial({ color: themePlateColor(), metalness: 0.3, roughness: 0.6 });
    const postMaterial = new THREE.MeshStandardMaterial({ color: themePostColor(), metalness: 0.45, roughness: 0.5 });
    const lampMaterial = new THREE.MeshBasicMaterial({ color: 0xffe6a8 });
    this.track(panelGeometry, panelMaterial);
    this.track(postGeometry, postMaterial);
    this.track(braceGeometry, postMaterial);
    this.track(lampGeometry, lampMaterial);
    this.track(faceGeometry);
    this.track(borderGeometry);

    slogans.forEach((slogan, index) => {
      const side = index % 2 === 0 ? -1 : 1;
      const color = index % 2 === 0 ? CYAN : PINK;
      const borderMaterial = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, toneMapped: false });
      const faceMaterial = new THREE.MeshBasicMaterial({
        map: this.makeTextTexture(slogan.title, slogan.bg, slogan.fg, slogan.sub), transparent: true,
      });
      this.materials.push(borderMaterial, faceMaterial);
      const group = new THREE.Group();
      for (const x of [-1.9, 1.9]) {
        const post = new THREE.Mesh(postGeometry, postMaterial);
        post.position.set(x, 2.3, 0);
        post.castShadow = true;
        group.add(post);
        const brace = new THREE.Mesh(braceGeometry, postMaterial);
        brace.position.set(x, 1.4, 0);
        brace.rotation.x = x < 0 ? 0.5 : -0.5;
        group.add(brace);
        const lamp = new THREE.Mesh(lampGeometry, lampMaterial);
        lamp.position.set(x * 0.72, 6.85, 0.3);
        group.add(lamp);
      }
      const panel = new THREE.Mesh(panelGeometry, panelMaterial);
      panel.position.set(0, 5.25, 0);
      panel.castShadow = true;
      const border = new THREE.Mesh(borderGeometry, borderMaterial);
      border.position.set(0, 5.25, 0.12);
      const face = new THREE.Mesh(faceGeometry, faceMaterial);
      face.position.set(0, 5.25, 0.14);
      group.add(panel, border, face);
      group.position.set(side * 12.8, 0, 60 - index * 260);
      group.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2;
      this.group.add(group);
    });
  }

  /** 棒棒糖的螺旋糖纸 */
  private makeLollipopTexture(): THREE.Texture {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#fff0f8';
      ctx.fillRect(0, 0, 128, 128);
      ctx.strokeStyle = '#ff8fc2';
      ctx.lineWidth = 12;
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (let i = 0; i <= 220; i++) {
        const t = i / 220;
        const angle = t * Math.PI * 6;
        const radius = t * 56;
        const x = 64 + Math.cos(angle) * radius;
        const y = 64 + Math.sin(angle) * radius;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    this.textures.push(texture);
    return texture;
  }

  /** 夜城灯牌：发光文字 */
  private makeNeonSignTexture(text: string, color: string): THREE.Texture {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = 'rgba(12,8,28,0.92)';
      roundRect(ctx, 8, 8, 112, 240, 18);
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.lineWidth = 7;
      roundRect(ctx, 8, 8, 112, 240, 18);
      ctx.stroke();
      ctx.fillStyle = color;
      ctx.shadowColor = color;
      ctx.shadowBlur = 18;
      ctx.font = '800 58px system-ui, "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let i = 0; i < text.length; i++) ctx.fillText(text[i] ?? '', 64, 70 + i * 66);
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    this.textures.push(texture);
    return texture;
  }

  /** 糖果乐园的棒棒糖 / 霓虹夜城的竖灯牌 */
  private buildThemeProps(): void {
    if (THEME_ID === 'candy') {
      const candyGeometry = new THREE.CircleGeometry(1.35, 24);
      const stickGeometry = new THREE.CylinderGeometry(0.08, 0.08, 3.8, 8);
      const candyMaterial = new THREE.MeshBasicMaterial({
        map: this.makeLollipopTexture(), side: THREE.DoubleSide, transparent: true,
      });
      const stickMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 });
      this.track(candyGeometry, candyMaterial);
      this.track(stickGeometry, stickMaterial);
      const random = mulberry32(31415);
      for (let i = 0; i < 14; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        const group = new THREE.Group();
        const candy = new THREE.Mesh(candyGeometry, candyMaterial);
        candy.position.y = 4.2;
        const stick = new THREE.Mesh(stickGeometry, stickMaterial);
        stick.position.y = 1.9;
        group.add(candy, stick);
        group.position.set(side * (8.8 + random() * 3.5), 0, -25 - i * 85);
        group.rotation.y = (random() - 0.5) * 0.5;
        group.scale.setScalar(i < 2 ? 1.3 : 1);
        this.group.add(group);
      }
      return;
    }
    if (THEME_ID === 'neon') {
      const words = ['发财', 'LUCKY', '现金', 'SPEED', '财富'];
      const colors = ['#4fe6ff', '#ff5bb0', '#ffd45c', '#9bff7a', '#c39bff'];
      const signGeometry = new THREE.PlaneGeometry(2.2, 4.4);
      const frameGeometry = new THREE.BoxGeometry(2.5, 4.7, 0.12);
      const frameMaterial = new THREE.MeshStandardMaterial({ color: 0x120c22, metalness: 0.6, roughness: 0.35 });
      this.track(signGeometry);
      this.track(frameGeometry, frameMaterial);
      words.forEach((word, index) => {
        const side = index % 2 === 0 ? -1 : 1;
        const signMaterial = new THREE.MeshBasicMaterial({
          map: this.makeNeonSignTexture(word, colors[index] ?? '#4fe6ff'), transparent: true,
        });
        this.materials.push(signMaterial);
        const group = new THREE.Group();
        const frame = new THREE.Mesh(frameGeometry, frameMaterial);
        frame.position.y = 5.0;
        const sign = new THREE.Mesh(signGeometry, signMaterial);
        sign.position.set(0, 5.0, 0.08);
        const glow = new THREE.Sprite(new THREE.SpriteMaterial({
          map: this.glowTexture, color: colors[index] ?? '#4fe6ff', transparent: true,
          opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending,
        }));
        this.materials.push(glow.material);
        glow.position.y = 5.0;
        glow.scale.set(5, 8, 1);
        group.add(frame, sign, glow);
        group.position.set(side * 11.5, 0, 20 - index * 300);
        this.group.add(group);
      });
    }
  }

  /** 路侧现金补给站：雨棚、立柱、两台加油/充电泵和发光招牌 */
  private buildRoadsideStations(): void {
    const canopyGeometry = new RoundedBoxGeometry(4.2, 0.32, 6.4, 3, 0.12);
    const columnGeometry = new RoundedBoxGeometry(0.26, 3.2, 0.26, 2, 0.05);
    const pumpGeometry = new RoundedBoxGeometry(0.72, 1.55, 0.64, 3, 0.08);
    const baseGeometry = new THREE.BoxGeometry(5.2, 0.12, 7.4);
    const stripGeometry = new THREE.BoxGeometry(0.1, 0.09, 5.8);
    const signGeometry = new THREE.PlaneGeometry(2.7, 1.35);
    const screenGeometry = new THREE.PlaneGeometry(0.5, 0.32);
    const canopyMaterial = new THREE.MeshStandardMaterial({ color: themeCanopyColor(), metalness: 0.4, roughness: 0.45 });
    const frameMaterial = new THREE.MeshStandardMaterial({ color: themeFrameColor(), metalness: 0.35, roughness: 0.5 });
    const pumpMaterial = new THREE.MeshStandardMaterial({ color: 0xe8ded0, metalness: 0.25, roughness: 0.5 });
    const neonMaterial = new THREE.MeshBasicMaterial({ color: CYAN, toneMapped: false });
    const signMaterial = new THREE.MeshBasicMaterial({
      map: this.makeTextTexture('现金补给', '#2f7fa0', '#fff6d8', 'CASH · GO'), transparent: true,
    });
    const screenMaterial = new THREE.MeshBasicMaterial({
      map: this.makeTextTexture('PAY', '#2a8ba8', '#e8fbff'), transparent: true,
    });
    this.track(canopyGeometry, canopyMaterial);
    this.track(columnGeometry, frameMaterial);
    this.track(pumpGeometry, pumpMaterial);
    this.track(baseGeometry, frameMaterial);
    this.track(stripGeometry, neonMaterial);
    this.track(signGeometry, signMaterial);
    this.track(screenGeometry, screenMaterial);

    [-260, -820, -1360].forEach((z, index) => {
      const group = new THREE.Group();
      const base = new THREE.Mesh(baseGeometry, frameMaterial);
      base.position.y = 0.06;
      base.receiveShadow = true;
      group.add(base);
      for (const x of [-1.55, 1.55]) {
        for (const dz of [-2.5, 2.5]) {
          const column = new THREE.Mesh(columnGeometry, frameMaterial);
          column.position.set(x, 1.65, dz);
          column.castShadow = true;
          group.add(column);
        }
      }
      const canopy = new THREE.Mesh(canopyGeometry, canopyMaterial);
      canopy.position.y = 3.35;
      canopy.castShadow = true;
      group.add(canopy);
      const strip = new THREE.Mesh(stripGeometry, neonMaterial);
      strip.position.set(2.02, 3.12, 0);
      group.add(strip);
      const sign = new THREE.Mesh(signGeometry, signMaterial);
      sign.position.set(0, 4.18, 3.26);
      group.add(sign);
      const side = index % 2 === 0 ? -1 : 1;
      const facing = side > 0 ? -1 : 1;
      for (const dz of [-1.4, 1.4]) {
        const pump = new THREE.Mesh(pumpGeometry, pumpMaterial);
        pump.position.set(1.25 * facing, 0.78, dz);
        pump.castShadow = true;
        const screen = new THREE.Mesh(screenGeometry, screenMaterial);
        screen.position.set((1.63) * facing, 1.06, dz);
        screen.rotation.y = facing * Math.PI / 2;
        group.add(pump, screen);
      }
      group.position.set(side * 16.5, 0, z);
      group.scale.setScalar(index === 1 ? 1.12 : 1);
      this.group.add(group);
    });
  }

  /** 路侧的巨型金币：金色轮缘 + 正反两面 $ 徽章 + 柔光 */
  private buildCashMonuments(): void {
    const coinGeometry = new THREE.CylinderGeometry(1.45, 1.45, 0.24, 28);
    coinGeometry.rotateX(Math.PI / 2);
    const rimGeometry = new THREE.TorusGeometry(1.45, 0.1, 8, 32);
    const pedestalGeometry = new THREE.CylinderGeometry(0.8, 1.1, 0.6, 14);
    const emblemGeometry = new THREE.PlaneGeometry(1.9, 1.9);
    const coinMaterial = new THREE.MeshStandardMaterial({
      color: GOLD, metalness: 0.88, roughness: 0.24, emissive: 0x70400d, emissiveIntensity: 0.28,
    });
    const rimMaterial = new THREE.MeshBasicMaterial({ color: 0xffe9a0, toneMapped: false });
    const pedestalMaterial = new THREE.MeshStandardMaterial({ color: 0x3a2d3c, metalness: 0.45, roughness: 0.5 });
    const emblemMaterial = new THREE.MeshBasicMaterial({
      map: this.makeSymbolTexture('$', '#fff1b8'), transparent: true, side: THREE.DoubleSide,
    });
    const haloMaterial = new THREE.SpriteMaterial({
      map: this.glowTexture, color: 0xffc861, transparent: true, opacity: 0.3,
      depthWrite: false, blending: THREE.AdditiveBlending,
    });
    this.track(coinGeometry, coinMaterial);
    this.track(rimGeometry, rimMaterial);
    this.track(pedestalGeometry, pedestalMaterial);
    this.track(emblemGeometry, emblemMaterial);
    this.materials.push(haloMaterial);
    [-420, -900, -1380].forEach((z, index) => {
      const group = new THREE.Group();
      const pedestal = new THREE.Mesh(pedestalGeometry, pedestalMaterial);
      pedestal.position.y = 0.3;
      pedestal.receiveShadow = true;
      const coin = new THREE.Mesh(coinGeometry, coinMaterial);
      coin.position.y = 2.4;
      coin.castShadow = true;
      const rim = new THREE.Mesh(rimGeometry, rimMaterial);
      rim.position.y = 2.4;
      const halo = new THREE.Sprite(haloMaterial);
      halo.position.set(0, 2.4, 0);
      halo.scale.set(5.4, 5.4, 1);
      group.add(pedestal, coin, rim, halo);
      for (const side of [-1, 1]) {
        const emblem = new THREE.Mesh(emblemGeometry, emblemMaterial);
        emblem.position.set(0, 2.4, side * 0.14);
        emblem.rotation.y = side > 0 ? 0 : Math.PI;
        group.add(emblem);
      }
      const roadSide = index % 2 === 0 ? -1 : 1;
      group.position.set(roadSide * 11.5, 0, z);
      this.group.add(group);
    });
  }

  /** 地平线后的糖果色城市剪影，给直路增加纵深 */
  private buildCityscape(): void {
    const random = mulberry32(86420);
    const geometry = new THREE.BoxGeometry(1, 1, 1);
    const material = new THREE.MeshBasicMaterial({
      map: this.makeWindowTexture(), color: THEME_ID === 'neon' ? CITY_TINT : 0xffffff,
    });
    this.track(geometry, material);
    const buildings = new THREE.InstancedMesh(geometry, material, 40);
    const dummy = new THREE.Object3D();
    const tints = (THEME_ID === 'neon'
      ? [0x8f76b8, 0x6d5a96, 0xa476a4]
      : [0xe0d0f0, 0xc8e0f2, 0xf0d8e8]).map((hex) => new THREE.Color(hex));
    for (let i = 0; i < 40; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const width = 16 + random() * 26;
      const height = 45 + random() * 95;
      dummy.position.set(side * (260 + random() * 260), height / 2 - 2, 120 - random() * (RUN_LENGTH + 600));
      dummy.scale.set(width, height, 14 + random() * 26);
      dummy.rotation.set(0, (random() - 0.5) * 0.4, 0);
      dummy.updateMatrix();
      buildings.setMatrixAt(i, dummy.matrix);
      buildings.setColorAt(i, tints[Math.floor(random() * tints.length)]);
    }
    buildings.instanceMatrix.needsUpdate = true;
    if (buildings.instanceColor) buildings.instanceColor.needsUpdate = true;
    this.group.add(buildings);
  }

  private buildTurntable(z: number): THREE.Group {
    const group = new THREE.Group();
    const baseGeometry = new THREE.CylinderGeometry(4.3, 4.6, 0.34, 48);
    const baseMaterial = new THREE.MeshStandardMaterial({ color: themeBaseColor(), metalness: 0.45, roughness: 0.45 });
    const rimGeometry = new THREE.TorusGeometry(4.3, 0.08, 8, 64);
    const rimMaterial = new THREE.MeshBasicMaterial({ color: GOLD, toneMapped: false });
    const haloGeometry = new THREE.TorusGeometry(4.85, 0.055, 8, 64);
    const haloMaterial = new THREE.MeshBasicMaterial({
      color: 0x9be8f2, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const innerGeometry = new THREE.TorusGeometry(2.9, 0.04, 8, 48);
    const innerMaterial = new THREE.MeshBasicMaterial({
      color: 0xff8bc4, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const discGeometry = new THREE.CylinderGeometry(3.7, 3.7, 0.06, 48);
    const discMaterial = new THREE.MeshStandardMaterial({ color: themeDiscColor(), metalness: 0.35, roughness: 0.5 });
    const barGeometry = new THREE.BoxGeometry(0.1, 0.04, 1.15);
    const barMaterial = new THREE.MeshBasicMaterial({ color: 0x9ef7ff, toneMapped: false });
    const studGeometry = new THREE.CylinderGeometry(0.09, 0.09, 0.07, 8);
    const emblemGeometry = new THREE.PlaneGeometry(2.0, 2.0);
    const emblemMaterial = new THREE.MeshBasicMaterial({
      map: this.makeSymbolTexture('$', '#ffe9a0'), transparent: true, depthWrite: false,
    });
    this.track(baseGeometry, baseMaterial);
    this.track(rimGeometry, rimMaterial);
    this.track(haloGeometry, haloMaterial);
    this.track(innerGeometry, innerMaterial);
    this.track(discGeometry, discMaterial);
    this.track(barGeometry, barMaterial);
    this.track(studGeometry);
    this.track(emblemGeometry, emblemMaterial);

    const base = new THREE.Mesh(baseGeometry, baseMaterial);
    base.position.y = 0.17;
    base.receiveShadow = true;
    const rim = new THREE.Mesh(rimGeometry, rimMaterial);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.35;
    const halo = new THREE.Mesh(haloGeometry, haloMaterial);
    halo.rotation.x = Math.PI / 2;
    halo.position.y = 0.03;
    const inner = new THREE.Mesh(innerGeometry, innerMaterial);
    inner.rotation.x = Math.PI / 2;
    inner.position.y = 0.39;
    const disc = new THREE.Mesh(discGeometry, discMaterial);
    disc.position.y = 0.36;
    disc.receiveShadow = true;
    const emblem = new THREE.Mesh(emblemGeometry, emblemMaterial);
    emblem.rotation.x = -Math.PI / 2;
    emblem.position.y = 0.4;
    group.add(base, rim, halo, inner, disc, emblem);

    const bars = new THREE.InstancedMesh(barGeometry, barMaterial, 24);
    const studs = new THREE.InstancedMesh(studGeometry, rimMaterial, 24);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 24; i++) {
      const angle = (i / 24) * Math.PI * 2;
      dummy.position.set(Math.cos(angle) * 3.35, 0.4, Math.sin(angle) * 3.35);
      dummy.rotation.set(0, -angle, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      bars.setMatrixAt(i, dummy.matrix);
      dummy.position.set(Math.cos(angle) * 4.55, 0.22, Math.sin(angle) * 4.55);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      studs.setMatrixAt(i, dummy.matrix);
    }
    bars.instanceMatrix.needsUpdate = true;
    studs.instanceMatrix.needsUpdate = true;
    group.add(bars, studs);
    group.position.set(0, 0, z);
    return group;
  }

  private buildArch(z: number, label: string, color: number, finish = false): THREE.Group {
    const group = new THREE.Group();
    const pillarGeometry = new RoundedBoxGeometry(0.66, 7.4, 0.66, 3, 0.09);
    const plinthGeometry = new THREE.BoxGeometry(1.15, 0.5, 1.15);
    const beamGeometry = new RoundedBoxGeometry(14.6, 0.78, 0.78, 3, 0.1);
    const trussGeometry = new THREE.BoxGeometry(0.16, 0.16, 2.2);
    const labelGeometry = new THREE.PlaneGeometry(5.4, 2.7);
    const plateGeometry = new RoundedBoxGeometry(5.7, 3.0, 0.16, 3, 0.08);
    const neonGeometry = new THREE.BoxGeometry(0.08, 7.0, 0.08);
    const beaconGeometry = new THREE.SphereGeometry(0.17, 12, 8);
    const pillarMaterial = new THREE.MeshStandardMaterial({
      color: finish ? 0xd8b25c : 0x4a3a4a, metalness: 0.65, roughness: 0.32,
    });
    const beamMaterial = new THREE.MeshStandardMaterial({
      color, metalness: 0.55, roughness: 0.35, emissive: color, emissiveIntensity: 0.24,
    });
    const labelMaterial = new THREE.MeshBasicMaterial({
      map: this.makeTextTexture(
        label, finish ? '#8a6a3a' : '#4d5a72', finish ? '#fff6d8' : '#fff0c8',
        finish ? 'SALE · CASH · GLORY' : '1500 M',
      ),
      transparent: true,
    });
    const plateMaterial = new THREE.MeshStandardMaterial({ color: themePlateColor(), metalness: 0.4, roughness: 0.45 });
    const neonMaterial = new THREE.MeshBasicMaterial({ color: finish ? 0xffd45c : 0x66f0ff, toneMapped: false });
    const beaconMaterial = new THREE.MeshBasicMaterial({ color: 0xffe4a8, toneMapped: false });
    this.track(pillarGeometry, pillarMaterial);
    this.track(plinthGeometry);
    this.track(beamGeometry, beamMaterial);
    this.track(trussGeometry);
    this.track(labelGeometry, labelMaterial);
    this.track(plateGeometry, plateMaterial);
    this.track(neonGeometry, neonMaterial);
    this.track(beaconGeometry, beaconMaterial);

    for (const side of [-1, 1]) {
      const plinth = new THREE.Mesh(plinthGeometry, pillarMaterial);
      plinth.position.set(side * 7.15, 0.25, 0);
      plinth.receiveShadow = true;
      const pillar = new THREE.Mesh(pillarGeometry, pillarMaterial);
      pillar.position.set(side * 7.15, 3.7, 0);
      pillar.castShadow = true;
      const neonStrip = new THREE.Mesh(neonGeometry, neonMaterial);
      neonStrip.position.set(side * 6.8, 3.7, 0.35);
      const beacon = new THREE.Mesh(beaconGeometry, beaconMaterial);
      beacon.position.set(side * 7.15, 7.55, 0);
      group.add(plinth, pillar, neonStrip, beacon);
      for (const dz of [-0.6, 0.6]) {
        const brace = new THREE.Mesh(trussGeometry, pillarMaterial);
        brace.position.set(side * 7.15, 1.4, dz * 0.3);
        brace.rotation.x = dz > 0 ? 0.6 : -0.6;
        group.add(brace);
      }
    }
    const beam = new THREE.Mesh(beamGeometry, beamMaterial);
    beam.position.set(0, 7.65, 0);
    beam.castShadow = true;
    const plate = new THREE.Mesh(plateGeometry, plateMaterial);
    plate.position.set(0, 6.1, 0.18);
    const labelMesh = new THREE.Mesh(labelGeometry, labelMaterial);
    labelMesh.position.set(0, 6.1, 0.29);
    group.add(beam, plate, labelMesh);
    for (const x of [-4.6, -2.3, 0, 2.3, 4.6]) {
      const light = new THREE.Mesh(beaconGeometry, beaconMaterial);
      light.position.set(x, 8.08, 0);
      light.scale.setScalar(0.7);
      group.add(light);
    }
    group.position.set(0, 0, z);
    this.group.add(group);
    return group;
  }
}

/** 带岩层的台地：平顶、斜壁、分层色带，三个变体交替摆放 */
function makeMesaGeometry(variant: number, strataHex: readonly number[], topHex: number): THREE.BufferGeometry {
  const random = mulberry32(9000 + variant * 137);
  const sides = 9;
  const rings = [
    { y: 0, r: 1 },
    { y: 0.2, r: 0.95 },
    { y: 0.38, r: 1.01 },
    { y: 0.55, r: 0.89 },
    { y: 0.72, r: 0.95 },
    { y: 0.88, r: 0.82 },
    { y: 1, r: 0.8 },
  ];
  const angles = Array.from({ length: sides }, (_, i) => (i / sides) * Math.PI * 2 + (random() - 0.5) * 0.14);
  const wobble = angles.map(() => 0.9 + random() * 0.2);
  const strata = strataHex.map((hex) => new THREE.Color(hex));
  const topColor = new THREE.Color(topHex);
  const positions: number[] = [];
  const colors: number[] = [];
  const point = (index: number, ring: { y: number; r: number }, color: THREE.Color) => {
    positions.push(Math.cos(angles[index]) * ring.r * wobble[index], ring.y, Math.sin(angles[index]) * ring.r * wobble[index]);
    colors.push(color.r, color.g, color.b);
  };
  for (let r = 0; r < rings.length - 1; r++) {
    const color = strata[(r + variant) % strata.length];
    for (let i = 0; i < sides; i++) {
      const next = (i + 1) % sides;
      point(i, rings[r], color);
      point(next, rings[r], color);
      point(next, rings[r + 1], color);
      point(i, rings[r], color);
      point(next, rings[r + 1], color);
      point(i, rings[r + 1], color);
    }
  }
  for (let i = 0; i < sides; i++) {
    const next = (i + 1) % sides;
    point(0, rings[rings.length - 1], topColor);
    point(i, rings[rings.length - 1], topColor);
    point(next, rings[rings.length - 1], topColor);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

/** 棕榈叶：沿弧线收窄的带状叶片 */
function makeFrondGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const segments = 8;
  const point = (t: number, side: number, step: number) => {
    const bend = Math.sin(t * Math.PI) * 0.8;
    const serration = step % 2 === 0 ? 1 : 0.76;
    const width = Math.sin(Math.PI * (0.04 + t * 0.94)) * 0.42 * serration;
    return [side * width, t * 2.8, bend] as const;
  };
  for (let i = 0; i < segments; i++) {
    const t0 = i / segments;
    const t1 = (i + 1) / segments;
    const a = point(t0, -1, i);
    const b = point(t0, 1, i);
    const c = point(t1, 1, i + 1);
    const d = point(t1, -1, i + 1);
    positions.push(...a, ...b, ...c, ...a, ...c, ...d);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return geometry;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, radius: number): void {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + width - radius, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
  ctx.lineTo(x + width, y + height - radius);
  ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  ctx.lineTo(x + radius, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
