import * as THREE from 'three';
import { PERSON_JOINTS } from './Models';

/**
 * 黑洞吞城用到的全部材质和着色器。
 *
 * - 地面、道具、楼块在 MeshStandardMaterial 上打补丁（onBeforeCompile），保留光照、阴影和雾。
 * - 天空、海面、黑洞内壁和光环是独立的 ShaderMaterial。
 * - 所有自定义颜色都用 THREE.Color 的线性值，输出统一走 tonemapping + colorspace 两个块。
 */

/** 同时在场最多几个黑洞：玩家 + 7 个 AI */
export const MAX_HOLES = 8;

/** 地面挖洞用的共用参数：每个黑洞的 x、z、半径 */
export interface HoleUniforms {
  readonly uHoles: { value: THREE.Vector4[] };
  readonly uHoleCount: { value: number };
  readonly uTime: { value: number };
}

export function createHoleUniforms(): HoleUniforms {
  const holes: THREE.Vector4[] = [];
  for (let i = 0; i < MAX_HOLES; i++) holes.push(new THREE.Vector4(0, 0, 0, 0));
  return { uHoles: { value: holes }, uHoleCount: { value: 0 }, uTime: { value: 0 } };
}

/** 把一段代码接到某个 include 后面；锚点找不到时直接报错，免得着色器悄悄少了半截 */
function inject(source: string, anchor: string, code: string): string {
  if (!source.includes(anchor)) throw new Error(`着色器里找不到 ${anchor}`);
  return source.replace(anchor, `${anchor}\n${code}`);
}

const OUTPUT = ['#include <tonemapping_fragment>', '#include <colorspace_fragment>'].join('\n');

// ---------------------------------------------------------------- 地面

const GROUND_VERTEX_PARS = /* glsl */ `
attribute float aSurf;
varying vec2 vGroundPos;
varying float vSurf;
`;

const GROUND_VERTEX_MAIN = /* glsl */ `
vGroundPos = (modelMatrix * vec4(transformed, 1.0)).xz;
vSurf = aSurf;
`;

