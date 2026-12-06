import * as THREE from 'three';

/** 可滑行区域的半宽：游泳圈的横向位置 -1 到 1 对应这条宽度 */
export const TRACK_HALF_WIDTH = 3.8;

/** 滑道墙面最外沿的半宽，比可滑行区域宽出一圈 */
const WALL_HALF_WIDTH = 5.15;

/** 水面相对滑道基准线的高度 */
export const WATER_SURFACE = -0.05;

/** 滑道某一处的位置和朝向。side 指向左侧，up 是滑道的法线，tangent 是前进方向 */
export interface TrackFrame {
  readonly point: THREE.Vector3;
  readonly side: THREE.Vector3;
  readonly up: THREE.Vector3;
  readonly tangent: THREE.Vector3;
}

const WORLD_UP = new THREE.Vector3(0, 1, 0);

/**
 * 一条从高处盘旋而下的水滑道。
 *
 * 截面是半管形：中间是浅浅的水槽，两侧的墙一路向上收，像水上乐园里的巨型滑道。
 * 引擎只关心三个量：曲线上的位置、处的切线，以及贴着水面的横向偏移。
 */
export class Track {
  readonly curve: THREE.CatmullRomCurve3;
  readonly length: number;
  readonly group = new THREE.Group();
  readonly endFrame: TrackFrame;

  private readonly waterTexture: THREE.Texture;
  private readonly flumeTexture: THREE.Texture;
  private readonly disposables: { dispose(): void }[] = [];

  constructor() {
    const points: THREE.Vector3[] = [];
    const controlPoints = 52;
    for (let i = 0; i <= controlPoints; i++) {
      const t = i / controlPoints;
      // 左右大摆 + 小摆，纵向一路向下，中间再压两段陡坡；整条道接近 1200 米
      points.push(
        new THREE.Vector3(
          Math.sin(t * Math.PI * 4.6) * 22 + Math.sin(t * Math.PI * 11.3) * 4.5,
          40 - t * 90 + Math.sin(t * Math.PI * 3.2) * 2.4 - Math.max(0, Math.sin(t * Math.PI * 9)) * 2.0,
          14 - t * 1160,
        ),
      );
    }

    this.curve = new THREE.CatmullRomCurve3(points, false, 'catmullrom', 0.4);
    this.length = this.curve.getLength();
    this.endFrame = this.frameAt(1);
    this.flumeTexture = makeFlumeTexture();
    this.waterTexture = makeWaterTexture();
    this.disposables.push(this.flumeTexture, this.waterTexture);

    this.group.add(this.buildFlume(), this.buildWaterRibbon(), this.buildRims(), this.buildFinishStripe());
  }

  /** 取滑道上 t（0 到 1）处的位置和朝向 */
  frameAt(t: number): TrackFrame {
    const clamped = THREE.MathUtils.clamp(t, 0, 1);
    const point = this.curve.getPointAt(clamped);
    const tangent = this.curve.getTangentAt(clamped).normalize();
    // 世界向上 × 前进方向 = 左侧；这两个向量和切线构成一组正交基
    const side = new THREE.Vector3().crossVectors(WORLD_UP, tangent).normalize();
    const up = new THREE.Vector3().crossVectors(tangent, side).normalize();
    return { point, side, up, tangent };
  }

  /**
   * 滑道表面某一点的世界坐标。
   * @param lateral 横向位置，-1 到 1 为可滑行区域，超出就是撞墙 / 掉出去
   * @param height 离开水面的高度，跳跃时用
   */
  positionAt(t: number, lateral: number, height: number, out = new THREE.Vector3()): THREE.Vector3 {
    const frame = this.frameAt(t);
    return out
      .copy(frame.point)
      .addScaledVector(frame.side, lateral * TRACK_HALF_WIDTH)
      .addScaledVector(frame.up, height + WATER_SURFACE);
  }

  /** 水面纹理往后流，做出滑行的感觉 */
  animate(dt: number): void {
    this.waterTexture.offset.y = (this.waterTexture.offset.y - dt * 0.75) % 1;
    this.flumeTexture.offset.y = (this.flumeTexture.offset.y - dt * 0.02) % 1;
  }

  dispose(): void {
    for (const item of this.disposables) item.dispose();
  }

