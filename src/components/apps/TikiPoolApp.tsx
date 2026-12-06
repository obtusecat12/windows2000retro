import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  POOL_CAMERA_PRESETS,
  POOL_MOODS,
  PoolBakePassId,
  PoolCameraPresetId,
  PoolMoodId,
} from '../../core/tikiPoolLayout';
import {
  TikiPoolCyclesBakeSet,
  bakeTikiPoolCyclesMaps,
} from '../../core/tikiPoolCyclesBaker';
import { PS2_POST_FRAG, PS2_POST_VERT } from '../../core/tikiPoolShaders';
import { createTikiPoolTextures } from '../../core/tikiPoolTextures';
import {
  TikiPoolSceneHandles,
  buildTikiPoolScene,
} from '../../core/tikiPoolSceneBuilder';
import { TikiPoolAudioEngine } from '../../core/retroAmbienceAudio';
import { Win2kIcon } from '../icons/Win2kIcons';
import { PixelCheckmark, PixelRadioDot } from '../icons/Win2kPixelGlyphs';

interface TikiPoolAppProps {
  systemVolume?: number;
  systemMuted?: boolean;
  onUpdateTitle?: (title: string) => void;
  onClose: () => void;
}

const TOUR_SEQUENCE: PoolCameraPresetId[] = ['overview', 'grotto', 'fountains', 'hut', 'bar', 'swim'];

