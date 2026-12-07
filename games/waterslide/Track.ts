import * as THREE from 'three';
import {
  createSlidePath,
  JUMP_ZONE_FROM,
  JUMP_ZONE_TO,
  PATH_STEP,
  SHORTCUT_LEAD,
  type PathSample,
  type TrackPath,
} from './Path';
import { fullProfile, surfaceHeight, WATER_FILM_LIFT, WATER_FILM_X, wallPoint } from './Profile';

/** 滑道纹理沿纵向重复一次的长度（米） */
const TEXTURE_LENGTH = 26;

/** 滑道上某一处的位置和朝向 */
export interface TrackFrame {
  readonly point: THREE.Vector3;
  readonly tangent: THREE.Vector3;
  /** 水平向左 */
  readonly side: THREE.Vector3;
  /** 没有倾斜时的法线 */
  readonly up: THREE.Vector3;
  /** 按倾角倾斜之后的左方向和法线：横截面上的点都用这两个向量摆放 */
  readonly bankSide: THREE.Vector3;
  readonly bankUp: THREE.Vector3;
  bank: number;
  width: number;
}

export function createTrackFrame(): TrackFrame {
  return {
    point: new THREE.Vector3(),
    tangent: new THREE.Vector3(),
    side: new THREE.Vector3(),
    up: new THREE.Vector3(),
    bankSide: new THREE.Vector3(),
    bankUp: new THREE.Vector3(),
    bank: 0,
    width: 1,
  };
}

/** 一处可以抄近道的螺旋环 */
export interface ShortcutZone {
  /** 从外侧沿口冲出去能落到出口直道的里程范围 */
  readonly from: number;
  readonly to: number;
  /** 环起点的里程 */
  readonly loopStart: number;
  /** 外侧是哪一边：1 左沿，-1 右沿 */
  readonly outer: number;
}

/** 一处起跳区：在这里起跳会直接飞过螺旋环 */
export interface JumpZone {
  readonly from: number;
  readonly to: number;
  readonly loopIndex: number;
}

/**
 * 一条从高处盘旋而下、最终滑进海岛的水滑道。
 *
 * 截面是「大碗 + 两侧急墙」：碗底好滑，急墙把人往回挡，墙顶的沿口又是可以冲出去的起飞点。
 * 中心线和截面都来自纯数学模块，网格只是把它们铺成三角形。
 */
export class Track {
  readonly path: TrackPath = createSlidePath();
  readonly group = new THREE.Group();
  /** 终点线里程：终点门和冲线判定都用它 */
  readonly finishDistance = this.path.length - 45;
  readonly shortcutZones: readonly ShortcutZone[];
  readonly jumpZones: readonly JumpZone[];

  private readonly flumeTexture: THREE.Texture;
  private readonly waterTexture: THREE.Texture;
  private readonly arrowTexture: THREE.Texture;
  private readonly chevronTexture: THREE.Texture;
  private readonly disposables: { dispose(): void }[] = [];
  private readonly sample: PathSample = { x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0, bank: 0, width: 1 };

  constructor() {
    this.flumeTexture = makeFlumeTexture();
    this.waterTexture = makeWaterTexture();
    this.arrowTexture = makeArrowTexture();
    this.chevronTexture = makeWallChevronTexture();
    this.disposables.push(this.flumeTexture, this.waterTexture, this.arrowTexture, this.chevronTexture);

    const { path } = this;
    this.shortcutZones = path.loopStarts.map((loopStart, i) => ({
      from: loopStart - SHORTCUT_LEAD,
      to: loopStart,
      loopStart,
      // 左环的外侧是右沿
      outer: path.loopTurns[i] > 0 ? -1 : 1,
    }));
    this.jumpZones = path.loopStarts.map((loopStart, loopIndex) => ({
      from: loopStart - JUMP_ZONE_FROM,
      to: loopStart - JUMP_ZONE_TO,
      loopIndex,
    }));

    this.group.add(this.buildFlume(), this.buildWaterFilm(), this.buildFinishStripe(), this.buildZoneMarkers());
  }

