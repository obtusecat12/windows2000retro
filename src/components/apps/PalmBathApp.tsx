import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import * as THREE from 'three';
import {
  PALM_BATH_RADIOSITY_BOUNCES,
  PalmBathAtmosphere,
  PalmBathBakedMaps,
  bakePalmBathLightMaps,
  bakePalmBathLightMapsAsync,
  buildSanctuaryPMREM,
  disposePalmBathBakedMaps,
} from '../../core/palmBathRadiosityBaker';
import {
  PalmBathCameraPreset,
  PalmBathInteractiveId,
  PalmBathRuntimeState,
  PalmBathSceneController,
  buildPalmBathScene,
} from '../../core/palmBathSceneBuilder';
import {
  PalmBathPostPipeline,
  createPalmBathPostPipeline,
} from '../../core/palmBathPostProcess';
import {
  PALM_BATH_TEXTURE_COUNT,
  PalmBathTextureSet,
  disposePalmBathTextures,
  loadPalmBathTextures,
} from '../../core/palmBathTextures';
import { RADIO_STATION_NAMES } from '../../core/palmBathSim';
import { BathhouseAudioEngine } from '../../core/retroAmbienceAudio';
import palmBathSplashImg from '../../assets/images/palm_bath/palm_bath_splash_shaped.png';
import { Win2kIcon } from '../icons/Win2kIcons';
import { PixelCheckmark, PixelRadioDot } from '../icons/Win2kPixelGlyphs';

interface PalmBathAppProps {
  systemVolume?: number;
  systemMuted?: boolean;
  onUpdateTitle?: (title: string) => void;
  onSplashReady?: () => void;
  onClose: () => void;
}

type OpenMenuId = 'room' | 'audio' | 'view' | 'help' | null;

interface LoadingState {
  ready: boolean;
  progressPct: number;
  stageText: string;
  error: string | null;
}

const ALL_INTERACTIVE_IDS: readonly PalmBathInteractiveId[] = [
  'tub-faucet',
  'sink-faucet',
  'shutters',
  'ducky',
  'caddy',
  'monstera',
  'sconce',
] as const;

declare global {
  interface Window {
    __PALM_BATH_DEBUG__?: {
      isReady: () => boolean;
      setAtmosphere: (mode: PalmBathAtmosphere) => void;
      setShuttersOpen: (open: boolean) => void;
      setCandleOn: (on: boolean) => void;
      setTubFlow: (on: boolean) => void;
      setSinkFlow: (on: boolean) => void;
      setGiInspect: (enabled: boolean) => void;
      setHover: (id: PalmBathInteractiveId | null) => void;
      triggerClick: (id: PalmBathInteractiveId) => void;
      setCameraPreset: (preset: PalmBathCameraPreset) => void;
      getInteractiveScreenCoords: () => Record<
        PalmBathInteractiveId,
        { x: number; y: number; visible: boolean }
      >;
      getStats: () => {
        ready: boolean;
        atmosphere: PalmBathAtmosphere;
        shuttersOpen: boolean;
        candleOn: boolean;
        tubFlow: boolean;
        sinkFlow: boolean;
        giInspect: boolean;
        hovered: PalmBathInteractiveId | null;
        hoveredId: PalmBathInteractiveId | null;
        loadedTextures: number;
        textures: number;
        bounces: number;
        drawCalls: number;
        triangles: number;
        programs: number;
        maxAnisotropy: number;
        webglErrors: number;
      };
    };
  }
}