export const TikiPoolApp: React.FC<TikiPoolAppProps> = ({
  systemVolume = 75,
  systemMuted = false,
  onUpdateTitle,
  onClose,
}) => {
  const [cameraPreset, setCameraPreset] = useState<PoolCameraPresetId>('overview');
  const [mood, setMood] = useState<PoolMoodId>('noon');
  const [bakeView, setBakeView] = useState<PoolBakePassId>('combined');
  const [flowActive, setFlowActive] = useState<boolean>(true);
  const [slideFlowActive, setSlideFlowActive] = useState<boolean>(true);
  const [mouthFireActive, setMouthFireActive] = useState<boolean>(true);
  const [firePitActive, setFirePitActive] = useState<boolean>(true);
  const [ps2Dither, setPs2Dither] = useState<boolean>(true);
  const [autoTour, setAutoTour] = useState<boolean>(false);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [openMenu, setOpenMenu] = useState<'view' | 'light' | 'water' | 'help' | null>(null);
  const [showAbout, setShowAbout] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<string>(POOL_CAMERA_PRESETS.overview.descriptionZh);

  const canvasMountRef = useRef<HTMLDivElement>(null);
  const audioRef = useRef<TikiPoolAudioEngine | null>(null);
  const onUpdateTitleRef = useRef(onUpdateTitle);
  onUpdateTitleRef.current = onUpdateTitle;

  const stateRef = useRef({
    mood,
    bakeView,
    flowActive,
    slideFlowActive,
    mouthFireActive,
    firePitActive,
    ps2Dither,
    autoTour,
    cameraPreset,
  });
  stateRef.current = {
    mood,
    bakeView,
    flowActive,
    slideFlowActive,
    mouthFireActive,
    firePitActive,
    ps2Dither,
    autoTour,
    cameraPreset,
  };

  const controllerRef = useRef<{
    jumpToPreset: (id: PoolCameraPresetId) => void;
    applyMood: (nextMood: PoolMoodId) => void;
    applyBakeView: (nextView: PoolBakePassId) => void;
    setDither: (enabled: boolean) => void;
  } | null>(null);

  useEffect(() => {
    const presetSpec = POOL_CAMERA_PRESETS[cameraPreset];
    onUpdateTitleRef.current?.(`提基泳池 - ${presetSpec.shortLabelZh}`);
  }, [cameraPreset]);

  useEffect(() => {
    const engine = new TikiPoolAudioEngine();
    audioRef.current = engine;
    engine.syncPoolState({
      systemVolumePct: systemVolume,
      systemMuted,
      appSoundEnabled: soundEnabled,
      flowActive,
      mood,
    });
    return () => {
      engine.dispose();
      audioRef.current = null;
    };
  }, []);

  useEffect(() => {
    audioRef.current?.syncPoolState({
      systemVolumePct: systemVolume,
      systemMuted,
      appSoundEnabled: soundEnabled,
      flowActive,
      mood,
    });
  }, [systemVolume, systemMuted, soundEnabled, flowActive, mood]);

  useEffect(() => {
    controllerRef.current?.applyMood(mood);
  }, [mood]);

  useEffect(() => {
    controllerRef.current?.applyBakeView(bakeView);
  }, [bakeView]);

  useEffect(() => {
    controllerRef.current?.setDither(ps2Dither);
  }, [ps2Dither]);

  useEffect(() => {
    const container = canvasMountRef.current;
    if (!container) return;

    let disposed = false;
    const width = Math.max(260, container.clientWidth || 640);
    const height = Math.max(200, container.clientHeight || 400);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(POOL_MOODS.noon.fogHex);
    scene.fog = new THREE.Fog(POOL_MOODS.noon.fogHex, 20, 48);

    const initSpec = POOL_CAMERA_PRESETS.overview;
    const camera = new THREE.PerspectiveCamera(initSpec.fov, width / height, 0.12, 110);
    camera.position.set(...initSpec.position);
    const lookTarget = new THREE.Vector3(...initSpec.target);
    camera.lookAt(lookTarget);

    // Secondary mirrored camera for Real-Time Planar Water Reflections!
    const reflectionCamera = new THREE.PerspectiveCamera(initSpec.fov, width / height, 0.12, 110);
    const waterClipPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0.03);

    const renderer = new THREE.WebGLRenderer({
      antialias: false,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setPixelRatio(1);
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.localClippingEnabled = false;
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.imageRendering = 'pixelated';

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    // Crisp PS2 640x448 Offscreen RenderTarget + 320x224 Real-Time Planar Reflection Buffer
    const ps2W = 640;
    const ps2H = Math.max(260, Math.min(448, Math.round((ps2W * height) / width)));
    const ps2Target = new THREE.WebGLRenderTarget(ps2W, ps2H, {
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      format: THREE.RGBAFormat,
    });
    ps2Target.texture.generateMipmaps = false;

    const reflTarget = new THREE.WebGLRenderTarget(320, Math.max(160, Math.round(ps2H * 0.5)), {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
    });
    reflTarget.texture.generateMipmaps = false;

    const postScene = new THREE.Scene();
    const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const postMat = new THREE.ShaderMaterial({
      uniforms: {
        tDiffuse: { value: ps2Target.texture },
        uResolution: { value: new THREE.Vector2(ps2W, ps2H) },
        uTexelSize: { value: new THREE.Vector2(1 / ps2W, 1 / ps2H) },
        uBloomStrength: { value: POOL_MOODS.noon.bloomStrength },
        uDitherEnabled: { value: 1.0 },
      },
      vertexShader: PS2_POST_VERT,
      fragmentShader: PS2_POST_FRAG,
      depthTest: false,
      depthWrite: false,
    });
    const postQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), postMat);
    postScene.add(postQuad);

    // Lazily bake Cycles-style multi-bounce radiosity lightmaps per mood on demand (3x faster open!)
    const textures = createTikiPoolTextures();
    const bakeCache: Partial<Record<PoolMoodId, TikiPoolCyclesBakeSet>> = {};
    const getBake = (m: PoolMoodId): TikiPoolCyclesBakeSet => {
      if (!bakeCache[m]) {
        bakeCache[m] = bakeTikiPoolCyclesMaps(m);
      }
      return bakeCache[m]!;
    };

    const handles: TikiPoolSceneHandles = buildTikiPoolScene(
      scene,
      textures,
      getBake('noon'),
      reflTarget.texture,
      'noon'
    );

    // Smooth camera orbit / preset interpolation state
    const desiredCamPos = new THREE.Vector3(...initSpec.position);
    const desiredTarget = new THREE.Vector3(...initSpec.target);
    let desiredFov = initSpec.fov;
    let userControlling = false;
    let pointerDown = false;
    let dragDist = 0;
    let lastX = 0;
    let lastY = 0;
    let orbitYaw = Math.atan2(
      camera.position.x - lookTarget.x,
      camera.position.z - lookTarget.z
    );
    let orbitRadius = camera.position.distanceTo(lookTarget);
    let orbitPitch = Math.asin(
      THREE.MathUtils.clamp((camera.position.y - lookTarget.y) / Math.max(0.1, orbitRadius), -0.9, 0.9)
    );

    const syncOrbitFromDesired = () => {
      const offset = desiredCamPos.clone().sub(desiredTarget);
      orbitRadius = Math.max(2.6, Math.min(22, offset.length()));
      orbitYaw = Math.atan2(offset.x, offset.z);
      orbitPitch = Math.asin(THREE.MathUtils.clamp(offset.y / orbitRadius, 0.06, 1.25));
    };

    const jumpToPreset = (id: PoolCameraPresetId) => {
      const spec = POOL_CAMERA_PRESETS[id];
      desiredCamPos.set(...spec.position);
      desiredTarget.set(...spec.target);
      desiredFov = spec.fov;
      userControlling = false;
      syncOrbitFromDesired();
    };

    controllerRef.current = {
      jumpToPreset,
      applyMood: (nextMood: PoolMoodId) => {
        handles.applyMood(nextMood, getBake(nextMood));
        postMat.uniforms.uBloomStrength.value = POOL_MOODS[nextMood].bloomStrength;
      },
      applyBakeView: (nextView: PoolBakePassId) => {
        handles.setBakeViewMode(nextView);
      },
      setDither: (enabled: boolean) => {
        postMat.uniforms.uDitherEnabled.value = enabled ? 1.0 : 0.0;
      },
    };

    // Interactive pointer orbit, wheel zoom & direct 3D raycast clicking
    const raycaster = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    let elapsedClock = 0;

    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      pointerDown = true;
      dragDist = 0;
      lastX = e.clientX;
      lastY = e.clientY;
      syncOrbitFromDesired();
      renderer.domElement.setPointerCapture(e.pointerId);
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!pointerDown) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      dragDist += Math.hypot(dx, dy);
      if (dragDist > 4) {
        userControlling = true;
        if (stateRef.current.autoTour) setAutoTour(false);
        orbitYaw -= dx * 0.0068;
        orbitPitch = THREE.MathUtils.clamp(orbitPitch + dy * 0.0055, 0.08, 1.26);
        desiredCamPos.set(
          desiredTarget.x + Math.sin(orbitYaw) * Math.cos(orbitPitch) * orbitRadius,
          desiredTarget.y + Math.sin(orbitPitch) * orbitRadius,
          desiredTarget.z + Math.cos(orbitYaw) * Math.cos(orbitPitch) * orbitRadius
        );
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!pointerDown) return;
      pointerDown = false;
      try {
        renderer.domElement.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      if (dragDist <= 5) {
        const rect = renderer.domElement.getBoundingClientRect();
        ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(ndc, camera);
        const hits = raycaster.intersectObjects(handles.interactiveTargets, false);
        if (hits.length > 0) {
          const hit = hits[0];
          const kind = hit.object.userData?.hitKind as string | undefined;
          if (kind === 'water') {
            handles.triggerClickRipple(hit.point.x, hit.point.z, elapsedClock, 1.2);
            audioRef.current?.playSplash(1.0 + Math.random() * 0.18);
            setStatusMessage('水面涟漪荡漾 — 点击水面任意位置激起PS2波纹');
          } else if (kind === 'tiki-mouth') {
            handles.triggerFireFlare();
            setMouthFireActive(true);
            audioRef.current?.playFireWhoosh();
            setStatusMessage('火山石像口中熔岩火光迸发！');
          } else if (kind === 'water-slide') {
            handles.triggerSlideSurge();
            setSlideFlowActive(true);
            audioRef.current?.playSplash(1.3);
            setStatusMessage('岩洞弧形滑水道水流加速涌入泳池！');
          } else if (kind === 'wood-fountains') {
            setFlowActive((v) => !v);
            audioRef.current?.playSplash(0.85);
            setStatusMessage('已切换双木雕图腾喷泉与扇形水柱');
          } else if (kind === 'fire-pit') {
            handles.triggerFireFlare();
            setFirePitActive((v) => !v);
            audioRef.current?.playFireWhoosh();
            setStatusMessage('池中石火盆火山岩炭火已拨旺！');
          }
        }
      }
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      userControlling = true;
      if (stateRef.current.autoTour) setAutoTour(false);
      syncOrbitFromDesired();
      orbitRadius = THREE.MathUtils.clamp(orbitRadius + e.deltaY * 0.0085, 2.8, 21.5);
      desiredCamPos.set(
        desiredTarget.x + Math.sin(orbitYaw) * Math.cos(orbitPitch) * orbitRadius,
        desiredTarget.y + Math.sin(orbitPitch) * orbitRadius,
        desiredTarget.z + Math.cos(orbitYaw) * Math.cos(orbitPitch) * orbitRadius
      );
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('wheel', onWheel, { passive: false });

    const resizeObserver = new ResizeObserver(() => {
      if (disposed) return;
      const w = Math.max(260, container.clientWidth || 640);
      const h = Math.max(200, container.clientHeight || 400);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      reflectionCamera.aspect = w / h;
      reflectionCamera.updateProjectionMatrix();
      renderer.setSize(w, h);
      const nextH = Math.max(260, Math.min(448, Math.round((ps2W * h) / w)));
      ps2Target.setSize(ps2W, nextH);
      reflTarget.setSize(320, Math.max(160, Math.round(nextH * 0.5)));
      postMat.uniforms.uResolution.value.set(ps2W, nextH);
      postMat.uniforms.uTexelSize.value.set(1 / ps2W, 1 / nextH);
    });
    resizeObserver.observe(container);

    // Main Render Loop: 1) Planar Mirror Reflection Pass -> 2) PS2 640px Main Scene -> 3) Bayer Dither & Bloom
    let rafId = 0;
    let prevNow = performance.now();
    let tourTimer = 0;

    const animate = (now: number) => {
      if (disposed) return;
      rafId = window.requestAnimationFrame(animate);
      const dt = Math.min(0.05, Math.max(0.001, (now - prevNow) / 1000));
      prevNow = now;
      elapsedClock += dt;

      const st = stateRef.current;

      // Auto Tour smooth gliding through all 3 reference views + overview
      if (st.autoTour && !userControlling) {
        tourTimer += dt;
        const cycleSec = 6.5;
        const idx = Math.floor(tourTimer / cycleSec) % TOUR_SEQUENCE.length;
        const pId = TOUR_SEQUENCE[idx];
        const spec = POOL_CAMERA_PRESETS[pId];
        const sway = Math.sin(elapsedClock * 0.42) * 0.45;
        desiredCamPos.set(spec.position[0] + sway, spec.position[1], spec.position[2]);
        desiredTarget.set(...spec.target);
        desiredFov = spec.fov;
      }

      // Smooth exponential camera motion
      const lerpAlpha = 1 - Math.exp(-dt * (userControlling ? 10.0 : 4.2));
      camera.position.lerp(desiredCamPos, lerpAlpha);
      lookTarget.lerp(desiredTarget, lerpAlpha);
      if (Math.abs(camera.fov - desiredFov) > 0.05) {
        camera.fov = THREE.MathUtils.lerp(camera.fov, desiredFov, lerpAlpha);
        camera.updateProjectionMatrix();
      }
      camera.lookAt(lookTarget);

      handles.update(elapsedClock, dt, {
        flowActive: st.flowActive,
        slideFlowActive: st.slideFlowActive,
        mouthFireActive: st.mouthFireActive,
        firePitActive: st.firePitActive,
      });

      // PASS 1: Real-Time Planar Mirror Reflection RenderTarget (captures inverted above-water world!)
      handles.waterMesh.visible = false;
      reflectionCamera.position.set(camera.position.x, -camera.position.y, camera.position.z);
      reflectionCamera.fov = camera.fov;
      reflectionCamera.aspect = camera.aspect;
      reflectionCamera.updateProjectionMatrix();
      reflectionCamera.lookAt(lookTarget.x, -lookTarget.y, lookTarget.z);
      renderer.clippingPlanes = [waterClipPlane];
      renderer.setRenderTarget(reflTarget);
      renderer.render(scene, reflectionCamera);
      renderer.clippingPlanes = [];
      handles.waterMesh.visible = true;

      // PASS 2: Crisp 640px PS2 Main Scene (with optical reflections, caustics, PCF shadows & Cycles GI!)
      renderer.setRenderTarget(ps2Target);
      renderer.render(scene, camera);

      // PASS 3: PS2 Specular Bloom & 4x4 Ordered Bayer Dithering to Screen
      renderer.setRenderTarget(null);
      renderer.render(postScene, postCam);
    };

    rafId = window.requestAnimationFrame(animate);

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('wheel', onWheel);
      controllerRef.current = null;
      handles.dispose();
      Object.values(bakeCache).forEach((b) => b?.dispose());
      textures.dispose();
      ps2Target.dispose();
      reflTarget.dispose();
      postMat.dispose();
      postQuad.geometry.dispose();
      renderer.dispose();
    };
  }, []);

  const selectPreset = (id: PoolCameraPresetId) => {
    setAutoTour(false);
    setCameraPreset(id);
    controllerRef.current?.jumpToPreset(id);
    setStatusMessage(POOL_CAMERA_PRESETS[id].descriptionZh);
  };

  const cycleBakePass = () => {
    const order: PoolBakePassId[] = ['combined', 'lightmap', 'optics'];
    const next = order[(order.indexOf(bakeView) + 1) % order.length];
    setBakeView(next);
    setStatusMessage(
      next === 'combined'
        ? '完整渲染：44张PS2贴图 + Cycles 6次反射烘焙 + 实时水面倒影与PS1水花'
        : next === 'lightmap'
        ? 'Cycles 6次反射GI通道：软阴影、6重漫反射弹射、夜灯暖光与水体青色上反光'
        : '光学反射与光斑通道：Fresnel平面倒影 + 双层Voronoi焦散光斑'
    );
  };

  const bakeLabel =
    bakeView === 'combined' ? 'Cycles 6x弹射' : bakeView === 'lightmap' ? '6x烘焙GI通道' : '倒影光斑通道';

  return (
    <div
      className="flex flex-col w-full h-full bg-[#D4D0C8] select-none relative text-[11px]"
      onClick={() => openMenu && setOpenMenu(null)}
    >
      {/* Classic Win2K Menu Bar */}
      <div className="h-[20px] flex items-center px-1 border-b border-[#808080] bg-[#D4D0C8] gap-0.5 shrink-0 z-20">
        <div className="relative">
          <button
            type="button"
            className={`px-2 py-0.5 ${
              openMenu === 'view' ? 'bg-[#0A246A] text-white' : 'hover:bg-[#0A246A] hover:text-white'
            }`}
            onClick={(e) => {
              e.stopPropagation();
              setOpenMenu(openMenu === 'view' ? null : 'view');
            }}
          >
            视角(<u>V</u>)
          </button>
          {openMenu === 'view' && (
            <div className="absolute left-0 top-full w-[190px] win2k-raised bg-[#D4D0C8] py-0.5 z-50">
              {(Object.keys(POOL_CAMERA_PRESETS) as PoolCameraPresetId[]).map((id) => (
                <button
                  key={id}
                  type="button"
                  className="w-full text-left px-2 py-1 hover:bg-[#0A246A] hover:text-white flex items-center gap-1.5"
                  onClick={() => {
                    selectPreset(id);
                    setOpenMenu(null);
                  }}
                >
                  <span className="w-3 inline-flex items-center justify-center">
                    {cameraPreset === id && !autoTour && <PixelRadioDot />}
                  </span>
                  <span>{POOL_CAMERA_PRESETS[id].labelZh}</span>
                </button>
              ))}
              <div className="my-0.5 border-t border-[#808080] border-b border-white" />
              <button
                type="button"
                className="w-full text-left px-2 py-1 hover:bg-[#0A246A] hover:text-white flex items-center gap-1.5"
                onClick={() => {
                  setAutoTour((v) => !v);
                  setOpenMenu(null);
                }}
              >
                <span className="w-3 inline-flex items-center justify-center">
                  {autoTour && <PixelCheckmark />}
                </span>
                <span>自动环游导览</span>
              </button>
              <div className="my-0.5 border-t border-[#808080] border-b border-white" />
              <button
                type="button"
                className="w-full text-left px-5 py-1 hover:bg-[#0A246A] hover:text-white"
                onClick={onClose}
              >
                退出(X)
              </button>
            </div>
          )}
        </div>

        <div className="relative">
          <button
            type="button"
            className={`px-2 py-0.5 ${
              openMenu === 'light' ? 'bg-[#0A246A] text-white' : 'hover:bg-[#0A246A] hover:text-white'
            }`}
            onClick={(e) => {
              e.stopPropagation();
              setOpenMenu(openMenu === 'light' ? null : 'light');
            }}
          >
            光影(<u>L</u>)
          </button>
          {openMenu === 'light' && (
            <div className="absolute left-0 top-full w-[188px] win2k-raised bg-[#D4D0C8] py-0.5 z-50">
              {(['noon', 'sunset', 'night'] as PoolMoodId[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  className="w-full text-left px-2 py-1 hover:bg-[#0A246A] hover:text-white flex items-center gap-1.5"
                  onClick={() => {
                    setMood(m);
                    setOpenMenu(null);
                  }}
                >
                  <span className="w-3 inline-flex items-center justify-center">
                    {mood === m && <PixelRadioDot />}
                  </span>
                  <span>{POOL_MOODS[m].labelZh}</span>
                </button>
              ))}
              <div className="my-0.5 border-t border-[#808080] border-b border-white" />
              {(
                [
                  ['combined', '完整光学渲染'],
                  ['lightmap', 'Cycles 6次反射 GI 烘焙通道'],
                  ['optics', '倒影与光斑焦散通道'],
                ] as Array<[PoolBakePassId, string]>
              ).map(([bv, label]) => (
                <button
                  key={bv}
                  type="button"
                  className="w-full text-left px-2 py-1 hover:bg-[#0A246A] hover:text-white flex items-center gap-1.5"
                  onClick={() => {
                    setBakeView(bv);
                    setOpenMenu(null);
                  }}
                >
                  <span className="w-3 inline-flex items-center justify-center">
                    {bakeView === bv && <PixelRadioDot />}
                  </span>
                  <span>{label}</span>
                </button>
              ))}
              <div className="my-0.5 border-t border-[#808080] border-b border-white" />
              <button
                type="button"
                className="w-full text-left px-2 py-1 hover:bg-[#0A246A] hover:text-white flex items-center gap-1.5"
                onClick={() => {
                  setPs2Dither((v) => !v);
                  setOpenMenu(null);
                }}
              >
                <span className="w-3 inline-flex items-center justify-center">
                  {ps2Dither && <PixelCheckmark />}
                </span>
                <span>PS2 像素抖动与泛光</span>
              </button>
            </div>
          )}
        </div>

        <div className="relative">
          <button
            type="button"
            className={`px-2 py-0.5 ${
              openMenu === 'water' ? 'bg-[#0A246A] text-white' : 'hover:bg-[#0A246A] hover:text-white'
            }`}
            onClick={(e) => {
              e.stopPropagation();
              setOpenMenu(openMenu === 'water' ? null : 'water');
            }}
          >
            水景(<u>W</u>)
          </button>
          {openMenu === 'water' && (
            <div className="absolute left-0 top-full w-[178px] win2k-raised bg-[#D4D0C8] py-0.5 z-50">
              <button
                type="button"
                className="w-full text-left px-2 py-1 hover:bg-[#0A246A] hover:text-white flex items-center gap-1.5"
                onClick={() => {
                  setFlowActive((v) => !v);
                  setOpenMenu(null);
                }}
              >
                <span className="w-3 inline-flex items-center justify-center">
                  {flowActive && <PixelCheckmark />}
                </span>
                <span>瀑布与喷泉水流</span>
              </button>
              <button
                type="button"
                className="w-full text-left px-2 py-1 hover:bg-[#0A246A] hover:text-white flex items-center gap-1.5"
                onClick={() => {
                  setSlideFlowActive((v) => !v);
                  setOpenMenu(null);
                }}
              >
                <span className="w-3 inline-flex items-center justify-center">
                  {slideFlowActive && <PixelCheckmark />}
                </span>
                <span>岩洞水滑梯水流</span>
              </button>
              <button
                type="button"
                className="w-full text-left px-2 py-1 hover:bg-[#0A246A] hover:text-white flex items-center gap-1.5"
                onClick={() => {
                  setMouthFireActive((v) => !v);
                  setOpenMenu(null);
                }}
              >
                <span className="w-3 inline-flex items-center justify-center">
                  {mouthFireActive && <PixelCheckmark />}
                </span>
                <span>石像口中火山火光</span>
              </button>
              <button
                type="button"
                className="w-full text-left px-2 py-1 hover:bg-[#0A246A] hover:text-white flex items-center gap-1.5"
                onClick={() => {
                  setFirePitActive((v) => !v);
                  setOpenMenu(null);
                }}
              >
                <span className="w-3 inline-flex items-center justify-center">
                  {firePitActive && <PixelCheckmark />}
                </span>
                <span>池中石火盆炭火</span>
              </button>
              <div className="my-0.5 border-t border-[#808080] border-b border-white" />
              <button
                type="button"
                className="w-full text-left px-2 py-1 hover:bg-[#0A246A] hover:text-white flex items-center gap-1.5"
                onClick={() => {
                  setSoundEnabled((v) => !v);
                  setOpenMenu(null);
                }}
              >
                <span className="w-3 inline-flex items-center justify-center">
                  {soundEnabled && <PixelCheckmark />}
                </span>
                <span>瀑布环境音效</span>
              </button>
            </div>
          )}
        </div>

        <div className="relative">
          <button
            type="button"
            className={`px-2 py-0.5 ${
              openMenu === 'help' ? 'bg-[#0A246A] text-white' : 'hover:bg-[#0A246A] hover:text-white'
            }`}
            onClick={(e) => {
              e.stopPropagation();
              setOpenMenu(openMenu === 'help' ? null : 'help');
            }}
          >
            帮助(<u>H</u>)
          </button>
          {openMenu === 'help' && (
            <div className="absolute left-0 top-full w-[166px] win2k-raised bg-[#D4D0C8] py-0.5 z-50">
              <button
                type="button"
                className="w-full text-left px-3 py-1 hover:bg-[#0A246A] hover:text-white"
                onClick={() => {
                  setShowAbout(true);
                  setOpenMenu(null);
                }}
              >
                关于 提基泳池...
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Main PS2 3D Optical Lagoon Viewport */}
      <div className="flex-1 min-h-0 p-1 flex flex-col">
        <div
          ref={canvasMountRef}
          data-testid="tiki-pool-canvas"
          className="flex-1 min-h-[220px] win2k-sunken bg-[#0B303C] relative overflow-hidden cursor-grab active:cursor-grabbing"
        />
      </div>

      {/* Streamlined Single-Row Win2K Control Strip */}
      <div className="px-1 pb-1 pt-0.5 bg-[#D4D0C8] shrink-0">
        <div className="flex items-center gap-0.5 flex-nowrap overflow-x-auto">
          {(Object.keys(POOL_CAMERA_PRESETS) as PoolCameraPresetId[]).map((id) => {
            const active = cameraPreset === id && !autoTour;
            return (
              <button
                key={id}
                type="button"
                data-testid={`tiki-pool-cam-${id}`}
                className={`px-1.5 py-0.5 whitespace-nowrap ${
                  active ? 'win2k-sunken bg-[#EAE6DE] font-bold' : 'win2k-raised bg-[#D4D0C8]'
                }`}
                onClick={() => selectPreset(id)}
              >
                {POOL_CAMERA_PRESETS[id].shortLabelZh}
              </button>
            );
          })}

          <div className="w-[1px] h-[16px] bg-[#808080] border-r border-white mx-0.5 shrink-0" />

          {(['noon', 'sunset', 'night'] as PoolMoodId[]).map((m) => (
            <button
              key={m}
              type="button"
              data-testid={`tiki-pool-mood-${m}`}
              className={`px-1.5 py-0.5 whitespace-nowrap ${
                mood === m ? 'win2k-sunken bg-[#EAE6DE] font-bold' : 'win2k-raised bg-[#D4D0C8]'
              }`}
              onClick={() => setMood(m)}
            >
              {m === 'noon' ? '正午' : m === 'sunset' ? '落日' : '夜火'}
            </button>
          ))}

          <div className="w-[1px] h-[16px] bg-[#808080] border-r border-white mx-0.5 shrink-0" />

          <button
            type="button"
            className={`px-1.5 py-0.5 whitespace-nowrap ${
              flowActive ? 'win2k-sunken bg-[#EAE6DE]' : 'win2k-raised bg-[#D4D0C8]'
            }`}
            onClick={() => setFlowActive((v) => !v)}
          >
            瀑布
          </button>

          <button
            type="button"
            className={`px-1.5 py-0.5 whitespace-nowrap ${
              mouthFireActive || firePitActive ? 'win2k-sunken bg-[#EAE6DE]' : 'win2k-raised bg-[#D4D0C8]'
            }`}
            onClick={() => {
              const next = !(mouthFireActive || firePitActive);
              setMouthFireActive(next);
              setFirePitActive(next);
            }}
          >
            火光
          </button>

          <button
            type="button"
            data-testid="tiki-pool-bake-btn"
            className={`px-1.5 py-0.5 whitespace-nowrap ${
              bakeView !== 'combined' ? 'win2k-sunken bg-[#EAE6DE] font-bold' : 'win2k-raised bg-[#D4D0C8]'
            }`}
            onClick={cycleBakePass}
          >
            烘焙
          </button>

          <button
            type="button"
            className={`px-1.5 py-0.5 whitespace-nowrap ${
              autoTour ? 'win2k-sunken bg-[#EAE6DE] font-bold' : 'win2k-raised bg-[#D4D0C8]'
            }`}
            onClick={() => setAutoTour((v) => !v)}
          >
            巡游
          </button>
        </div>
      </div>

      {/* Classic Win2K Sunken Status Bar */}
      <div className="h-[20px] flex items-center gap-1 px-1 pb-0.5 bg-[#D4D0C8] shrink-0">
        <div className="win2k-sunken px-1.5 h-[17px] flex items-center flex-1 truncate">
          {statusMessage}
        </div>
        <div className="win2k-sunken px-1.5 h-[17px] flex items-center w-[86px] shrink-0 truncate">
          {bakeLabel}
        </div>
        <div className="win2k-sunken px-1.5 h-[17px] flex items-center w-[64px] shrink-0 truncate">
          {POOL_MOODS[mood].labelZh}
        </div>
      </div>

      {showAbout && (
        <div
          className="absolute inset-0 z-50 flex items-center justify-center bg-black/25"
          onClick={() => setShowAbout(false)}
        >
          <div
            className="win2k-window bg-[#D4D0C8] w-[280px] p-1"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="win2k-titlebar-active h-[20px] px-1.5 flex items-center justify-between text-white font-bold">
              <span>关于 提基泳池</span>
              <button
                type="button"
                className="win2k-raised bg-[#D4D0C8] text-black w-[15px] h-[14px] flex items-center justify-center text-[10px]"
                onClick={() => setShowAbout(false)}
              >
                ×
              </button>
            </div>
            <div className="p-3 flex gap-3 items-center">
              <Win2kIcon kind="tiki-pool" size={32} />
              <div className="space-y-1">
                <div className="font-bold">提基泳池 (Tiki Lagoon 3D)</div>
                <div className="text-[#404040]">74张PS2贴图 · 全场景+吧台独立6x烘焙</div>
                <div className="text-[#404040]">拖动旋转视角 / 滚轮缩放 / 点击互动</div>
              </div>
            </div>
            <div className="px-3 pb-2.5 flex justify-end">
              <button
                type="button"
                className="win2k-raised bg-[#D4D0C8] px-5 py-1"
                onClick={() => setShowAbout(false)}
              >
                确定
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