  /** 半管形滑道：中间水槽 + 两侧高高卷起的墙 */
  private buildFlume(): THREE.Mesh {
    const rings = 900;
    // (横向偏移, 高度)。基准线 y=0 是水面，槽底在水面下方，墙沿一路升到 2.7 米。
    const profile: ReadonlyArray<readonly [number, number]> = [
      [-WALL_HALF_WIDTH, 2.72],
      [-5.0, 2.48],
      [-4.78, 2.08],
      [-4.54, 1.56],
      [-4.3, 1.0],
      [-4.08, 0.46],
      [-3.9, 0.06],
      [-3.66, -0.3],
      [-2.95, -0.58],
      [-1.7, -0.72],
      [0, -0.76],
      [1.7, -0.72],
      [2.95, -0.58],
      [3.66, -0.3],
      [3.9, 0.06],
      [4.08, 0.46],
      [4.3, 1.0],
      [4.54, 1.56],
      [4.78, 2.08],
      [5.0, 2.48],
      [WALL_HALF_WIDTH, 2.72],
    ];
    const count = profile.length;
    const positions = new Float32Array((rings + 1) * count * 3);
    const uvs = new Float32Array((rings + 1) * count * 2);
    const indices: number[] = [];
    const point = new THREE.Vector3();

    for (let i = 0; i <= rings; i++) {
      const t = i / rings;
      const frame = this.frameAt(t);
      for (let j = 0; j < count; j++) {
        const [x, y] = profile[j];
        point
          .copy(frame.point)
          .addScaledVector(frame.side, x)
          .addScaledVector(frame.up, y);
        const index = (i * count + j) * 3;
        positions[index] = point.x;
        positions[index + 1] = point.y;
        positions[index + 2] = point.z;
        uvs[(i * count + j) * 2] = j / (count - 1);
        uvs[(i * count + j) * 2 + 1] = (t * this.length) / 26;
      }
    }
    for (let i = 0; i < rings; i++) {
      for (let j = 0; j < count - 1; j++) {
        const a = i * count + j;
        const b = a + 1;
        const c = (i + 1) * count + j;
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const material = new THREE.MeshStandardMaterial({
      map: this.flumeTexture,
      roughness: 0.3,
      metalness: 0.02,
      side: THREE.DoubleSide,
      emissive: 0x0a4f8a,
      emissiveIntensity: 0.12,
    });
    this.disposables.push(geometry, material);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.receiveShadow = true;
    return mesh;
  }

  /** 槽底的一层流动的水 */
  private buildWaterRibbon(): THREE.Mesh {
    const rings = 900;
    const positions = new Float32Array((rings + 1) * 2 * 3);
    const uvs = new Float32Array((rings + 1) * 2 * 2);
    const indices: number[] = [];
    const point = new THREE.Vector3();

    for (let i = 0; i <= rings; i++) {
      const t = i / rings;
      const frame = this.frameAt(t);
      for (let side = 0; side < 2; side++) {
        point
          .copy(frame.point)
          .addScaledVector(frame.side, (side === 0 ? -1 : 1) * 3.86)
          .addScaledVector(frame.up, WATER_SURFACE);
        const p = (i * 2 + side) * 3;
        positions[p] = point.x;
        positions[p + 1] = point.y;
        positions[p + 2] = point.z;
        uvs[(i * 2 + side) * 2] = side;
        uvs[(i * 2 + side) * 2 + 1] = (t * this.length) / 9;
      }
    }
    for (let i = 0; i < rings; i++) {
      const a = i * 2;
      indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geometry.setIndex(indices);
    const material = new THREE.MeshStandardMaterial({
      color: 0x2bb8dc,
      map: this.waterTexture,
      transparent: true,
      opacity: 0.72,
      roughness: 0.14,
      metalness: 0.08,
      depthWrite: false,
      side: THREE.DoubleSide,
      emissive: 0x0a6f96,
      emissiveIntensity: 0.15,
    });
    this.disposables.push(geometry, material);
    return new THREE.Mesh(geometry, material);
  }

  /** 墙顶的白色圆边，像充气滑道一样有一圈亮边 */
  private buildRims(): THREE.Group {
    const group = new THREE.Group();
    const material = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.4,
      metalness: 0.02,
      emissive: 0x6fd8ff,
      emissiveIntensity: 0.1,
    });
    this.disposables.push(material);

    for (const sign of [-1, 1]) {
      const points: THREE.Vector3[] = [];
      const samples = 160;
      for (let i = 0; i <= samples; i++) {
        const frame = this.frameAt(i / samples);
        points.push(
          frame.point
            .clone()
            .addScaledVector(frame.side, sign * (WALL_HALF_WIDTH - 0.06))
            .addScaledVector(frame.up, 2.76),
        );
      }
      const curve = new THREE.CatmullRomCurve3(points, false, 'catmullrom', 0.2);
      const geometry = new THREE.TubeGeometry(curve, 480, 0.085, 7, false);
      this.disposables.push(geometry);
      const rim = new THREE.Mesh(geometry, material);
      rim.castShadow = false;
      group.add(rim);
    }
    return group;
  }

  /** 终点前的黑白格，给冲线一个明确的视觉信号 */
  private buildFinishStripe(): THREE.Mesh {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const context = canvas.getContext('2d');
    if (context) {
      const cell = 32;
      for (let y = 0; y < 2; y++) {
        for (let x = 0; x < 8; x++) {
          context.fillStyle = (x + y) % 2 === 0 ? '#ffffff' : '#173a5e';
          context.fillRect(x * cell, y * cell, cell, cell);
        }
      }
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    texture.repeat.set(2, 1);
    this.disposables.push(texture);

    const t = 0.985;
    const frame = this.frameAt(t);
    const half = TRACK_HALF_WIDTH + 0.1;
    const length = 3.4;
    const positions = new Float32Array([
      -half, 0, 0,
      half, 0, 0,
      half, 0, length,
      -half, 0, length,
    ]);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2));
    geometry.setIndex([0, 1, 2, 0, 2, 3]);
    const material = new THREE.MeshBasicMaterial({ map: texture, side: THREE.DoubleSide, transparent: true });
    this.disposables.push(geometry, material);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.copy(frame.point).addScaledVector(frame.up, WATER_SURFACE + 0.03);
    const basis = new THREE.Matrix4().makeBasis(frame.side, frame.up, frame.tangent);
    mesh.quaternion.setFromRotationMatrix(basis);
    return mesh;
  }
}

