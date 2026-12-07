import * as THREE from 'three';
import {
  LANE_X,
  ROAD_HALF,
  RUN_LENGTH,
  type GateOp,
  type RunPlan,
} from './Rules';

export interface GateView {
  readonly group: THREE.Group;
  readonly film: THREE.Mesh;
  readonly filmMaterial: THREE.MeshBasicMaterial;
  readonly frameMaterial: THREE.MeshStandardMaterial;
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

/** 黄昏色板 */
const SKY_TOP = '#221842';
const SKY_MID = '#7c2f5e';
const SKY_LOW = '#e2655f';
const SKY_HORIZON = '#ffc48a';
const SAND = 0xc9825a;
const SAND_DARK = 0xa35f42;

/**
 * 静态场景：天空、沙漠、公路、护栏、路边景物、起点/终点转盘、门和钞票的池。
 * 车流在 GtFortune 里管理；这里只管不动的世界。
 */
export class Track {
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
  private readonly startArch: THREE.Group;
  private readonly pickupMaterials: THREE.Material[] = [];
  private readonly gatePostGeometry: THREE.BoxGeometry;
  private readonly gateBeamGeometry: THREE.BoxGeometry;
  private readonly gateFilmGeometry: THREE.PlaneGeometry;
  private readonly gateLabelGeometry: THREE.PlaneGeometry;
  private readonly glowTexture: THREE.Texture;
  private readonly labelCache = new Map<string, THREE.MeshBasicMaterial>();
  private garageSpin = 0;