  /** 取某一里程处的位置和朝向 */
  frameAt(distance: number, out: TrackFrame): TrackFrame {
    const sample = this.path.at(distance, this.sample);
    out.point.set(sample.x, sample.y, sample.z);
    out.tangent.set(sample.tx, sample.ty, sample.tz);
    out.side.set(sample.tz, 0, -sample.tx).normalize();
    out.up.crossVectors(out.tangent, out.side).normalize();
    const cos = Math.cos(sample.bank);
    const sin = Math.sin(sample.bank);
    out.bankSide.copy(out.side).multiplyScalar(cos).addScaledVector(out.up, -sin);
    out.bankUp.copy(out.up).multiplyScalar(cos).addScaledVector(out.side, sin);
    out.bank = sample.bank;
    out.width = sample.width;
    return out;
  }

  /** 水膜和标记往后流，做出滑行的感觉 */
  animate(dt: number): void {
    this.waterTexture.offset.y = (this.waterTexture.offset.y - dt * 0.9) % 1;
    this.flumeTexture.offset.y = (this.flumeTexture.offset.y - dt * 0.025) % 1;
    this.arrowTexture.offset.y = (this.arrowTexture.offset.y - dt * 1.6) % 1;
    this.chevronTexture.offset.y = (this.chevronTexture.offset.y - dt * 1.2) % 1;
  }

  dispose(): void {
    for (const item of this.disposables) item.dispose();
  }

  /** 所有截面所在的采样下标：每 2 米一圈（弯道半径最小 24 米，2 米的弦只差 2 厘米），断道的起跳点和接回点各补一圈 */
  private ringIndices(): number[] {
    const set = new Set<number>();
    for (let i = 0; i < this.path.count; i += 4) set.add(i);
    for (const kicker of this.path.kickers) {
      set.add(Math.round(kicker.launch / PATH_STEP));
      set.add(Math.round((kicker.launch + kicker.gap) / PATH_STEP));
    }
    return [...set].sort((a, b) => a - b);
  }