const GROUND_FRAGMENT_PARS = /* glsl */ `
uniform vec4 uHoles[${MAX_HOLES}];
uniform int uHoleCount;
uniform float uTime;
varying vec2 vGroundPos;
varying float vSurf;
float gShade = 1.0;

float hfHash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float hfNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hfHash(i);
  float b = hfHash(i + vec2(1.0, 0.0));
  float c = hfHash(i + vec2(0.0, 1.0));
  float d = hfHash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

// 这一点在不在哪个黑洞里；顺便算出坑口附近要压暗到什么程度（gShade）
bool hfInHole(vec2 p) {
  bool inside = false;
  for (int i = 0; i < ${MAX_HOLES}; i++) {
    if (i >= uHoleCount) break;
    vec4 h = uHoles[i];
    if (h.z <= 0.0) continue;
    vec2 delta = p - h.xy;
    float d = length(delta);
    float ang = atan(delta.y, delta.x);
    // 洞口边缘带一点会动的起伏，看起来不是死板的正圆
    float edge = h.z * (1.0 + 0.035 * sin(ang * 9.0 + uTime * 1.7 + float(i) * 1.3) + 0.02 * sin(ang * 23.0 - uTime * 2.3));
    if (d < edge) inside = true;
    // 洞口一条发黑的崩边，外面再一圈慢慢淡出的压暗
    float lip = smoothstep(edge, edge + 0.12 + edge * 0.05, d);
    float halo = smoothstep(edge, edge * 1.45 + 0.7, d);
    gShade = min(gShade, mix(mix(0.04, 0.6, lip), 1.0, halo));
  }
  return inside;
}

// 按地面种类加细节：柏油颗粒、人行道砖缝、草坪色差……
// 镜头拉远以后一个像素盖住好几粒细节，再逐像素采样就会闪成噪点：按像素 footprint 把细的那部分淡出到平均值
vec3 hfSurface(vec2 p, float surf, vec3 base) {
  float detail = 1.0 - smoothstep(0.08, 0.35, max(fwidth(p.x), fwidth(p.y)));
  float n = mix(0.5, hfNoise(p * 1.4), detail);
  float n2 = hfNoise(p * 0.13);
  if (surf < 0.5) {
    return base * (0.9 + 0.2 * n) * (0.93 + 0.14 * n2);
  } else if (surf < 1.5) {
    vec2 g = abs(fract(p / 2.0) - 0.5) * 2.0;
    float line = smoothstep(0.975, 0.995, max(g.x, g.y)) * detail;
    float checker = mod(floor(p.x / 2.0) + floor(p.y / 2.0), 2.0);
    return base * (0.95 + 0.1 * n) * (1.0 - 0.22 * line) * (0.96 + 0.08 * checker);
  } else if (surf < 2.5) {
    return base * (0.88 + 0.18 * n);
  } else if (surf < 3.5) {
    return base * (0.86 + 0.28 * n) * (0.9 + 0.2 * n2);
  } else if (surf < 4.5) {
    return base * (0.94 + 0.1 * n);
  } else if (surf < 5.5) {
    vec2 g = abs(fract(p / 3.0) - 0.5) * 2.0;
    float line = smoothstep(0.985, 0.998, max(g.x, g.y)) * detail;
    float checker = mod(floor(p.x / 3.0) + floor(p.y / 3.0), 2.0);
    return base * (0.95 + 0.08 * n) * (1.0 - 0.16 * line) * (0.95 + 0.1 * checker);
  } else if (surf < 6.5) {
    float ripple = sin(p.x * 1.3 + n * 4.0) * sin(p.y * 1.1 - n * 3.0);
    return base * (0.94 + 0.1 * ripple);
  } else if (surf < 7.5) {
    float plank = smoothstep(0.9, 1.0, abs(fract(p.x / 0.9 + p.y * 0.02) - 0.5) * 2.0);
    return base * (0.9 + 0.16 * n) * (1.0 - 0.3 * plank);
  }
  return base * (0.92 + 0.14 * n);
}
`;

const GROUND_FRAGMENT_HOLE = /* glsl */ `
if (hfInHole(vGroundPos)) discard;
`;

const GROUND_FRAGMENT_SURFACE = /* glsl */ `
diffuseColor.rgb = hfSurface(vGroundPos, vSurf, diffuseColor.rgb) * gShade;
`;

/** 整张地面共用的材质：顶点色 + 地面种类，黑洞半径以内直接丢弃像素 */
export function createGroundMaterial(holes: HoleUniforms): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.94, metalness: 0 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, holes);
    shader.vertexShader = inject(shader.vertexShader, '#include <common>', GROUND_VERTEX_PARS);
    shader.vertexShader = inject(shader.vertexShader, '#include <begin_vertex>', GROUND_VERTEX_MAIN);
    shader.fragmentShader = inject(shader.fragmentShader, '#include <common>', GROUND_FRAGMENT_PARS);
    shader.fragmentShader = inject(shader.fragmentShader, '#include <clipping_planes_fragment>', GROUND_FRAGMENT_HOLE);
    shader.fragmentShader = inject(shader.fragmentShader, '#include <color_fragment>', GROUND_FRAGMENT_SURFACE);
  };
  material.customProgramCacheKey = () => 'hole-feast-ground';
  return material;
}

// ---------------------------------------------------------------- 道具（顶点材质）

// 几何体里带 aColor（固有色）、aMat（金属度、粗糙度）、aTint（是否跟实例颜色变），
// 所以行人、汽车、树、路灯……全部共用这一个材质，每种模型只要一次 draw call。
const VERTEX_PARS = /* glsl */ `
attribute vec3 aColor;
attribute vec2 aMat;
attribute float aTint;
varying vec3 vBaseColor;
varying vec2 vMat;
varying vec3 vTint;
`;

const VERTEX_MAIN = /* glsl */ `
vBaseColor = aColor;
vMat = aMat;
vTint = mix(vec3(1.0), vColor.rgb, aTint);
`;

