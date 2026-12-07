import * as THREE from 'three';

/**
 * 叠在 3D 画面上面的一张 2D 画布：节段顶上的血量数字、飘起来的伤害数字、
 * 命中的火花和光屑、击碎与爆炸的冲击圈和光斑、碎屑、瞄准线。
 *
 * 这些东西要一直清楚、一直盖在最上面，还要随便换字体和描边，画在三维里反而费劲，
 * 所以每帧把它们的 world 坐标投影到屏幕上，用 Canvas 2D 画一遍。
 * 这张画布不接收鼠标事件，指针事件会穿过去落到下面的 3D 画布上。
 */

/** 飘起来的数字、火花、碎屑各最多同时有多少个，再多的直接丢掉 */
const MAX_TEXTS = 90;
const MAX_SPARKS = 48;
const MAX_PARTICLES = 360;
/** 命中时溅出去的光屑、冲击圈、光斑各最多同时有多少个 */
const MAX_STREAKS = 160;
const MAX_RINGS = 24;
const MAX_FLARES = 16;
/** 火花、光屑、冲击圈、光斑各持续多久 */
const SPARK_LIFE = 0.2;
const STREAK_LIFE = 0.22;
const RING_LIFE = 0.38;
const FLARE_LIFE = 0.24;

const FONT = '"Arial Rounded MT Bold", "Segoe UI", "Microsoft YaHei UI", "PingFang SC", "Noto Sans SC", sans-serif';
const FONT_WEIGHT = 900;

interface FloatText {
  x: number;
  y: number;
  z: number;
  age: number;
  life: number;
  text: string;
  colour: string;
  /** 字号，单位是"标准画面"（1280 像素宽）上的像素，画的时候再按画面宽度缩放 */
  size: number;
  /** 往上飘多快（标准像素 / 秒） */
  rise: number;
  /** 往旁边飘多快（标准像素 / 秒），免得叠在一起 */
  drift: number;
}

interface Particle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  colour: string;
  size: number;
}

interface Spark {
  x: number;
  y: number;
  z: number;
  age: number;
  colour: string;
  /** 1 是普通命中，暴击更大 */
  size: number;
}

/** 命中处往外飞的一道短线 */
interface Streak {
  x: number;
  y: number;
  z: number;
  /** 往哪个方向飞（屏幕上的角度） */
  angle: number;
  age: number;
  life: number;
  colour: string;
  /** 最远飞到离中心多远（标准像素） */
  reach: number;
  width: number;
}

/** 一个往外扩、越扩越淡的圈 */
interface Ring {
  x: number;
  y: number;
  z: number;
  age: number;
  life: number;
  /** 从多宽扩到多宽（米，按地上的尺寸算） */
  from: number;
  to: number;
  colour: string;
  width: number;
}

/** 一团一闪就灭的柔光 */
interface Flare {
  x: number;
  y: number;
  z: number;
  age: number;
  life: number;
  /** 最大的半径（米） */
  radius: number;
  colour: string;
}

/** 随机数来源，游戏传一个可复现的进来 */
export type Random = () => number;

export class Effects {
  readonly context: CanvasRenderingContext2D;
  /** 投影用的镜头。每帧开头由游戏设成当前镜头 */
  camera!: THREE.PerspectiveCamera;
  /** 刚投影出来的屏幕坐标（CSS 像素） */
  x = 0;
  y = 0;

  private readonly canvas = document.createElement('canvas');
  private readonly texts: FloatText[] = [];
  private readonly sparks: Spark[] = [];
  private readonly lines: Streak[] = [];
  private readonly rings: Ring[] = [];
  private readonly flares: Flare[] = [];
  private readonly particles: Particle[] = [];
  /** 光斑用的小图，按颜色各画一次 */
  private readonly blobs = new Map<string, HTMLCanvasElement>();
  private readonly point = new THREE.Vector3();

  /** 画面的 CSS 尺寸，以及一个 CSS 像素对应画布上的几个像素 */
  private width = 1;
  private height = 1;
  private ratio = 1;
  /** 字号、线宽要跟着画面宽度缩放：1280 宽的屏幕上是 1 */
  private unit = 1;
  /** 这一帧有没有画过东西。两帧都没画的话就连清屏也省掉 */
  private drawn = false;

  constructor(parent: HTMLElement) {
    const context = this.canvas.getContext('2d');
    if (!context) throw new Error('浏览器不支持 2D 画布');
    this.context = context;
    this.canvas.className = 'sv-layer';
    parent.append(this.canvas);
  }

