import * as THREE from 'three';
import {
  FIRE_PIT_ISLAND_WORLD,
  POOL_MOODS,
  POOL_ZONES,
  PoolMoodId,
  WATERFALL_IMPACTS,
  zoneLocalToWorld,
} from './tikiPoolLayout';

const MOUTH_FIRE_WORLD = zoneLocalToWorld(POOL_ZONES.grotto, 0, 1.15, 0.35);

/**
 * Custom GLSL PS2 Optical Lagoon Water Shader (v2):
 * - 16 synchronized high-energy waterfall & fountain impact points with strong choppy wave heave & splash rings!
 * - Multi-harmonic undulating Gerstner/PS2 wave displacement + analytical wave normals
 * - Interactive user click ripple spreading dynamically across the water surface
 * - Real-time Planar Mirror Reflection RenderTarget distorted by animated wave normals
 * - Schlick Fresnel optical blend + Beer-Lambert emerald-to-turquoise depth + dual-layer PS2 Voronoi caustics
 * - 6-Bounce Cycles-baked world lightmap shadow & radiosity modulation + churning pixelated impact foam!
 */
export const TIKI_WATER_VERT = /* glsl */ `
  uniform float uTime;
  uniform float uFlowActive;
  uniform vec4 uImpacts[16];      // xy = world xz, z = strength, w = radius
  uniform vec4 uClickRipple;      // xy = world xz, z = startTime, w = strength

  attribute float aDepth;
  attribute float aShoreDist;

  varying vec3 vWorldPos;
  varying vec3 vNormal;
  varying float vDepth;
  varying float vShoreDist;
  varying float vWaveHeight;
  varying float vRippleEnergy;
  varying vec4 vClipPos;

  void main() {
    vec4 wp4 = modelMatrix * vec4(position, 1.0);
    vec2 p = wp4.xz;

    // 1. Multi-harmonic PS2 undulating wave swells
    float w1 = sin(p.x * 1.15 + p.y * 0.72 + uTime * 2.15) * 0.038;
    float w2 = cos(p.x * 0.68 - p.y * 1.38 + uTime * 1.75) * 0.030;
    float w3 = sin(p.x * 2.45 - p.y * 1.95 - uTime * 2.95) * 0.015;
    float w4 = cos((p.x + p.y) * 3.15 + uTime * 3.4) * 0.009;

    float dhdx =
      cos(p.x * 1.15 + p.y * 0.72 + uTime * 2.15) * 0.038 * 1.15 -
      sin(p.x * 0.68 - p.y * 1.38 + uTime * 1.75) * 0.030 * 0.68 +
      cos(p.x * 2.45 - p.y * 1.95 - uTime * 2.95) * 0.015 * 2.45 -
      sin((p.x + p.y) * 3.15 + uTime * 3.4) * 0.009 * 3.15;

    float dhdz =
      cos(p.x * 1.15 + p.y * 0.72 + uTime * 2.15) * 0.038 * 0.72 +
      sin(p.x * 0.68 - p.y * 1.38 + uTime * 1.75) * 0.030 * 1.38 -
      cos(p.x * 2.45 - p.y * 1.95 - uTime * 2.95) * 0.015 * 1.95 -
      sin((p.x + p.y) * 3.15 + uTime * 3.4) * 0.009 * 3.15;

    float waveH = w1 + w2 + w3 + w4;
    float rippleSum = 0.0;

    // 2. High-energy concentric choppy wave heave & splash craters at ALL 16 fountain/waterfall impact zones!
    for (int i = 0; i < 16; i++) {
      vec2 diff = p - uImpacts[i].xy;
      float dist = length(diff);
      float rad = uImpacts[i].w;
      float str = uImpacts[i].z * uFlowActive;
      if (dist < rad * 2.35 && str > 0.01) {
        float decay = exp(-dist * (1.55 / max(0.75, rad))) * str;
        // Primary energetic outward wave train + secondary choppy harmonic!
        float phase1 = dist * 11.5 - uTime * 8.2 + float(i) * 1.17;
        float phase2 = dist * 19.0 - uTime * 11.4 + float(i) * 2.03;
        float crest = (sin(phase1) * 0.068 + cos(phase2) * 0.026) * decay;
        // Tactile raised boiling splash mound right at impact center!
        float boil = exp(-(dist * dist) / max(0.05, rad * rad * 0.14)) * (0.055 + 0.032 * sin(uTime * 14.0 + float(i) * 1.9)) * str;
        waveH += crest + boil;

        float dR = (cos(phase1) * 0.068 * 11.5 - sin(phase2) * 0.026 * 19.0) * decay;
        vec2 dir = diff / max(dist, 0.02);
        dhdx += dR * dir.x;
        dhdz += dR * dir.y;
        float coreRing = exp(-dist * dist / max(0.035, rad * rad * 0.14)) * str;
        float waveRing = max(0.0, sin(phase1)) * decay * 0.34;
        rippleSum = max(rippleSum, coreRing * 0.92 + waveRing) + coreRing * 0.16;
      }
    }

    // 3. Interactive click splash ripple
    float clickAge = uTime - uClickRipple.z;
    if (clickAge > 0.0 && clickAge < 4.5 && uClickRipple.w > 0.01) {
      vec2 cdiff = p - uClickRipple.xy;
      float cdist = length(cdiff);
      float front = clickAge * 2.6;
      float ringEnv = exp(-pow((cdist - front) * 2.3, 2.0)) * exp(-clickAge * 0.85) * uClickRipple.w;
      float cphase = (cdist - front) * 13.0;
      waveH += sin(cphase) * 0.08 * ringEnv;
      float cDeriv = cos(cphase) * 0.08 * 13.0 * ringEnv;
      vec2 cdir = cdiff / max(cdist, 0.02);
      dhdx += cDeriv * cdir.x;
      dhdz += cDeriv * cdir.y;
      rippleSum += ringEnv * 1.1;
    }

    float shoreCalm = smoothstep(0.0, 0.42, aShoreDist);
    waveH *= (0.38 + 0.62 * shoreCalm);

    vec3 displaced = position + vec3(0.0, waveH, 0.0);
    vec4 worldFinal = modelMatrix * vec4(displaced, 1.0);
    vWorldPos = worldFinal.xyz;
    vNormal = normalize(vec3(-dhdx * 1.48, 1.0, -dhdz * 1.48));
    vDepth = aDepth;
    vShoreDist = aShoreDist;
    vWaveHeight = waveH;
    vRippleEnergy = min(rippleSum, 1.45);
    vClipPos = projectionMatrix * viewMatrix * worldFinal;
    gl_Position = vClipPos;
  }
`;