/** 滑道表面的蓝白波浪纹理：底色渐变、白色波浪带和星星 */
function makeFlumeTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const gradient = ctx.createLinearGradient(0, 0, size, 0);
    gradient.addColorStop(0, '#0759a8');
    gradient.addColorStop(0.14, '#128fd8');
    gradient.addColorStop(0.5, '#2fc0f2');
    gradient.addColorStop(0.86, '#128fd8');
    gradient.addColorStop(1, '#0759a8');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);

    // 顺着滑道方向流动的浅色水纹
    ctx.lineCap = 'round';
    for (let i = 0; i < 16; i++) {
      const x = 18 + i * 32;
      ctx.strokeStyle = i % 3 === 0 ? 'rgba(255,255,255,0.2)' : 'rgba(160,238,255,0.18)';
      ctx.lineWidth = 5 + (i % 3) * 3;
      ctx.beginPath();
      for (let y = 0; y <= size; y += 8) {
        const px = x + Math.sin(y / 34 + i * 1.7) * 13;
        if (y === 0) ctx.moveTo(px, y);
        else ctx.lineTo(px, y);
      }
      ctx.stroke();
    }

    // 横向的大波浪，像原版滑道上的白色浪花
    for (let band = 0; band < 2; band++) {
      const baseY = 118 + band * 250;
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 14;
      ctx.beginPath();
      for (let x = -10; x <= size + 10; x += 6) {
        const y = baseY + Math.sin(x / 52 + band * 1.4) * 24;
        if (x === -10) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    // 小星星
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    for (let i = 0; i < 16; i++) {
      const x = 30 + ((i * 137) % (size - 60));
      const y = 20 + ((i * 223) % (size - 40));
      drawStar(ctx, x, y, 4 + (i % 3) * 2, 5);
    }

    // 两侧墙沿留白，让边缘看起来像一圈白色包边
    const edge = ctx.createLinearGradient(0, 0, 14, 0);
    edge.addColorStop(0, 'rgba(255,255,255,0.9)');
    edge.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = edge;
    ctx.fillRect(0, 0, 14, size);
    const edgeR = ctx.createLinearGradient(size, 0, size - 14, 0);
    edgeR.addColorStop(0, 'rgba(255,255,255,0.9)');
    edgeR.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = edgeR;
    ctx.fillRect(size - 14, 0, 14, size);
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
    const gradient = ctx.createLinearGradient(0, 0, size, 0);
    gradient.addColorStop(0, '#3fc9e8');
    gradient.addColorStop(0.5, '#8feaff');
    gradient.addColorStop(1, '#3fc9e8');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);

    ctx.strokeStyle = 'rgba(255,255,255,0.62)';
    ctx.lineCap = 'round';
    for (let row = 0; row < 10; row++) {
      ctx.lineWidth = 2 + (row % 3);
      ctx.beginPath();
      for (let x = 0; x <= size; x += 5) {
        const y = row * 26 + Math.sin(x / 22 + row * 1.9) * 5;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    for (let i = 0; i < 60; i++) {
      const x = (i * 71) % size;
      const y = (i * 113) % size;
      ctx.fillStyle = `rgba(255,255,255,${0.18 + (i % 4) * 0.1})`;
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

function drawStar(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, points: number): void {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? radius : radius * 0.45;
    const angle = (i * Math.PI) / points - Math.PI / 2;
    const px = x + Math.cos(angle) * r;
    const py = y + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
}