const FRAGMENT_PARS = /* glsl */ `
varying vec3 vBaseColor;
varying vec2 vMat;
varying vec3 vTint;
`;

export function createVertexMaterial(): THREE.MeshStandardMaterial {
  return createVertex(false);
}

/**
 * 会淡出的那一版顶点材质：每个实例带一个不透明度（几何体里要有 aFade 属性）。
 * 给楼的附加件用——楼挡住玩家时要整体变透明，屋顶和雨篷也得跟着变。
 */
export function createFadeableVertexMaterial(): THREE.MeshStandardMaterial {
  return createVertex(true);
}

const FADE_VERTEX_PARS = [VERTEX_PARS, 'attribute float aFade;', 'varying float vFade;'].join('\n');
const FADE_VERTEX_MAIN = [VERTEX_MAIN, 'vFade = aFade;'].join('\n');
const FADE_FRAGMENT_PARS = [FRAGMENT_PARS, 'varying float vFade;'].join('\n');
const FADE_FRAGMENT_COLOR = ['diffuseColor.rgb = vBaseColor * vTint;', 'diffuseColor.a = vFade;'].join('\n');

function createVertex(fadeable: boolean): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0, transparent: fadeable });  material.onBeforeCompile = (shader) => {
    shader.vertexShader = inject(shader.vertexShader, '#include <common>', fadeable ? FADE_VERTEX_PARS : VERTEX_PARS);
    shader.vertexShader = inject(shader.vertexShader, '#include <color_vertex>', fadeable ? FADE_VERTEX_MAIN : VERTEX_MAIN);
    shader.fragmentShader = inject(shader.fragmentShader, '#include <common>', fadeable ? FADE_FRAGMENT_PARS : FRAGMENT_PARS);
    shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', fadeable ? FADE_FRAGMENT_COLOR : 'diffuseColor.rgb = vBaseColor * vTint;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vMat.x;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vMat.y;');
  };
  material.customProgramCacheKey = () => (fadeable ? 'hole-feast-vertex-fade' : 'hole-feast-vertex');
  return material;
}

// ---------------------------------------------------------------- 行人（手脚会摆的顶点材质）

/**
 * 行人的步态，全部在顶点着色器里算，不增加绘制调用。
 * 顶点带 aLimb：0 是身子，1、2 是两条腿，3、4 是两条胳膊（1 和 3 在同一侧，x < 0）。
 * 实例带 aGait：走路的相位（弧度）、步幅（0 站着，1 正常走）、惊慌（0 到 1）、跑的程度（0 走，1 跑）。
 * 都是硬关节：小腿绕膝盖、小臂绕手肘先转，整条腿再绕髋、整条胳膊再绕肩转。正角度是往前抬（+z 是正面）。
 */