export const TIKI_WATER_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uFlowActive;
  uniform float uFireActive;
  uniform sampler2D tCaustics;
  uniform sampler2D tReflection;
  uniform sampler2D tWorldLightmap;
  uniform vec3 uShallowColor;
  uniform vec3 uDeepColor;
  uniform vec3 uCausticTint;
  uniform float uCausticStrength;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform vec3 uSkyHorizon;
  uniform vec3 uSkyTop;
  uniform vec3 uMouthFirePos;
  uniform vec3 uFirePitPos;
  uniform float uFireIntensity;
  uniform float uUnderwaterIntensity;
  uniform int uBakeViewMode;

  varying vec3 vWorldPos;
  varying vec3 vNormal;
  varying float vDepth;
  varying float vShoreDist;
  varying float vWaveHeight;
  varying float vRippleEnergy;
  varying vec4 vClipPos;

  void main() {
    vec2 wp = vWorldPos.xz;
    vec3 V = normalize(cameraPosition - vWorldPos);

    // Sample 6-Bounce Cycles-baked world-space radiosity & soft shadow lightmap ([-12, 12]^2)
    vec2 lmUv = clamp((wp + vec2(12.0)) / 24.0, 0.004, 0.996);
    vec3 cyclesGi = texture2D(tWorldLightmap, vec2(lmUv.x, 1.0 - lmUv.y)).rgb;

    if (uBakeViewMode == 1) {
      gl_FragColor = vec4(cyclesGi, 0.96);
      return;
    }

    // 1. High-frequency PS2 surface ripple normal perturbation
    vec2 uvA = wp * 0.23 + vec2(uTime * 0.048, uTime * 0.036);
    vec2 uvB = wp * 0.34 - vec2(uTime * 0.042, -uTime * 0.052);
    vec3 caustA = texture2D(tCaustics, uvA + vNormal.xz * 0.09).rgb;
    vec3 caustB = texture2D(tCaustics, uvB - vNormal.xz * 0.10).rgb;

    float cLumA = dot(caustA, vec3(0.3, 0.55, 0.15));
    float cLumB = dot(caustB, vec3(0.3, 0.55, 0.15));
    float causticWeb = pow(clamp((cLumA + cLumB) * 0.62, 0.0, 1.0), 2.15) * 1.42;
    float causticSpots = pow(clamp(cLumA * cLumB * 1.88, 0.0, 1.0), 1.45) * 1.85;

    vec3 N = normalize(vNormal + vec3((cLumA - 0.5) * 0.26, 0.0, (cLumB - 0.5) * 0.26));

    // 2. Beer-Lambert Emerald-to-Turquoise Water Body Absorption
    float depthT = clamp((vDepth - 0.28) / 1.25, 0.0, 1.0);
    float grottoCove = exp(-dot(wp - vec2(-3.8, -2.5), wp - vec2(-3.8, -2.5)) / 18.0);
    vec3 deepTone = mix(uDeepColor, vec3(0.03, 0.42, 0.35), grottoCove * 0.55);
    vec3 waterBody = mix(uShallowColor, deepTone, smoothstep(0.0, 1.0, depthT));

    waterBody *= mix(vec3(0.42, 0.52, 0.58), cyclesGi * 1.04, 0.78);

    float shadowMask = clamp(dot(cyclesGi, vec3(0.333)) * 1.12, 0.28, 1.05);
    vec3 caustColor = uCausticTint * (causticWeb * 0.48 + causticSpots * 0.66) * uCausticStrength * shadowMask;
    float barPoolGlow = exp(-dot(wp - vec2(3.6, -2.2), wp - vec2(3.6, -2.2)) / 10.5);
    float grottoPoolGlow = exp(-dot(wp - vec2(-3.4, -2.8), wp - vec2(-3.4, -2.8)) / 11.5);
    float fountainPoolGlow = exp(-dot(wp - vec2(3.2, 3.4), wp - vec2(3.2, 3.4)) / 10.5);
    vec3 subLamp = vec3(0.10, 0.82, 0.94) * (barPoolGlow + grottoPoolGlow * 0.85 + fountainPoolGlow * 0.75) * uUnderwaterIntensity * 0.22;

    vec3 refracted = waterBody + caustColor + subLamp;

    // 3. Real-Time Planar Mirror Reflection + Sky Fresnel Reflection
    vec2 ndc = (vClipPos.xy / max(vClipPos.w, 0.0001)) * 0.5 + 0.5;
    vec2 reflUv = vec2(ndc.x, 1.0 - ndc.y) + N.xz * vec2(0.052, 0.068);
    reflUv = clamp(reflUv, 0.008, 0.992);
    vec3 planarRefl = texture2D(tReflection, reflUv).rgb;

    vec3 R = reflect(-V, N);
    vec3 skyRefl = mix(uSkyHorizon, uSkyTop, clamp(R.y * 1.4, 0.0, 1.0));
    vec3 reflected = mix(skyRefl, planarRefl, 0.78);

    float ndotv = max(0.0, dot(N, V));
    float fresnel = 0.08 + 0.82 * pow(1.0 - ndotv, 3.6);

    // 4. Sun/Moon Specular Sparkle Glints + Warm Fire Reflections
    vec3 L = normalize(uSunDir);
    vec3 H = normalize(L + V);
    float specBroad = pow(max(0.0, dot(N, H)), 48.0) * 0.58;
    float specDiamond = pow(max(0.0, dot(N, H)), 220.0) * 1.75;
    vec3 sunGlint = uSunColor * (specBroad + specDiamond * (0.62 + causticSpots)) * shadowMask;

    vec3 fireRefl = vec3(0.0);
    if (uFireActive > 0.05) {
      vec3 toMouth = normalize(uMouthFirePos - vWorldPos);
      float mouthDist = length(uMouthFirePos.xz - wp);
      float mouthSpec = pow(max(0.0, dot(N, normalize(toMouth + V))), 34.0);
      float mouthPool = exp(-mouthDist * mouthDist / 7.5);
      fireRefl += vec3(1.0, 0.44, 0.12) * (mouthSpec * 0.58 + mouthPool * 0.12) * mouthPool * uFireIntensity;

      vec3 toPit = normalize(uFirePitPos - vWorldPos);
      float pitDist = length(uFirePitPos.xz - wp);
      float pitSpec = pow(max(0.0, dot(N, normalize(toPit + V))), 28.0);
      float pitPool = exp(-pitDist * pitDist / 6.8);
      fireRefl += vec3(1.0, 0.56, 0.18) * (pitSpec * 0.62 + pitPool * 0.15) * pitPool * uFireIntensity;
    }

    if (uBakeViewMode == 2) {
      vec3 opticsOnly = reflected * fresnel * 1.2 + caustColor * 1.25 + sunGlint + fireRefl;
      gl_FragColor = vec4(clamp(opticsOnly, 0.0, 1.0), 0.96);
      return;
    }

    vec3 col = mix(refracted, reflected, fresnel) + sunGlint + fireRefl;

    // 5. Lacy PS1/PS2 Boiling Splash Foam & Wave-Crest Sparkle (shows choppy water + PS1 splash crowns cleanly!)
    float foamPattern = clamp(cLumA * 0.95 + sin(wp.x * 7.5 + uTime * 3.2) * 0.22 + cos(wp.y * 7.0 - uTime * 2.9) * 0.22, 0.0, 1.0);
    float lacyMask = smoothstep(0.32, 0.84, foamPattern);
    float impactFoam = smoothstep(0.28, 1.05, vRippleEnergy) * (0.34 + 0.66 * lacyMask) * uFlowActive;
    float shoreFoam = (1.0 - smoothstep(0.03, 0.30, vShoreDist)) * smoothstep(0.46, 0.80, foamPattern) * 0.48;
    float crestSparkle = smoothstep(0.048, 0.105, vWaveHeight) * (0.35 + 0.45 * lacyMask) * shadowMask;
    float totalFoam = clamp(impactFoam * 0.68 + shoreFoam + crestSparkle, 0.0, 0.78);
    vec3 foamColor = mix(vec3(0.84, 0.97, 1.0), vec3(1.0, 0.99, 0.97), 0.65) * mix(vec3(0.68), cyclesGi * 1.12, 0.62);

    col = mix(col, foamColor, totalFoam);

    float alpha = clamp(0.56 + depthT * 0.28 + fresnel * 0.16 + totalFoam * 0.26, 0.54, 0.96);
    gl_FragColor = vec4(clamp(col, 0.0, 1.0), alpha);
  }