  resize(width: number, height: number): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.ratio = Math.min(window.devicePixelRatio || 1, 2);
    this.unit = THREE.MathUtils.clamp(this.width / 1280, 0.6, 1.8);
    this.canvas.width = Math.round(this.width * this.ratio);
    this.canvas.height = Math.round(this.height * this.ratio);
    // 改尺寸会把画布清空，所以下一帧即使没有内容也要当作"要重画"
    this.drawn = true;
  }

  dispose(): void {
    this.canvas.remove();
  }

  /** 上一帧画过东西。没有的话这一帧可以整段跳过，连 begin() 都不调用 */
  get hasContent(): boolean {
    return (
      this.drawn ||
      this.texts.length > 0 ||
      this.sparks.length > 0 ||
      this.particles.length > 0 ||
      this.lines.length > 0 ||
      this.rings.length > 0 ||
      this.flares.length > 0
    );
  }

  /** 清屏并重设画笔，之后开始画这一帧的东西 */
  begin(): void {
    const { context } = this;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, this.canvas.width, this.canvas.height);
    context.setTransform(this.ratio, 0, 0, this.ratio, 0, 0);
    context.lineJoin = 'round';
    context.lineCap = 'round';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    this.drawn = false;
  }

  /** 把画布清空，之后没有内容的时候就不会再重画（技能面板开着时用） */
  wipe(): void {
    const { context } = this;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.drawn = false;
  }

  /** 世界坐标 → 屏幕坐标（CSS 像素），结果放在 x、y 上。点在镜头后面时返回 false */
  project(x: number, y: number, z: number): boolean {
    this.point.set(x, y, z).project(this.camera);
    this.x = (this.point.x * 0.5 + 0.5) * this.width;
    this.y = (0.5 - this.point.y * 0.5) * this.height;
    return this.point.z < 1;
  }

  /** 标准画面上的一个像素在这里是几个 CSS 像素 */
  get scale(): number {
    return this.unit;
  }

  /** 带描边的粗体字。size 是标准画面上的像素；maxWidth 也是，字太宽就缩小到刚好放得下 */
  text(
    text: string,
    x: number,
    y: number,
    colour: string,
    size: number,
    stroke = 'rgba(30, 18, 48, 0.95)',
    maxWidth = Infinity,
  ): void {
    const { context } = this;
    let pixels = size * this.unit;
    context.font = `${FONT_WEIGHT} ${pixels.toFixed(1)}px ${FONT}`;
    const limit = maxWidth * this.unit;
    if (Number.isFinite(limit)) {
      const width = context.measureText(text).width;
      if (width > limit && width > 0) {
        pixels = (pixels * limit) / width;
        context.font = `${FONT_WEIGHT} ${pixels.toFixed(1)}px ${FONT}`;
      }
    }
    context.lineWidth = Math.max(2.5, pixels * 0.2);
    context.strokeStyle = stroke;
    context.strokeText(text, x, y);
    context.fillStyle = colour;
    context.fillText(text, x, y);
    this.drawn = true;
  }

  /** 一条从 a 到 b、越走越淡的细线（屏幕坐标） */
  fadeLine(ax: number, ay: number, bx: number, by: number, colour: string, width: number): void {
    const { context } = this;
    const gradient = context.createLinearGradient(ax, ay, bx, by);
    gradient.addColorStop(0, colour);
    gradient.addColorStop(1, 'rgba(255, 255, 255, 0)');
    context.strokeStyle = gradient;
    context.lineWidth = Math.max(1, width * this.unit);
    context.beginPath();
    context.moveTo(ax, ay);
    context.lineTo(bx, by);
    context.stroke();
    this.drawn = true;
  }

  /** 一个空心的圆圈（屏幕坐标），瞄准镜用 */
  circle(x: number, y: number, radius: number, colour: string, width: number): void {
    const { context } = this;
    context.strokeStyle = colour;
    context.lineWidth = Math.max(1, width * this.unit);
    context.beginPath();
    context.arc(x, y, radius * this.unit, 0, Math.PI * 2);
    context.stroke();
    this.drawn = true;
  }

  /** 飘起来的数字：伤害、恢复的生命之类 */
  float(text: string, x: number, y: number, z: number, colour: string, size: number, random: Random): void {
    if (this.texts.length >= MAX_TEXTS) return;
    this.texts.push({
      x,
      y,
      z,
      age: 0,
      life: 0.8,
      text,
      colour,
      size,
      rise: 70 + random() * 30,
      drift: (random() - 0.5) * 80,
    });
  }

  /** 命中处的星形火花。平时是白的，暴击是橙色的、大一号 */
  spark(x: number, y: number, z: number, colour = '#fffbe0', size = 1): void {
    if (this.sparks.length >= MAX_SPARKS) return;
    this.sparks.push({ x, y, z, age: 0, colour, size });
  }

  /** 命中处朝四面八方溅出去的几道光屑 */
  streaks(x: number, y: number, z: number, colour: string, count: number, random: Random): void {
    for (let index = 0; index < count && this.lines.length < MAX_STREAKS; index++) {
      this.lines.push({
        x,
        y,
        z,
        // 均匀地朝一圈里各不相同的方向
        angle: ((index + random() * 0.7) / count) * Math.PI * 2,
        age: 0,
        life: STREAK_LIFE * (0.7 + random() * 0.6),
        colour,
        reach: 26 + random() * 34,
        width: 2 + random() * 1.5,
      });
    }
  }

  /** 一个往外扩、越扩越淡的圈 */
  ring(x: number, y: number, z: number, colour: string, from: number, to: number, life = RING_LIFE): void {
    if (this.rings.length >= MAX_RINGS) return;
    this.rings.push({ x, y, z, age: 0, life, from, to, colour, width: 4 });
  }

  /** 一团一闪就灭的柔光 */
  flare(x: number, y: number, z: number, colour: string, radius: number, life = FLARE_LIFE): void {
    if (this.flares.length >= MAX_FLARES) return;
    this.flares.push({ x, y, z, age: 0, life, radius, colour });
  }

  /** 地上的 radius 米在屏幕这个位置有多少像素：把沿着 x 挪一个 radius 的那个点也投影一下来比 */
  private spread(x: number, y: number, z: number, radius: number): number {
    this.project(x, y, z);
    const centre = this.x;
    this.project(x + radius, y, z);
    return Math.abs(this.x - centre);
  }

  /** 一种颜色一团的光斑小图（64×64，中间实、四周透明），画过一次就留着 */
  private blob(colour: string): HTMLCanvasElement {
    const cached = this.blobs.get(colour);
    if (cached) return cached;
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('浏览器不支持 2D 画布');
    const gradient = context.createRadialGradient(32, 32, 0, 32, 32, 32);
    gradient.addColorStop(0, colour);
    gradient.addColorStop(0.3, colour);
    gradient.addColorStop(1, 'rgba(255, 255, 255, 0)');
    context.fillStyle = gradient;
    context.fillRect(0, 0, 64, 64);
    this.blobs.set(colour, canvas);
    return canvas;
  }

  /** 一把碎屑：节段被打碎、木箱炸开的时候 */
  burst(
    x: number,
    y: number,
    z: number,
    colour: string,
    count: number,
    random: Random,
    speed = 9,
  ): void {
    for (let index = 0; index < count && this.particles.length < MAX_PARTICLES; index++) {
      const angle = random() * Math.PI * 2;
      const launch = speed * (0.35 + random() * 0.65);
      this.particles.push({
        x: x + (random() - 0.5) * 0.8,
        y,
        z: z + (random() - 0.5) * 0.8,
        vx: Math.cos(angle) * launch,
        vy: 5 + random() * speed * 0.8,
        vz: Math.sin(angle) * launch,
        age: 0,
        life: 0.45 + random() * 0.4,
        colour,
        size: 4 + random() * 5,
      });
    }
  }

  clear(): void {
    this.texts.length = 0;
    this.sparks.length = 0;
    this.lines.length = 0;
    this.rings.length = 0;
    this.flares.length = 0;
    this.particles.length = 0;
  }

  /** 推进所有效果的动画。dt 是游戏时间，游戏停着的时候不会调用 */
  update(dt: number): void {
    for (const text of this.texts) text.age += dt;
    for (const spark of this.sparks) spark.age += dt;
    for (const streak of this.lines) streak.age += dt;
    for (const ring of this.rings) ring.age += dt;
    for (const flare of this.flares) flare.age += dt;
    // 落地的碎屑贴着地面滑一小段
    const friction = Math.exp(-6 * dt);
    for (const particle of this.particles) {
      particle.age += dt;
      particle.vy -= 26 * dt;
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.z += particle.vz * dt;
      if (particle.y < 0.15) {
        particle.y = 0.15;
        particle.vy = 0;
        particle.vx *= friction;
        particle.vz *= friction;
      }
    }
    removeDead(this.texts, (text) => text.age < text.life);
    removeDead(this.sparks, (spark) => spark.age < SPARK_LIFE);
    removeDead(this.lines, (streak) => streak.age < streak.life);
    removeDead(this.rings, (ring) => ring.age < ring.life);
    removeDead(this.flares, (flare) => flare.age < flare.life);
    removeDead(this.particles, (particle) => particle.age < particle.life);
  }

  /** 下面三个按"被挡住的关系"从后往前画：碎屑、火花、飘字 */
  drawParticles(): void {
    const { context } = this;
    for (const particle of this.particles) {
      if (!this.project(particle.x, particle.y, particle.z)) continue;
      context.globalAlpha = Math.min(1, (particle.life - particle.age) / 0.25);
      context.fillStyle = particle.colour;
      context.beginPath();
      context.arc(this.x, this.y, (particle.size * this.unit) / 2, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
    if (this.particles.length > 0) this.drawn = true;
  }

  /** 一闪就灭的柔光：击碎、爆炸、暴击的中心 */
  drawFlares(): void {
    const { context } = this;
    for (const flare of this.flares) {
      const t = flare.age / flare.life;
      const reach = this.spread(flare.x, flare.y, flare.z, flare.radius * (0.6 + 0.5 * t)) + 6 * this.unit;
      if (!this.project(flare.x, flare.y, flare.z)) continue;
      context.globalAlpha = 1 - t * t;
      context.drawImage(this.blob(flare.colour), this.x - reach, this.y - reach, reach * 2, reach * 2);
    }
    context.globalAlpha = 1;
    if (this.flares.length > 0) this.drawn = true;
  }

  /** 往外扩、越扩越淡的冲击圈 */
  drawRings(): void {
    const { context } = this;
    for (const ring of this.rings) {
      const t = ring.age / ring.life;
      // 前快后慢地扩开
      const reach = ring.from + (ring.to - ring.from) * (1 - (1 - t) * (1 - t));
      const radius = this.spread(ring.x, ring.y, ring.z, reach);
      if (!this.project(ring.x, ring.y, ring.z)) continue;
      context.globalAlpha = 1 - t * t;
      context.strokeStyle = ring.colour;
      context.lineWidth = Math.max(1.5, ring.width * (1 - t * 0.7) * this.unit);
      context.beginPath();
      context.arc(this.x, this.y, radius, 0, Math.PI * 2);
      context.stroke();
    }
    context.globalAlpha = 1;
    if (this.rings.length > 0) this.drawn = true;
  }

  /** 命中处往外飞的光屑 */
  drawStreaks(): void {
    const { context } = this;
    for (const streak of this.lines) {
      if (!this.project(streak.x, streak.y, streak.z)) continue;
      const t = streak.age / streak.life;
      const reach = streak.reach * (0.3 + 0.7 * (1 - (1 - t) * (1 - t))) * this.unit;
      const cos = Math.cos(streak.angle);
      const sin = Math.sin(streak.angle);
      context.globalAlpha = 1 - t * t;
      context.strokeStyle = streak.colour;
      context.lineWidth = Math.max(1, streak.width * (1 - t * 0.6) * this.unit);
      context.beginPath();
      context.moveTo(this.x + cos * reach * 0.5, this.y + sin * reach * 0.5);
      context.lineTo(this.x + cos * reach, this.y + sin * reach);
      context.stroke();
    }
    context.globalAlpha = 1;
    if (this.lines.length > 0) this.drawn = true;
  }

  drawSparks(): void {
    const { context } = this;
    for (const spark of this.sparks) {
      if (!this.project(spark.x, spark.y, spark.z)) continue;
      const t = spark.age / SPARK_LIFE;
      const radius = (5 + 20 * t) * spark.size * this.unit;
      context.globalAlpha = 1 - t * t;
      context.fillStyle = spark.colour;
      context.beginPath();
      // 四个尖角的星星
      for (let corner = 0; corner < 8; corner++) {
        const angle = (corner * Math.PI) / 4 + Math.PI / 4;
        const reach = corner % 2 === 0 ? radius : radius * 0.38;
        const px = this.x + Math.cos(angle) * reach;
        const py = this.y + Math.sin(angle) * reach;
        if (corner === 0) context.moveTo(px, py);
        else context.lineTo(px, py);
      }
      context.closePath();
      context.fill();
    }
    context.globalAlpha = 1;
    if (this.sparks.length > 0) this.drawn = true;
  }

  drawTexts(): void {
    for (const text of this.texts) {
      if (!this.project(text.x, text.y, text.z)) continue;
      const t = text.age / text.life;
      // 头一小段从大缩到正常，最后四成淡出
      const pop = text.age < 0.08 ? 1.6 - (text.age / 0.08) * 0.6 : 1;
      this.context.globalAlpha = t > 0.6 ? 1 - (t - 0.6) / 0.4 : 1;
      this.text(
        text.text,
        this.x + text.drift * text.age * this.unit,
        this.y - text.rise * text.age * this.unit,
        text.colour,
        text.size * pop,
      );
    }
    this.context.globalAlpha = 1;
    if (this.texts.length > 0) this.drawn = true;
  }
}

/** 就地删掉不满足 keep 的元素，不重新分配数组 */
function removeDead<T>(items: T[], keep: (item: T) => boolean): void {
  let write = 0;
  for (let read = 0; read < items.length; read++) {
    if (keep(items[read])) items[write++] = items[read];
  }
  items.length = write;
}
