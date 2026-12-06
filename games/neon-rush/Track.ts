import * as THREE from 'three';

/** 赛道半宽（柏油路面） */
export const ROAD_HALF = 7.2;
/** 桥面到下方城市底面的高度 */
const CITY_FLOOR = -46;

const WORLD_UP = new THREE.Vector3(0, 1, 0);

export interface TrackFrame {
  readonly point: THREE.Vector3;
  readonly side: THREE.Vector3;
  readonly up: THREE.Vector3;
  readonly tangent: THREE.Vector3;
}

/**
 * 一条悬在赛博都市上方的高速路。
 *
 * 中心线是程序生成的：左右 S 弯 + 高低起伏，始终朝 -Z 前进，不会自交。
 * 路宽 14.4 米，两条护栏，下面每 42 米一根桥墩。游戏只关心三样东西：
 * 某个里程处的路面坐标、朝向，以及该处的曲率（给过弯离心力用）。
 */
export class Track {
  readonly curve: THREE.CatmullRomCurve3;
  readonly length: number;
  readonly group = new THREE.Group();

  private readonly disposables: { dispose(): void }[] = [];
  private readonly curvature: Float32Array;
  private readonly curvatureStep = 2;

  constructor() {
    const controlPoints: THREE.Vector3[] = [];
    const count = 46;
    const step = 92;
    let x = 0;
    let z = 0;
    for (let i = 0; i <= count; i++) {
      const t = i / count;
      controlPoints.push(
        new THREE.Vector3(
          x,
          Math.sin(t * Math.PI * 5.2 + 0.4) * 7.2 + Math.sin(t * Math.PI * 11.3) * 1.8,
          z,
        ),
      );
      // 两个不同频率的正弦叠加，形成长短不一的 S 弯
      const heading = 0.9 * Math.sin(t * Math.PI * 5.6 + 0.2) + 0.35 * Math.sin(t * Math.PI * 12.5 + 1.1);
      x += Math.sin(heading) * step;
      z -= Math.cos(heading) * step;
    }

    this.curve = new THREE.CatmullRomCurve3(controlPoints, false, 'centripetal');
    this.length = this.curve.getLength();

    // 曲率：正数表示左弯，负数表示右弯
    this.curvature = new Float32Array(Math.ceil(this.length / this.curvatureStep) + 2);
    const t1 = new THREE.Vector3();
    const t2 = new THREE.Vector3();
    const cross = new THREE.Vector3();
    for (let i = 0; i < this.curvature.length; i++) {
      const d = (i * this.curvatureStep) / this.length;
      this.curve.getTangentAt(THREE.MathUtils.clamp(d, 0, 1), t1);
      this.curve.getTangentAt(THREE.MathUtils.clamp(d + 6 / this.length, 0, 1), t2);
      cross.crossVectors(t1, t2);
      this.curvature[i] = Math.atan2(cross.y, t1.dot(t2)) / 6;
    }

    this.group.add(this.buildRoad(), this.buildBarriers(), this.buildPylons(), this.buildGround());
  }

  frameAt(distance: number): TrackFrame {
    const t = THREE.MathUtils.clamp(distance / this.length, 0, 0.999999);
    const point = this.curve.getPointAt(t);
    const tangent = this.curve.getTangentAt(t).normalize();
    const side = new THREE.Vector3().crossVectors(WORLD_UP, tangent).normalize();
    const up = new THREE.Vector3().crossVectors(tangent, side).normalize();
    return { point, side, up, tangent };
  }

  /** 路面上的世界坐标。lateral 正数是赛道左侧，height 是离路面的高度 */
  positionAt(distance: number, lateral: number, height: number, out = new THREE.Vector3()): THREE.Vector3 {
    const frame = this.frameAt(distance);
    return out
      .copy(frame.point)
      .addScaledVector(frame.side, lateral)
      .addScaledVector(frame.up, height + 0.06);
  }

  /** 车头朝向的基：局部 +X 是右、+Y 是上、-Z 是前进方向 */
  basisAt(distance: number, out = new THREE.Matrix4()): THREE.Matrix4 {
    const frame = this.frameAt(distance);
    const right = frame.side.clone().negate();
    const back = frame.tangent.clone().negate();
    return out.makeBasis(right, frame.up, back);
  }

  /** 路面上物体的基：局部 +X 是左、+Y 是上、+Z 是前进方向 */
  roadBasisAt(distance: number, out = new THREE.Matrix4()): THREE.Matrix4 {
    const frame = this.frameAt(distance);
    return out.makeBasis(frame.side, frame.up, frame.tangent);
  }

  /** 单位：弧度/米。正值是左弯 */
  curvatureAt(distance: number): number {
    const f = THREE.MathUtils.clamp(distance / this.curvatureStep, 0, this.curvature.length - 2);
    const i = Math.floor(f);
    const t = f - i;
    return this.curvature[i] * (1 - t) + this.curvature[i + 1] * t;
  }

  dispose(): void {
    for (const item of this.disposables) item.dispose();
  }

