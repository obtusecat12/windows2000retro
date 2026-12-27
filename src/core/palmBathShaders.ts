import * as THREE from 'three';

/**
 * Custom GLSL shaders for the photorealistic early-CG Palm Bath sanctuary:
 *  1. Refracting water with capillary waves in metres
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

export function createEmeraldLiquidMaterial(opts: EmeraldLiquidOptions) {
  const sink = !!opts.isSink;
  const water = new THREE.MeshPhysicalMaterial({
    transmission: sink ? 0.92 : 0.89,
    ior: 1.333,
    roughness: 0.044,
    metalness: 0,
    thickness: sink ? 0.066 : 0.25,
    attenuationColor: sink ? 0x68dabd : 0x5ccfbb,
    attenuationDistance: sink ? 0.112 : 0.41,
    color: sink ? 0xd1f8f0 : 0xc2f2e6,
    envMapIntensity: 1.36,
  });
  const uniforms = {
    uSwirlMap: { value: opts.swirlTex },
    uTime: { value: 0 },
    uFlow: { value: 1 },
    uIsSink: { value: sink ? 1 : 0 },
    uPourUV: { value: new THREE.Vector2(...opts.pourUV) },
    uDuckyUV: { value: new THREE.Vector2(...(opts.duckyUV ?? [-5, -5])) },
    uDuckyPulse: { value: 0 },
    uSunBoost: { value: 0 },
    uShutterOpen: { value: 1 },
    uCandleGlow: { value: 1 },
  };
  const wave = `
 uniform float uTime,uFlow,uIsSink,uDuckyPulse;
 uniform vec2 uPourUV,uDuckyUV;
 varying vec2 pond;
 vec2 extent(){return mix(vec2(1.79,.771),vec2(.452,.394),uIsSink);}
 float heightAt(vec2 p){
   vec2 xy=p*extent();
   float d=length((p-uPourUV)*extent());
   float du=length((p-uDuckyUV)*extent());
   float t=uTime;
   float h=sin(d*mix(132.,235.,uIsSink)-t*15.+.31*sin(t*3.))*exp(-d*mix(5.9,12.,uIsSink))*.0038;
   h+=.0011*sin(91.*d-t*9.5)*exp(-3.*d);
   h-=.005*exp(-6500.*d*d);
   float swell=sin(29.*xy.x+21.*xy.y+t*2.1)*cos(35.*xy.y-t*1.78)*.0011
              +sin(58.*xy.x-45.*xy.y-t*3.07)*.00046;
   return (h*uFlow+swell*(.45+.55*uFlow))*mix(1.,.53,uIsSink)
          +sin(81.*du-t*7.7)*exp(-du*6.)*(.0009+.005*uDuckyPulse);
 }`;
  water.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader =
      wave +
      '\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
    #include <begin_vertex>
    pond=uv;transformed.z+=heightAt(uv);
  `,
      );
    s.fragmentShader =
      wave +
      `uniform sampler2D uSwirlMap;uniform float uShutterOpen;\n` +
      s.fragmentShader
        .replace(
          '#include <normal_fragment_maps>',
          `
    #include <normal_fragment_maps>
    vec2 e=.0015/extent();
    vec2 grad=vec2(heightAt(pond+vec2(e.x,0.))-heightAt(pond-vec2(e.x,0.)),
        heightAt(pond+vec2(0.,e.y))-heightAt(pond-vec2(0.,e.y)))/.003;
    float d=length((pond-uPourUV)*extent());
    vec2 eddy=texture2D(uSwirlMap,pond*2.1+vec2(uTime*.014,-uTime*.031)).rg;
    grad+=(eddy-.5)*(.03+uFlow*.21*exp(-d*20.));
    vec3 poolN=normalize(vec3(-grad.x,grad.y,1.));
    vec3 worldN=mix(vec3(poolN.x,poolN.z,poolN.y),vec3(-poolN.y,poolN.z,poolN.x),uIsSink);
    normal=normalize(mat3(viewMatrix)*worldN);
    `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
      vec3 wr=reflect(normalize(vViewPosition)*-1.,normal);
      vec3 ray=transformDirectionByInverseViewMatrix(wr,viewMatrix);
      vec3 hit=vWorldPosition+ray*((-1.86-vWorldPosition.z)/min(-.0001,ray.z));
      float win=(1.-smoothstep(1.14,1.25,abs(hit.x)))*(1.-smoothstep(.80,.90,abs(hit.y-1.76)))*step(ray.z,-.001);
      float strips=.5+.5*cos(hit.y*89.);
      float foam=exp(-d*mix(44.,74.,uIsSink))*smoothstep(.33,.62,eddy.g)*uFlow;
      outgoingLight+=vec3(.14,.235,.23)*win*(.18+.82*uShutterOpen)*(.75+.25*strips)+vec3(foam*.67);
      #include <opaque_fragment>
    `,
        );
  };
  return Object.assign(water, { uniforms });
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
