import * as THREE from 'three';
import { ROAD_HALF, type Track } from './Track';

const CITY_FLOOR = -46;
const BILLBOARD_WORDS: ReadonlyArray<readonly [string, string, string]> = [
  ['霓虹', 'NEON', '#22d3ee'],
  ['狂飙', 'RUSH', '#ff2d78'],
  ['未来', 'FUTURE', '#ffd447'],
  ['東京', 'TOKYO', '#8a5cff'],
  ['赛博', 'CYBER', '#3dff9e'],
  ['24H', 'OPEN', '#ff8a3d'],
  ['夜行', 'NIGHT', '#22d3ee'],
  ['超速', 'TURBO', '#ff2d78'],
];

interface FlyingCar {
  readonly offset: number;
  readonly lateral: number;
  readonly height: number;
  readonly speed: number;
  readonly direction: number;
}

/**
 * 高架路两侧的赛博都市：楼群、霓虹广告、飞车、全息环和星空。
 * 所有东西都挂在赛道里程上，跟着弯道一起转。
 */
export class City {
  readonly group = new THREE.Group();

  private readonly disposables: { dispose(): void }[] = [];
  private readonly sky: THREE.Mesh;
  private readonly skyTexture: THREE.CanvasTexture;
  private readonly stars: THREE.Points;
  private readonly flyingMesh: THREE.InstancedMesh;
  private readonly flying: FlyingCar[] = [];
  private readonly rings: { mesh: THREE.Mesh; speed: number }[] = [];
  private readonly billboards: { sprite: THREE.Sprite; position: THREE.Vector3 }[] = [];
  private readonly track: Track;
  private time = 0;
  private readonly dummy = new THREE.Object3D();
  private readonly basis = new THREE.Matrix4();

  constructor(track: Track) {
    this.track = track;
    this.buildBuildings();
    this.buildBillboards();
    this.flyingMesh = this.buildFlyingCars();
    this.buildRings();
    this.buildLanterns();

    this.skyTexture = makeSkyTexture();
    const skyGeometry = new THREE.SphereGeometry(230, 32, 20);
    const skyMaterial = new THREE.MeshBasicMaterial({
      map: this.skyTexture,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      toneMapped: false,
    });
    this.sky = new THREE.Mesh(skyGeometry, skyMaterial);
    this.sky.renderOrder = -10;
    this.disposables.push(skyGeometry, skyMaterial, this.skyTexture);
    this.group.add(this.sky);

    this.stars = this.buildStars();
    this.group.add(this.stars);
  }

