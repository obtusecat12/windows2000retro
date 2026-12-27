import * as THREE from 'three';

/**
 * Custom GLSL shaders for the photorealistic early-CG Palm Bath sanctuary:
 *  1. Pixel-faithful emerald-jade churning mineral liquid with billowing frothy underwater clouds (matching reference image)
 *  2. Delicate silky fibrous volumetric steam with optical light scattering & refraction (细腻拉丝体积雾 + 雾气光线折射)
 *  3. Volumetric wooden-louver rainforest light shafts refracted through rising bath mist
 *  4. Aerated shimmering translucent pouring water stream
 *  5. Atmospheric swaying rainforest canopy backdrop shader
 */

export interface EmeraldLiquidOptions {
  swirlTex: THREE.Texture;
  pourUV: [number, number];
  duckyUV?: [number, number];
  isSink?: boolean;
}

export function createEmeraldLiquidMaterial(opts: EmeraldLiquidOptions): THREE.ShaderMaterial {
  const isSink = opts.isSink ? 1.0 : 0.0;
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: true,
    side: THREE.FrontSide,
    uniforms: {
      uSwirlMap: { value: opts.swirlTex },
      uTime: { value: 0 },
      uFlow: { value: 1.0 },
      uPourUV: { value: new THREE.Vector2(opts.pourUV[0], opts.pourUV[1]) },
      uDuckyUV: { value: new THREE.Vector2(opts.duckyUV?.[0] ?? -5, opts.duckyUV?.[1] ?? -5) },
      uDuckyPulse: { value: 0 },
      uSunBoost: { value: 0.35 },
      uShutterOpen: { value: 1.0 },
      uCandleGlow: { value: 1.0 },
      uIsSink: { value: isSink },
      uHighlight: { value: 0 },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uFlow;
      uniform vec2 uPourUV;
      uniform vec2 uDuckyUV;
      uniform float uDuckyPulse;
      uniform float uIsSink;

      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vNormal;
      varying float vWaveH;

      void main() {
        vUv = uv;
        vec3 pos = position;

        float dPour = length(uv - uPourUV);
        float dDuck = length(uv - uDuckyUV);

        // Gentle capillary waves + concentric pour ripples + ducky splash ring
        float ripplePour = sin(dPour * (uIsSink > 0.5 ? 42.0 : 34.0) - uTime * 7.8)
          * exp(-dPour * 4.2) * (0.0042 + 0.0055 * uFlow);
        float rippleDuck = sin(dDuck * 38.0 - uTime * 6.4)
          * exp(-dDuck * 5.0) * (0.0018 + 0.009 * uDuckyPulse);
        float gentleSwell =
          sin(uv.x * 11.0 + uTime * 1.65) * cos(uv.y * 9.0 - uTime * 1.25) * 0.0032;

        float h = (ripplePour + rippleDuck + gentleSwell) * (uIsSink > 0.5 ? 0.52 : 1.0);
        // PlaneGeometry rotated -PI/2 around X uses local +Z as world +Y
        pos.z += h;
        vWaveH = h;

        // Analytic perturbed normal for crisp Fresnel specular water glints
        float eps = 0.015;
        float hx =
          sin(length(uv + vec2(eps, 0.0) - uPourUV) * 34.0 - uTime * 7.8) * exp(-dPour * 4.0) * 0.006 * (0.4 + uFlow)
          + cos((uv.x + eps) * 11.0 + uTime * 1.65) * 0.008;
        float hy =
          sin(length(uv + vec2(0.0, eps) - uPourUV) * 34.0 - uTime * 7.8) * exp(-dPour * 4.0) * 0.006 * (0.4 + uFlow)
          - sin((uv.y + eps) * 9.0 - uTime * 1.25) * 0.008;
        vec3 localN = normalize(vec3(-hx * 16.0, -hy * 16.0, 1.0));
        vNormal = normalize(mat3(modelMatrix) * localN);

        vec4 wp = modelMatrix * vec4(pos, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uSwirlMap;
      uniform float uTime;
      uniform float uFlow;
      uniform vec2 uPourUV;
      uniform vec2 uDuckyUV;
      uniform float uDuckyPulse;
      uniform float uSunBoost;
      uniform float uShutterOpen;
      uniform float uCandleGlow;
      uniform float uIsSink;
      uniform float uHighlight;

      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vNormal;
      varying float vWaveH;

      void main() {
        vec2 centered = vUv * 2.0 - 1.0;
        float edgeRad = length(centered);

        // Vector away from faucet pour impact point so underwater foam clouds billow outward!
        vec2 toPour = vUv - uPourUV;
        float dPour = length(toPour);
        vec2 radialDir = dPour > 0.001 ? (toPour / dPour) : vec2(0.0, 1.0);

        // 3 domain-warped octaves sampling our seamless emerald-jade swirling bubble map
        float t = uTime;
        vec2 flowDrift = radialDir * (-t * (0.045 + 0.055 * uFlow));
        vec2 uvA = vUv * (uIsSink > 0.5 ? 1.55 : 2.15) + flowDrift + vec2(sin(t * 0.31) * 0.04, t * 0.024);
        vec3 sampA = texture2D(uSwirlMap, uvA).rgb;

        vec2 warp = (sampA.rg - 0.5) * 0.16;
        vec2 uvB = vUv * (uIsSink > 0.5 ? 2.45 : 3.20) - flowDrift * 0.65 + warp + vec2(-t * 0.032, cos(t * 0.42) * 0.05);
        vec3 sampB = texture2D(uSwirlMap, uvB).rgb;

        vec2 uvC = vUv * 4.4 + warp * 1.4 + vec2(t * 0.048, -t * 0.038);
        vec3 sampC = texture2D(uSwirlMap, uvC).rgb;

        // Billowing frothy underwater bubble plume concentrated beneath & spreading from the pouring faucet (exact reference look!)
        float plumeMask = exp(-dPour * (uIsSink > 0.5 ? 2.15 : 1.95)) * (0.48 + 0.62 * uFlow);
        float churnNoise = clamp(sampA.r * 0.52 + sampB.r * 0.48, 0.0, 1.0);
        float lacyFoam = smoothstep(0.42, 0.84, sampB.g * 0.55 + sampC.r * 0.45);
        float bubbleCloud = clamp(
          plumeMask * (0.58 + 0.72 * churnNoise) + smoothstep(0.56, 0.88, churnNoise) * 0.46,
          0.0,
          1.0
        );

        // Exact mineral jade-emerald color palette matching /home/antigravity/image.png:
        // Deep luminous jade -> vivid translucent mint-emerald -> silky milky ice-cyan froth (B > G)
        vec3 deepJade = vec3(0.08, 0.44, 0.34);
        vec3 midEmerald = vec3(0.18, 0.62, 0.48);
        vec3 milkySeafoam = vec3(0.58, 0.78, 0.83);
        vec3 pureFroth = vec3(0.84, 0.92, 0.96);

        float depthGrad = smoothstep(0.98, 0.14, edgeRad);
        vec3 baseWater = mix(deepJade, midEmerald, clamp(depthGrad * 0.52 + sampA.g * 0.48, 0.0, 1.0));
        // Subtle submerged caustic transmission shimmer refracting through the clear emerald depths
        float causticNet = pow(clamp(sampB.b * 0.6 + sampC.g * 0.4, 0.0, 1.0), 2.2) * depthGrad;
        baseWater += vec3(0.10, 0.24, 0.20) * causticNet * (0.55 + 0.45 * uShutterOpen);
        // Subtle porcelain edge reflection lifting brightness slightly right against the white rim
        float rimPorcelain = smoothstep(0.76, 0.99, edgeRad);
        baseWater = mix(baseWater, vec3(0.56, 0.76, 0.78), rimPorcelain * 0.36);

        // Layer billowing frothy underwater bubble clouds with crisp contrast
        float cloudContrast = smoothstep(0.22, 0.86, bubbleCloud);
        vec3 col = mix(baseWater, milkySeafoam, cloudContrast * 0.74);
        col = mix(col, pureFroth, lacyFoam * (0.28 + 0.58 * plumeMask));

        // Concentric ducky & pour splash crest shimmer
        float dDuck = length(vUv - uDuckyUV);
        float duckRing = exp(-abs(dDuck - 0.11 - fract(t * 0.55) * 0.16) * 28.0) * (0.14 + 0.55 * uDuckyPulse);
        float pourCrest = exp(-dPour * 9.0) * (0.35 + 0.55 * uFlow);
        col += vec3(0.62, 0.74, 0.76) * (duckRing + pourCrest * 0.45);

        // Optical Fresnel reflection of the rainforest louvered window + warm sconce/candle!
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 N = normalize(vNormal);
        float NdotV = clamp(dot(N, V), 0.0, 1.0);
        float fresnel = pow(1.0 - NdotV, 3.2);

        vec3 winLightDir = normalize(vec3(0.06, 0.52, -0.85));
        vec3 H = normalize(winLightDir + V);
        float specWin = pow(max(0.0, dot(N, H)), 42.0) * (0.28 + 0.58 * uShutterOpen);
        vec3 winCol = mix(vec3(0.62, 0.76, 0.80), vec3(0.86, 0.92, 0.88), uSunBoost);

        // Warm golden candle/sconce reflection shimmer on the water
        vec3 warmDir = normalize(vec3(0.65, 0.45, 0.20));
        vec3 Hw = normalize(warmDir + V);
        float specWarm = pow(max(0.0, dot(N, Hw)), 28.0) * 0.26 * (0.5 + 0.5 * uCandleGlow);

        // Ambient atmosphere brightness + soft misty veil right over the water surface
        float atmos = 0.78 + 0.24 * uShutterOpen + 0.14 * uSunBoost;
        col = mix(vec3(dot(col,vec3(.3,.58,.12))), col,mix(.34,.78,uIsSink))*atmos*mix(.82,.92,uIsSink);
        col = mix(col, winCol * 0.92, fresnel * (0.26 + 0.20 * uShutterOpen));
        col += winCol * specWin * 0.52 + vec3(1.0, 0.84, 0.52) * specWarm;

        // Subtle dreamy surface steam haze hugging the liquid
        float surfaceMist = smoothstep(0.32, 0.95, sampA.b * 0.5 + sampC.g * 0.5) * (0.12 + 0.14 * uFlow);
        col = mix(col, vec3(0.80, 0.87, 0.90), surfaceMist);

        // Wordless subtle hover highlight glow if hovered
        col += vec3(0.18, 0.36, 0.28) * uHighlight;

        // Soft translucent porcelain contact alpha
        float alpha = clamp(0.90 + bubbleCloud * 0.08 + fresnel * 0.06, 0.86, 0.98);
        // Authored in display sRGB; emit linear for the HDR composer (AgX + vintage optics pass)
        gl_FragColor = vec4(pow(max(col, vec3(0.0)), vec3(2.2)), alpha);
      }
    `,
  });
}

/**
 * Delicate silky fibrous volumetric steam shader ("细腻拉丝体积雾" + "雾气光线折射").
 * Renders soft multi-layered curling vapor wisps that refract & forward-scatter emerald rainforest light!
 */
export function createVolumetricSteamMaterial(
  steamTex: THREE.Texture,
  phaseOffset: number,
  baseOpacity: number,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.NormalBlending,
    uniforms: {
      uSteamMap: { value: steamTex },
      uTime: { value: 0 },
      uPhase: { value: phaseOffset },
      uOpacity: { value: baseOpacity },
      uDensityBoost: { value: 1.0 },
      uSunBoost: { value: 0.35 },
      uShutterOpen: { value: 1.0 },
      uJadeTint: { value: new THREE.Color(0x9fc4c6) },
      uWarmTint: { value: new THREE.Color(0xe8dccb) },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uPhase;

      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;

      void main() {
        vUv = uv;
        vec3 pos = position;
        // Gentle billowing volumetric drift so mist sheets breathe organically in 3D space
        float sway = sin(uTime * 0.55 + uPhase + uv.y * 3.1) * 0.055 * uv.y;
        float curl = cos(uTime * 0.42 + uPhase * 1.7 + uv.x * 2.8) * 0.038 * uv.y;
        pos.x += sway;
        pos.z += curl;

        vec4 wp = modelMatrix * vec4(pos, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uSteamMap;
      uniform float uTime;
      uniform float uPhase;
      uniform float uOpacity;
      uniform float uDensityBoost;
      uniform float uSunBoost;
      uniform float uShutterOpen;
      uniform vec3 uJadeTint;
      uniform vec3 uWarmTint;

      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;

      void main() {
        float t = uTime * 0.13;
        // Anisotropic upward domain-warped silky filaments ("拉丝" curling steam!)
        vec2 uv1 = vec2(
          vUv.x + sin(vUv.y * 4.5 - uTime * 0.65 + uPhase) * 0.055,
          fract(vUv.y - t * 0.72 + uPhase * 0.17)
        );
        vec2 uv2 = vec2(
          1.0 - vUv.x + cos(vUv.y * 3.8 - uTime * 0.48 + uPhase * 1.3) * 0.048,
          fract(vUv.y * 1.15 - t * 0.46 + uPhase * 0.41)
        );

        vec4 s1 = texture2D(uSteamMap, clamp(uv1, 0.01, 0.99));
        vec4 s2 = texture2D(uSteamMap, clamp(uv2, 0.01, 0.99));

        // Soft vertical & horizontal envelope so steam lifts smoothly off water and dissolves invisibly overhead
        float envX = smoothstep(0.0, 0.24, vUv.x) * smoothstep(1.0, 0.76, vUv.x);
        float envY = smoothstep(0.0, 0.14, vUv.y) * smoothstep(1.0, 0.12, vUv.y);
        float silky = (s1.a * 0.78 + s2.a * 0.64) * envX * envY;
        // Boost gossamer fibrous silk ridges ("细腻拉丝") so delicate curling tendrils shine against dark rainforest & porcelain!
        float tendrils = pow(clamp(s1.r * s1.a + s2.r * s2.a, 0.0, 1.0), 1.25) * envX * envY;

        // Grazing-angle fade prevents sharp planar card artifacts from any angle
        vec3 V = normalize(cameraPosition - vWorldPos);
        float viewFacing = abs(dot(normalize(vWorldNormal), V));
        float softAngle = smoothstep(0.05, 0.45, viewFacing);

        // Optical mist light refraction & Mie forward scattering from the back rainforest window!
        vec3 winDir = normalize(vec3(0.05, 0.35, -0.93));
        float forwardScatter = pow(clamp(dot(-V, winDir) * 0.5 + 0.5, 0.0, 1.0), 1.9);
        float refractHalo = (0.45 + 0.55 * forwardScatter) * (0.48 + 0.52 * uShutterOpen);

        // Lower wisps pick up emerald-jade caustic glow rising off the bathwater/sink;
        // upper wisps catch luminous sunlit/rainy rainforest light refraction!
        vec3 baseVapor = mix(uJadeTint, vec3(0.80, 0.86, 0.90), smoothstep(0.04, 0.56, vUv.y));
        vec3 scatterCol = mix(vec3(0.84, 0.89, 0.93), vec3(0.97, 0.96, 0.90), uSunBoost);
        vec3 finalCol = mix(baseVapor, scatterCol, refractHalo * 0.68);
        // Subtle warm optical glow near right vanity sconce / bath caddy candle
        float rightWarm = smoothstep(0.15, 1.85, vWorldPos.x) * 0.16;
        finalCol = mix(finalCol, uWarmTint, rightWarm);
        finalCol += vec3(0.14, 0.15, 0.16) * tendrils * (0.65 + 0.65 * refractHalo);

        float alpha = clamp((silky * 1.0 + tendrils * 0.55) * softAngle * uOpacity * uDensityBoost, 0.0, 0.62);
        if (alpha < 0.004) discard;
        gl_FragColor = vec4(pow(finalCol, vec3(2.2)), alpha);
      }
    `,
  });
}

/**
 * Volumetric rainforest light shafts slanting through the wooden louvered shutters,
 * gently refracted & modulated by drifting bathhouse steam wisps!
 */
export function createLouverLightShaftMaterial(steamTex: THREE.Texture): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uSteamMap: { value: steamTex },
      uTime: { value: 0 },
      uShutterOpen: { value: 1.0 },
      uSunBoost: { value: 0.35 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;

      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uSteamMap;
      uniform float uTime;
      uniform float uShutterOpen;
      uniform float uSunBoost;

      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;

      void main() {
        // Longitudinally fading volumetric ray from window (vUv.y = 1) into room (vUv.y = 0)
        float along = smoothstep(0.0, 0.62, vUv.y) * smoothstep(1.0, 0.84, vUv.y);
        float across = smoothstep(0.0, 0.26, vUv.x) * smoothstep(1.0, 0.74, vUv.x);

        // Wooden louver slat light-band modulation (delicate glowing slits when louvers tilt shut!)
        float slatBands = 0.52 + 0.48 * sin(vUv.x * 22.0 + vUv.y * 6.0);
        float louverMod = mix(pow(slatBands, 2.4), 0.74 + 0.26 * slatBands, uShutterOpen);

        // Refracted silky steam turbulence visibly drifting through the light shaft!
        vec2 mistUv = vec2(fract(vUv.x * 1.3 + uTime * 0.025), fract(vUv.y * 1.15 - uTime * 0.055));
        float mistTex = texture2D(uSteamMap, mistUv).a;
        float mistRefract = 0.58 + 0.82 * mistTex;

        // Soft view-angle falloff so light sheets stay ethereal & volumetric
        vec3 V = normalize(cameraPosition - vWorldPos);
        float edgeSoft = pow(abs(dot(normalize(vWorldNormal), V)), 0.55);

        vec3 rainCol = vec3(0.30, 0.42, 0.42);
        vec3 sunCol = vec3(0.80, 0.86, 0.66);
        vec3 beamCol = mix(rainCol, sunCol, uSunBoost);

        float strength = (0.065 + 0.135 * uShutterOpen) * (0.68 + 1.15 * uSunBoost);
        float intensity = along * across * louverMod * mistRefract * edgeSoft * strength;

        gl_FragColor = vec4(beamCol * intensity, intensity);
      }
    `,
  });
}

/**
 * Animated aerated pouring water stream falling from the carved brass faucets into the jade liquid.
 */
export function createWaterStreamMaterial(swirlTex: THREE.Texture): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uSwirlMap: { value: swirlTex },
      uTime: { value: 0 },
      uFlow: { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 pos = position;
        pos.x += sin(uv.y * 14.0 - uTime * 16.0) * 0.0028 * (1.0 - uv.y);
        pos.z += cos(uv.y * 12.0 - uTime * 14.0) * 0.0028 * (1.0 - uv.y);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uSwirlMap;
      uniform float uTime;
      uniform float uFlow;
      varying vec2 vUv;

      void main() {
        if (uFlow < 0.02) discard;
        vec2 uv1 = vec2(vUv.x * 1.4, fract(vUv.y * 2.2 + uTime * 3.8));
        vec2 uv2 = vec2(vUv.x * 2.1 + 0.3, fract(vUv.y * 3.5 + uTime * 5.2));
        float n = texture2D(uSwirlMap, uv1).r * 0.55 + texture2D(uSwirlMap, uv2).g * 0.45;
        float core = 1.0 - abs(vUv.x * 2.0 - 1.0);
        float alpha = clamp((0.12 + 0.48 * n) * smoothstep(0.0, 0.32, core) * uFlow, 0.0, 0.88);
        vec3 col = mix(vec3(0.67, 0.69, 0.69), vec3(0.92, 0.95, 0.97), smoothstep(0.32, 0.82, n));
        gl_FragColor = vec4(pow(col, vec3(2.2)), alpha);
      }
    `,
  });
}

