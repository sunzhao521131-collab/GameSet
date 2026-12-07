import * as THREE from 'three';

/** 太阳相对视线中心的偏移：MergeSnake 把灯放在这儿，反光也按它的方向算 */
export const SUN_OFFSET = new THREE.Vector3(-13, 19, 12);

/** 太阳的方向（世界坐标，单位向量） */
const SUN = SUN_OFFSET.clone().normalize();
/** 镜头后上方的一大片柔光（世界坐标）：镜头在 +Z 那一边、俯角 56°，朝镜头的斜面上会出现一条宽宽的高光 */
const SOFTBOX = new THREE.Vector3(0.25, 0.7, 0.67).normalize();

export interface GlossOptions {
  /** 反光强度：1 是正常；墙这种只要一点哑光的给小一点 */
  readonly strength?: number;
  /**
   * 糖果方块的两处补光：底下压暗一点（像坐在地上）、顶面提亮一点（像打了蜡）。
   * 'position' 按几何体自己的 y（单位方块，-0.5 到 0.5）压暗；'normal' 只按朝向（圆滚滚的蛇头没有"底下一截"）
   */
  readonly candy?: 'position' | 'normal';
}

const vector = (value: THREE.Vector3): string => `vec3(${value.x.toFixed(5)}, ${value.y.toFixed(5)}, ${value.z.toFixed(5)})`;

/**
 * 天光和两块光的颜色（线性值，可以大于 1）。
 * 天光压得比较暗：反光是叠一层白，环境太亮的话整个面都泛白、颜色发灰，那是"雾"不是"光泽"；
 * 有光泽感的是局部的亮斑（太阳、镜头后上方那片柔光）加上其余地方饱满的颜色
 */
const SKY = /* glsl */ `
  const vec3 GLOSS_ZENITH = vec3(0.5, 0.6, 0.8);
  const vec3 GLOSS_HORIZON = vec3(0.95, 1.0, 1.05);
  const vec3 GLOSS_GROUND = vec3(0.16, 0.24, 0.14);
  const vec3 GLOSS_SUN = ${vector(SUN)};
  const vec3 GLOSS_SOFTBOX = ${vector(SOFTBOX)};
  const vec3 GLOSS_SUN_COLOR = vec3(3.2, 3.0, 2.6);
  const vec3 GLOSS_SOFTBOX_COLOR = vec3(2.0, 2.05, 2.1);
`;

/** 插在 opaque_fragment 前面的那一段：把反光加进 outgoingLight */
function glossFragment(strength: number, candy: GlossOptions['candy']): string {
  return /* glsl */ `
  {
    vec3 glossView = normalize(cameraPosition - vGlossWorld);
    // 双面的材质（出口的门面）从背面看时，法线要翻过来
    vec3 glossNormal = normalize(vGlossWorldNormal);
    if (!gl_FrontFacing) glossNormal = -glossNormal;
    float glossFacing = clamp(dot(glossNormal, glossView), 0.0, 1.0);
    vec3 glossReflect = reflect(-glossView, glossNormal);
    float glossRough = material.roughness;

    // 天光：越粗糙，地平线越糊
    float glossBlur = 0.04 + glossRough * 0.4;
    vec3 glossSky = mix(GLOSS_HORIZON, GLOSS_ZENITH, smoothstep(0.0, 0.7, glossReflect.y));
    vec3 glossGround = mix(GLOSS_HORIZON, GLOSS_GROUND, smoothstep(0.0, 0.4, -glossReflect.y));
    vec3 glossEnvironment = mix(glossGround, glossSky, smoothstep(-glossBlur, glossBlur, glossReflect.y));

    // 太阳的亮斑和镜头后上方那片柔光：表面越光滑，越小越亮。柔光是朝镜头的斜面上一团宽宽的高光，太阳的是一点很亮的
    float glossSun = pow(max(dot(glossReflect, GLOSS_SUN), 0.0), mix(600.0, 8.0, glossRough)) * mix(1.0, 0.03, glossRough);
    float glossSoftbox = pow(max(dot(glossReflect, GLOSS_SOFTBOX), 0.0), mix(120.0, 4.0, glossRough));
    glossEnvironment += GLOSS_SUN_COLOR * glossSun + GLOSS_SOFTBOX_COLOR * glossSoftbox;

    // 菲涅耳：越光滑的面底子越亮（像上了层清漆），金属按本色反；掠射角全都变成镜面
    float glossBase = 0.04 + 0.2 * pow(1.0 - glossRough, 2.0);
    vec3 glossF0 = mix(vec3(glossBase), diffuseColor.rgb, metalnessFactor);
    vec3 glossFresnel = glossF0 + (1.0 - glossF0) * pow(1.0 - glossFacing, 5.0);
    outgoingLight += glossEnvironment * glossFresnel * ${strength.toFixed(3)};
    ${
      // 糖果方块的顶面提亮（像打了蜡）：跟着方块自己的颜色走，远处也不发白
      candy ? 'outgoingLight += diffuseColor.rgb * smoothstep(0.55, 0.95, normalize(vGlossLocalNormal).y) * 0.16;' : ''
    }
  }
  #include <opaque_fragment>
`;
}