const GAIT_PARS = /* glsl */ `
attribute float aLimb;
attribute vec4 aGait;
const vec3 HF_HIP = vec3(${[...PERSON_JOINTS.hip].map((value) => value.toFixed(4)).join(', ')});
const vec3 HF_KNEE = vec3(${[...PERSON_JOINTS.knee].map((value) => value.toFixed(4)).join(', ')});
const vec3 HF_SHOULDER = vec3(${[...PERSON_JOINTS.shoulder].map((value) => value.toFixed(4)).join(', ')});
const vec3 HF_ELBOW = vec3(${[...PERSON_JOINTS.elbow].map((value) => value.toFixed(4)).join(', ')});

bool hfIsLeg() {
  return aLimb < 2.5;
}

float hfSide() {
  return (aLimb == 1.0 || aLimb == 3.0) ? -1.0 : 1.0;
}

vec3 hfSwingX(vec3 p, vec3 pivot, float a) {
  float c = cos(a);
  float s = sin(a);
  float y = p.y - pivot.y;
  float z = p.z - pivot.z;
  return vec3(p.x, pivot.y + c * y - s * z, pivot.z + s * y + c * z);
}

vec3 hfTurnX(vec3 n, float a) {
  float c = cos(a);
  float s = sin(a);
  return vec3(n.x, c * n.y - s * n.z, s * n.y + c * n.z);
}

vec3 hfSwingZ(vec3 p, vec3 pivot, float a) {
  float c = cos(a);
  float s = sin(a);
  float x = p.x - pivot.x;
  float y = p.y - pivot.y;
  return vec3(pivot.x + c * x - s * y, pivot.y + s * x + c * y, p.z);
}

vec3 hfTurnZ(vec3 n, float a) {
  float c = cos(a);
  float s = sin(a);
  return vec3(c * n.x - s * n.y, s * n.x + c * n.y, n.z);
}

/** 根上的关节（髋、肩）转多少，中间的关节（膝盖、手肘）弯多少，胳膊往外张多少 */
void hfJoints(out float root, out float joint, out float splay) {
  float side = hfSide();
  float s = sin(aGait.x) * side;
  float c = cos(aGait.x) * side;
  float stride = aGait.y;
  float panic = aGait.z;
  float run = aGait.w;
  float lift = 1.0 + 0.4 * panic;
  if (hfIsLeg()) {
    // 腿：往前摆，往前迈的那半圈把小腿折起来；跑起来步子大、膝盖抬得高
    root = s * mix(0.45, 0.95 * lift, run) * stride;
    joint = -stride * (max(0.0, c) * mix(0.6, 1.35 * lift, run) + 0.08);
    splay = 0.0;
  } else {
    // 胳膊：平时和同侧的腿反着摆；惊慌时两只手举过头顶，小臂一开一合地乱挥
    float swing = -s * mix(0.35, 0.85, run) * stride;
    float bend = stride * mix(0.6, 1.0, run) * (0.2 + 0.5 * max(0.0, -c));
    float flap = sin(aGait.x * 2.0 + side * 1.3);
    root = mix(swing, -(2.3 + 0.3 * s), panic);
    joint = mix(bend, 0.6 + 0.5 * flap, panic);
    splay = side * mix(0.1 * stride, 0.38, panic);
  }
}

vec3 hfGaitPoint(vec3 p, float root, float joint, float splay) {
  float side = hfSide();
  vec3 mirror = vec3(side, 1.0, 1.0);
  if (hfIsLeg()) {
    if (p.y < HF_KNEE.y) p = hfSwingX(p, HF_KNEE * mirror, joint);
    return hfSwingX(p, HF_HIP * mirror, root);
  }
  if (p.y < HF_ELBOW.y) p = hfSwingX(p, HF_ELBOW * mirror, joint);
  vec3 shoulder = HF_SHOULDER * mirror;
  p = hfSwingX(p, shoulder, root);
  return hfSwingZ(p, shoulder, splay);
}

/** 法线跟着同一套关节转：bend 是已经决定要不要弯的那一截（小腿、小臂才弯） */
vec3 hfGaitNormal(vec3 n, float root, float bend, float splay) {
  if (hfIsLeg()) return hfTurnX(n, bend + root);
  return hfTurnZ(hfTurnX(n, bend + root), splay);
}
`;

const GAIT_BEGIN_NORMAL = /* glsl */ `
vec3 objectNormal = vec3(normal);
if (aLimb > 0.5) {
  float hfRoot;
  float hfJoint;
  float hfSplay;
  hfJoints(hfRoot, hfJoint, hfSplay);
  float hfBend = position.y < (hfIsLeg() ? HF_KNEE.y : HF_ELBOW.y) ? hfJoint : 0.0;
  objectNormal = hfGaitNormal(objectNormal, hfRoot, hfBend, hfSplay);
}
`;

const GAIT_BEGIN_VERTEX = /* glsl */ `
vec3 transformed = vec3(position);
if (aLimb > 0.5) {
  float hfRoot;
  float hfJoint;
  float hfSplay;
  hfJoints(hfRoot, hfJoint, hfSplay);
  transformed = hfGaitPoint(position, hfRoot, hfJoint, hfSplay);
}
`;