`;

export function createTikiWaterMaterial(
  causticsTex: THREE.Texture,
  reflectionTex: THREE.Texture,
  worldLightmap: THREE.Texture,
  mood: PoolMoodId
): THREE.ShaderMaterial {
  const cfg = POOL_MOODS[mood];
  const impactVecs = WATERFALL_IMPACTS.slice(0, 16).map(
    (pt) => new THREE.Vector4(pt.x, pt.z, pt.strength, pt.radius)
  );
  while (impactVecs.length < 16) {
    impactVecs.push(new THREE.Vector4(99, 99, 0, 1));
  }

  return new THREE.ShaderMaterial({
    vertexShader: TIKI_WATER_VERT,
    fragmentShader: TIKI_WATER_FRAG,
    transparent: true,
    depthWrite: true,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uFlowActive: { value: 1 },
      uFireActive: { value: 1 },
      uImpacts: { value: impactVecs },
      uClickRipple: { value: new THREE.Vector4(0, 0, -10, 0) },
      tCaustics: { value: causticsTex },
      tReflection: { value: reflectionTex },
      tWorldLightmap: { value: worldLightmap },
      uShallowColor: { value: new THREE.Color(cfg.waterShallowHex) },
      uDeepColor: { value: new THREE.Color(cfg.waterDeepHex) },
      uCausticTint: { value: new THREE.Color(cfg.causticTintHex) },
      uCausticStrength: { value: cfg.causticStrength },
      uSunDir: { value: new THREE.Vector3(...cfg.sunDir).normalize() },
      uSunColor: { value: new THREE.Color(cfg.sunHex) },
      uSkyHorizon: { value: new THREE.Color(cfg.skyHorizonHex) },
      uSkyTop: { value: new THREE.Color(cfg.skyTopHex) },
      uMouthFirePos: { value: new THREE.Vector3(...MOUTH_FIRE_WORLD) },
      uFirePitPos: { value: new THREE.Vector3(FIRE_PIT_ISLAND_WORLD[0], 0.95, FIRE_PIT_ISLAND_WORLD[2]) },
      uFireIntensity: { value: cfg.fireIntensity },
      uUnderwaterIntensity: { value: cfg.underwaterLightIntensity },
      uBakeViewMode: { value: 0 },
    },
  });
}

export function createPoolFloorMaterial(
  plasterTex: THREE.Texture,
  causticsTex: THREE.Texture,
  worldLightmap: THREE.Texture,
  mood: PoolMoodId
): THREE.ShaderMaterial {
  const cfg = POOL_MOODS[mood];
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      tPlaster: { value: plasterTex },
      tCaustics: { value: causticsTex },
      tWorldLightmap: { value: worldLightmap },
      uCausticTint: { value: new THREE.Color(cfg.causticTintHex) },
      uCausticStrength: { value: cfg.causticStrength },
      uBakeViewMode: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform sampler2D tPlaster;
      uniform sampler2D tCaustics;
      uniform sampler2D tWorldLightmap;
      uniform vec3 uCausticTint;
      uniform float uCausticStrength;
      uniform int uBakeViewMode;

      varying vec3 vWorldPos;
      varying vec2 vUv;

      void main() {
        vec2 wp = vWorldPos.xz;
        vec2 lmUv = clamp((wp + vec2(12.0)) / 24.0, 0.004, 0.996);
        vec3 gi = texture2D(tWorldLightmap, vec2(lmUv.x, 1.0 - lmUv.y)).rgb;
        if (uBakeViewMode == 1) {
          gl_FragColor = vec4(gi, 1.0);
          return;
        }
        vec3 plaster = texture2D(tPlaster, wp * 0.42).rgb;
        vec3 c1 = texture2D(tCaustics, wp * 0.25 + vec2(uTime * 0.052, uTime * 0.032)).rgb;
        vec3 c2 = texture2D(tCaustics, wp * 0.36 - vec2(uTime * 0.044, -uTime * 0.046)).rgb;
        float web = pow(clamp((c1.r + c2.r) * 0.65, 0.0, 1.0), 1.85);
        float depthFade = clamp(1.0 + vWorldPos.y * 0.32, 0.45, 1.0);
        vec3 col = plaster * gi * 1.18 + uCausticTint * web * uCausticStrength * depthFade * 0.85 * dot(gi, vec3(0.333));
        if (uBakeViewMode == 2) {
          col = uCausticTint * web * uCausticStrength * 1.35;
        }
        gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
      }
    `,
  });
}