/**
 * 给一个受光的材质加上"光泽"：按反射方向在一片假的环境里取颜色——天光（地平线一圈最亮）、太阳的亮斑、
 * 镜头后上方一片柔光——再按菲涅耳混上去。不采样环境贴图：手机上省掉每个像素好几次贴图读取，
 * 也不会像贴了环境贴图那样把漫反射一起提亮、颜色发灰。
 * 都是按世界坐标算的，实例怎么摆、物体怎么转都对。太阳的亮斑不吃影子（环境反光本来就不投影）。
 *
 * 要在材质第一次被渲染之前调用（onBeforeCompile 只在编译程序的时候生效）。
 */
export function addGloss(material: THREE.MeshStandardMaterial, options: GlossOptions = {}): void {
  // 模型里好几个零件共用同一个材质，重复加会编译不过；加过一次就不再加
  if (material.userData.gloss) return;
  material.userData.gloss = true;
  const strength = options.strength ?? 1;
  const candy = options.candy;
  const varyings = candy ? 'varying vec3 vGlossLocal;\nvarying vec3 vGlossLocalNormal;\n' : '';
  // 材质原来就改过着色器的话（比如迷宫墙的两种颜色），先让它改，再往上加
  const previous = material.onBeforeCompile.bind(material);
  const previousKey = material.customProgramCacheKey();

  material.onBeforeCompile = (shader, renderer) => {
    previous(shader, renderer);
    shader.vertexShader = `varying vec3 vGlossWorld;\nvarying vec3 vGlossWorldNormal;\n${varyings}${shader.vertexShader.replace(
      '#include <defaultnormal_vertex>',
      `#include <defaultnormal_vertex>
      {
        vec3 glossNormal = objectNormal;
        ${candy ? 'vGlossLocal = position;\nvGlossLocalNormal = objectNormal;' : ''}
        #ifdef USE_INSTANCING
          glossNormal = mat3(instanceMatrix) * glossNormal;
          vGlossWorld = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz;
        #else
          vGlossWorld = (modelMatrix * vec4(position, 1.0)).xyz;
        #endif
        vGlossWorldNormal = normalize(mat3(modelMatrix) * glossNormal);
      }`,
    )}`;

    let fragment = shader.fragmentShader;
    if (candy === 'position') {
      fragment = fragment.replace(
        '#include <color_fragment>',
        // 底下压暗一点，方块像是坐在地上
        '#include <color_fragment>\ndiffuseColor.rgb *= mix(0.8, 1.0, smoothstep(-0.5, 0.15, vGlossLocal.y));',
      );
    }
    shader.fragmentShader = `varying vec3 vGlossWorld;\nvarying vec3 vGlossWorldNormal;\n${varyings}${SKY}${fragment.replace(
      '#include <opaque_fragment>',
      glossFragment(strength, candy),
    )}`;
  };
  // 每个材质的 onBeforeCompile 是各不相同的闭包，默认的缓存键（函数源码）分不出选项，得自己给
  material.customProgramCacheKey = () => `gloss-${strength}-${candy ?? 'none'}-${previousKey}`;
  material.needsUpdate = true;
}