/** 行人用的顶点材质：共用顶点材质 + 手脚摆动 */
export function createWalkerMaterial(): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0 });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = inject(shader.vertexShader, '#include <common>', `${GAIT_PARS}\n${VERTEX_PARS}`);
    shader.vertexShader = inject(shader.vertexShader, '#include <color_vertex>', VERTEX_MAIN);
    shader.vertexShader = shader.vertexShader.replace('#include <beginnormal_vertex>', GAIT_BEGIN_NORMAL);
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', GAIT_BEGIN_VERTEX);
    shader.fragmentShader = inject(shader.fragmentShader, '#include <common>', FRAGMENT_PARS);
    shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb = vBaseColor * vTint;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vMat.x;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vMat.y;');
  };
  material.customProgramCacheKey = () => 'hole-feast-vertex-walker';
  return material;
}

/** 行人的影子也用同一套步态，不然跑起来地上是一个立正的小人 */
export function createWalkerDepthMaterial(): THREE.MeshDepthMaterial {
  const material = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = inject(shader.vertexShader, '#include <common>', GAIT_PARS);
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', GAIT_BEGIN_VERTEX);
  };
  material.customProgramCacheKey = () => 'hole-feast-walker-depth';
  return material;
}

// ---------------------------------------------------------------- 楼块

// 一个单位立方体，靠实例矩阵拉成任意大小的楼。立面上的窗、楼层的腰线、屋顶的颜色都在着色器里算。
const BUILDING_VERTEX_PARS = /* glsl */ `
attribute vec3 aRoof;
attribute vec4 aStyle;
varying vec3 vLocal;
varying vec3 vScale;
varying vec3 vFace;
varying vec3 vRoof;
varying vec4 vStyle;
`;

const BUILDING_VERTEX_MAIN = /* glsl */ `
vLocal = position;
vFace = normal;
#ifdef USE_INSTANCING
  vScale = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
#else
  vScale = vec3(1.0);
#endif
vRoof = aRoof;
vStyle = aStyle;
`;

const BUILDING_FRAGMENT_PARS = /* glsl */ `
varying vec3 vLocal;
varying vec3 vScale;
varying vec3 vFace;
varying vec3 vRoof;
varying vec4 vStyle;
float gWin = 0.0;
float gLit = 0.0;
`;

const BUILDING_FRAGMENT_FACADE = /* glsl */ `
{
  vec3 n = normalize(vFace);
  vec3 wall = diffuseColor.rgb;
  if (n.y > 0.5) {
    diffuseColor.rgb = vRoof * 0.9;
  } else if (n.y < -0.5) {
    diffuseColor.rgb = wall * 0.5;
  } else {
    bool glassTower = vStyle.x > 0.5;
    bool alongX = abs(n.x) < 0.5;
    float wallLen = alongX ? vScale.x : vScale.z;
    float u = (alongX ? vLocal.x * vScale.x : vLocal.z * vScale.z) + wallLen * 0.5;
    float v = vLocal.y * vScale.y;
    float colW = glassTower ? 1.5 : 2.9;
    float floorH = glassTower ? 3.4 : 3.1;
    float cols = max(floor(wallLen / colW), 1.0);
    float col = floor(u / colW);
    float cu = fract(u / colW);
    float row = floor(v / floorH);
    float cv = fract(v / floorH);
    float side = (wallLen - cols * colW) * 0.5;
    float inside = step(side, u) * step(u, wallLen - side);
    float upper = step(1.0, row);
    float winX = glassTower ? step(0.07, cu) * step(cu, 0.93) : step(0.2, cu) * step(cu, 0.8);
    float winY = glassTower ? step(0.1, cv) * step(cv, 0.9) : step(0.24, cv) * step(cv, 0.84);
    float shopX = step(0.06, cu) * step(cu, 0.94);
    float shopY = step(0.14, cv) * step(cv, 0.8);
    float isWin = inside * mix(shopX * shopY, winX * winY, upper);
    float rnd = fract(sin(dot(vec2(col, row) + vStyle.y, vec2(12.9898, 78.233))) * 43758.5453);
    float lit = step(0.8, rnd) * vStyle.w;
    vec3 glass = mix(vec3(0.17, 0.35, 0.47), vec3(0.64, 0.88, 1.0), cv);
    vec3 warm = vec3(1.0, 0.74, 0.42);
    vec3 shop = mix(vec3(0.07, 0.12, 0.15), vec3(0.3, 0.5, 0.58), cv);
    vec3 pane = mix(shop, mix(glass, warm, lit), upper);
    diffuseColor.rgb = mix(wall, pane, isWin);
    float band = smoothstep(0.0, 0.04, cv) * (1.0 - smoothstep(0.06, 0.12, cv));
    diffuseColor.rgb = mix(diffuseColor.rgb, wall * 0.8, band * (1.0 - isWin) * 0.6);
    gWin = isWin;
    gLit = lit * isWin;
  }
  diffuseColor.a = vStyle.z;
}
`;

