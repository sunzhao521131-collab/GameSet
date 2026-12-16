import * as THREE from 'three';
import type { ThemeId } from '../ui/strings';

export interface ThemeConfig {
  top: string;
  mid: string;
  bottom: string;
  particle: string;
  count: number;
  size: number;
  opacity: number;
  speed: number;
  sway: number;
}

export const THEME_IDS: ThemeId[] = ['twilight', 'candy', 'neon'];

export const THEMES: Record<ThemeId, ThemeConfig> = {
  // 暮光车站：紫罗兰夜空 → 暮色粉橙，暖金粒子
  twilight: { top: '#5B54E8', mid: '#A45CF5', bottom: '#FF8FA3', particle: '#FFE27A', count: 10, size: 9, opacity: 0.3, speed: 9, sway: 14 },
  // 糖果车站：奶油黄 → 草莓粉，莓果粒子
  candy: { top: '#FFF1B8', mid: '#FFC4E1', bottom: '#FF9DD0', particle: '#FF4F96', count: 10, size: 10, opacity: 0.34, speed: 10, sway: 18 },
  // 霓虹夜市：深蓝 → 紫红，青色霓虹粒子
  neon: { top: '#161B52', mid: '#2C1F7A', bottom: '#4A1C6B', particle: '#38F2E4', count: 12, size: 16, opacity: 0.34, speed: 7, sway: 14 },
};

function makeGradientTexture(theme: ThemeConfig): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (ctx) {
    const g = ctx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, theme.top);
    g.addColorStop(0.52, theme.mid);
    g.addColorStop(1, theme.bottom);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 4, 256);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  return tex;
}

function makeDotTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.55, 'rgba(255,255,255,0.7)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

interface ParticleSeed {
  nx: number;
  ny: number;
  speed: number;
  phase: number;
  sway: number;
}

/** three.js 舞台：正交相机 + 主题背景平面 + 低透明度环境粒子（只在背景层，不参与逐帧 2D 纹理上传） */
export class Stage {
  readonly ok: boolean;
  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene | null = null;
  private camera: THREE.OrthographicCamera | null = null;
  private bgMesh: THREE.Mesh | null = null;
  private bgMat: THREE.MeshBasicMaterial | null = null;
  private bgTex: THREE.CanvasTexture | null = null;
  private points: THREE.Points | null = null;
  private pointsMat: THREE.PointsMaterial | null = null;
  private pointsGeo: THREE.BufferGeometry | null = null;
  private dotTex: THREE.CanvasTexture | null = null;
  private seeds: ParticleSeed[] = [];
  private width = 1;
  private height = 1;
  private theme: ThemeId;

  constructor(canvas: HTMLCanvasElement, theme: ThemeId) {
    this.theme = theme;
    try {
      const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'low-power' });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      const scene = new THREE.Scene();
      const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 100);
      camera.position.z = 10;
      const mat = new THREE.MeshBasicMaterial({ depthTest: false, depthWrite: false });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
      mesh.position.z = 0;
      scene.add(mesh);
      this.renderer = renderer;
      this.scene = scene;
      this.camera = camera;
      this.bgMesh = mesh;
      this.bgMat = mat;
      this.dotTex = makeDotTexture();
      this.ok = true;
      this.applyTheme(theme);
    } catch (err) {
      console.warn('[pixel-depart] WebGL 不可用，舞台背景降级', err);
      this.ok = false;
    }
  }

  get themeId(): ThemeId {
    return this.theme;
  }

  applyTheme(theme: ThemeId): void {
    this.theme = theme;
    if (!this.ok || !this.bgMat || !this.scene) return;
    const cfg = THEMES[theme];
    this.bgTex?.dispose();
    this.bgTex = makeGradientTexture(cfg);
    this.bgMat.map = this.bgTex;
    this.bgMat.needsUpdate = true;

    if (this.points) {
      this.scene.remove(this.points);
      this.pointsGeo?.dispose();
      this.pointsMat?.dispose();
      this.points = null;
      this.pointsGeo = null;
      this.pointsMat = null;
    }
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array(cfg.count * 3);
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      map: this.dotTex ?? null,
      color: new THREE.Color(cfg.particle),
      size: cfg.size,
      sizeAttenuation: false,
      transparent: true,
      opacity: cfg.opacity,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    pts.position.z = 1;
    this.scene.add(pts);
    this.points = pts;
    this.pointsGeo = geo;
    this.pointsMat = mat;
    this.seeds = [];
    for (let i = 0; i < cfg.count; i += 1) {
      const edge = i % 2 === 0 ? -1 : 1;
      this.seeds.push({
        nx: 0.5 + edge * (0.34 + Math.random() * 0.16),
        ny: Math.random(),
        speed: 0.6 + Math.random() * 0.8,
        phase: Math.random() * Math.PI * 2,
        sway: 0.5 + Math.random() * 0.8,
      });
    }
    this.refreshPoints(0);
  }

  resize(width: number, height: number): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    if (!this.ok || !this.renderer || !this.camera || !this.bgMesh) return;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(this.width, this.height, false);
    this.camera.left = -this.width / 2;
    this.camera.right = this.width / 2;
    this.camera.top = this.height / 2;
    this.camera.bottom = -this.height / 2;
    this.camera.updateProjectionMatrix();
    this.bgMesh.scale.set(this.width, this.height, 1);
    this.refreshPoints(0);
  }

  private refreshPoints(t: number): void {
    if (!this.pointsGeo || !this.pointsMat) return;
    const cfg = THEMES[this.theme];
    const attr = this.pointsGeo.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < this.seeds.length; i += 1) {
      const s = this.seeds[i];
      const yUp = ((s.ny + (t * cfg.speed * s.speed) / Math.max(1, this.height)) % 1) * this.height;
      const x = s.nx * this.width + Math.sin(t * 0.5 * s.sway + s.phase) * cfg.sway;
      attr.setXYZ(i, x - this.width / 2, yUp - this.height / 2, 0);
    }
    attr.needsUpdate = true;
    this.pointsMat.opacity = cfg.opacity;
    this.pointsMat.size = cfg.size;
  }

  update(dt: number, t: number, reduceMotion: boolean): void {
    if (!this.ok || !this.renderer || !this.scene || !this.camera) return;
    if (this.points) this.points.visible = !reduceMotion;
    if (!reduceMotion) this.refreshPoints(t);
    this.renderer.render(this.scene, this.camera);
    void dt;
  }

  dispose(): void {
    if (!this.renderer) return;
    this.bgMesh?.geometry.dispose();
    this.bgMat?.dispose();
    this.bgTex?.dispose();
    this.pointsGeo?.dispose();
    this.pointsMat?.dispose();
    this.dotTex?.dispose();
    this.renderer.dispose();
    this.renderer = null;
    this.scene = null;
    this.camera = null;
    this.bgMesh = null;
    this.bgMat = null;
    this.bgTex = null;
    this.points = null;
    this.pointsGeo = null;
    this.pointsMat = null;
    this.dotTex = null;
  }
}