  /** 一段带霓虹边线和虚线车道的柏油路 */
  private buildRoad(): THREE.Mesh {
    const rings = Math.ceil(this.length / 3);
    const positions = new Float32Array((rings + 1) * 2 * 3);
    const uvs = new Float32Array((rings + 1) * 2 * 2);
    const indices: number[] = [];
    const point = new THREE.Vector3();

    for (let i = 0; i <= rings; i++) {
      const distance = (i / rings) * this.length;
      const frame = this.frameAt(distance);
      for (let sideIndex = 0; sideIndex < 2; sideIndex++) {
        const lateral = sideIndex === 0 ? -ROAD_HALF : ROAD_HALF;
        point.copy(frame.point).addScaledVector(frame.side, lateral);
        const p = (i * 2 + sideIndex) * 3;
        positions[p] = point.x;
        positions[p + 1] = point.y + 0.01;
        positions[p + 2] = point.z;
        uvs[(i * 2 + sideIndex) * 2] = sideIndex;
        uvs[(i * 2 + sideIndex) * 2 + 1] = distance / 8;
      }
    }
    for (let i = 0; i < rings; i++) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, c, b, b, c, d);
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();

    const texture = makeRoadTexture();
    const material = new THREE.MeshStandardMaterial({
      map: texture,
      roughness: 0.62,
      metalness: 0.25,
      side: THREE.DoubleSide,
    });
    this.disposables.push(geometry, material, texture);