export interface BuildingMaterialUniforms {
  readonly uLitStrength: { value: number };
}

/** 楼块材质：transparent 是为了每个楼能单独淡出（挡住玩家视线时） */
export function createBuildingMaterial(): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, transparent: true, envMapIntensity: 1.1 });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = inject(shader.vertexShader, '#include <common>', BUILDING_VERTEX_PARS);
    shader.vertexShader = inject(shader.vertexShader, '#include <begin_vertex>', BUILDING_VERTEX_MAIN);
    shader.fragmentShader = inject(shader.fragmentShader, '#include <common>', BUILDING_FRAGMENT_PARS);
    shader.fragmentShader = inject(shader.fragmentShader, '#include <color_fragment>', BUILDING_FRAGMENT_FACADE);
    shader.fragmentShader = shader.fragmentShader.replace('#include <metalnessmap_fragment>', 'float metalnessFactor = mix(0.0, 0.5, gWin);');
    shader.fragmentShader = shader.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.88, 0.14, gWin);');
    shader.fragmentShader = inject(shader.fragmentShader, '#include <emissivemap_fragment>', 'totalEmissiveRadiance += vec3(1.0, 0.68, 0.36) * gLit * 0.6;');
  };
  material.customProgramCacheKey = () => 'hole-feast-building';
  return material;
}

// ---------------------------------------------------------------- 天空

export interface SkyColors {
  readonly top: THREE.Color;
  readonly horizon: THREE.Color;
  readonly ground: THREE.Color;
  readonly sunColor: THREE.Color;
  readonly sunDirection: THREE.Vector3;
}