  /** 碗底 + 急墙的管状网格；断道的缺口里不放三角形 */
  private buildFlume(): THREE.Mesh {
    const { path } = this;
    const profile = fullProfile();
    const { points, count, halfCount } = profile;
    const rings = this.ringIndices();
    const vertices = rings.length * count;
    const positions = new Float32Array(vertices * 3);
    const uvs = new Float32Array(vertices * 2);
    const frame = new Float64Array(6);

    for (let r = 0; r < rings.length; r++) {
      const index = rings[r];
      bankFrame(path, index, frame);
      const base = index * 3;
      const px = path.positions[base];
      const py = path.positions[base + 1];
      const pz = path.positions[base + 2];
      const width = path.widths[index];
      for (let j = 0; j < count; j++) {
        const x = points[j * 2] * width;
        const y = points[j * 2 + 1];
        const vertex = r * count + j;
        positions[vertex * 3] = px + frame[0] * x + frame[3] * y;
        positions[vertex * 3 + 1] = py + frame[1] * x + frame[4] * y;
        positions[vertex * 3 + 2] = pz + frame[2] * x + frame[5] * y;
        uvs[vertex * 2] = profileU(j, count, halfCount);
        uvs[vertex * 2 + 1] = (index * PATH_STEP) / TEXTURE_LENGTH;
      }
    }

    const indices: number[] = [];
    for (let r = 0; r + 1 < rings.length; r++) {
      const middle = ((rings[r] + rings[r + 1]) * PATH_STEP) / 2;
      if (!path.isSolid(middle)) continue;
      for (let j = 0; j < count; j++) {
        // 截面是闭合的，最后一段接回第一个点
        const next = (j + 1) % count;
        const a = r * count + j;
        const b = r * count + next;
        const c = (r + 1) * count + j;
        const d = (r + 1) * count + next;
        indices.push(a, c, b, b, c, d);
      }
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    const material = new THREE.MeshStandardMaterial({
      map: this.flumeTexture,
      roughness: 0.32,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });
    this.disposables.push(geometry, material);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.receiveShadow = true;
    return mesh;
  }

  /** 贴着碗底的一层流动的水 */
  private buildWaterFilm(): THREE.Mesh {
    const { path } = this;
    const columns = WATER_FILM_X.length;
    const rings = this.ringIndices();
    const vertices = rings.length * columns;
    const positions = new Float32Array(vertices * 3);
    const uvs = new Float32Array(vertices * 2);
    const frame = new Float64Array(6);

    for (let r = 0; r < rings.length; r++) {
      const index = rings[r];
      bankFrame(path, index, frame);
      const base = index * 3;
      const width = path.widths[index];
      for (let k = 0; k < columns; k++) {
        const x = WATER_FILM_X[k];
        const vertex = r * columns + k;
        positions[vertex * 3] = path.positions[base] + frame[0] * x * width + frame[3] * (surfaceHeight(x) + WATER_FILM_LIFT);
        positions[vertex * 3 + 1] = path.positions[base + 1] + frame[1] * x * width + frame[4] * (surfaceHeight(x) + WATER_FILM_LIFT);
        positions[vertex * 3 + 2] = path.positions[base + 2] + frame[2] * x * width + frame[5] * (surfaceHeight(x) + WATER_FILM_LIFT);
        uvs[vertex * 2] = k / (columns - 1);
        uvs[vertex * 2 + 1] = (index * PATH_STEP) / 9;
      }
    }

    const indices: number[] = [];
    for (let r = 0; r + 1 < rings.length; r++) {
      const middle = ((rings[r] + rings[r + 1]) * PATH_STEP) / 2;
      if (!path.isSolid(middle)) continue;
      for (let k = 0; k < columns - 1; k++) {
        const a = r * columns + k;
        const b = a + 1;
        const c = (r + 1) * columns + k;
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geometry.setIndex(indices);
    geometry.computeBoundingSphere();
    const material = new THREE.MeshStandardMaterial({
      color: 0x49d2f2,
      map: this.waterTexture,
      transparent: true,
      opacity: 0.5,
      roughness: 0.1,
      metalness: 0.05,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    this.disposables.push(geometry, material);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.renderOrder = 1;
    return mesh;
  }

  /** 终点线的黑白格 */
  private buildFinishStripe(): THREE.Mesh {
    const texture = makeCheckerTexture();
    this.disposables.push(texture);
    const material = new THREE.MeshBasicMaterial({
      map: texture,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    });
    this.disposables.push(material);
    return this.buildBand(this.finishDistance - 1.8, this.finishDistance + 1.8, 4.6, material, 0.06);
  }

  /** 抄近道区：外沿上滚动的箭头，加一块起跳区 */
  private buildZoneMarkers(): THREE.Group {
    const group = new THREE.Group();

    const chevronMaterial = new THREE.MeshBasicMaterial({
      map: this.chevronTexture,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    });
    this.disposables.push(chevronMaterial);
    for (const zone of this.shortcutZones) {
      group.add(this.buildWallRibbon(zone.from, zone.to - 2, zone.outer, chevronMaterial));
    }

    const arrowMaterial = new THREE.MeshBasicMaterial({
      map: this.arrowTexture,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    });
    this.disposables.push(arrowMaterial);
    for (const zone of this.jumpZones) {
      group.add(this.buildBand(zone.from, zone.to, 4.2, arrowMaterial, 0.06));
    }
    return group;
  }

  /** 沿碗底铺一条带子（从 from 到 to 里程，横向 -half 到 half），贴着滑道面抬高 lift */
  private buildBand(from: number, to: number, half: number, material: THREE.Material, lift: number): THREE.Mesh {
    const columns = 15;
    const segments = 4;
    const positions = new Float32Array((segments + 1) * columns * 3);
    const uvs = new Float32Array((segments + 1) * columns * 2);
    const frame = createTrackFrame();

    for (let r = 0; r <= segments; r++) {
      this.frameAt(from + ((to - from) * r) / segments, frame);
      for (let k = 0; k < columns; k++) {
        const x = -half + (2 * half * k) / (columns - 1);
        const vertex = r * columns + k;
        const height = surfaceHeight(x / frame.width) + lift;
        positions[vertex * 3] = frame.point.x + frame.bankSide.x * x + frame.bankUp.x * height;
        positions[vertex * 3 + 1] = frame.point.y + frame.bankSide.y * x + frame.bankUp.y * height;
        positions[vertex * 3 + 2] = frame.point.z + frame.bankSide.z * x + frame.bankUp.z * height;
        uvs[vertex * 2] = k / (columns - 1);
        uvs[vertex * 2 + 1] = r / segments;
      }
    }

    const indices: number[] = [];
    for (let r = 0; r < segments; r++) {
      for (let k = 0; k < columns - 1; k++) {
        const a = r * columns + k;
        const b = a + 1;
        const c = (r + 1) * columns + k;
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geometry.setIndex(indices);
    geometry.computeBoundingSphere();
    this.disposables.push(geometry);
    return new THREE.Mesh(geometry, material);
  }

  /** 沿一侧急墙的外沿铺一条带子，从墙的中段铺到沿口上面 */
  private buildWallRibbon(from: number, to: number, sideSign: number, material: THREE.Material): THREE.Mesh {
    const angles = [28, 44, 60, 68].map((degree) => (degree * Math.PI) / 180);
    const columns = angles.length;
    const segments = Math.max(2, Math.round(to - from));
    const positions = new Float32Array((segments + 1) * columns * 3);
    const uvs = new Float32Array((segments + 1) * columns * 2);
    const frame = createTrackFrame();
    const point = { x: 0, y: 0 };

    for (let r = 0; r <= segments; r++) {
      this.frameAt(from + (to - from) * (r / segments), frame);
      for (let k = 0; k < columns; k++) {
        // 贴在墙的外侧上方一点，避免和墙面闪
        wallPoint(angles[k], point);
        const x = sideSign * (point.x + 0.03 * Math.sin(angles[k]));
        const y = point.y - 0.03 * Math.cos(angles[k]);
        const vertex = r * columns + k;
        positions[vertex * 3] = frame.point.x + frame.bankSide.x * x * frame.width + frame.bankUp.x * y;
        positions[vertex * 3 + 1] = frame.point.y + frame.bankSide.y * x * frame.width + frame.bankUp.y * y;
        positions[vertex * 3 + 2] = frame.point.z + frame.bankSide.z * x * frame.width + frame.bankUp.z * y;
        uvs[vertex * 2] = k / (columns - 1);
        uvs[vertex * 2 + 1] = (r / segments) * ((to - from) / 3.2);
      }
    }

    const indices: number[] = [];
    for (let r = 0; r < segments; r++) {
      for (let k = 0; k < columns - 1; k++) {
        const a = r * columns + k;
        const b = a + 1;
        const c = (r + 1) * columns + k;
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geometry.setIndex(indices);
    geometry.computeBoundingSphere();
    this.disposables.push(geometry);
    return new THREE.Mesh(geometry, material);
  }
}

/** 第 index 个采样倾斜后的左方向（out[0..2]）和法线（out[3..5]） */
function bankFrame(path: TrackPath, index: number, out: Float64Array): void {
  const base = index * 3;
  const tx = path.tangents[base];
  const ty = path.tangents[base + 1];
  const tz = path.tangents[base + 2];
  const horizontal = Math.hypot(tx, tz) || 1;
  // 水平向左，再叉出法线
  const sx = tz / horizontal;
  const sz = -tx / horizontal;
  const ux = ty * sz;
  const uy = tz * sx - tx * sz;
  const uz = -ty * sx;
  const cos = Math.cos(path.banks[index]);
  const sin = Math.sin(path.banks[index]);
  out[0] = sx * cos - ux * sin;
  out[1] = -uy * sin;
  out[2] = sz * cos - uz * sin;
  out[3] = ux * cos + sx * sin;
  out[4] = uy * cos;
  out[5] = uz * cos + sz * sin;
}

/** 截面第 j 个点对应纹理的横向坐标：左外壁 0，碗底中心 0.5，右外壁 1，船底用 0（外壳色） */
function profileU(j: number, count: number, halfCount: number): number {
  const center = halfCount - 1;
  if (j < center) return 0.5 * (1 - (center - j) / center);
  if (j < count - 3) return 0.5 * (1 + (j - center) / center);
  return 0;
}

/**
 * 滑道纹理：横向是外壳白 → 沿口白边 → 深蓝的墙 → 浅蓝的碗底 → 中心最浅；
 * 纵向画了顺着滑道流动的白色水纹和两道横向浪花。
 */
function makeFlumeTexture(): THREE.CanvasTexture {
  const width = 256;
  const height = 512;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const gradient = ctx.createLinearGradient(0, 0, width, 0);
    // 半截面里沿口是第 10 个点（共 17 个），对应横向坐标 0.5 × (1 - 10/16)
    gradient.addColorStop(0, '#ffffff');
    gradient.addColorStop(0.11, '#e6f4ff');
    gradient.addColorStop(0.12, '#ffffff');
    gradient.addColorStop(0.2, '#ffffff');
    gradient.addColorStop(0.24, '#0d7ac8');
    gradient.addColorStop(0.31, '#2bb0e8');
    gradient.addColorStop(0.38, '#5ed4f6');
    gradient.addColorStop(0.5, '#a6f0ff');
    gradient.addColorStop(0.62, '#5ed4f6');
    gradient.addColorStop(0.69, '#2bb0e8');
    gradient.addColorStop(0.76, '#0d7ac8');
    gradient.addColorStop(0.8, '#ffffff');
    gradient.addColorStop(0.88, '#ffffff');
    gradient.addColorStop(0.89, '#e6f4ff');
    gradient.addColorStop(1, '#ffffff');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);

    // 只在碗底和内壁上画水纹，白色包边保持干净
    ctx.save();
    ctx.beginPath();
    ctx.rect(width * 0.215, 0, width * 0.57, height);
    ctx.clip();

    // 顺着滑道方向流动的浅色水纹
    ctx.lineCap = 'round';
    for (let i = 0; i < 14; i++) {
      const x = width * 0.24 + (i * width * 0.52) / 13;
      ctx.strokeStyle = i % 3 === 0 ? 'rgba(255,255,255,0.3)' : 'rgba(220,250,255,0.2)';
      ctx.lineWidth = 3 + (i % 3) * 2;
      ctx.beginPath();
      for (let y = 0; y <= height; y += 8) {
        const px = x + Math.sin(y / 38 + i * 1.7) * 6;
        if (y === 0) ctx.moveTo(px, y);
        else ctx.lineTo(px, y);
      }
      ctx.stroke();
    }

    // 横向的大波浪
    for (let band = 0; band < 2; band++) {
      const baseY = 120 + band * 250;
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 11;
      ctx.beginPath();
      for (let x = 0; x <= width; x += 6) {
        const y = baseY + Math.sin(x / 40 + band * 1.4) * 14;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    // 小星星一样的亮斑
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (let i = 0; i < 18; i++) {
      const x = width * 0.26 + ((i * 137) % (width * 0.48));
      const y = 20 + ((i * 223) % (height - 40));
      ctx.beginPath();
      ctx.arc(x, y, 1.6 + (i % 3), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** 可平铺的水面纹理，白色泡沫顺着滑道往后跑 */
function makeWaterTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#8feaff';
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = 'rgba(255,255,255,0.66)';
    ctx.lineCap = 'round';
    for (let row = 0; row < 10; row++) {
      ctx.lineWidth = 2 + (row % 3);
      ctx.beginPath();
      for (let x = 0; x <= size; x += 5) {
        const y = row * 25.6 + Math.sin(x / 22 + row * 1.9) * 5;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    for (let i = 0; i < 60; i++) {
      const x = (i * 71) % size;
      const y = (i * 113) % size;
      ctx.fillStyle = `rgba(255,255,255,${0.2 + (i % 4) * 0.1})`;
      ctx.beginPath();
      ctx.arc(x, y, 1.4 + (i % 3), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** 终点线的黑白格 */
function makeCheckerTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const cell = 32;
    for (let y = 0; y < 2; y++) {
      for (let x = 0; x < 8; x++) {
        ctx.fillStyle = (x + y) % 2 === 0 ? '#ffffff' : '#173a5e';
        ctx.fillRect(x * cell, y * cell, cell, cell);
      }
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(2, 1);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** 起跳区：黄底黑色箭头，指向前进方向 */
function makeArrowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#ffd23f';
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = '#173a5e';
    // 两个朝上的箭头（纹理的上方就是前进方向）
    for (const baseY of [104, 44]) {
      ctx.beginPath();
      ctx.moveTo(64, baseY - 34);
      ctx.lineTo(106, baseY);
      ctx.lineTo(82, baseY);
      ctx.lineTo(82, baseY + 14);
      ctx.lineTo(46, baseY + 14);
      ctx.lineTo(46, baseY);
      ctx.lineTo(22, baseY);
      ctx.closePath();
      ctx.fill();
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(2, 3);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** 抄近道区的外沿：橙色底白色箭头，指向沿口上方 */
function makeWallChevronTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#ff8a2b';
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    // 朝右的人字纹（纹理的右方就是沿口）
    for (const baseX of [16, 48]) {
      ctx.beginPath();
      ctx.moveTo(baseX - 10, 8);
      ctx.lineTo(baseX + 8, 32);
      ctx.lineTo(baseX - 10, 56);
      ctx.stroke();
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