  constructor(scene: THREE.Scene) {
    scene.add(this.group);
    scene.background = new THREE.Color(SKY_MID);
    scene.fog = new THREE.Fog(0xffb98a, 240, 980);

    // ---------- 灯光 ----------
    this.group.add(new THREE.HemisphereLight(0xffd6b0, 0x4a2a3a, 1.35));
    scene.add(new THREE.AmbientLight(0xffffff, 0.24));
    // 补光：从太阳的反方向压低阴影，让车漆、轮辐和侧裙在车尾视角也能看清
    const fillLight = new THREE.DirectionalLight(0xffc9b8, 0.55);
    fillLight.position.set(-38, 30, -34);
    scene.add(fillLight);
    this.sunLight = new THREE.DirectionalLight(0xffd2a0, 2.1);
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
    scene.add(this.sunLight, this.sunLight.target);

    // ---------- 天空 ----------
    this.glowTexture = this.makeGlowTexture();
    const skyTexture = this.makeSkyTexture();
    const skyGeometry = new THREE.SphereGeometry(1400, 24, 14);
    const skyMaterial = new THREE.MeshBasicMaterial({ map: skyTexture, side: THREE.BackSide, fog: false });
    const sky = new THREE.Mesh(skyGeometry, skyMaterial);
    this.track(skyGeometry, skyMaterial);
    this.group.add(sky);

    const sun = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: this.glowTexture, color: 0xffe6b0, transparent: true, opacity: 0.95, depthWrite: false, fog: false }),
    );
    sun.scale.setScalar(220);
    sun.position.set(160, 95, -1150);
    this.group.add(sun);

    for (let i = 0; i < 7; i++) {
      const cloud = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: this.glowTexture, color: 0xfff0e0, transparent: true, opacity: 0.26, depthWrite: false, fog: false }),
      );
      const side = i % 2 === 0 ? -1 : 1;
      cloud.position.set(side * (90 + i * 26), 120 + (i % 3) * 26, -380 - i * 150);
      cloud.scale.set(150 + i * 12, 42 + (i % 3) * 10, 1);
      this.group.add(cloud);
    }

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

    // 护栏：两条长条 + 顶上的暖色灯带 + 立柱
    this.buildGuardrails();

    // 远山、台地、仙人掌、棕榈、岩石、广告牌
    this.buildDesert();
    this.buildBillboards();

    // ---------- 起点与终点的转盘 ----------
    this.startTurntable = this.buildTurntable(0);
    this.finishTurntable = this.buildTurntable(-RUN_LENGTH - 6);
    this.group.add(this.startTurntable, this.finishTurntable);
    this.startArch = this.buildArch(-60, '发财公路', 0xffd45c);
    this.buildArch(-RUN_LENGTH + 2, '终点', 0xffcf6a, true);

    // ---------- 门和钞票的池 ----------
    this.gatePostGeometry = new THREE.BoxGeometry(0.2, 4.4, 0.26);
    this.gateBeamGeometry = new THREE.BoxGeometry(3.5, 0.26, 0.28);
    this.gateFilmGeometry = new THREE.PlaneGeometry(3.0, 4.0);
    this.gateLabelGeometry = new THREE.PlaneGeometry(3.1, 1.55);
    this.geometries.push(this.gatePostGeometry, this.gateBeamGeometry, this.gateFilmGeometry, this.gateLabelGeometry);

    const postGeometry = this.gatePostGeometry;
    const beamGeometry = this.gateBeamGeometry;
    for (let i = 0; i < 32; i++) {
      const filmMaterial = new THREE.MeshBasicMaterial({
        color: 0x3ddc97,
        transparent: true,
        opacity: 0.14,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      this.filmMaterials.push(filmMaterial);
      const frameMaterial = new THREE.MeshStandardMaterial({ color: 0x241c2e, metalness: 0.55, roughness: 0.4 });
      this.frameMaterials.push(frameMaterial);
      const group = new THREE.Group();
      const left = new THREE.Mesh(postGeometry, frameMaterial);
      left.position.set(-1.62, 2.2, 0);
      const right = new THREE.Mesh(postGeometry, frameMaterial);
      right.position.set(1.62, 2.2, 0);
      const beam = new THREE.Mesh(beamGeometry, frameMaterial);
      beam.position.set(0, 4.45, 0);
      const film = new THREE.Mesh(this.gateFilmGeometry, filmMaterial);
      film.position.set(0, 2.15, 0);
      const label = new THREE.Mesh(this.gateLabelGeometry, this.labelMaterial('×2', 'good'));
      label.position.set(0, 5.25, 0);
      label.renderOrder = 3;
      group.add(left, right, beam, film, label);
      group.visible = false;
      this.group.add(group);
      this.gates.push({
        group,
        film,
        filmMaterial,
        frameMaterial,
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

    // 钞票池
    const billGeometry = new THREE.BoxGeometry(0.95, 0.1, 0.55);
    const bandGeometry = new THREE.BoxGeometry(0.26, 0.13, 0.58);
    this.geometries.push(billGeometry, bandGeometry);
    const billMaterial = new THREE.MeshStandardMaterial({
      color: 0x3fbf5a,
      emissive: 0x1e7a34,
      emissiveIntensity: 0.6,
      roughness: 0.55,
      metalness: 0.1,
    });
    const bandMaterial = new THREE.MeshStandardMaterial({ color: 0xf3f0d8, roughness: 0.6 });
    this.pickupMaterials.push(billMaterial, bandMaterial);
    this.materials.push(billMaterial, bandMaterial);
    for (let i = 0; i < 26; i++) {
      const stack = new THREE.Group();
      for (let layer = 0; layer < 3; layer++) {
        const bill = new THREE.Mesh(billGeometry, billMaterial);
        bill.position.set((layer - 1) * 0.03, 0.28 + layer * 0.11, (layer - 1) * 0.02);
        bill.rotation.y = (layer - 1) * 0.06;
        stack.add(bill);
      }
      const band = new THREE.Mesh(bandGeometry, bandMaterial);
      band.position.set(0, 0.42, 0);
      stack.add(band);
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
        view.filmMaterial.color.setHex(op.tone === 'good' ? 0x3ddc97 : 0xff5d5d);
        view.filmMaterial.opacity = 0.2;
        const good = op.tone === 'good';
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

    for (const gate of this.gates) {
      if (!gate.active) continue;
      if (gate.group.position.z > -playerDistance + 8) {
        gate.group.visible = false;
        gate.active = false;
        continue;
      }
      if (gate.flash > 0) {
        gate.flash = Math.max(0, gate.flash - dt * 2.2);
        gate.filmMaterial.opacity = 0.2 + Math.sin(gate.flash * Math.PI) * 0.36;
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
    for (const texture of this.textures) texture.dispose();
    for (const geometry of this.geometries) geometry.dispose();
    for (const material of this.materials) material.dispose();
    for (const material of this.labelCache.values()) material.dispose();
    for (const material of this.filmMaterials) material.dispose();
    for (const material of this.frameMaterials) material.dispose();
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
      gradient.addColorStop(0.34, SKY_MID);
      gradient.addColorStop(0.58, SKY_LOW);
      gradient.addColorStop(0.76, SKY_HORIZON);
      gradient.addColorStop(1, '#ffe6c2');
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

  private makeRoadTexture(): THREE.Texture {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#2b2a31';
      ctx.fillRect(0, 0, 512, 512);
      // 细碎颗粒
      for (let i = 0; i < 900; i++) {
        const shade = 30 + Math.floor(Math.random() * 22);
        ctx.fillStyle = `rgba(${shade},${shade},${shade + 4},0.55)`;
        ctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
      }
      // 车道边线（世界 ±6.4m → 画布 22 / 490）
      ctx.fillStyle = '#f1e6cf';
      ctx.fillRect(20, 0, 5, 512);
      ctx.fillRect(487, 0, 5, 512);
      // 车道分隔虚线：三条
      for (const x of [139, 256, 373]) {
        ctx.fillStyle = '#efe4cc';
        for (let y = 0; y < 512; y += 128) ctx.fillRect(x - 2, y, 5, 64);
      }
      // 路肩
      ctx.fillStyle = 'rgba(90,64,52,0.55)';
      ctx.fillRect(0, 0, 18, 512);
      ctx.fillRect(494, 0, 18, 512);
    }
    const texture = new THREE.CanvasTexture(canvas);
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
      ctx.fillStyle = 'rgba(20, 14, 32, 0.9)';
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

  private buildGuardrails(): void {
    const railGeometry = new THREE.BoxGeometry(0.26, 0.42, ROAD_LENGTH);
    const glowGeometry = new THREE.BoxGeometry(0.1, 0.08, ROAD_LENGTH);
    this.geometries.push(railGeometry, glowGeometry);
    const railMaterial = new THREE.MeshStandardMaterial({ color: 0x4c4350, metalness: 0.5, roughness: 0.5 });
    const glowMaterial = new THREE.MeshBasicMaterial({ color: 0xffc46a });
    this.materials.push(railMaterial, glowMaterial);
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(railGeometry, railMaterial);
      rail.position.set(side * (ROAD_HALF + 0.16), 0.5, ROAD_CENTER_Z);
      rail.receiveShadow = true;
      this.group.add(rail);
      const glow = new THREE.Mesh(glowGeometry, glowMaterial);
      glow.position.set(side * (ROAD_HALF + 0.16), 0.73, ROAD_CENTER_Z);
      this.group.add(glow);
    }
    const postGeometry = new THREE.BoxGeometry(0.16, 1.05, 0.16);
    const postMaterial = new THREE.MeshStandardMaterial({ color: 0x352f3d, metalness: 0.5, roughness: 0.55 });
    this.geometries.push(postGeometry);
    this.materials.push(postMaterial);
    const count = Math.floor(ROAD_LENGTH / 18);
    const posts = new THREE.InstancedMesh(postGeometry, postMaterial, count * 2);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
      for (let side = 0; side < 2; side++) {
        dummy.position.set((side === 0 ? -1 : 1) * (ROAD_HALF + 0.16), 0.52, -18 * i + 20);
        dummy.updateMatrix();
        posts.setMatrixAt(i * 2 + side, dummy.matrix);
      }
    }
    posts.instanceMatrix.needsUpdate = true;
    this.group.add(posts);
  }

  private buildDesert(): void {
    const random = mulberry32(20261207);
    const dummy = new THREE.Object3D();

    // 远处的台地
    const mesaGeometry = new THREE.CylinderGeometry(0.72, 1, 1, 6);
    const mesaMaterial = new THREE.MeshStandardMaterial({ color: 0x8a4a42, roughness: 0.95 });
    this.geometries.push(mesaGeometry);
    this.materials.push(mesaMaterial);
    const mesas = new THREE.InstancedMesh(mesaGeometry, mesaMaterial, 16);
    for (let i = 0; i < 16; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const x = side * (70 + random() * 180);
      const z = 80 - random() * (RUN_LENGTH + 260);
      const height = 18 + random() * 44;
      const width = 26 + random() * 52;
      dummy.position.set(x, height / 2 - 1, z);
      dummy.scale.set(width, height, width * (0.7 + random() * 0.6));
      dummy.rotation.y = random() * Math.PI;
      dummy.updateMatrix();
      mesas.setMatrixAt(i, dummy.matrix);
    }
    mesas.instanceMatrix.needsUpdate = true;
    this.group.add(mesas);

    // 更远的山脊
    const ridgeGeometry = new THREE.ConeGeometry(1, 1, 5);
    const ridgeMaterial = new THREE.MeshStandardMaterial({ color: 0x6b3a52, roughness: 1 });
    this.geometries.push(ridgeGeometry);
    this.materials.push(ridgeMaterial);
    const ridges = new THREE.InstancedMesh(ridgeGeometry, ridgeMaterial, 12);
    for (let i = 0; i < 12; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      dummy.position.set(side * (220 + random() * 260), 24 + random() * 30, -260 - random() * (RUN_LENGTH + 400));
      dummy.scale.set(120 + random() * 130, 60 + random() * 60, 120 + random() * 90);
      dummy.rotation.y = random() * Math.PI;
      dummy.updateMatrix();
      ridges.setMatrixAt(i, dummy.matrix);
    }
    ridges.instanceMatrix.needsUpdate = true;
    this.group.add(ridges);

    // 岩石
    const rockGeometry = new THREE.DodecahedronGeometry(1, 0);
    const rockMaterial = new THREE.MeshStandardMaterial({ color: 0x7a4a3e, roughness: 0.95 });
    this.geometries.push(rockGeometry);
    this.materials.push(rockMaterial);
    const rocks = new THREE.InstancedMesh(rockGeometry, rockMaterial, 60);
    for (let i = 0; i < 60; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const x = side * (8.5 + random() * 26);
      const z = 40 - random() * (RUN_LENGTH + 180);
      const scale = 0.35 + random() * 1.5;
      dummy.position.set(x, scale * 0.45, z);
      dummy.scale.set(scale * (0.8 + random() * 0.8), scale * 0.72, scale);
      dummy.rotation.set(random() * Math.PI, random() * Math.PI, random() * Math.PI);
      dummy.updateMatrix();
      rocks.setMatrixAt(i, dummy.matrix);
    }
    rocks.instanceMatrix.needsUpdate = true;
    this.group.add(rocks);

    // 仙人掌：一根主干 + 两根手臂
    const cactusGeometry = new THREE.CylinderGeometry(0.18, 0.24, 1, 7);
    const cactusMaterial = new THREE.MeshStandardMaterial({ color: 0x3d7a4a, roughness: 0.8 });
    this.geometries.push(cactusGeometry);
    this.materials.push(cactusMaterial);
    const cactusCount = 30 * 3;
    const cacti = new THREE.InstancedMesh(cactusGeometry, cactusMaterial, cactusCount);
    for (let i = 0; i < 30; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const x = side * (10 + random() * 26);
      const z = 30 - random() * (RUN_LENGTH + 160);
      const height = 1.4 + random() * 2.2;
      const base = i * 3;
      dummy.position.set(x, height / 2, z);
      dummy.scale.set(1, height, 1);
      dummy.rotation.set(0, random() * Math.PI, 0);
      dummy.updateMatrix();
      cacti.setMatrixAt(base, dummy.matrix);
      dummy.position.set(x + 0.42, height * 0.62, z);
      dummy.scale.set(0.7, height * 0.42, 0.7);
      dummy.rotation.set(0, 0, -0.5);
      dummy.updateMatrix();
      cacti.setMatrixAt(base + 1, dummy.matrix);
      dummy.position.set(x - 0.38, height * 0.55, z);
      dummy.scale.set(0.65, height * 0.34, 0.65);
      dummy.rotation.set(0, 0, 0.6);
      dummy.updateMatrix();
      cacti.setMatrixAt(base + 2, dummy.matrix);
    }
    cacti.instanceMatrix.needsUpdate = true;
    this.group.add(cacti);

    // 棕榈树：树干实例 + 叶子实例
    const trunkGeometry = new THREE.CylinderGeometry(0.17, 0.3, 5.4, 7);
    const trunkMaterial = new THREE.MeshStandardMaterial({ color: 0x6a4a32, roughness: 0.9 });
    this.geometries.push(trunkGeometry);
    this.materials.push(trunkMaterial);
    const leafGeometry = new THREE.ConeGeometry(0.52, 2.6, 4);
    leafGeometry.translate(0, 1.3, 0);
    const leafMaterial = new THREE.MeshStandardMaterial({ color: 0x2f6b46, roughness: 0.8 });
    this.geometries.push(leafGeometry);
    this.materials.push(leafMaterial);
    const palms = 16;
    const trunks = new THREE.InstancedMesh(trunkGeometry, trunkMaterial, palms);
    const leaves = new THREE.InstancedMesh(leafGeometry, leafMaterial, palms * 7);
    for (let i = 0; i < palms; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const x = side * (9.5 + random() * 6);
      const z = -10 - (i / palms) * (RUN_LENGTH + 120) - random() * 20;
      dummy.position.set(x, 2.7, z);
      dummy.rotation.set(0, random() * Math.PI, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);
      const lean = (random() - 0.5) * 0.24;
      for (let leaf = 0; leaf < 7; leaf++) {
        const angle = (leaf / 7) * Math.PI * 2 + random() * 0.3;
        dummy.position.set(x, 5.3, z);
        dummy.rotation.set(0.95 + random() * 0.35, angle, lean);
        dummy.scale.set(1, 0.9 + random() * 0.4, 1);
        dummy.updateMatrix();
        leaves.setMatrixAt(i * 7 + leaf, dummy.matrix);
      }
    }
    trunks.instanceMatrix.needsUpdate = true;
    leaves.instanceMatrix.needsUpdate = true;
    this.group.add(trunks, leaves);
  }

  private buildBillboards(): void {
    const slogans = [
      { title: '身价翻倍', sub: '就在下一扇门', bg: '#3a1d4e', fg: '#ffd45c' },
      { title: '发财公路', sub: '限速：想多快就多快', bg: '#1d3a4e', fg: '#aef7ff' },
      { title: '下一站 · 首富', sub: '1500 米后见', bg: '#4e1d2f', fg: '#ffd9a0' },
      { title: '慢车让道', sub: '别跟钱过不去', bg: '#3a2a10', fg: '#ffe6a0' },
      { title: '过了这村', sub: '还有下一村', bg: '#243a20', fg: '#d8ffb0' },
      { title: '车库在等你', sub: '8 辆超跑 · 集齐算你狠', bg: '#2a1a3a', fg: '#ffd0f0' },
    ];
    const panelGeometry = new THREE.BoxGeometry(5.6, 2.8, 0.16);
    const postGeometry = new THREE.BoxGeometry(0.2, 4.4, 0.2);
    const postMaterial = new THREE.MeshStandardMaterial({ color: 0x3a3038, metalness: 0.4, roughness: 0.6 });
    this.geometries.push(panelGeometry, postGeometry);
    this.materials.push(postMaterial);
    slogans.forEach((slogan, index) => {
      const side = index % 2 === 0 ? -1 : 1;
      const group = new THREE.Group();
      const post = new THREE.Mesh(postGeometry, postMaterial);
      post.position.set(0, 2.2, 0);
      const panel = new THREE.Mesh(panelGeometry, new THREE.MeshStandardMaterial({ color: 0x1c1424, roughness: 0.7 }));
      panel.position.set(0, 5.2, 0);
      const texture = this.makeTextTexture(slogan.title, slogan.bg, slogan.fg, slogan.sub);
      const faceMaterial = new THREE.MeshBasicMaterial({ map: texture, transparent: true });
      this.materials.push(panel.material as THREE.Material, faceMaterial);
      const face = new THREE.Mesh(new THREE.PlaneGeometry(5.3, 2.55), faceMaterial);
      face.position.set(0, 5.2, 0.1);
      face.rotation.y = side === -1 ? Math.PI / 2 - 0.32 : -Math.PI / 2 + 0.32;
      group.add(post, panel, face);
      group.position.set(side * 12.8, 0, 60 - index * 260);
      this.group.add(group);
    });
  }

  private buildTurntable(z: number): THREE.Group {
    const group = new THREE.Group();
    const baseGeometry = new THREE.CylinderGeometry(4.3, 4.55, 0.32, 48);
    const baseMaterial = new THREE.MeshStandardMaterial({ color: 0x2a2230, metalness: 0.5, roughness: 0.45 });
    const rimGeometry = new THREE.TorusGeometry(4.3, 0.07, 8, 64);
    const rimMaterial = new THREE.MeshBasicMaterial({ color: 0xffcf6a });
    const discGeometry = new THREE.CylinderGeometry(3.7, 3.7, 0.06, 40);
    const discMaterial = new THREE.MeshStandardMaterial({ color: 0x3a2e3c, metalness: 0.4, roughness: 0.5 });
    this.geometries.push(baseGeometry, rimGeometry, discGeometry);
    this.materials.push(baseMaterial, rimMaterial, discMaterial);
    const base = new THREE.Mesh(baseGeometry, baseMaterial);
    base.position.y = 0.16;
    base.receiveShadow = true;
    const rim = new THREE.Mesh(rimGeometry, rimMaterial);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.32;
    const disc = new THREE.Mesh(discGeometry, discMaterial);
    disc.position.y = 0.35;
    disc.receiveShadow = true;
    group.add(base, rim, disc);
    group.position.set(0, 0, z);
    return group;
  }

  private buildArch(z: number, label: string, color: number, finish = false): THREE.Group {
    const group = new THREE.Group();
    const pillarGeometry = new THREE.BoxGeometry(0.55, 7.4, 0.55);
    const beamGeometry = new THREE.BoxGeometry(14.4, 0.7, 0.7);
    const pillarMaterial = new THREE.MeshStandardMaterial({ color: finish ? 0xd8b25c : 0x4a3a4a, metalness: 0.6, roughness: 0.35 });
    const beamMaterial = new THREE.MeshStandardMaterial({ color, metalness: 0.5, roughness: 0.4, emissive: color, emissiveIntensity: 0.18 });
    const labelMaterial = new THREE.MeshBasicMaterial({
      map: this.makeTextTexture(label, finish ? '#2a1a0a' : '#231a2e', finish ? '#ffe6a0' : '#ffe0a0', finish ? 'SALE · CASH · GLORY' : '1500 M'),
      transparent: true,
    });
    const labelGeometry = new THREE.PlaneGeometry(5.4, 2.7);
    this.geometries.push(pillarGeometry, beamGeometry, labelGeometry);
    this.materials.push(pillarMaterial, beamMaterial, labelMaterial);
    for (const side of [-1, 1]) {
      const pillar = new THREE.Mesh(pillarGeometry, pillarMaterial);
      pillar.position.set(side * 7.15, 3.7, 0);
      pillar.castShadow = true;
      group.add(pillar);
    }
    const beam = new THREE.Mesh(beamGeometry, beamMaterial);
    beam.position.set(0, 7.6, 0);
    beam.castShadow = true;
    const labelMesh = new THREE.Mesh(labelGeometry, labelMaterial);
    labelMesh.position.set(0, 6.1, 0.38);
    group.add(beam, labelMesh);
    group.position.set(0, 0, z);
    this.group.add(group);
    return group;
  }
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