/** 天空穹顶：上蓝下暖的渐变 + 太阳光晕；下半球给地面色，这样拿它做环境贴图时反射才对 */
export function createSkyMaterial(colors: SkyColors): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTop: { value: colors.top },
      uHorizon: { value: colors.horizon },
      uGround: { value: colors.ground },
      uSunColor: { value: colors.sunColor },
      uSunDir: { value: colors.sunDirection },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDirection;
      void main() {
        vDirection = (modelMatrix * vec4(position, 1.0)).xyz - cameraPosition;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uTop;
      uniform vec3 uHorizon;
      uniform vec3 uGround;
      uniform vec3 uSunColor;
      uniform vec3 uSunDir;
      varying vec3 vDirection;
      void main() {
        vec3 d = normalize(vDirection);
        float up = smoothstep(-0.04, 0.62, d.y);
        vec3 col = mix(uHorizon, uTop, pow(up, 0.75));
        col = mix(col, mix(uHorizon, uGround, smoothstep(0.0, 0.3, -d.y)), step(d.y, 0.0));
        float sun = max(dot(d, uSunDir), 0.0);
        col += uSunColor * (pow(sun, 700.0) * 1.6 + pow(sun, 26.0) * 0.3 + pow(sun, 4.0) * 0.1);
        gl_FragColor = vec4(col, 1.0);
        ${OUTPUT}
      }
    `,
    side: THREE.BackSide,
    depthWrite: false,
  });
}

// ---------------------------------------------------------------- 海面

export interface WaterUniforms {
  readonly uTime: { value: number };
  readonly uSunDir: { value: THREE.Vector3 };
  readonly uShallow: { value: THREE.Color };
  readonly uDeep: { value: THREE.Color };
  readonly uSky: { value: THREE.Color };
  readonly uHorizon: { value: THREE.Color };
  /** 红通道：离岸距离（0 在岸边，到 60 米变成 1） */
  readonly uShore: { value: THREE.Texture };
  readonly uMapMin: { value: THREE.Vector2 };
  readonly uMapSize: { value: number };
}

export function createWaterMaterial(uniforms: WaterUniforms): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: uniforms as unknown as { [uniform: string]: THREE.IUniform },
    vertexShader: /* glsl */ `
      varying vec3 vWorld;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vWorld = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uShallow;
      uniform vec3 uDeep;
      uniform vec3 uSky;
      uniform vec3 uHorizon;
      uniform sampler2D uShore;
      uniform vec2 uMapMin;
      uniform float uMapSize;
      varying vec3 vWorld;

      float hash(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
      }

      void main() {
        vec2 p = vWorld.xz;
        float t = uTime;
        // 三组方向不同的波，叠出水面法线
        vec2 d1 = normalize(vec2(1.0, 0.35));
        vec2 d2 = normalize(vec2(-0.55, 1.0));
        vec2 d3 = normalize(vec2(0.8, -0.7));
        vec2 grad = d1 * (0.10 * 0.22 * cos(dot(p, d1) * 0.22 + t * 0.9));
        grad += d2 * (0.07 * 0.37 * cos(dot(p, d2) * 0.37 + t * 1.3));
        grad += d3 * (0.05 * 0.61 * cos(dot(p, d3) * 0.61 + t * 1.7));
        grad += (vec2(noise(p * 1.7 + t * 0.2), noise(p * 1.7 + 31.0 - t * 0.18)) - 0.5) * 0.06;
        vec3 normal = normalize(vec3(-grad.x, 1.0, -grad.y));

        vec2 uv = (p - uMapMin) / uMapSize;
        float shore = clamp(texture2D(uShore, uv).r, 0.0, 1.0);
        vec3 col = mix(uShallow, uDeep, smoothstep(0.02, 0.6, shore));

        vec3 viewDir = normalize(cameraPosition - vWorld);
        float fresnel = pow(1.0 - max(dot(viewDir, normal), 0.0), 3.0);
        col = mix(col, uSky, fresnel * 0.5);

        vec3 reflected = reflect(-uSunDir, normal);
        col += vec3(1.0, 0.86, 0.62) * pow(max(dot(reflected, viewDir), 0.0), 140.0) * 1.6;

        // 往岸边推的泡沫线和贴岸的白边
        // 一道道往岸边推的浪：位置和粗细都用噪声打乱，不要成为整齐的平行线
        float band = abs(fract(shore * 15.0 - t * 0.2 + noise(p * 0.045) * 0.7) - 0.5);
        float foam = (1.0 - smoothstep(0.38 + noise(p * 0.2) * 0.1, 0.5, band)) * (1.0 - smoothstep(0.05, 0.34, shore)) * smoothstep(0.01, 0.05, shore) * (0.35 + noise(p * 0.13 + 7.0));
        foam += (1.0 - smoothstep(0.0, 0.035, shore)) * 0.9;
        foam *= 0.7 + 0.3 * noise(p * 0.9 + t * 0.1);
        col = mix(col, vec3(0.96, 0.98, 0.97), clamp(foam, 0.0, 0.85));

        float dist = distance(cameraPosition.xz, p);
        col = mix(col, uHorizon, smoothstep(420.0, 1900.0, dist));
        gl_FragColor = vec4(col, 1.0);
        ${OUTPUT}
      }
    `,
  });
}

// ---------------------------------------------------------------- 黑洞

/** 黑洞内壁：从洞口的暗紫到洞底的纯黑，带旋转的螺旋流光 */
export function createVoidMaterial(color: THREE.Color): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: color.clone() },
      uTime: { value: 0 },
      uPulse: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vLocal;
      void main() {
        vLocal = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uTime;
      uniform float uPulse;
      varying vec3 vLocal;
      void main() {
        float h = clamp(vLocal.y + 0.5, 0.0, 1.0);
        float ang = atan(vLocal.z, vLocal.x);
        vec3 deep = vec3(0.004, 0.001, 0.009);
        vec3 rim = uColor * 0.5 + vec3(0.03, 0.006, 0.05);
        vec3 col = mix(deep, rim, pow(h, 2.6));
        // 三道旋臂往洞里卷，越靠洞口越亮；吞东西时整圈亮一下
        float a1 = sin(ang * 5.0 + h * 11.0 - uTime * 1.5) * 0.5 + 0.5;
        float a2 = sin(ang * 9.0 - h * 7.0 - uTime * 2.3) * 0.5 + 0.5;
        float a3 = sin(ang * 3.0 + h * 17.0 - uTime * 0.9) * 0.5 + 0.5;
        float arms = a1 * a1 * a1 * 0.42 + a2 * a2 * a2 * a2 * 0.26 + a3 * a3 * 0.14;
        col += uColor * arms * pow(h, 1.2) * (1.1 + 1.2 * uPulse);
        // 洞口一圈亮边
        col += uColor * smoothstep(0.86, 1.0, h) * 0.7;
        gl_FragColor = vec4(col, 1.0);
        ${OUTPUT}
      }
    `,
    side: THREE.BackSide,
  });
}