/**
 * Multi-layered swaying tropical rainforest canopy layer outside the wooden louvered shutters.
 */
export function createRainforestLayerMaterial(
  tex: THREE.Texture,
  swayAmp: number,
  isOpaque: boolean,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: !isOpaque,
    depthWrite: isOpaque,
    side: THREE.FrontSide,
    uniforms: {
      uMap: { value: tex },
      uTime: { value: 0 },
      uSwayAmp: { value: swayAmp },
      uSunBoost: { value: 0.35 },
      uIsOpaque: { value: isOpaque ? 1.0 : 0.0 },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uSwayAmp;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 pos = position;
        float breeze = sin(uTime * 0.85 + pos.x * 1.1 + pos.y * 0.7) * uSwayAmp;
        pos.x += breeze * (0.4 + 0.6 * uv.y);
        pos.y += cos(uTime * 0.62 + pos.x * 0.9) * uSwayAmp * 0.35;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform float uTime;
      uniform float uSunBoost;
      uniform float uIsOpaque;
      varying vec2 vUv;

      void main() {
        vec4 s = texture2D(uMap, vUv);
        // Only near-neutral highlights on the wet rock move with the water.
        float channel = 1.0-smoothstep(.013,.067,abs(vUv.x-.607));
        float foam = smoothstep(.06,.39,min(s.r,s.b))*(1.0-smoothstep(.06,.25,abs(s.g-s.b)));
        float falling = sin(131.0*vUv.y+uTime*18.0+sin(vUv.x*185.0)*4.0);
        s.rgb *= 1.0+foam*channel*falling*.38;
        if (uIsOpaque < 0.5 && s.a < 0.08) discard;

        // Lush emerald rainy mood vs sunlit golden-emerald tropical canopy!
        vec3 rainGrade = vec3(0.80, 0.98, 0.92);
        vec3 sunGrade = vec3(1.30, 1.36, 1.02);
        vec3 grade = mix(rainGrade, sunGrade, uSunBoost);

        float dapple = 0.96 + 0.06 * sin(vUv.x * 9.0 + uTime * 0.7) * cos(vUv.y * 6.0 - uTime * 0.5);
        vec3 col = s.rgb * grade * dapple;

        // Luminous humid rainforest mist veil + backlit sunlit glow in upper canopy
        vec3 mistCol = mix(vec3(0.42, 0.56, 0.54), vec3(0.70, 0.86, 0.72), uSunBoost);
        float mistAmt = uIsOpaque > 0.5 ? (0.055 + 0.025 * uSunBoost) : (0.16 + 0.06 * uSunBoost);
        col = mix(col, mistCol, mistAmt);

        gl_FragColor = vec4(max(col, vec3(0.0))*1.39, uIsOpaque > 0.5 ? 1.0 : s.a);
      }
    `,
  });
}

/**
 * Low-lying cool steam blanket resting directly on the emerald water (the white clouds that sit on the
 * liquid in /home/antigravity/image.png). Horizontal sheets, domain-warped veil + filament textures.
 */
export function createSurfaceFogMaterial(
  veilTex: THREE.Texture,
  wispTex: THREE.Texture,
  phase: number,
  opacity: number,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uVeil: { value: veilTex },
      uWisp: { value: wispTex },
      uTime: { value: 0 },
      uPhase: { value: phase },
      uOpacity: { value: opacity },
      uDensity: { value: 1.0 },
      uSunBoost: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uVeil;
      uniform sampler2D uWisp;
      uniform float uTime;
      uniform float uPhase;
      uniform float uOpacity;
      uniform float uDensity;
      uniform float uSunBoost;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      void main() {
        vec2 c = vUv * 2.0 - 1.0;
        float oval = 1.0 - smoothstep(0.55, 1.0, length(c * vec2(1.0, 1.08)));
        float t = uTime * 0.035 + uPhase;
        vec2 w1 = vUv * 1.3 + vec2(t, -t * 0.6);
        vec4 v1 = texture2D(uWisp, fract(w1));
        vec2 warp = (v1.rg - 0.5) * 0.22;
        vec4 v2 = texture2D(uVeil, clamp(vUv * 0.9 + 0.05 + warp + vec2(sin(t * 3.0) * 0.03, 0.0), 0.01, 0.99));
        vec4 v3 = texture2D(uWisp, fract(vUv * 2.1 - vec2(t * 1.4, t * 0.9) + warp * 1.6));
        float billow = v2.a * 0.7 + v1.a * 0.45;
        float fil = smoothstep(0.25, 0.85, v3.a) * 0.55;
        float a = clamp((billow * billow * 1.3 + fil * 0.6) * oval * uOpacity * uDensity, 0.0, 0.78);
        if (a < 0.004) discard;
        vec3 col = mix(vec3(0.70, 0.80, 0.84), vec3(0.88, 0.92, 0.94), clamp(billow, 0.0, 1.0));
        col = mix(col, vec3(0.94, 0.93, 0.88), uSunBoost * 0.3);
        gl_FragColor = vec4(pow(col, vec3(2.2)), a);
      }
    `,
  });
}