  update(dt: number, cameraPosition: THREE.Vector3): void {
    this.time += dt;
    this.sky.position.copy(cameraPosition);
    this.stars.position.copy(cameraPosition);

    const length = this.track.length;
    for (let i = 0; i < this.flying.length; i++) {
      const car = this.flying[i];
      const distance = ((car.offset + this.time * car.speed * car.direction) % length + length) % length;
      const frame = this.track.frameAt(distance);
      this.roadBasis(distance);
      this.dummy.position
        .copy(frame.point)
        .addScaledVector(frame.side, car.lateral)
        .addScaledVector(frame.up, car.height);
      this.dummy.quaternion.setFromRotationMatrix(this.basis);
      this.dummy.scale.set(2.0, 0.36, 0.8);
      this.dummy.updateMatrix();
      this.flyingMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.flyingMesh.instanceMatrix.needsUpdate = true;

    for (const ring of this.rings) {
      ring.mesh.rotation.z += dt * ring.speed;
    }

    // 太近的广告牌会糊满屏幕，直接藏起来
    for (const billboard of this.billboards) {
      const distance = billboard.position.distanceTo(cameraPosition);
      billboard.sprite.visible = distance > 60 && distance < 460;
    }
  }

  dispose(): void {
    for (const item of this.disposables) item.dispose();
  }

  private roadBasis(distance: number): void {
    const frame = this.track.frameAt(distance);
    this.basis.makeBasis(frame.side, frame.up, frame.tangent);
  }

  private buildBuildings(): void {
    const materials = [0x22d3ee, 0xff2d78, 0xffd447, 0x8a5cff].map((accent) =>
      makeBuildingMaterial(accent),
    );
    const buckets: THREE.Matrix4[][] = materials.map(() => []);
    const geometry = new THREE.BoxGeometry(1, 1, 1);
    this.disposables.push(geometry, ...materials);
    const textureSet = new Set<THREE.Texture>();
    for (const material of materials) {
      if (material.map) textureSet.add(material.map);
    }
    for (const texture of textureSet) this.disposables.push(texture);

    const dummy = new THREE.Object3D();
    for (let distance = 18; distance < this.track.length - 30; distance += 26 + Math.random() * 18) {
      const frame = this.track.frameAt(distance);
      for (const side of [-1, 1]) {
        for (let row = 0; row < 2; row++) {
          if (row === 1 && Math.random() < 0.35) continue;
          const lateral = side * (ROAD_HALF + 10 + row * 26 + Math.random() * 24);
          const height = (row === 0 ? 16 : 30) + Math.random() * (row === 0 ? 50 : 70);
          const width = 6 + Math.random() * 10;
          const depth = 6 + Math.random() * 10;
          dummy.position.copy(frame.point).addScaledVector(frame.side, lateral);
          dummy.position.y = CITY_FLOOR + height / 2;
          dummy.rotation.set(0, Math.atan2(frame.tangent.x, frame.tangent.z) + Math.random() * 0.3, 0);
          dummy.scale.set(width, height, depth);
          dummy.updateMatrix();
          const bucket = buckets[Math.floor(Math.random() * buckets.length)];
          bucket.push(dummy.matrix.clone());
          dummy.rotation.set(0, 0, 0);
        }
      }
    }

    for (let i = 0; i < materials.length; i++) {
      const matrices = buckets[i];
      if (matrices.length === 0) continue;
      const mesh = new THREE.InstancedMesh(geometry, materials[i], matrices.length);
      for (let m = 0; m < matrices.length; m++) mesh.setMatrixAt(m, matrices[m]);
      mesh.instanceMatrix.needsUpdate = true;
      mesh.frustumCulled = false;
      this.group.add(mesh);
    }
  }

  private buildBillboards(): void {
    const textures = BILLBOARD_WORDS.map(([big, small, color]) => makeBillboardTexture(big, small, color));
    for (const texture of textures) this.disposables.push(texture);
    let index = 0;
    for (let distance = 110; distance < this.track.length - 60; distance += 170 + Math.random() * 80) {
      const frame = this.track.frameAt(distance);
      const side = index % 2 === 0 ? -1 : 1;
      const lateral = side * (ROAD_HALF + 18 + Math.random() * 20);
      const texture = textures[index % textures.length];
      const material = new THREE.SpriteMaterial({
        map: texture,
        transparent: true,
        depthWrite: false,
        toneMapped: false,
      });
      const sprite = new THREE.Sprite(material);
      sprite.position
        .copy(frame.point)
        .addScaledVector(frame.side, lateral)
        .addScaledVector(frame.up, 12 + Math.random() * 12);
      sprite.scale.set(16, 8, 1);
      this.disposables.push(material);
      this.group.add(sprite);
      this.billboards.push({ sprite, position: sprite.position.clone() });
      index++;
    }
  }

  private buildFlyingCars(): THREE.InstancedMesh {
    const geometry = new THREE.BoxGeometry(1, 1, 1);
    const material = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
    const count = 18;
    const mesh = new THREE.InstancedMesh(geometry, material, count);
    mesh.frustumCulled = false;
    const colors = [0x22d3ee, 0xff2d78, 0xffd447, 0x8a5cff, 0x3dff9e];
    for (let i = 0; i < count; i++) {
      this.flying.push({
        offset: Math.random() * this.track.length,
        lateral: (Math.random() < 0.5 ? -1 : 1) * (16 + Math.random() * 44),
        height: 8 + Math.random() * 30,
        speed: 10 + Math.random() * 22,
        direction: Math.random() < 0.5 ? -1 : 1,
      });
      mesh.setColorAt(i, new THREE.Color(colors[i % colors.length]));
    }
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    this.disposables.push(geometry, material);
    this.group.add(mesh);
    return mesh;
  }

  /** 细小的星星。天球贴图上的星点会被拉成大光斑，所以单独用 Points */
  private buildStars(): THREE.Points {
    const count = 520;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(0.1 + Math.random() * 0.85);
      const radius = 150 + Math.random() * 60;
      const x = Math.sin(phi) * Math.cos(theta) * radius;
      const y = Math.cos(phi) * radius;
      const z = Math.sin(phi) * Math.sin(theta) * radius;
      positions[i * 3] = x;
      positions[i * 3 + 1] = y < 6 ? -y : y;
      positions[i * 3 + 2] = z;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const material = new THREE.PointsMaterial({
      color: 0xbfe8ff,
      size: 0.5,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      fog: false,
      toneMapped: false,
    });
    const stars = new THREE.Points(geometry, material);
    stars.renderOrder = -9;
    this.disposables.push(geometry, material);
    return stars;
  }

  private buildRings(): void {
    const colors = [0x22d3ee, 0xff2d78, 0xffd447];
    for (let i = 0; i < 4; i++) {
      const distance = 520 + i * 820;
      const frame = this.track.frameAt(distance);
      const geometry = new THREE.TorusGeometry(8 + i * 1.4, 0.22, 8, 48);
      const material = new THREE.MeshBasicMaterial({
        color: colors[i % colors.length],
        transparent: true,
        opacity: 0.55,
        toneMapped: false,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position
        .copy(frame.point)
        .addScaledVector(frame.side, i % 2 === 0 ? -1 : 1)
        .addScaledVector(frame.up, 20 + i * 3);
      const basis = new THREE.Matrix4();
      this.track.roadBasisAt(distance, basis);
      mesh.quaternion.setFromRotationMatrix(basis);
      mesh.rotateZ(Math.random() * Math.PI);
      this.disposables.push(geometry, material);
      this.group.add(mesh);
      this.rings.push({ mesh, speed: 0.2 + Math.random() * 0.3 });
    }
  }

  /** 护栏上的红灯笼路灯：暖色点缀，让赛博街景不只靠冷色霓虹 */
  private buildLanterns(): void {
    const postMatrices: THREE.Matrix4[] = [];
    const armMatrices: THREE.Matrix4[] = [];
    const lanternMatrices: THREE.Matrix4[] = [];
    const glowPositions: number[] = [];
    const glowColors: number[] = [];
    const palette = [0xff3b30, 0xff6a2a, 0xffb347];
    const color = new THREE.Color();
    const dummy = new THREE.Object3D();
    const lanternDummy = new THREE.Object3D();
    const offset = new THREE.Vector3();

    for (let distance = 42; distance < this.track.length - 30; distance += 84) {
      const frame = this.track.frameAt(distance);
      this.roadBasis(distance);
      for (const side of [-1, 1]) {
        const lateral = side * (ROAD_HALF + 0.45);
        dummy.position
          .copy(frame.point)
          .addScaledVector(frame.side, lateral)
          .addScaledVector(frame.up, 0.9);
        dummy.quaternion.setFromRotationMatrix(this.basis);
        if (side > 0) dummy.rotateY(Math.PI);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        postMatrices.push(dummy.matrix.clone());
        armMatrices.push(dummy.matrix.clone());

        offset.set(1.32, 3.62, 0).applyQuaternion(dummy.quaternion).add(dummy.position);
        lanternDummy.position.copy(offset);
        lanternDummy.quaternion.copy(dummy.quaternion);
        lanternDummy.scale.set(1, 1.25, 1);
        lanternDummy.updateMatrix();
        lanternMatrices.push(lanternDummy.matrix.clone());

        color.setHex(palette[lanternMatrices.length % palette.length]);
        glowPositions.push(offset.x, offset.y, offset.z);
        glowColors.push(color.r, color.g, color.b);
      }
    }

    const count = postMatrices.length;
    if (count === 0) return;

    const postGeometry = new THREE.CylinderGeometry(0.06, 0.1, 4.2, 6);
    postGeometry.translate(0, 2.1, 0);
    const armGeometry = new THREE.BoxGeometry(1.7, 0.07, 0.07);
    armGeometry.translate(0.72, 4.15, 0);
    const lanternGeometry = new THREE.SphereGeometry(0.27, 10, 8);
    const postMaterial = new THREE.MeshStandardMaterial({
      color: 0x241815,
      metalness: 0.5,
      roughness: 0.55,
    });
    const lanternMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });

    const posts = new THREE.InstancedMesh(postGeometry, postMaterial, count);
    const arms = new THREE.InstancedMesh(armGeometry, postMaterial, count);
    const lanterns = new THREE.InstancedMesh(lanternGeometry, lanternMaterial, count);
    for (let i = 0; i < count; i++) {
      posts.setMatrixAt(i, postMatrices[i]);
      arms.setMatrixAt(i, armMatrices[i]);
      lanterns.setMatrixAt(i, lanternMatrices[i]);
      lanterns.setColorAt(i, new THREE.Color(palette[i % palette.length]));
    }
    posts.instanceMatrix.needsUpdate = true;
    arms.instanceMatrix.needsUpdate = true;
    lanterns.instanceMatrix.needsUpdate = true;
    if (lanterns.instanceColor) lanterns.instanceColor.needsUpdate = true;
    posts.frustumCulled = false;
    arms.frustumCulled = false;
    lanterns.frustumCulled = false;
    this.group.add(posts, arms, lanterns);

    const glowTexture = makeLanternGlowTexture();
    const glowGeometry = new THREE.BufferGeometry();
    glowGeometry.setAttribute('position', new THREE.Float32BufferAttribute(glowPositions, 3));
    glowGeometry.setAttribute('color', new THREE.Float32BufferAttribute(glowColors, 3));
    const glowMaterial = new THREE.PointsMaterial({
      map: glowTexture,
      size: 1.5,
      sizeAttenuation: true,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    const glow = new THREE.Points(glowGeometry, glowMaterial);
    glow.frustumCulled = false;
    this.group.add(glow);

    this.disposables.push(
      postGeometry,
      armGeometry,
      lanternGeometry,
      postMaterial,
      lanternMaterial,
      glowTexture,
      glowGeometry,
      glowMaterial,
    );
  }
}

/** 灯笼的暖色光晕贴图 */
function makeLanternGlowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const gradient = ctx.createRadialGradient(32, 32, 2, 32, 32, 32);
    gradient.addColorStop(0, 'rgba(255, 235, 200, 1)');
    gradient.addColorStop(0.35, 'rgba(255, 120, 70, 0.55)');
    gradient.addColorStop(1, 'rgba(255, 60, 40, 0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 64, 64);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** 楼体贴图：暗楼体 + 亮着的赛博朋克窗户 */
function makeBuildingMaterial(accent: number): THREE.MeshStandardMaterial {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#03040a';
    ctx.fillRect(0, 0, 64, 128);
    for (let row = 0; row < 20; row++) {
      for (let col = 0; col < 6; col++) {
        if (Math.random() < 0.45) continue;
        const color = Math.random() < 0.4 ? accent : Math.random() < 0.55 ? 0x22d3ee : 0x8a5cff;
        ctx.fillStyle = `#${color.toString(16).padStart(6, '0')}`;
        ctx.globalAlpha = 0.35 + Math.random() * 0.6;
        ctx.fillRect(3 + col * 10, 2 + row * 6, 6, 4);
      }
    }
    ctx.globalAlpha = 1;
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({
    map: texture,
    color: 0xffffff,
    emissive: 0xffffff,
    emissiveMap: texture,
    emissiveIntensity: 1.05,
    roughness: 0.82,
    metalness: 0.15,
  });
}

/** 霓虹广告牌贴图 */
function makeBillboardTexture(big: string, small: string, color: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 512, 256);
    ctx.fillStyle = 'rgba(4, 6, 14, 0.82)';
    ctx.fillRect(10, 10, 492, 236);
    ctx.strokeStyle = color;
    ctx.lineWidth = 5;
    ctx.shadowColor = color;
    ctx.shadowBlur = 22;
    ctx.strokeRect(10, 10, 492, 236);
    ctx.shadowBlur = 26;
    ctx.fillStyle = color;
    ctx.font = 'bold 112px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(big, 256, 112);
    ctx.font = 'bold 34px "Microsoft YaHei", sans-serif';
    ctx.globalAlpha = 0.85;
    ctx.fillText(small, 256, 202);
    ctx.globalAlpha = 1;
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** 星空 + 地平线霓虹渐变 */
function makeSkyTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const gradient = ctx.createLinearGradient(0, 0, 0, 512);
    gradient.addColorStop(0, '#03040c');
    gradient.addColorStop(0.38, '#0a0a20');
    gradient.addColorStop(0.58, '#1c0b2e');
    gradient.addColorStop(0.72, '#3a1030');
    gradient.addColorStop(0.82, '#0a0714');
    gradient.addColorStop(1, '#03040a');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 1024, 512);


    // 地平线上远处的城市剪影
    ctx.fillStyle = '#04050c';
    let x = 0;
    while (x < 1024) {
      const w = 8 + Math.random() * 26;
      const h = 10 + Math.random() * 46;
      ctx.fillRect(x, 360 - h, w, h + 30);
      x += w + 2;
    }
    for (let i = 0; i < 140; i++) {
      const wx = Math.random() * 1024;
      const wy = 330 + Math.random() * 40;
      ctx.fillStyle = Math.random() < 0.5 ? 'rgba(34,211,238,0.8)' : 'rgba(255,45,120,0.8)';
      ctx.fillRect(wx, wy, 1.6, 1.6);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