export function createWaterfallStreamMaterial(
  foamTex: THREE.Texture,
  opts: {
    speed?: number;
    opacity?: number;
    tintHex?: number;
    fireTopGlow?: number;
    stretchY?: number;
    additive?: boolean;
  } = {}
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: opts.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: {
      uTime: { value: 0 },
      uFlowActive: { value: 1 },
      uFireActive: { value: 1 },
      tFoam: { value: foamTex },
      uSpeed: { value: opts.speed ?? 1.65 },
      uOpacity: { value: opts.opacity ?? 0.92 },
      uTint: { value: new THREE.Color(opts.tintHex ?? 0xebfaff) },
      uFireTopGlow: { value: opts.fireTopGlow ?? 0.0 },
      uStretchY: { value: opts.stretchY ?? 1.8 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uFlowActive;
      uniform float uFireActive;
      uniform sampler2D tFoam;
      uniform float uSpeed;
      uniform float uOpacity;
      uniform vec3 uTint;
      uniform float uFireTopGlow;
      uniform float uStretchY;

      varying vec2 vUv;

      void main() {
        if (uFlowActive < 0.02) discard;
        vec2 uv1 = vec2(vUv.x, vUv.y * uStretchY + uTime * uSpeed);
        vec2 uv2 = vec2(vUv.x * 1.45 + 0.37, vUv.y * (uStretchY * 1.35) + uTime * (uSpeed * 1.42));

        vec4 s1 = texture2D(tFoam, uv1);
        vec4 s2 = texture2D(tFoam, uv2);
        float foam = clamp(s1.a * 0.78 + s2.a * 0.56, 0.0, 1.0);

        float edgeX = smoothstep(0.0, 0.22, vUv.x) * smoothstep(1.0, 0.78, vUv.x);
        float endFade = smoothstep(0.0, 0.08, vUv.y) * smoothstep(1.0, 0.92, vUv.y);
        float bottomSplash = (1.0 - smoothstep(0.0, 0.28, vUv.y)) * 0.45;

        float alpha = clamp((foam + bottomSplash * edgeX) * edgeX * (0.4 + 0.6 * endFade) * uOpacity * uFlowActive, 0.0, 0.98);
        if (alpha < 0.03) discard;

        vec3 col = mix(uTint * vec3(0.76, 0.94, 1.0), vec3(1.0, 1.0, 1.0), clamp(foam * 0.85 + bottomSplash, 0.0, 1.0));

        if (uFireTopGlow > 0.01 && uFireActive > 0.05) {
          float topGlow = smoothstep(0.58, 0.98, vUv.y) * uFireTopGlow * uFireActive;
          col = mix(col, vec3(1.0, 0.54, 0.16), clamp(topGlow * 0.72, 0.0, 0.75));
        }

        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

export const PS2_POST_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

export const PS2_POST_FRAG = /* glsl */ `
  uniform sampler2D tDiffuse;
  uniform vec2 uResolution;
  uniform vec2 uTexelSize;
  uniform float uBloomStrength;
  uniform float uDitherEnabled;
  varying vec2 vUv;

  float bayer4x4(vec2 p) {
    int x = int(mod(p.x, 4.0));
    int y = int(mod(p.y, 4.0));
    int idx = y * 4 + x;
    if (idx == 0) return 0.0 / 16.0;
    if (idx == 1) return 8.0 / 16.0;
    if (idx == 2) return 2.0 / 16.0;
    if (idx == 3) return 10.0 / 16.0;
    if (idx == 4) return 12.0 / 16.0;
    if (idx == 5) return 4.0 / 16.0;
    if (idx == 6) return 14.0 / 16.0;
    if (idx == 7) return 6.0 / 16.0;
    if (idx == 8) return 3.0 / 16.0;
    if (idx == 9) return 11.0 / 16.0;
    if (idx == 10) return 1.0 / 16.0;
    if (idx == 11) return 9.0 / 16.0;
    if (idx == 12) return 15.0 / 16.0;
    if (idx == 13) return 7.0 / 16.0;
    if (idx == 14) return 13.0 / 16.0;
    return 5.0 / 16.0;
  }

  vec3 hiSample(vec2 uv) {
    vec3 c = texture2D(tDiffuse, uv).rgb;
    float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
    return c * smoothstep(0.68, 0.96, lum);
  }

  void main() {
    vec3 base = texture2D(tDiffuse, vUv).rgb;
    vec2 stepUv = uTexelSize * 2.8;
    vec3 bloom = (
      hiSample(vUv + vec2(stepUv.x, 0.0)) +
      hiSample(vUv - vec2(stepUv.x, 0.0)) +
      hiSample(vUv + vec2(0.0, stepUv.y)) +
      hiSample(vUv - vec2(0.0, stepUv.y)) +
      hiSample(vUv + vec2(stepUv.x, stepUv.y) * 0.7) +
      hiSample(vUv - vec2(stepUv.x, stepUv.y) * 0.7)
    ) / 6.0;

    vec3 lifted = pow(clamp(base, 0.0, 1.0), vec3(0.95)) + bloom * uBloomStrength;
    if (uDitherEnabled > 0.5) {
      vec2 px = floor(vUv * uResolution);
      float dither = (bayer4x4(px) - 0.5) / 52.0;
      lifted = floor((lifted + dither) * 52.0 + 0.5) / 52.0;
    }
    gl_FragColor = vec4(clamp(lifted, 0.0, 1.0), 1.0);
  }
`;
