import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import type { PalmBathAtmosphere } from './palmBathRadiosityBaker';

/**
 * Early-2000s consumer-camera optics for the Palm Bath scene.
 *
 *   RenderPass (linear HDR, half-float, MSAA when available)
 *     -> UnrealBloomPass (Pro-Mist style wide halation from steam, window and porcelain highlights)
 *     -> OutputPass (AgX tone map + sRGB encode)
 *     -> VintageSanctuaryOptics (display-referred grade, calibrated against /home/antigravity/image.png):
 *          gentle optical MTF softness, lifted milky black floor, restrained saturation,
 *          split tone (olive shadows / cool periwinkle highlights), soft chromatic edge,
 *          light vignette and CCD luma+chroma micro grain.
 */

const VintageSanctuaryOpticsShader = {
  name: 'VintageSanctuaryOpticsShader',
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uRes: { value: new THREE.Vector2(800, 600) },
    uTime: { value: 0 },
    uGrade: { value: 1 },
    uSun: { value: 0 },
    uLift: { value: 0.105 },
    uSat: { value: 0.78 },
    uSoft: { value: 0.32 },
    uGrain: { value: 0.024 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec2 uRes;
    uniform float uTime;
    uniform float uGrade;
    uniform float uSun;
    uniform float uLift;
    uniform float uSat;
    uniform float uSoft;
    uniform float uGrain;
    varying vec2 vUv;

    float hash12(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    void main() {
      vec3 src = texture2D(tDiffuse, vUv).rgb;
      if (uGrade < 0.5) {
        gl_FragColor = vec4(src, 1.0);
        return;
      }
      vec2 px = 1.0 / uRes;
      vec2 dc = vUv - 0.5;
      float r2 = dot(dc, dc);

      // Lateral chromatic aberration of a cheap zoom lens (edges only)
      vec2 ca = dc * r2 * 0.006;
      vec3 col;
      col.r = texture2D(tDiffuse, vUv + ca).r;
      col.g = src.g;
      col.b = texture2D(tDiffuse, vUv - ca).b;

      // Optical MTF roll-off: soft 9-tap tent blended in (JPEG-era compact camera softness)
      vec3 blur = src * 0.25;
      blur += texture2D(tDiffuse, vUv + vec2(px.x, 0.0)).rgb * 0.125;
      blur += texture2D(tDiffuse, vUv - vec2(px.x, 0.0)).rgb * 0.125;
      blur += texture2D(tDiffuse, vUv + vec2(0.0, px.y)).rgb * 0.125;
      blur += texture2D(tDiffuse, vUv - vec2(0.0, px.y)).rgb * 0.125;
      blur += texture2D(tDiffuse, vUv + px).rgb * 0.0625;
      blur += texture2D(tDiffuse, vUv - px).rgb * 0.0625;
      blur += texture2D(tDiffuse, vUv + vec2(px.x, -px.y)).rgb * 0.0625;
      blur += texture2D(tDiffuse, vUv + vec2(-px.x, px.y)).rgb * 0.0625;
      col = mix(col, blur, uSoft);

      // Restrained photographic saturation
      float l = dot(col, vec3(0.299, 0.587, 0.114));
      col = mix(vec3(l), col, uSat);

      // Split tone: warm olive shadows, cool periwinkle highlights (B > G > R)
      float sh = 1.0 - smoothstep(0.0, 0.45, l);
      float hi = smoothstep(0.52, 1.0, l);
      col += vec3(0.010, 0.016, -0.006) * sh;
      col += mix(vec3(-0.030, 0.000, 0.034), vec3(-0.006, 0.004, 0.012), uSun) * hi;

      // Gentle S-curve then milky lifted floor (blacks never crush in the reference photo)
      col = clamp(col, 0.0, 1.0);
      col = mix(col, col * col * (3.0 - 2.0 * col), 0.18);
      col = uLift + col * (1.0 - uLift * 0.92);

      // Soft natural lens vignette
      col *= 1.0 - 0.16 * smoothstep(0.08, 0.42, r2);

      // CCD micro grain: luma + faint chroma, re-seeded every frame
      vec2 gp = floor(vUv * uRes);
      float seed = fract(uTime * 7.31);
      float gn = hash12(gp + seed * 113.0) + hash12(gp * 1.37 + seed * 71.0) - 1.0;
      float cr = hash12(gp * 0.71 + seed * 37.0) - 0.5;
      float cb = hash12(gp * 0.53 + seed * 53.0) - 0.5;
      float gAmt = uGrain * (0.65 + 0.7 * (1.0 - l));
      col += vec3(gn) * gAmt;
      col += vec3(cr, -0.5 * (cr + cb), cb) * gAmt * 0.45;

      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }
  `,
};

export interface PalmBathPostPipeline {
  composer: EffectComposer;
  resize(width: number, height: number, pixelRatio: number): void;
  update(opts: { time: number; atmosphere: PalmBathAtmosphere; shutterOpen: number; giInspect: boolean }): void;
  render(): void;
  dispose(): void;
}

export function createPalmBathPostPipeline(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera,
  width: number,
  height: number,
): PalmBathPostPipeline {
  const pr = renderer.getPixelRatio();
  const gl = renderer.getContext();
  const isWebGL2 = typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext;
  const canFloat = isWebGL2 && !!gl.getExtension('EXT_color_buffer_float');
  const maxSamples = isWebGL2 ? (renderer.capabilities.maxSamples ?? 0) : 0;
  const rendererStr = String(gl.getParameter(gl.RENDERER) ?? '');
  const isSoftware = /swiftshader|llvmpipe|software/i.test(rendererStr);

  const retroScale = 0.80;
  const effPr = pr * retroScale;
  const rt = new THREE.WebGLRenderTarget(
    Math.max(1, Math.round(width * effPr)),
    Math.max(1, Math.round(height * effPr)),
    {
      type: canFloat ? THREE.HalfFloatType : THREE.UnsignedByteType,
      samples: isSoftware ? 0 : Math.min(4, maxSamples),
    },
  );
  const composer = new EffectComposer(renderer, rt);
  composer.setPixelRatio(effPr);
  composer.setSize(width, height);

  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  const bloom = new UnrealBloomPass(new THREE.Vector2(width, height), 0.16, 0.65, 1.05);
  composer.addPass(bloom);

  const output = new OutputPass();
  composer.addPass(output);

  const optics = new ShaderPass(VintageSanctuaryOpticsShader);
  composer.addPass(optics);
  optics.uniforms.uRes.value.set(Math.max(1, width * effPr), Math.max(1, height * effPr));
  optics.uniforms.uSoft.value = 0.44;
  optics.uniforms.uGrain.value = 0.024;

  let sunCurr = 0;

  return {
    composer,
    resize(w, h, ratio) {
      const nextEff = ratio * retroScale;
      composer.setPixelRatio(nextEff);
      composer.setSize(w, h);
      bloom.setSize(w, h);
      optics.uniforms.uRes.value.set(Math.max(1, w * nextEff), Math.max(1, h * nextEff));
    },
    update({ time, atmosphere, shutterOpen, giInspect }) {
      sunCurr += ((atmosphere === 'sunny' ? 1 : 0) - sunCurr) * 0.08;
      optics.uniforms.uTime.value = time;
      optics.uniforms.uSun.value = sunCurr;
      optics.uniforms.uGrade.value = giInspect ? 0 : 1;
      optics.uniforms.uSat.value = 0.88 + 0.06 * sunCurr;
      optics.uniforms.uLift.value = 0.072 - 0.010 * sunCurr;
      bloom.enabled = !giInspect;
      bloom.strength = 0.15 + 0.09 * sunCurr + 0.03 * shutterOpen;
      bloom.threshold = 1.04 - 0.08 * sunCurr;
    },
    render() {
      composer.render();
    },
    dispose() {
      bloom.dispose();
      output.dispose();
      optics.dispose();
      composer.dispose();
      rt.dispose();
    },
  };
}