/** 洞口的发光环：加色混合，贴着洞口最亮，向外散掉；有流动的条纹 */
export function createRingMaterial(color: THREE.Color): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: color.clone() },
      uTime: { value: 0 },
      uPulse: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vLocal;
      void main() {
        vLocal = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uTime;
      uniform float uPulse;
      varying vec3 vLocal;
      void main() {
        float d = length(vLocal.xz);
        float t = clamp((d - 0.9) / 0.36, 0.0, 1.0);
        float ang = atan(vLocal.z, vLocal.x);
        // 贴着洞口一条白热的细边，外面是带流动条纹的彩色光
        float hot = smoothstep(0.22, 0.0, t);
        float core = pow(1.0 - t, 2.2);
        float flow = 0.68 + 0.32 * sin(ang * 12.0 - uTime * 2.4) * sin(ang * 5.0 + uTime * 1.1);
        float alpha = (core * flow + hot * 1.2) * (0.55 + 0.6 * uPulse);
        vec3 col = uColor * (1.0 + 1.2 * uPulse) * (0.7 + 0.9 * core) + vec3(1.0, 0.96, 1.0) * hot * 1.3;
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
        ${OUTPUT}
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
}

/**
 * 洞口外面一圈慢慢散掉的光晕（不用后期泛光，贴地放一个加色的圆盘就够了）。
 * 圆盘半径是洞口半径的 2.6 倍；洞里面（半径 0.96 以内）不画，免得把虚空照亮。
 */
export function createHaloMaterial(color: THREE.Color): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: color.clone() },
      uTime: { value: 0 },
      uPulse: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vLocal;
      void main() {
        vLocal = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uTime;
      uniform float uPulse;
      varying vec3 vLocal;
      void main() {
        float d = length(vLocal.xz);
        float ang = atan(vLocal.z, vLocal.x);
        // 缓慢转动的四瓣光，免得光晕是个死板的圆
        float lobe = 0.8 + 0.2 * sin(ang * 4.0 + uTime * 0.7);
        float alpha = smoothstep(0.96, 1.14, d) * exp(-(d - 1.0) * 3.0) * lobe * (0.42 + 0.3 * uPulse);
        gl_FragColor = vec4(uColor * (0.55 + 0.5 * uPulse), alpha);
        ${OUTPUT}
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
}