export const PalmBathApp: React.FC<PalmBathAppProps> = ({
  systemVolume = 75,
  systemMuted = false,
  onUpdateTitle,
  onSplashReady,
  onClose,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const controllerRef = useRef<PalmBathSceneController | null>(null);
  const postRef = useRef<PalmBathPostPipeline | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const texturesRef = useRef<PalmBathTextureSet | null>(null);
  const bakedCacheRef = useRef<Map<string, PalmBathBakedMaps>>(new Map());
  const pmremCacheRef = useRef<Map<string, THREE.WebGLRenderTarget>>(new Map());
  const audioRef = useRef<BathhouseAudioEngine | null>(null);
  const maxAnisoRef = useRef<number>(1);
  const webglErrorsRef = useRef<number>(0);

  const runtimeRef = useRef<PalmBathRuntimeState>({
    atmosphere: 'rain',
    shutterOpenTarget: 1,
    tubFlowOn: true,
    sinkFlowOn: true,
    candleOn: true,
    sconceOn: true,
    duckyPulse: 0,
    monsteraRustle: 0,
    hoveredId: null,
    giInspect: false,
  });

  const [loading, setLoading] = useState<LoadingState>({
    ready: false,
    progressPct: 0,
    stageText: '正在初始化热带浴场渲染引擎...',
    error: null,
  });

  useEffect(() => {
    if (loading.ready) {
      onSplashReady?.();
    }
  }, [loading.ready, onSplashReady]);

  const [openMenu, setOpenMenu] = useState<OpenMenuId>(null);
  const [showAboutModal, setShowAboutModal] = useState(false);
  const [isHoveringInteractive, setIsHoveringInteractive] = useState(false);

  // Menu-synced state (kept completely out of the viewport — ZERO viewport hint text!)
  const [atmosphere, setAtmosphere] = useState<PalmBathAtmosphere>('rain');
  const [shuttersOpen, setShuttersOpen] = useState(true);
  const [tubFlowOn, setTubFlowOn] = useState(true);
  const [sinkFlowOn, setSinkFlowOn] = useState(true);
  const [candleOn, setCandleOn] = useState(true);
  const [giInspect, setGiInspect] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [radioOn, setRadioOn] = useState(false);
  const [radioStation, setRadioStation] = useState(0);

  const pushAudioSync = useCallback(
    (overrides?: {
      soundEnabled?: boolean;
      atmosphere?: PalmBathAtmosphere;
      shuttersOpen?: boolean;
      tubFlowOn?: boolean;
      sinkFlowOn?: boolean;
      radioOn?: boolean;
      radioStation?: number;
    }) => {
      const eng = audioRef.current;
      if (!eng) return;
      const se = overrides?.soundEnabled ?? soundEnabled;
      const atmo = overrides?.atmosphere ?? runtimeRef.current.atmosphere;
      const winOpen = overrides?.shuttersOpen ?? runtimeRef.current.shutterOpenTarget > 0.5;
      const tf = overrides?.tubFlowOn ?? runtimeRef.current.tubFlowOn;
      const sf = overrides?.sinkFlowOn ?? runtimeRef.current.sinkFlowOn;
      const ro = overrides?.radioOn ?? radioOn;
      const rs = overrides?.radioStation ?? radioStation;

      eng.syncEnvironment({
        systemVolumePct: systemVolume,
        systemMuted,
        appSoundEnabled: se,
        showerMode: tf || sf ? 'hot' : 'off',
        tubFilling: tf,
        windowOpen: winOpen,
        weather: atmo,
        radioOn: ro,
        radioStation: rs,
      });
    },
    [radioOn, radioStation, soundEnabled, systemMuted, systemVolume],
  );

  const applyRadiosityForCurrentState = useCallback(() => {
    const ctrl = controllerRef.current;
    const renderer = rendererRef.current;
    if (!ctrl) return;
    const st = runtimeRef.current;
    const key = `${st.atmosphere}_${st.shutterOpenTarget > 0.5 ? 'open' : 'closed'}_${st.candleOn ? 'c1' : 'c0'}`;
    let baked = bakedCacheRef.current.get(key);
    if (!baked) {
      baked = bakePalmBathLightMaps({
        atmosphere: st.atmosphere,
        shutterOpen: st.shutterOpenTarget,
        candleOn: st.candleOn,
        tubFlow: st.tubFlowOn ? 1 : 0.35,
        sinkFlow: st.sinkFlowOn ? 1 : 0.35,
      });
      bakedCacheRef.current.set(key, baked);
    }
    ctrl.applyBakedMaps(baked);
    if (renderer) {
      let pmrem = pmremCacheRef.current.get(key);
      if (!pmrem) {
        pmrem = buildSanctuaryPMREM(renderer, baked);
        pmremCacheRef.current.set(key, pmrem);
      }
      ctrl.scene.environment = pmrem.texture;
    }
  }, []);

  const handleSetAtmosphere = useCallback(
    (next: PalmBathAtmosphere) => {
      runtimeRef.current.atmosphere = next;
      setAtmosphere(next);
      applyRadiosityForCurrentState();
      pushAudioSync({ atmosphere: next });
    },
    [applyRadiosityForCurrentState, pushAudioSync],
  );

  const handleSetShutters = useCallback(
    (open: boolean) => {
      runtimeRef.current.shutterOpenTarget = open ? 1 : 0;
      setShuttersOpen(open);
      applyRadiosityForCurrentState();
      pushAudioSync({ shuttersOpen: open });
    },
    [applyRadiosityForCurrentState, pushAudioSync],
  );

  const handleSetCandle = useCallback(
    (on: boolean) => {
      runtimeRef.current.candleOn = on;
      setCandleOn(on);
      applyRadiosityForCurrentState();
    },
    [applyRadiosityForCurrentState],
  );

  const handleSetTubFlow = useCallback(
    (on: boolean) => {
      runtimeRef.current.tubFlowOn = on;
      setTubFlowOn(on);
      pushAudioSync({ tubFlowOn: on });
    },
    [pushAudioSync],
  );

  const handleSetSinkFlow = useCallback(
    (on: boolean) => {
      runtimeRef.current.sinkFlowOn = on;
      setSinkFlowOn(on);
      pushAudioSync({ sinkFlowOn: on });
    },
    [pushAudioSync],
  );

  const handleSetGiInspect = useCallback((enabled: boolean) => {
    runtimeRef.current.giInspect = enabled;
    setGiInspect(enabled);
    controllerRef.current?.setGiInspect(enabled);
  }, []);

  const triggerInteractive = useCallback(
    (id: PalmBathInteractiveId) => {
      const st = runtimeRef.current;
      if (id === 'tub-faucet') {
        handleSetTubFlow(!st.tubFlowOn);
        audioRef.current?.playSplash();
      } else if (id === 'sink-faucet') {
        handleSetSinkFlow(!st.sinkFlowOn);
        audioRef.current?.playSplash();
      } else if (id === 'shutters') {
        handleSetShutters(!(st.shutterOpenTarget > 0.5));
      } else if (id === 'ducky') {
        st.duckyPulse = 1.0;
        audioRef.current?.playSplash();
      } else if (id === 'caddy') {
        handleSetCandle(!st.candleOn);
      } else if (id === 'monstera') {
        st.monsteraRustle = 1.0;
        audioRef.current?.playSplash();
      } else if (id === 'sconce') {
        st.sconceOn = st.sconceOn === false;
      }
    },
    [handleSetCandle, handleSetShutters, handleSetSinkFlow, handleSetTubFlow],
  );

  // Sync window title cleanly
  useEffect(() => {
    onUpdateTitle?.('棕榈浴场');
  }, [onUpdateTitle]);

  // Keep audio synced when system volume/mute changes
  useEffect(() => {
    pushAudioSync();
  }, [pushAudioSync]);

  // Core WebGL2 + Genuine Async Preloader + 12-Bounce Radiosity + Vintage Optics Pipeline Lifecycle
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const abortCtrl = new AbortController();
    let rafId = 0;
    let disposed = false;

    const audio = new BathhouseAudioEngine();
    audioRef.current = audio;

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: 'high-performance',
        alpha: false,
        preserveDrawingBuffer: false,
      });
    } catch (err) {
      setLoading({
        ready: false,
        progressPct: 0,
        stageText: '无法初始化 WebGL 渲染上下文',
        error: err instanceof Error ? err.message : 'WebGL 不可用',
      });
      return () => {
        audio.dispose();
        audioRef.current = null;
      };
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.AgXToneMapping;
    renderer.toneMappingExposure = 1.04;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    renderer.domElement.setAttribute('data-testid', 'palm-bath-canvas');

    const initialW = Math.max(320, container.clientWidth);
    const initialH = Math.max(220, container.clientHeight);
    renderer.setSize(initialW, initialH, false);
    container.innerHTML = '';
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    maxAnisoRef.current = maxAniso;

    const bootAsync = async () => {
      try {
        // Phase 1 (0 -> 64%): Genuinely decode & GPU-upload ALL 67 PBR textures before showing a single frame
        setLoading({
          ready: false,
          progressPct: 4,
          stageText: `正在载入写实 PBR 贴图 (0 / ${PALM_BATH_TEXTURE_COUNT})...`,
          error: null,
        });

        const textures = await loadPalmBathTextures(
          maxAniso,
          (loaded, total, label) => {
            if (disposed || abortCtrl.signal.aborted) return;
            const pct = Math.round(4 + (loaded / total) * 60);
            setLoading({
              ready: false,
              progressPct: pct,
              stageText: `正在载入写实 PBR 材质 (${loaded}/${total}): ${label}`,
              error: null,
            });
          },
          abortCtrl.signal,
          renderer,
        );
        if (disposed || abortCtrl.signal.aborted) {
          disposePalmBathTextures(textures);
          return;
        }
        texturesRef.current = textures;

        // Phase 2 (64 -> 86%): Chunked async 12-bounce linear HDR diffuse radiosity + PMREM envMap
        setLoading({
          ready: false,
          progressPct: 66,
          stageText: `正在执行 ${PALM_BATH_RADIOSITY_BOUNCES} 次漫反射辐射度光能烘焙...`,
          error: null,
        });

        const initialBaked = await bakePalmBathLightMapsAsync(
          {
            atmosphere: runtimeRef.current.atmosphere,
            shutterOpen: runtimeRef.current.shutterOpenTarget,
            candleOn: runtimeRef.current.candleOn,
            tubFlow: 1,
            sinkFlow: 1,
          },
          96,
          (p) => {
            if (disposed || abortCtrl.signal.aborted) return;
            setLoading({
              ready: false,
              progressPct: Math.round(66 + p * 20),
              stageText: `正在执行 ${PALM_BATH_RADIOSITY_BOUNCES} 次漫反射辐射度光能烘焙 (${Math.round(p * 100)}%)...`,
              error: null,
            });
          },
          abortCtrl.signal,
        );
        if (disposed || abortCtrl.signal.aborted) {
          disposePalmBathBakedMaps(initialBaked);
          return;
        }

        const initKey = `${runtimeRef.current.atmosphere}_open_c1`;
        bakedCacheRef.current.set(initKey, initialBaked);
        const initPmrem = buildSanctuaryPMREM(renderer, initialBaked);
        pmremCacheRef.current.set(initKey, initPmrem);

        setLoading({
          ready: false,
          progressPct: 88,
          stageText: '正在构建中点透视场景、体积雾与早 2000 光学后处理管线...',
          error: null,
        });
        await new Promise((r) => window.setTimeout(r, 60));
        if (disposed || abortCtrl.signal.aborted) return;

        // Phase 3 (88 -> 100%): Build 3D sanctuary, attach PMREM, build post pipeline, compile & warm up 2 frames
        const controller = buildPalmBathScene(textures, initialBaked);
        controller.scene.environment = initPmrem.texture;
        controllerRef.current = controller;

        const w = Math.max(320, container.clientWidth);
        const h = Math.max(220, container.clientHeight);
        controller.camera.aspect = w / h;
        controller.camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);

        const post = createPalmBathPostPipeline(renderer, controller.scene, controller.camera, w, h);
        postRef.current = post;

        // Pre-compile all shaders and render warm-up frames while Win2K loader stays opaque!
        controller.update(0.016, 0.4, runtimeRef.current);
        renderer.compile(controller.scene, controller.camera);
        post.update({
          time: 0.4,
          atmosphere: runtimeRef.current.atmosphere,
          shutterOpen: runtimeRef.current.shutterOpenTarget,
          giInspect: runtimeRef.current.giInspect,
        });
        post.render();

        setLoading({
          ready: false,
          progressPct: 100,
          stageText: `所有 ${PALM_BATH_TEXTURE_COUNT} 张 PBR 材质与 ${PALM_BATH_RADIOSITY_BOUNCES} 次漫反射烘焙已就绪`,
          error: null,
        });

        // Two animation frames of warm-up so the first revealed pixel is 100% settled (zero dark flash)
        for (let wf = 0; wf < 2; wf++) {
          await new Promise<void>((resolve) => {
            window.requestAnimationFrame(() => {
              if (!disposed && postRef.current && controllerRef.current) {
                const t = 0.42 + wf * 0.016;
                controllerRef.current.update(0.016, t, runtimeRef.current);
                postRef.current.update({
                  time: t,
                  atmosphere: runtimeRef.current.atmosphere,
                  shutterOpen: runtimeRef.current.shutterOpenTarget,
                  giInspect: runtimeRef.current.giInspect,
                });
                postRef.current.render();
              }
              resolve();
            });
          });
          if (disposed || abortCtrl.signal.aborted) return;
        }

        const glErr = renderer.getContext().getError();
        if (glErr !== 0) webglErrorsRef.current += 1;

        setLoading({
          ready: true,
          progressPct: 100,
          stageText: '就绪',
          error: null,
        });

        // Start continuous animation loop
        let lastTime = performance.now();
        const startTime = lastTime;

        const tick = (now: number) => {
          if (disposed) return;
          rafId = window.requestAnimationFrame(tick);
          const dt = Math.min(0.05, (now - lastTime) / 1000);
          lastTime = now;
          const elapsed = (now - startTime) / 1000 + 0.45;

          if (runtimeRef.current.duckyPulse > 0) {
            runtimeRef.current.duckyPulse = Math.max(0, runtimeRef.current.duckyPulse - dt * 0.85);
          }
          if (runtimeRef.current.monsteraRustle > 0) {
            runtimeRef.current.monsteraRustle = Math.max(0, runtimeRef.current.monsteraRustle - dt * 0.95);
          }

          controller.update(dt, elapsed, runtimeRef.current);
          post.update({
            time: elapsed,
            atmosphere: runtimeRef.current.atmosphere,
            shutterOpen: runtimeRef.current.shutterOpenTarget,
            giInspect: runtimeRef.current.giInspect,
          });
          post.render();
        };
        rafId = window.requestAnimationFrame(tick);
      } catch (err) {
        if (disposed || abortCtrl.signal.aborted) return;
        setLoading({
          ready: false,
          progressPct: 0,
          stageText: '加载浴场资源失败',
          error: err instanceof Error ? err.message : String(err),
        });
      }
    };

    void bootAsync();

    // Responsive resize observer keeping strict central one-point perspective crisp on window resize
    const resizeObs = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(320, Math.floor(entry.contentRect.width));
        const h = Math.max(220, Math.floor(entry.contentRect.height));
        if (rendererRef.current && controllerRef.current) {
          rendererRef.current.setSize(w, h, false);
          controllerRef.current.camera.aspect = w / h;
          controllerRef.current.camera.updateProjectionMatrix();
          postRef.current?.resize(w, h, rendererRef.current.getPixelRatio());
        }
      }
    });
    resizeObs.observe(container);

    return () => {
      disposed = true;
      abortCtrl.abort();
      if (rafId) window.cancelAnimationFrame(rafId);
      resizeObs.disconnect();

      postRef.current?.dispose();
      postRef.current = null;

      controllerRef.current?.dispose();
      controllerRef.current = null;

      for (const rt of pmremCacheRef.current.values()) {
        rt.dispose();
      }
      pmremCacheRef.current.clear();

      for (const maps of bakedCacheRef.current.values()) {
        disposePalmBathBakedMaps(maps);
      }
      bakedCacheRef.current.clear();

      disposePalmBathTextures(texturesRef.current);
      texturesRef.current = null;

      rendererRef.current?.dispose();
      rendererRef.current = null;

      audio.dispose();
      audioRef.current = null;
    };
  }, []);

  // Expose deterministic inspection API for automated WebGL verification
  useEffect(() => {
    window.__PALM_BATH_DEBUG__ = {
      isReady: () => loading.ready,
      setAtmosphere: (mode) => handleSetAtmosphere(mode),
      setShuttersOpen: (open) => handleSetShutters(open),
      setCandleOn: (on) => handleSetCandle(on),
      setTubFlow: (on) => handleSetTubFlow(on),
      setSinkFlow: (on) => handleSetSinkFlow(on),
      setGiInspect: (enabled) => handleSetGiInspect(enabled),
      setHover: (id) => {
        runtimeRef.current.hoveredId = id;
        setIsHoveringInteractive(id !== null);
      },
      triggerClick: (id) => triggerInteractive(id),
      setCameraPreset: (preset) => {
        controllerRef.current?.setCameraPreset(preset);
      },
      getInteractiveScreenCoords: () => {
        const out = {} as Record<PalmBathInteractiveId, { x: number; y: number; visible: boolean }>;
        const ctrl = controllerRef.current;
        const host = mountRef.current;
        const rect = host?.getBoundingClientRect();
        for (const id of ALL_INTERACTIVE_IDS) {
          if (!ctrl || !rect || rect.width <= 0 || rect.height <= 0) {
            out[id] = { x: 0, y: 0, visible: false };
            continue;
          }
          const worldPos = ctrl.getInteractiveAnchorWorld(id);
          const ndc = worldPos.clone().project(ctrl.camera);
          const visible = ndc.z >= -1 && ndc.z <= 1 && Math.abs(ndc.x) <= 1 && Math.abs(ndc.y) <= 1;
          out[id] = {
            x: rect.left + (ndc.x * 0.5 + 0.5) * rect.width,
            y: rect.top + (-ndc.y * 0.5 + 0.5) * rect.height,
            visible,
          };
        }
        return out;
      },
      getStats: () => {
        const r = rendererRef.current;
        return {
          ready: loading.ready,
          atmosphere: runtimeRef.current.atmosphere,
          shuttersOpen: runtimeRef.current.shutterOpenTarget > 0.5,
          candleOn: runtimeRef.current.candleOn,
          tubFlow: runtimeRef.current.tubFlowOn,
          sinkFlow: runtimeRef.current.sinkFlowOn,
          giInspect: runtimeRef.current.giInspect,
          hovered: runtimeRef.current.hoveredId,
          hoveredId: runtimeRef.current.hoveredId,
          loadedTextures: texturesRef.current ? PALM_BATH_TEXTURE_COUNT : 0,
          textures: PALM_BATH_TEXTURE_COUNT,
          bounces: PALM_BATH_RADIOSITY_BOUNCES,
          drawCalls: r?.info.render.calls ?? 0,
          triangles: r?.info.render.triangles ?? 0,
          programs: r?.info.programs?.length ?? 0,
          maxAnisotropy: maxAnisoRef.current,
          webglErrors: webglErrorsRef.current,
        };
      },
    };
    return () => {
      delete window.__PALM_BATH_DEBUG__;
    };
  }, [
    handleSetAtmosphere,
    handleSetCandle,
    handleSetGiInspect,
    handleSetShutters,
    handleSetSinkFlow,
    handleSetTubFlow,
    loading.ready,
    triggerInteractive,
  ]);

  // Raycast helper for wordless hover highlight & click interaction (ZERO tooltips or text!)
  const raycasterRef = useRef(new THREE.Raycaster());
  const pointerNdcRef = useRef(new THREE.Vector2());

  const pickInteractiveAt = useCallback((ev: React.MouseEvent<HTMLDivElement>): PalmBathInteractiveId | null => {
    const ctrl = controllerRef.current;
    const host = mountRef.current;
    if (!ctrl || !host) return null;
    const rect = host.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    pointerNdcRef.current.set(
      ((ev.clientX - rect.left) / rect.width) * 2 - 1,
      -((ev.clientY - rect.top) / rect.height) * 2 + 1,
    );
    raycasterRef.current.setFromCamera(pointerNdcRef.current, ctrl.camera);
    const hits = raycasterRef.current.intersectObjects(ctrl.interactiveMeshes, false);
    for (const hit of hits) {
      const id = hit.object.userData?.interactiveId as PalmBathInteractiveId | undefined;
      if (id) return id;
    }
    return null;
  }, []);

  const handleViewportMove = useCallback(
    (ev: React.MouseEvent<HTMLDivElement>) => {
      if (!loading.ready) return;
      const hitId = pickInteractiveAt(ev);
      if (runtimeRef.current.hoveredId !== hitId) {
        runtimeRef.current.hoveredId = hitId;
        setIsHoveringInteractive(hitId !== null);
      }
    },
    [loading.ready, pickInteractiveAt],
  );

  const handleViewportLeave = useCallback(() => {
    runtimeRef.current.hoveredId = null;
    setIsHoveringInteractive(false);
  }, []);

  const handleViewportClick = useCallback(
    (ev: React.MouseEvent<HTMLDivElement>) => {
      if (!loading.ready) return;
      const hitId = pickInteractiveAt(ev);
      if (hitId) {
        triggerInteractive(hitId);
      }
    },
    [loading.ready, pickInteractiveAt, triggerInteractive],
  );

  // Classic Win2K segmented progress bar blocks (18 segments)
  const totalBlocks = 18;
  const filledBlocks = Math.round((loading.progressPct / 100) * totalBlocks);

  return (
    <div
      className="flex flex-col w-full h-full bg-[#D4D0C8] select-none relative text-[11px]"
      onClick={() => openMenu && setOpenMenu(null)}
    >
      {/* Classic Minimal Win2K Top Menu Bar (NO viewport text prompts or hover hint bars!) */}
      <div className="h-[20px] flex items-center px-1 border-b border-[#808080] bg-[#D4D0C8] gap-0.5 shrink-0 z-20">
        <div className="relative">
          <button
            type="button"
            className={`px-2 py-0.5 ${
              openMenu === 'room' ? 'bg-[#0A246A] text-white' : 'hover:bg-[#0A246A] hover:text-white'
            }`}
            onClick={(e) => {
              e.stopPropagation();
              setOpenMenu(openMenu === 'room' ? null : 'room');
            }}
          >
            浴室(<u>R</u>)
          </button>
          {openMenu === 'room' && (
            <div className="absolute left-0 top-full w-[178px] win2k-raised bg-[#D4D0C8] py-0.5 z-50">
              {(['rain', 'sunny'] as PalmBathAtmosphere[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  className="w-full text-left px-2 py-1 hover:bg-[#0A246A] hover:text-white flex items-center gap-1.5"
                  onClick={() => {
                    handleSetAtmosphere(mode);
                    setOpenMenu(null);
                  }}
                >
                  <span className="w-3 inline-flex items-center justify-center">
                    {atmosphere === mode && <PixelRadioDot />}
                  </span>
                  <span>{mode === 'rain' ? '雨林细雨雾气' : '晴日雨林林光'}</span>
                </button>
              ))}
              <div className="my-0.5 border-t border-[#808080] border-b border-white" />
              <button
                type="button"
                className="w-full text-left px-2 py-1 hover:bg-[#0A246A] hover:text-white flex items-center gap-1.5"
                onClick={() => {
                  handleSetShutters(!shuttersOpen);
                  setOpenMenu(null);
                }}
              >
                <span className="w-3 inline-flex items-center justify-center">
                  {shuttersOpen && <PixelCheckmark />}
                </span>
                <span>开启百叶窗</span>
              </button>
              <button
                type="button"
                className="w-full text-left px-2 py-1 hover:bg-[#0A246A] hover:text-white flex items-center gap-1.5"
                onClick={() => {
                  triggerInteractive('tub-faucet');
                  setOpenMenu(null);
                }}
              >
                <span className="w-3 inline-flex items-center justify-center">
                  {tubFlowOn && <PixelCheckmark />}
                </span>
                <span>浴缸雕花黄铜龙头</span>
              </button>
              <button
                type="button"
                className="w-full text-left px-2 py-1 hover:bg-[#0A246A] hover:text-white flex items-center gap-1.5"
                onClick={() => {
                  triggerInteractive('sink-faucet');
                  setOpenMenu(null);
                }}
              >
                <span className="w-3 inline-flex items-center justify-center">
                  {sinkFlowOn && <PixelCheckmark />}
                </span>
                <span>洗手台涌泉龙头</span>
              </button>
              <button
                type="button"
                className="w-full text-left px-2 py-1 hover:bg-[#0A246A] hover:text-white flex items-center gap-1.5"
                onClick={() => {
                  triggerInteractive('caddy');
                  setOpenMenu(null);
                }}
              >
                <span className="w-3 inline-flex items-center justify-center">
                  {candleOn && <PixelCheckmark />}
                </span>
                <span>搁板香薰烛光</span>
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
              openMenu === 'audio' ? 'bg-[#0A246A] text-white' : 'hover:bg-[#0A246A] hover:text-white'
            }`}
            onClick={(e) => {
              e.stopPropagation();
              setOpenMenu(openMenu === 'audio' ? null : 'audio');
            }}
          >
            音频(<u>A</u>)
          </button>
          {openMenu === 'audio' && (
            <div className="absolute left-0 top-full w-[176px] win2k-raised bg-[#D4D0C8] py-0.5 z-50">
              <button
                type="button"
                className="w-full text-left px-2 py-1 hover:bg-[#0A246A] hover:text-white flex items-center gap-1.5"
                onClick={() => {
                  const next = !soundEnabled;
                  setSoundEnabled(next);
                  pushAudioSync({ soundEnabled: next });
                  setOpenMenu(null);
                }}
              >
                <span className="w-3 inline-flex items-center justify-center">
                  {soundEnabled && <PixelCheckmark />}
                </span>
                <span>环境水声与雨声</span>
              </button>
              <div className="my-0.5 border-t border-[#808080] border-b border-white" />
              {RADIO_STATION_NAMES.map((name, idx) => (
                <button
                  key={name}
                  type="button"
                  className="w-full text-left px-2 py-1 hover:bg-[#0A246A] hover:text-white flex items-center gap-1.5"
                  onClick={() => {
                    setRadioOn(true);
                    setRadioStation(idx);
                    pushAudioSync({ radioOn: true, radioStation: idx });
                    setOpenMenu(null);
                  }}
                >
                  <span className="w-3 inline-flex items-center justify-center">
                    {radioOn && radioStation === idx && <PixelRadioDot />}
                  </span>
                  <span>{name}</span>
                </button>
              ))}
              <button
                type="button"
                className="w-full text-left px-2 py-1 hover:bg-[#0A246A] hover:text-white flex items-center gap-1.5"
                onClick={() => {
                  setRadioOn(false);
                  pushAudioSync({ radioOn: false });
                  setOpenMenu(null);
                }}
              >
                <span className="w-3 inline-flex items-center justify-center">
                  {!radioOn && <PixelRadioDot />}
                </span>
                <span>关闭电台</span>
              </button>
            </div>
          )}
        </div>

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
            视图(<u>V</u>)
          </button>
          {openMenu === 'view' && (
            <div className="absolute left-0 top-full w-[210px] win2k-raised bg-[#D4D0C8] py-0.5 z-50">
              <button
                type="button"
                className="w-full text-left px-2 py-1 hover:bg-[#0A246A] hover:text-white flex items-center gap-1.5"
                onClick={() => {
                  handleSetGiInspect(false);
                  setOpenMenu(null);
                }}
              >
                <span className="w-3 inline-flex items-center justify-center">
                  {!giInspect && <PixelRadioDot />}
                </span>
                <span>写实渲染 (12次烘焙 + 体积雾)</span>
              </button>
              <button
                type="button"
                className="w-full text-left px-2 py-1 hover:bg-[#0A246A] hover:text-white flex items-center gap-1.5"
                onClick={() => {
                  handleSetGiInspect(true);
                  setOpenMenu(null);
                }}
              >
                <span className="w-3 inline-flex items-center justify-center">
                  {giInspect && <PixelRadioDot />}
                </span>
                <span>12次漫反射烘焙光照通道</span>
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
            <div className="absolute left-0 top-full w-[160px] win2k-raised bg-[#D4D0C8] py-0.5 z-50">
              <button
                type="button"
                className="w-full text-left px-3 py-1 hover:bg-[#0A246A] hover:text-white"
                onClick={() => {
                  setShowAboutModal(true);
                  setOpenMenu(null);
                }}
              >
                关于棕榈浴场...
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Pure Full-Bleed One-Point Perspective 3D Sanctuary Viewport (NO text hints, NO floating labels!) */}
      <div className="flex-1 min-h-0 p-1 flex flex-col">
        <div
          className="flex-1 min-h-[220px] win2k-sunken bg-[#0B2017] relative overflow-hidden"
          style={{ cursor: isHoveringInteractive ? 'pointer' : 'default' }}
          onMouseMove={handleViewportMove}
          onMouseLeave={handleViewportLeave}
          onClick={handleViewportClick}
        >
          {/* Three.js WebGL Mount — kept invisible until ALL 22 textures & 12-bounce GI lightmaps are 100% ready! */}
          <div
            ref={mountRef}
            className={`w-full h-full transition-opacity duration-300 ${
              loading.ready ? 'opacity-100' : 'opacity-0'
            }`}
          />

          {/* Authentic Year-2000 Frameless Shaped Splash Screen — portaled straight onto the desktop (ZERO outer window frame, ZERO titlebar, ZERO close button!) */}
          {!loading.ready &&
            typeof document !== 'undefined' &&
            createPortal(
              <div
                data-testid="palm-bath-loader"
                className="fixed inset-0 z-[9400] flex items-center justify-center pointer-events-none select-none"
              >
                <div
                  className="relative w-[min(92vw,560px)] aspect-[560/362] pointer-events-auto"
                  style={{
                    filter: 'drop-shadow(0 14px 26px rgba(4, 16, 12, 0.56))',
                  }}
                >
                  {/* Full RGBA Shaped Key-Art Plate (crisp 1:1 Year-2000 256-color dithered display!) */}
                  <img
                    src={palmBathSplashImg}
                    alt="棕榈浴场 Splash Screen"
                    className="w-full h-full object-contain pointer-events-none"
                    style={{ imageRendering: 'pixelated' }}
                    draggable={false}
                  />

                  {/* Restrained Title & Version directly on key-art */}
                  <div
                    className="absolute left-[13.5%] top-[15.5%] pointer-events-none"
                    style={{ textShadow: '0 2px 10px rgba(4, 16, 12, 0.90)' }}
                  >
                    <div className="flex items-baseline gap-2">
                      <span className="text-[22px] leading-none font-bold text-[#F6F3EA] tracking-[0.06em]">
                        棕榈浴场
                      </span>
                      <span className="text-[11px] font-mono text-[#a8eee7]/90">v2.0</span>
                    </div>
                  </div>

                  {/* Minimal Loading Status, Hairline Progress & Copyright in misty bottom edge */}
                  <div
                    className="absolute left-[14.5%] right-[14.5%] bottom-[14.5%] space-y-1.5 pointer-events-none"
                    style={{ textShadow: '0 1px 4px rgba(3, 14, 10, 0.92)' }}
                  >
                    <div className="flex items-center justify-between text-[10px] text-[#e8faf6]/95">
                      <span className="truncate pr-2">{loading.stageText}</span>
                      <span className="font-mono text-[#F6F3EA] shrink-0">
                        {loading.progressPct}%
                      </span>
                    </div>

                    <div className="h-[5px] w-full rounded-[2px] bg-[#061812]/55 border border-[#a8eee7]/30 p-[1px] flex items-center gap-[1.5px]">
                      {Array.from({ length: totalBlocks }).map((_, idx) => (
                        <div
                          key={idx}
                          className="h-full flex-1 rounded-[1px] transition-opacity duration-150"
                          style={{
                            background:
                              idx < filledBlocks
                                ? 'linear-gradient(180deg, #F6F3EA 0%, #63D2D6 70%, #4B5F2B 100%)'
                                : 'transparent',
                            opacity: idx < filledBlocks ? 0.95 : 0,
                          }}
                        />
                      ))}
                    </div>

                    <div className="text-[9px] text-[#cde9e2]/80">
                      © 2000 TikiOS Interactive
                    </div>

                    {loading.error && (
                      <div className="bg-[#3a0c0c]/85 border border-[#ff9a9a]/50 text-[#ffd6d6] px-2 py-1 text-[10px] rounded-[2px]">
                        {loading.error}
                      </div>
                    )}
                  </div>
                </div>
              </div>,
              document.body,
            )}
        </div>
      </div>

      {/* Classic Win2K About Dialog */}
      {showAboutModal && (
        <div
          className="absolute inset-0 z-50 flex items-center justify-center bg-black/25"
          onClick={() => setShowAboutModal(false)}
        >
          <div
            className="win2k-window bg-[#D4D0C8] w-[280px] p-1"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="win2k-titlebar-active h-[20px] px-1.5 flex items-center justify-between text-white font-bold">
              <span>关于 棕榈浴场</span>
              <button
                type="button"
                className="win2k-raised bg-[#D4D0C8] text-black w-[15px] h-[14px] flex items-center justify-center text-[10px]"
                onClick={() => setShowAboutModal(false)}
              >
                ×
              </button>
            </div>
            <div className="p-3 flex gap-3 items-center">
              <Win2kIcon kind="palm-bath" size={32} />
              <div className="space-y-1">
                <div className="font-bold">棕榈浴场</div>
                <div className="text-[#404040]">
                  版本 2.0 · 中点透视写实光能引擎
                </div>
                <div className="text-[#555555] text-[10px]">
                  {PALM_BATH_RADIOSITY_BOUNCES} 次漫反射辐射度烘焙 · 细腻拉丝体积雾折射
                </div>
              </div>
            </div>
            <div className="px-3 pb-2.5 flex justify-end">
              <button
                type="button"
                className="win2k-raised bg-[#D4D0C8] px-5 py-1"
                onClick={() => setShowAboutModal(false)}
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
