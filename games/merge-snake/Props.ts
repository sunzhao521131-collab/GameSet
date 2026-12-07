import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { ATLAS_COLUMNS, CHEST_COUNT, MAGNET_COUNT, MAZE_EXIT_HEAD, MAZE_ROOM, MAZE_ROOMS, atlasCell } from './Rules';
import { worldOf, type GateSpot } from './Maze';
import { addGloss } from './Gloss';

/** 箱盖掀开用多久 */
const LID_SECONDS = 0.35;
/** 箱盖掀开的角度（绕后沿往后翻） */
const LID_OPEN = -1.9;
/** 道具离墙至少这么远（格） */
const PROP_MARGIN = 1;
const ROOM_PITCH = MAZE_ROOM + 1;

export interface Chest {
  readonly x: number;
  readonly z: number;
  open: boolean;
}

export interface Magnet {
  readonly x: number;
  readonly z: number;
  taken: boolean;
}

/**
 * 迷宫里的道具：8 个宝箱、3 个磁铁、1 道出口。这里只管摆在哪、长什么样、开合动画；
 * 谁碰到、给了多少由游戏模块决定。
 */
export class Props {
  readonly group = new THREE.Group();
  readonly chests: Chest[] = [];
  readonly magnets: Magnet[] = [];
  readonly gate = { open: false };

  private readonly chestViews: THREE.Group[] = [];
  private readonly lids: THREE.Object3D[] = [];
  private readonly lidProgress: number[] = [];
  private readonly magnetViews: THREE.Group[] = [];
  private readonly gateView = new THREE.Group();
  private readonly door: THREE.MeshStandardMaterial;
  private readonly beam: THREE.MeshBasicMaterial;
  private readonly lockNumber: THREE.Mesh;
  private readonly disposables: { dispose(): void }[] = [];