    const mesh = new THREE.Mesh(geometry, material);
    mesh.receiveShadow = true;
    return mesh;
  }

  /** 两侧的护墙和墙顶霓虹灯带 */
  private buildBarriers(): THREE.Group {
    const group = new THREE.Group();
    const rings = Math.ceil(this.length / 3);
    const wallPositions = new Float32Array((rings + 1) * 8 * 3);
    const wallIndices: number[] = [];
    const neonPositions = new Float32Array((rings + 1) * 4 * 3);
    const neonIndices: number[] = [];
    const point = new THREE.Vector3();

    for (let i = 0; i <= rings; i++) {
      const distance = (i / rings) * this.length;
      const frame = this.frameAt(distance);
      for (let sideIndex = 0; sideIndex < 2; sideIndex++) {
        const sign = sideIndex === 0 ? -1 : 1;
        const inner = sign * (ROAD_HALF + 0.04);
        const outer = sign * (ROAD_HALF + 0.34);
        const profile: ReadonlyArray<readonly [number, number]> = [
          [inner, 0.02],
          [inner, 0.9],
          [outer, 0.9],
          [outer, 0.02],
        ];
        const base = (i * 2 + sideIndex) * 4;
        for (let k = 0; k < 4; k++) {
          const [lateral, height] = profile[k];
          point.copy(frame.point).addScaledVector(frame.side, lateral).addScaledVector(frame.up, height);
          const p = (base + k) * 3;
          wallPositions[p] = point.x;
          wallPositions[p + 1] = point.y;
          wallPositions[p + 2] = point.z;
        }
        const neonBase = (i * 2 + sideIndex) * 2;
        for (let k = 0; k < 2; k++) {
          const lateral = (k === 0 ? inner : outer) * 0.998;
          point.copy(frame.point).addScaledVector(frame.side, lateral).addScaledVector(frame.up, 0.94);
          const p = (neonBase + k) * 3;
          neonPositions[p] = point.x;
          neonPositions[p + 1] = point.y;
          neonPositions[p + 2] = point.z;
        }
      }
    }

    for (let i = 0; i < rings; i++) {
      for (let sideIndex = 0; sideIndex < 2; sideIndex++) {
        const base = (i * 2 + sideIndex) * 4;
        const next = ((i + 1) * 2 + sideIndex) * 4;
        for (let k = 0; k < 3; k++) {
          const a = base + k;
          const b = base + k + 1;
          const c = next + k;
          const d = next + k + 1;
          wallIndices.push(a, c, b, b, c, d);
        }
        const nb = (i * 2 + sideIndex) * 2;
        const nn = ((i + 1) * 2 + sideIndex) * 2;
        neonIndices.push(nb, nn, nb + 1, nb + 1, nn, nn + 1);
      }
    }

    const wallGeometry = new THREE.BufferGeometry();
    wallGeometry.setAttribute('position', new THREE.BufferAttribute(wallPositions, 3));
    wallGeometry.setIndex(wallIndices);
    wallGeometry.computeVertexNormals();
    const wallMaterial = new THREE.MeshStandardMaterial({
      color: 0x101a2e,
      metalness: 0.7,
      roughness: 0.5,
      side: THREE.DoubleSide,
    });

    const neonGeometry = new THREE.BufferGeometry();
    neonGeometry.setAttribute('position', new THREE.BufferAttribute(neonPositions, 3));
    neonGeometry.setIndex(neonIndices);
    const neonMaterial = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      toneMapped: false,
      side: THREE.DoubleSide,
    });

    this.disposables.push(wallGeometry, wallMaterial, neonGeometry, neonMaterial);
    const wall = new THREE.Mesh(wallGeometry, wallMaterial);
    wall.receiveShadow = true;
    group.add(wall, new THREE.Mesh(neonGeometry, neonMaterial));
    return group;
  }

  /** 桥墩和横梁，让高架桥看起来真的架在都市上空 */
  private buildPylons(): THREE.Group {
    const matrices: THREE.Matrix4[] = [];
    const beams: THREE.Matrix4[] = [];
    const count = Math.floor(this.length / 42);
    const basis = new THREE.Matrix4();
    const dummy = new THREE.Object3D();
    for (let i = 1; i < count; i++) {
      const distance = i * 42;
      const frame = this.frameAt(distance);
      const height = frame.point.y - CITY_FLOOR;
      if (height < 6) continue;
      dummy.position.set(frame.point.x, frame.point.y - height / 2 - 0.4, frame.point.z);
      dummy.scale.set(3.0, height, 3.0);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      matrices.push(dummy.matrix.clone());

      this.roadBasisAt(distance, basis);
      dummy.position.set(frame.point.x, frame.point.y - 0.9, frame.point.z);
      dummy.quaternion.setFromRotationMatrix(basis);
      dummy.scale.set(17, 1.2, 2.8);
      dummy.updateMatrix();
      beams.push(dummy.matrix.clone());
      dummy.quaternion.identity();
    }

    const pylonGeometry = new THREE.BoxGeometry(1, 1, 1);
    const pylonMaterial = new THREE.MeshStandardMaterial({ color: 0x0b1120, metalness: 0.6, roughness: 0.55 });
    const pylonMesh = new THREE.InstancedMesh(pylonGeometry, pylonMaterial, matrices.length);
    for (let i = 0; i < matrices.length; i++) pylonMesh.setMatrixAt(i, matrices[i]);
    pylonMesh.instanceMatrix.needsUpdate = true;

    const beamGeometry = new THREE.BoxGeometry(1, 1, 1);
    const beamMaterial = new THREE.MeshStandardMaterial({ color: 0x111b32, metalness: 0.7, roughness: 0.4 });
    const beamMesh = new THREE.InstancedMesh(beamGeometry, beamMaterial, beams.length);
    for (let i = 0; i < beams.length; i++) beamMesh.setMatrixAt(i, beams[i]);
    beamMesh.instanceMatrix.needsUpdate = true;

    this.disposables.push(pylonGeometry, pylonMaterial, beamGeometry, beamMaterial);
    const group = new THREE.Group();
    group.add(pylonMesh, beamMesh);
    return group;
  }

  /** 桥下的城市地面 */
  private buildGround(): THREE.Mesh {
    const box = new THREE.Box3();
    for (let i = 0; i <= 46; i++) {
      box.expandByPoint(this.curve.getPointAt(i / 46));
    }
    const width = box.max.x - box.min.x + 900;
    const depth = box.max.z - box.min.z + 900;

    const texture = makeGroundTexture();
    texture.repeat.set(width / 55, depth / 55);
    const material = new THREE.MeshStandardMaterial({
      map: texture,
      color: 0xffffff,
      roughness: 0.95,
      metalness: 0.05,
    });
    const geometry = new THREE.PlaneGeometry(width, depth);
    this.disposables.push(texture, material, geometry);

    const ground = new THREE.Mesh(geometry, material);
    ground.rotation.x = -Math.PI / 2;
    ground.position.set((box.min.x + box.max.x) / 2, CITY_FLOOR, (box.min.z + box.max.z) / 2);
    return ground;
  }
}

/** 一段 8 米长的路面：深色沥青、两条青色边线、四条虚线车道 */
function makeRoadTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#070a12';
    ctx.fillRect(0, 0, 256, 512);
    for (let i = 0; i < 260; i++) {
      ctx.fillStyle = `rgba(255, 255, 255, ${Math.random() * 0.03})`;
      ctx.fillRect(Math.random() * 256, Math.random() * 512, 2, 8 + Math.random() * 14);
    }
    ctx.fillStyle = '#22d3ee';
    ctx.shadowColor = '#22d3ee';
    ctx.shadowBlur = 10;
    ctx.fillRect(4, 0, 4, 512);
    ctx.fillRect(248, 0, 4, 512);
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#6f7dff';
    for (const x of [70, 108, 148, 186]) {
      for (let y = 0; y < 512; y += 120) ctx.fillRect(x, y, 3, 64);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

/** 桥下城市的网格地面 */
function makeGroundTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#04050b';
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.22)';
    ctx.lineWidth = 1;
    ctx.strokeRect(1, 1, 126, 126);
    ctx.strokeStyle = 'rgba(124, 140, 255, 0.10)';
    ctx.beginPath();
    ctx.moveTo(64, 0);
    ctx.lineTo(64, 128);
    ctx.moveTo(0, 64);
    ctx.lineTo(128, 64);
    ctx.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  return texture;
}