  constructor(atlas: THREE.Texture) {
    // 金属和光滑的面上有一层反光（见 Gloss.addGloss）；木头只要一点哑光
    const gold = this.track(new THREE.MeshStandardMaterial({ color: 0xf5c542, roughness: 0.22, metalness: 0.75 }));
    addGloss(gold, { strength: 1.3 });
    const wood = this.track(new THREE.MeshStandardMaterial({ color: 0x9a6230, roughness: 0.5 }));
    addGloss(wood, { strength: 0.7 });
    const glow = this.track(new THREE.MeshStandardMaterial({ color: 0xfff1b8, emissive: 0xffc83d, emissiveIntensity: 1.1 }));
    const baseGeometry = this.track(new RoundedBoxGeometry(0.9, 0.5, 0.7, 2, 0.06));
    const lidGeometry = this.track(new RoundedBoxGeometry(0.9, 0.24, 0.7, 2, 0.06));
    const bandGeometry = this.track(new THREE.BoxGeometry(0.16, 0.27, 0.72));
    const insideGeometry = this.track(new THREE.BoxGeometry(0.7, 0.1, 0.5));

    for (let i = 0; i < CHEST_COUNT; i++) {
      const view = new THREE.Group();
      const base = new THREE.Mesh(baseGeometry, wood);
      base.position.y = 0.25;
      const inside = new THREE.Mesh(insideGeometry, glow);
      inside.position.y = 0.46;
      // 箱盖绕后沿转：转轴放在后沿上，盖子往前伸出去
      const lid = new THREE.Group();
      lid.position.set(0, 0.5, -0.35);
      const lidMesh = new THREE.Mesh(lidGeometry, gold);
      lidMesh.position.set(0, 0.12, 0.35);
      const band = new THREE.Mesh(bandGeometry, wood);
      band.position.set(0, 0.12, 0.35);
      lid.add(lidMesh, band);
      view.add(base, inside, lid);
      this.group.add(view);
      this.chestViews.push(view);
      this.lids.push(lid);
      this.lidProgress.push(0);
      this.chests.push({ x: 0, z: 0, open: false });
    }

    const purple = this.track(new THREE.MeshStandardMaterial({ color: 0x8b6cf6, roughness: 0.2, emissive: 0x3a1f8a, emissiveIntensity: 0.5 }));
    addGloss(purple);
    const tip = this.track(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.18 }));
    addGloss(tip);
    const legGeometry = this.track(new RoundedBoxGeometry(0.22, 0.7, 0.22, 2, 0.05));
    const barGeometry = this.track(new RoundedBoxGeometry(0.7, 0.22, 0.22, 2, 0.05));
    const tipGeometry = this.track(new THREE.BoxGeometry(0.24, 0.12, 0.24));
    for (let i = 0; i < MAGNET_COUNT; i++) {
      const view = new THREE.Group();
      for (const side of [-0.24, 0.24]) {
        const leg = new THREE.Mesh(legGeometry, purple);
        leg.position.set(side, 0.25, 0);
        const cap = new THREE.Mesh(tipGeometry, tip);
        cap.position.set(side, 0.66, 0);
        view.add(leg, cap);
      }
      const bar = new THREE.Mesh(barGeometry, purple);
      bar.position.set(0, -0.2, 0);
      view.add(bar);
      this.group.add(view);
      this.magnetViews.push(view);
      this.magnets.push({ x: 0, z: 0, taken: false });
    }

    // 出口：两根门柱、一根门楣、一块门面；开了以后门面发绿光，上面竖一道光柱
    const stone = this.track(new THREE.MeshStandardMaterial({ color: 0xd9d2c0, roughness: 0.85 }));
    // 两面都画：出口在东墙 / 南墙的时候，玩家只能看到门面的背面
    this.door = this.track(
      new THREE.MeshStandardMaterial({ color: 0x2b4a5c, roughness: 0.25, metalness: 0.1, side: THREE.DoubleSide }),
    );
    addGloss(this.door, { strength: 0.8 });
    this.beam = this.track(
      new THREE.MeshBasicMaterial({
        color: 0x7fe7c8,
        transparent: true,
        opacity: 0.26,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      }),
    );
    const pillarGeometry = this.track(new THREE.BoxGeometry(0.6, 1.8, 0.5));
    const lintelGeometry = this.track(new THREE.BoxGeometry(0.6, 0.4, 3.3));
    const doorGeometry = this.track(new THREE.PlaneGeometry(2.5, 1.6));
    const beamGeometry = this.track(new THREE.CylinderGeometry(0.7, 1.0, 16, 20, 1, true));
    for (const side of [-1.4, 1.4]) {
      const pillar = new THREE.Mesh(pillarGeometry, stone);
      pillar.position.set(0, 0.9, side);
      this.gateView.add(pillar);
    }
    const lintel = new THREE.Mesh(lintelGeometry, stone);
    lintel.position.y = 1.95;
    const doorMesh = new THREE.Mesh(doorGeometry, this.door);
    // 门面在 x 不变的那面墙上，顺着 z 展开，所以绕 y 转过来
    doorMesh.rotation.y = Math.PI / 2;
    doorMesh.position.y = 0.8;
    const beamMesh = new THREE.Mesh(beamGeometry, this.beam);
    beamMesh.position.y = 9.5;
    this.gateView.add(lintel, doorMesh, beamMesh);

    // 门上方浮着"还差多少"：锁着的时候显示要达到的蛇头值
    const numberGeometry = this.track(new THREE.PlaneGeometry(1.3, 1.3));
    setCellUv(numberGeometry, atlasCell(MAZE_EXIT_HEAD));
    this.lockNumber = new THREE.Mesh(
      numberGeometry,
      this.track(new THREE.MeshBasicMaterial({ map: atlas, transparent: true, depthWrite: false, toneMapped: false })),
    );
    this.lockNumber.rotation.x = -Math.PI / 2;
    this.lockNumber.position.y = 2.9;
    this.gateView.add(this.lockNumber);
    this.group.add(this.gateView);
  }

  /** 开局：宝箱和磁铁分到不同的房间里（不出现在玩家出生的中间那间和出口那间） */
  reset(maze: { gate: GateSpot }, random: () => number = Math.random): void {
    const gateRoom = this.roomOf(maze.gate);
    const rooms: number[] = [];
    for (let room = 0; room < MAZE_ROOMS * MAZE_ROOMS; room++) {
      // 中间那间留给玩家出生
      if (room !== Math.floor(MAZE_ROOMS * MAZE_ROOMS / 2) && room !== gateRoom) rooms.push(room);
    }
    for (let i = rooms.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [rooms[i], rooms[j]] = [rooms[j], rooms[i]];
    }

    const place = (slot: number, out: { x: number; z: number }): void => {
      const room = rooms[slot % rooms.length];
      const rx = room % MAZE_ROOMS;
      const rz = Math.floor(room / MAZE_ROOMS);
      const span = ROOM_PITCH - 1 - PROP_MARGIN * 2;
      const cx = rx * ROOM_PITCH + 1 + PROP_MARGIN + Math.floor(random() * span);
      const cz = rz * ROOM_PITCH + 1 + PROP_MARGIN + Math.floor(random() * span);
      out.x = worldOf(cx);
      out.z = worldOf(cz);
    };
    this.chests.forEach((chest, i) => {
      place(i, chest);
      chest.open = false;
      this.chestViews[i].visible = true;
      this.chestViews[i].position.set(chest.x, 0, chest.z);
      this.lidProgress[i] = 0;
      this.lids[i].rotation.x = 0;
    });
    this.magnets.forEach((magnet, i) => {
      place(CHEST_COUNT + i, magnet);
      magnet.taken = false;
      this.magnetViews[i].visible = true;
      this.magnetViews[i].scale.setScalar(1);
      this.magnetViews[i].position.set(magnet.x, 0.9, magnet.z);
    });

    this.gate.open = false;
    this.gateView.position.set(maze.gate.x, 0, maze.gate.z);
    // 门在 z 不变的那面墙上（顺着 x 展开）时，整组转 90°
    this.gateView.rotation.y = maze.gate.axis === 'x' ? Math.PI / 2 : 0;
    this.door.color.setHex(0x2b4a5c);
    this.door.emissive.setHex(0x000000);
    this.door.emissiveIntensity = 0;
    this.lockNumber.visible = true;
    this.beam.opacity = 0;
  }

  update(dt: number, time: number): void {
    this.lidProgress.forEach((progress, i) => {
      if (!this.chests[i].open || progress >= 1) return;
      const next = Math.min(1, progress + dt / LID_SECONDS);
      this.lidProgress[i] = next;
      this.lids[i].rotation.x = LID_OPEN * next;
    });
    this.magnetViews.forEach((view, i) => {
      if (!this.magnets[i].taken) {
        view.position.y = 0.9 + Math.sin(time * 2 + i * 2.1) * 0.08;
        view.rotation.y = time * 1.5 + i;
      } else if (view.scale.x > 0.01) {
        view.scale.multiplyScalar(Math.max(0, 1 - dt * 9));
      } else {
        view.visible = false;
      }
    });
    // 没开的时候光柱是透明的（叠加混合，透明度 0 等于看不见）
    this.beam.opacity = this.gate.open ? 0.2 + Math.sin(time * 2.4) * 0.07 : 0;
    this.lockNumber.visible = !this.gate.open;
  }

  openChest(chest: Chest): void {
    chest.open = true;
  }

  takeMagnet(magnet: Magnet): void {
    magnet.taken = true;
  }

  openGate(): void {
    this.gate.open = true;
    this.door.color.setHex(0xbfffe9);
    this.door.emissive.setHex(0x4fd1a5);
    this.door.emissiveIntensity = 1.4;
  }

  /** (x, z) 这格是不是被道具占着（开过的箱子也还站在那儿） */
  occupied(x: number, z: number): boolean {
    const near = (item: { x: number; z: number }): boolean => Math.abs(item.x - x) < 0.6 && Math.abs(item.z - z) < 0.6;
    return this.chests.some(near) || this.magnets.some(near);
  }

  dispose(): void {
    for (const item of this.disposables) item.dispose();
  }

  private roomOf(gate: GateSpot): number {
    const along = Math.round((gate.middle - 4) / ROOM_PITCH);
    const across = gate.fixed === 0 ? 0 : MAZE_ROOMS - 1;
    const rx = gate.axis === 'z' ? across : along;
    const rz = gate.axis === 'z' ? along : across;
    return rz * MAZE_ROOMS + rx;
  }

  private track<T extends { dispose(): void }>(item: T): T {
    this.disposables.push(item);
    return item;
  }
}

/** 让一块四边形只贴图集里的某一格（格子编号见 Rules.atlasCell） */
function setCellUv(geometry: THREE.PlaneGeometry, cell: number): void {
  const uv = geometry.attributes.uv as THREE.BufferAttribute;
  const column = cell % ATLAS_COLUMNS;
  const row = Math.floor(cell / ATLAS_COLUMNS);
  // PlaneGeometry 的顶点依次是左上、右上、左下、右下；图集第 0 行在最上面（v 最高）
  const top = 1 - row / ATLAS_COLUMNS;
  const bottom = 1 - (row + 1) / ATLAS_COLUMNS;
  uv.setXY(0, column / ATLAS_COLUMNS, top);
  uv.setXY(1, (column + 1) / ATLAS_COLUMNS, top);
  uv.setXY(2, column / ATLAS_COLUMNS, bottom);
  uv.setXY(3, (column + 1) / ATLAS_COLUMNS, bottom);
}
