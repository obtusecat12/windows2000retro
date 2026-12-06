/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type {
  AppId,
  ColorSchemeId,
  ContextMenuState,
  DesktopIconSort,
  ImeId,
  NetworkConnectionState,
  SystemPowerState,
  VfsNode,
  WallpaperId,
  WindowState,
} from './types/os';
import {
  DESKTOP_FOLDER_ID,
  MY_DOCS_ID,
  NETWORK_ID,
  RECYCLE_BIN_ID,
  ROOT_ID,
  copyNode,
  createInitialVfs,
  createNode,
  deleteToRecycleBin,
  emptyRecycleBin,
  listChildren,
  moveNode,
  renameNode,
} from './core/vfs';
import { tickNetworkStats } from './core/systemState';
import { WIN2K_COLOR_SCHEMES, getWallpaperStyle } from './core/themes';
import { DesktopIconGrid, DesktopShortcut } from './components/os/DesktopIconGrid';
import { Taskbar } from './components/os/Taskbar';
import { StartMenu } from './components/os/StartMenu';
import { WindowFrame } from './components/os/WindowFrame';
import { ContextMenu } from './components/os/ContextMenu';
import { BootAndShutdownScreen } from './components/os/BootAndShutdownScreen';
import { ExplorerApp } from './components/apps/ExplorerApp';
import { NotepadApp } from './components/apps/NotepadApp';
import { MinesweeperApp } from './components/apps/MinesweeperApp';
import { CalculatorApp } from './components/apps/CalculatorApp';
import { PaintApp } from './components/apps/PaintApp';
import { CommandPromptApp } from './components/apps/CommandPromptApp';
import { InternetExplorerApp } from './components/apps/InternetExplorerApp';
import {
  AboutWinApp,
  DisplayPropsApp,
  HelpApp,
  RunDialogApp,
  ShutdownDialogApp,
  SystemPropsApp,
} from './components/apps/SystemDialogsApp';
import { TaskManagerApp } from './components/apps/TaskManagerApp';
import {
  DateTimePropsApp,
  LocalAreaStatusApp,
  SndVolApp,
} from './components/apps/TrayDialogsApp';
import type { RoyalBarDrinkId } from './core/royalHawaiiBarDrinks';
import type {
  CascadeFruitKind,
  LandedCascadeFruit,
} from './components/apps/TikiCascadeApp';
const RoyalHawaiiApp = lazy(() =>
  import('./components/apps/RoyalHawaiiApp').then((m) => ({ default: m.RoyalHawaiiApp }))
);
const RoyalHawaiiMenuApp = lazy(() =>
  import('./components/apps/RoyalHawaiiMenuApp').then((m) => ({ default: m.RoyalHawaiiMenuApp }))
);
const PalmBathApp = lazy(() =>
  import('./components/apps/PalmBathApp').then((m) => ({ default: m.PalmBathApp }))
);
const TikiPoolApp = lazy(() =>
  import('./components/apps/TikiPoolApp').then((m) => ({ default: m.TikiPoolApp }))
);
const TikiCascadeApp = lazy(() =>
  import('./components/apps/TikiCascadeApp').then((m) => ({ default: m.TikiCascadeApp }))
);
import iconPineappleUrl from './assets/images/tiki_cascade/icon_pineapple.png';
import iconCoconutUrl from './assets/images/tiki_cascade/icon_coconut.png';
import pineapplePhotoUrl from './assets/images/tiki_cascade/pineapple_photo.webp';
import coconutPhotoUrl from './assets/images/tiki_cascade/coconut_photo.webp';
import { ImagingApp } from './components/apps/ImagingApp';
import { MediaPlayerApp } from './components/apps/MediaPlayerApp';
import { CrtGlassOverlay, CrtOpticsSvgDefs } from './components/os/CrtOpticsOverlay';
import { WinFlagIcon } from './components/icons/Win2kIcons';

interface AppBlueprint {
  title: string;
  icon: WindowState['icon'];
  width: number;
  height: number;
  minWidth: number;
  minHeight: number;
  resizable: boolean;
  maximizable: boolean;
  minimizable: boolean;
  singleton?: boolean;
}

const APP_BLUEPRINTS: Record<AppId, AppBlueprint> = {
  explorer: {
    title: '我的电脑',
    icon: 'my-computer',
    width: 740,
    height: 490,
    minWidth: 380,
    minHeight: 280,
    resizable: true,
    maximizable: true,
    minimizable: true,
  },
  notepad: {
    title: '无标题 - 记事本',
    icon: 'notepad',
    width: 520,
    height: 360,
    minWidth: 280,
    minHeight: 200,
    resizable: true,
    maximizable: true,
    minimizable: true,
  },
  minesweeper: {
    title: '扫雷',
    icon: 'minesweeper',
    width: 240,
    height: 310,
    minWidth: 220,
    minHeight: 280,
    resizable: false,
    maximizable: false,
    minimizable: true,
  },
  calculator: {
    title: '计算器',
    icon: 'calculator',
    width: 268,
    height: 256,
    minWidth: 260,
    minHeight: 250,
    resizable: false,
    maximizable: false,
    minimizable: true,
  },
  paint: {
    title: '未命名 - 画图',
    icon: 'paint',
    width: 560,
    height: 390,
    minWidth: 400,
    minHeight: 300,
    resizable: true,
    maximizable: true,
    minimizable: true,
  },
  cmd: {
    title: 'C:\\WINNT\\system32\\cmd.exe',
    icon: 'cmd',
    width: 580,
    height: 360,
    minWidth: 340,
    minHeight: 220,
    resizable: true,
    maximizable: true,
    minimizable: true,
  },
  ie: {
    title: 'MSN China - Microsoft Internet Explorer',
    icon: 'ie',
    width: 780,
    height: 520,
    minWidth: 440,
    minHeight: 320,
    resizable: true,
    maximizable: true,
    minimizable: true,
  },
  display: {
    title: '显示 属性',
    icon: 'display',
    width: 404,
    height: 452,
    minWidth: 380,
    minHeight: 420,
    resizable: false,
    maximizable: false,
    minimizable: false,
    singleton: true,
  },
  system: {
    title: '系统属性',
    icon: 'system',
    width: 396,
    height: 332,
    minWidth: 360,
    minHeight: 300,
    resizable: false,
    maximizable: false,
    minimizable: false,
    singleton: true,
  },
  taskmgr: {
    title: 'Windows 任务管理器',
    icon: 'taskmgr',
    width: 404,
    height: 447,
    minWidth: 380,
    minHeight: 410,
    resizable: true,
    maximizable: true,
    minimizable: true,
    singleton: true,
  },
  run: {
    title: '运行',
    icon: 'run',
    width: 360,
    height: 186,
    minWidth: 320,
    minHeight: 170,
    resizable: false,
    maximizable: false,
    minimizable: false,
    singleton: true,
  },
  shutdown: {
    title: '关闭 Windows',
    icon: 'shutdown',
    width: 380,
    height: 248,
    minWidth: 350,
    minHeight: 230,
    resizable: false,
    maximizable: false,
    minimizable: false,
    singleton: true,
  },
  about: {
    title: '关于 Windows',
    icon: 'system',
    width: 400,
    height: 256,
    minWidth: 360,
    minHeight: 240,
    resizable: false,
    maximizable: false,
    minimizable: false,
    singleton: true,
  },
  help: {
    title: 'Windows 2000 帮助',
    icon: 'help',
    width: 460,
    height: 340,
    minWidth: 320,
    minHeight: 240,
    resizable: true,
    maximizable: true,
    minimizable: true,
    singleton: true,
  },
  sndvol: {
    title: '音量控制',
    icon: 'system',
    width: 432,
    height: 318,
    minWidth: 380,
    minHeight: 290,
    resizable: false,
    maximizable: false,
    minimizable: true,
    singleton: true,
  },
  timedate: {
    title: '日期和时间 属性',
    icon: 'timedate',
    width: 428,
    height: 396,
    minWidth: 390,
    minHeight: 360,
    resizable: false,
    maximizable: false,
    minimizable: false,
    singleton: true,
  },
  netstatus: {
    title: '本地连接 状态',
    icon: 'network',
    width: 368,
    height: 368,
    minWidth: 330,
    minHeight: 340,
    resizable: false,
    maximizable: false,
    minimizable: false,
    singleton: true,
  },
  'royal-hawaii': {
    title: 'Royal Hawaii',
    icon: 'royal-hawaii',
    width: 660,
    height: 522,
    minWidth: 460,
    minHeight: 360,
    resizable: true,
    maximizable: true,
    minimizable: true,
    singleton: true,
  },
  'royal-hawaii-menu': {
    title: "EXOTIC DRINKS - Trader Vic's",
    icon: 'royal-hawaii',
    width: 332,
    height: 522,
    minWidth: 296,
    minHeight: 430,
    resizable: true,
    maximizable: false,
    minimizable: true,
    singleton: true,
  },
  'palm-bath': {
    title: '棕榈浴场',
    icon: 'palm-bath',
    width: 760,
    height: 520,
    minWidth: 480,
    minHeight: 360,
    resizable: true,
    maximizable: true,
    minimizable: true,
  },
  'tiki-pool': {
    title: '提基泳池',
    icon: 'tiki-pool',
    width: 720,
    height: 520,
    minWidth: 500,
    minHeight: 380,
    resizable: true,
    maximizable: true,
    minimizable: true,
  },
  'tiki-cascade': {
    title: '提基石泉',
    icon: 'tiki-cascade',
    width: 688,
    height: 468,
    minWidth: 460,
    minHeight: 340,
    resizable: true,
    maximizable: true,
    minimizable: true,
  },
  imaging: {
    title: '图像处理',
    icon: 'imaging',
    width: 720,
    height: 520,
    minWidth: 460,
    minHeight: 340,
    resizable: true,
    maximizable: true,
    minimizable: true,
  },
  mplayer: {
    title: 'Windows Media Player',
    icon: 'mplayer',
    width: 460,
    height: 410,
    minWidth: 340,
    minHeight: 350,
    resizable: true,
    maximizable: true,
    minimizable: true,
  },
};

export default function App() {
  const [vfs, setVfs] = useState<Record<string, VfsNode>>(() => createInitialVfs());
  const [windows, setWindows] = useState<WindowState[]>([]);
  const [royalBarDrinkId, setRoyalBarDrinkId] = useState<RoyalBarDrinkId>('rain-killer');
  const [palmBathReadyIds, setPalmBathReadyIds] = useState<Record<string, boolean>>({});
  const [landedFruits, setLandedFruits] = useState<Partial<Record<CascadeFruitKind, LandedCascadeFruit>>>({});
  const [activeFruitPopup, setActiveFruitPopup] = useState<CascadeFruitKind | null>(null);
  const [activeWindowId, setActiveWindowId] = useState<string | null>(null);
  const [selectedIconId, setSelectedIconId] = useState<string | null>(null);
  const [startMenuOpen, setStartMenuOpen] = useState(false);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [wallpaper, setWallpaper] = useState<WallpaperId>('tiki-island');
  const [colorSchemeId, setColorSchemeId] = useState<ColorSchemeId>('win2k-standard');
  const [crtEnabled, setCrtEnabled] = useState<boolean>(true);
  const [showDesktopIcons, setShowDesktopIcons] = useState<boolean>(true);
  const [showWebContent, setShowWebContent] = useState<boolean>(true);
  const [iconSort, setIconSort] = useState<DesktopIconSort | null>(null);
  const [iconSortNonce, setIconSortNonce] = useState<number>(0);
  const [desktopRefreshNonce, setDesktopRefreshNonce] = useState<number>(0);
  const [renamingShortcutId, setRenamingShortcutId] = useState<string | null>(null);
  const [desktopClipboard, setDesktopClipboard] = useState<{
    vfsNodeId: string;
    mode: 'copy' | 'cut';
  } | null>(null);
  const [autoArrange, setAutoArrange] = useState<boolean>(false);
  const [alignToGrid, setAlignToGrid] = useState<boolean>(true);
  const [showQuickLaunch, setShowQuickLaunch] = useState<boolean>(true);
  const [volume, setVolume] = useState<number>(75);
  const [muted, setMuted] = useState<boolean>(false);
  const [imeId, setImeId] = useState<ImeId>('quanpin');
  const [network, setNetwork] = useState<NetworkConnectionState>({
    enabled: true,
    speedMbps: '100.0 Mbps',
    durationSeconds: 2712,
    packetsSent: 12450,
    packetsReceived: 18920,
    activityTick: 0,
  });
  const [powerState, setPowerState] = useState<SystemPowerState>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('boot') === '1' ? 'booting' : 'running';
  });

  const screenRef = useRef<HTMLDivElement>(null);
  const [viewportSize, setViewportSize] = useState(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 1280,
    height: typeof window !== 'undefined' ? window.innerHeight : 800,
  }));
  const zCounterRef = useRef(100);
  const cascadeOffsetRef = useRef(0);
  const windowsRef = useRef<WindowState[]>(windows);
  windowsRef.current = windows;

  useEffect(() => {
    const onResize = () => {
      const rect = screenRef.current?.getBoundingClientRect();
      setViewportSize({
        width: Math.round(rect?.width ?? window.innerWidth),
        height: Math.round(rect?.height ?? window.innerHeight),
      });
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const activeScheme = WIN2K_COLOR_SCHEMES[colorSchemeId];

  const getScreenMetrics = useCallback(() => {
    const rect = screenRef.current?.getBoundingClientRect();
    return {
      left: rect?.left ?? 0,
      top: rect?.top ?? 0,
      width: rect?.width ?? viewportSize.width,
      height: rect?.height ?? viewportSize.height,
    };
  }, [viewportSize.height, viewportSize.width]);

  // Live 1s Local Area Connection duration & packet ticker
  useEffect(() => {
    if (powerState !== 'running') return;
    const t = window.setInterval(() => {
      setNetwork((prev) => tickNetworkStats(prev));
    }, 1000);
    return () => window.clearInterval(t);
  }, [powerState]);

  useEffect(() => {
    if (!activeFruitPopup) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveFruitPopup(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeFruitPopup]);

  const focusWindow = useCallback((id: string) => {
    zCounterRef.current += 1;
    const nextZ = zCounterRef.current;
    setWindows((prev) =>
      prev.map((w) => (w.id === id ? { ...w, isMinimized: false, zIndex: nextZ } : w))
    );
    setActiveWindowId(id);
  }, []);

  const launchApp = useCallback(
    (appId: AppId, payload?: WindowState['payload']) => {
      setStartMenuOpen(false);
      setContextMenu(null);

      const bp = APP_BLUEPRINTS[appId];
      const { width: screenW, height: screenH } = getScreenMetrics();
      const maxW = Math.max(300, screenW - 24);
      const maxH = Math.max(240, screenH - 52);

      if (bp.singleton) {
        const existing = windowsRef.current.find((w) => w.appId === appId);
        if (existing) {
          focusWindow(existing.id);
          // Re-open right-side drink menu if Royal Hawaii is re-focused without its menu open
          if (appId === 'royal-hawaii') {
            const existingMenu = windowsRef.current.find((w) => w.appId === 'royal-hawaii-menu');
            if (!existingMenu) {
              const menuBp = APP_BLUEPRINTS['royal-hawaii-menu'];
              const menuW = Math.min(menuBp.width, maxW);
              const menuH = Math.min(menuBp.height, maxH);
              const menuX = Math.min(
                existing.x + existing.width + 10,
                Math.max(12, screenW - menuW - 12)
              );
              const menuY = Math.min(
                Math.max(12, existing.y),
                Math.max(12, screenH - menuH - 40)
              );
              zCounterRef.current += 1;
              const menuId = `win-royal-hawaii-menu-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
              const menuWin: WindowState = {
                id: menuId,
                appId: 'royal-hawaii-menu',
                title: menuBp.title,
                icon: menuBp.icon,
                x: menuX,
                y: menuY,
                width: menuW,
                height: menuH,
                minWidth: menuBp.minWidth,
                minHeight: menuBp.minHeight,
                isMinimized: false,
                isMaximized: false,
                zIndex: zCounterRef.current,
                resizable: menuBp.resizable,
                maximizable: menuBp.maximizable,
                minimizable: menuBp.minimizable,
              };
              setWindows((prev) => [...prev, menuWin]);
            }
          }
          return;
        }
      }

      zCounterRef.current += 1;
      const step = cascadeOffsetRef.current;
      cascadeOffsetRef.current += 1;

      const width = Math.min(bp.width, maxW);
      const height = Math.min(bp.height, maxH);

      // Pair Royal Hawaii (left) + Exotic Drinks Menu Popup (right) cleanly side-by-side
      if (appId === 'royal-hawaii') {
        const menuBp = APP_BLUEPRINTS['royal-hawaii-menu'];
        const gap = 10;
        const menuW = Math.min(menuBp.width, Math.max(276, Math.round(screenW * 0.32)));
        const pairedMainW = Math.min(bp.width, Math.max(420, screenW - menuW - gap - 28));
        const pairedMainH = Math.min(bp.height, maxH);
        const pairedMenuH = Math.min(menuBp.height, maxH);
        const totalPairW = pairedMainW + gap + menuW;
        const startX = Math.max(12, Math.round((screenW - totalPairW) / 2));
        const startY = Math.max(12, Math.round((screenH - 36 - Math.max(pairedMainH, pairedMenuH)) / 2));

        const mainId = `win-royal-hawaii-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const mainZ = zCounterRef.current;
        const mainWin: WindowState = {
          id: mainId,
          appId: 'royal-hawaii',
          title: bp.title,
          icon: bp.icon,
          x: startX,
          y: startY,
          width: pairedMainW,
          height: pairedMainH,
          minWidth: bp.minWidth,
          minHeight: bp.minHeight,
          isMinimized: false,
          isMaximized: false,
          zIndex: mainZ,
          resizable: bp.resizable,
          maximizable: bp.maximizable,
          minimizable: bp.minimizable,
          payload,
        };

        const existingMenu = windowsRef.current.find((w) => w.appId === 'royal-hawaii-menu');
        if (existingMenu) {
          setWindows((prev) => [...prev, mainWin]);
          setActiveWindowId(mainId);
          return;
        }

        zCounterRef.current += 1;
        const menuId = `win-royal-hawaii-menu-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const menuWin: WindowState = {
          id: menuId,
          appId: 'royal-hawaii-menu',
          title: menuBp.title,
          icon: menuBp.icon,
          x: Math.min(startX + pairedMainW + gap, Math.max(12, screenW - menuW - 12)),
          y: startY,
          width: menuW,
          height: pairedMenuH,
          minWidth: menuBp.minWidth,
          minHeight: menuBp.minHeight,
          isMinimized: false,
          isMaximized: false,
          zIndex: zCounterRef.current,
          resizable: menuBp.resizable,
          maximizable: menuBp.maximizable,
          minimizable: menuBp.minimizable,
        };

        setWindows((prev) => [...prev, mainWin, menuWin]);
        setActiveWindowId(mainId);
        return;
      }

      const isCenteredDialog =
        appId === 'display' ||
        appId === 'system' ||
        appId === 'run' ||
        appId === 'shutdown' ||
        appId === 'about' ||
        appId === 'timedate' ||
        appId === 'netstatus' ||
        appId === 'sndvol';

      let x: number;
      let y: number;
      if (appId === 'royal-hawaii-menu') {
        const hostWin = windowsRef.current.find((w) => w.appId === 'royal-hawaii');
        if (hostWin) {
          x = Math.min(hostWin.x + hostWin.width + 10, Math.max(12, screenW - width - 12));
          y = Math.min(Math.max(12, hostWin.y), Math.max(12, screenH - height - 40));
        } else {
          x = Math.max(12, screenW - width - 24);
          y = Math.max(16, Math.round((screenH - 36 - height) / 2));
        }
      } else {
        const slotX = 104 + (step % 4) * 140;
        const slotY = 28 + (step % 5) * 42;
        x = isCenteredDialog
          ? Math.max(12, Math.round((screenW - width) / 2))
          : Math.min(Math.max(16, slotX), Math.max(16, screenW - width - 16));
        y = isCenteredDialog
          ? Math.max(12, Math.round((screenH - 28 - height) / 2))
          : Math.min(Math.max(16, slotY), Math.max(16, screenH - height - 40));
      }

      let title = bp.title;
      let icon = bp.icon;
      if (appId === 'explorer' && payload?.path && vfs[payload.path]) {
        title = vfs[payload.path].name;
        icon = vfs[payload.path].icon ?? 'folder';
      } else if (appId === 'notepad' && payload?.fileName) {
        title = `${payload.fileName} - 记事本`;
      } else if (appId === 'imaging' && payload?.fileName) {
        title = `${payload.fileName} - 图像处理`;
      } else if (appId === 'mplayer' && payload?.fileName) {
        title = `${payload.fileName} - Windows Media Player`;
      }

      const id = `win-${appId}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const newWin: WindowState = {
        id,
        appId,
        title,
        icon,
        x,
        y,
        width,
        height,
        minWidth: bp.minWidth,
        minHeight: bp.minHeight,
        isMinimized: false,
        isMaximized: false,
        zIndex: zCounterRef.current,
        resizable: bp.resizable,
        maximizable: bp.maximizable,
        minimizable: bp.minimizable,
        payload,
      };

      setWindows((prev) => [...prev, newWin]);
      setActiveWindowId(id);
    },
    [focusWindow, getScreenMetrics, vfs]
  );

  // Global keyboard shortcuts (Escape, Ctrl+Shift+Esc)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setStartMenuOpen(false);
        setContextMenu(null);
      }
      if (e.ctrlKey && e.shiftKey && e.key === 'Escape') {
        e.preventDefault();
        launchApp('taskmgr');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [launchApp]);

  const closeWindow = useCallback((id: string) => {
    setContextMenu(null);
    const closing = windowsRef.current.find((w) => w.id === id);
    const remaining = windowsRef.current.filter((w) => {
      if (w.id === id) return false;
      if (closing?.appId === 'royal-hawaii' && w.appId === 'royal-hawaii-menu') return false;
      return true;
    });
    setWindows(remaining);
    setActiveWindowId((currActive) => {
      if (currActive !== id && remaining.some((w) => w.id === currActive)) return currActive;
      const visible = remaining.filter((w) => !w.isMinimized);
      if (visible.length === 0) return null;
      return [...visible].sort((a, b) => b.zIndex - a.zIndex)[0].id;
    });
  }, []);

  const minimizeWindow = useCallback((id: string) => {
    setWindows((prev) => prev.map((w) => (w.id === id ? { ...w, isMinimized: true } : w)));
    setActiveWindowId((curr) => (curr === id ? null : curr));
  }, []);

  const toggleMaximizeWindow = useCallback((id: string) => {
    setWindows((prev) =>
      prev.map((w) => (w.id === id ? { ...w, isMaximized: !w.isMaximized } : w))
    );
  }, []);

  const moveWindow = useCallback((id: string, x: number, y: number) => {
    setWindows((prev) => prev.map((w) => (w.id === id ? { ...w, x, y } : w)));
  }, []);

  const resizeWindow = useCallback(
    (id: string, width: number, height: number, x?: number, y?: number) => {
      setWindows((prev) =>
        prev.map((w) =>
          w.id === id ? { ...w, width, height, x: x ?? w.x, y: y ?? w.y } : w
        )
      );
    },
    []
  );

  const updateWindowMeta = useCallback(
    (id: string, title: string, icon?: WindowState['icon']) => {
      setWindows((prev) => {
        const target = prev.find((w) => w.id === id);
        if (!target) return prev;
        const nextIcon = icon ?? target.icon;
        if (target.title === title && target.icon === nextIcon) return prev;
        return prev.map((w) => (w.id === id ? { ...w, title, icon: nextIcon } : w));
      });
    },
    []
  );

  const handleTaskbarSelect = useCallback(
    (id: string) => {
      const target = windows.find((w) => w.id === id);
      if (!target) return;
      if (target.id === activeWindowId && !target.isMinimized) {
        minimizeWindow(id);
      } else {
        focusWindow(id);
      }
    },
    [activeWindowId, focusWindow, minimizeWindow, windows]
  );

  const handleShowDesktop = useCallback(() => {
    const anyVisible = windows.some((w) => !w.isMinimized);
    if (anyVisible) {
      setWindows((prev) => prev.map((w) => ({ ...w, isMinimized: true })));
      setActiveWindowId(null);
    } else {
      setWindows((prev) => prev.map((w) => ({ ...w, isMinimized: false })));
      const top = [...windows].sort((a, b) => b.zIndex - a.zIndex)[0];
      if (top) setActiveWindowId(top.id);
    }
  }, [windows]);

  const handleCascadeWindows = useCallback(() => {
    const { width: screenW, height: screenH } = getScreenMetrics();
    const areaH = Math.max(240, screenH - 28);
    setWindows((prev) => {
      const visibleIds = prev.filter((w) => !w.isMinimized).map((w) => w.id);
      let idx = 0;
      return prev.map((w) => {
        if (!visibleIds.includes(w.id)) return w;
        const offset = (idx % 6) * 26;
        idx += 1;
        zCounterRef.current += 1;
        return {
          ...w,
          isMaximized: false,
          x: Math.min(24 + offset, Math.max(0, screenW - w.width - 12)),
          y: Math.min(24 + offset, Math.max(0, areaH - w.height - 12)),
          zIndex: zCounterRef.current,
        };
      });
    });
  }, [getScreenMetrics]);

  const handleTileWindowsHorizontal = useCallback(() => {
    const { width: screenW, height: screenH } = getScreenMetrics();
    const areaH = Math.max(220, screenH - 28);
    setWindows((prev) => {
      const visible = prev.filter((w) => !w.isMinimized);
      if (visible.length === 0) return prev;
      const sliceH = Math.max(160, Math.floor(areaH / visible.length));
      let idx = 0;
      return prev.map((w) => {
        if (w.isMinimized) return w;
        const y = idx * sliceH;
        const h = idx === visible.length - 1 ? areaH - y : sliceH;
        idx += 1;
        return {
          ...w,
          isMaximized: false,
          x: 0,
          y,
          width: Math.max(w.minWidth, screenW),
          height: Math.max(w.minHeight, h),
        };
      });
    });
  }, [getScreenMetrics]);

  const handleTileWindowsVertical = useCallback(() => {
    const { width: screenW, height: screenH } = getScreenMetrics();
    const areaH = Math.max(220, screenH - 28);
    setWindows((prev) => {
      const visible = prev.filter((w) => !w.isMinimized);
      if (visible.length === 0) return prev;
      const sliceW = Math.max(220, Math.floor(screenW / visible.length));
      let idx = 0;
      return prev.map((w) => {
        if (w.isMinimized) return w;
        const x = idx * sliceW;
        const width = idx === visible.length - 1 ? screenW - x : sliceW;
        idx += 1;
        return {
          ...w,
          isMaximized: false,
          x,
          y: 0,
          width: Math.max(w.minWidth, width),
          height: Math.max(w.minHeight, areaH),
        };
      });
    });
  }, [getScreenMetrics]);

  const toScreenPoint = (clientX: number, clientY: number) => {
    const { left, top } = getScreenMetrics();
    return {
      x: Math.round(clientX - left),
      y: Math.round(clientY - top),
    };
  };

  const handlePasteToDesktop = useCallback(() => {
    if (!desktopClipboard || !vfs[desktopClipboard.vfsNodeId]) return;
    if (desktopClipboard.mode === 'copy') {
      setVfs((prev) => copyNode(prev, desktopClipboard.vfsNodeId, DESKTOP_FOLDER_ID).nextVfs);
    } else {
      setVfs((prev) => moveNode(prev, desktopClipboard.vfsNodeId, DESKTOP_FOLDER_ID));
      setDesktopClipboard(null);
    }
  }, [desktopClipboard, vfs]);

  const handleDesktopContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    setStartMenuOpen(false);
    setRenamingShortcutId(null);
    setSelectedIconId(null);
    const pt = toScreenPoint(e.clientX, e.clientY);
    const canPaste = Boolean(desktopClipboard && vfs[desktopClipboard.vfsNodeId]);
    setContextMenu({
      x: pt.x,
      y: pt.y,
      items: [
        {
          id: 'ctx-active-desktop',
          label: 'Active Desktop(D)',
          submenu: [
            {
              id: 'ctx-ad-web',
              label: '显示 Web 内容(W)',
              checked: showWebContent,
              action: () => setShowWebContent((v) => !v),
            },
            {
              id: 'ctx-ad-icons',
              label: '在桌面上显示桌面图标(D)',
              checked: showDesktopIcons,
              action: () => setShowDesktopIcons((v) => !v),
            },
            {
              id: 'ctx-ad-custom',
              label: '自定义我的桌面(C)...',
              action: () => launchApp('display'),
            },
            { id: 'ctx-ad-sep', label: '', separator: true },
            {
              id: 'ctx-ad-sync',
              label: '同步(S)',
              action: () => setDesktopRefreshNonce((n) => n + 1),
            },
          ],
        },
        { id: 'ctx-sep-0', label: '', separator: true },
        {
          id: 'ctx-arrange',
          label: '排列图标(I)',
          submenu: [
            {
              id: 'ctx-sort-name',
              label: '按名称(N)',
              checked: iconSort === 'name',
              radio: true,
              action: () => {
                setIconSort('name');
                setIconSortNonce((n) => n + 1);
              },
            },
            {
              id: 'ctx-sort-type',
              label: '按类型(T)',
              checked: iconSort === 'type',
              radio: true,
              action: () => {
                setIconSort('type');
                setIconSortNonce((n) => n + 1);
              },
            },
            {
              id: 'ctx-sort-size',
              label: '按大小(S)',
              checked: iconSort === 'size',
              radio: true,
              action: () => {
                setIconSort('size');
                setIconSortNonce((n) => n + 1);
              },
            },
            {
              id: 'ctx-sort-date',
              label: '按日期(D)',
              checked: iconSort === 'date',
              radio: true,
              action: () => {
                setIconSort('date');
                setIconSortNonce((n) => n + 1);
              },
            },
            { id: 'ctx-sort-sep', label: '', separator: true },
            {
              id: 'ctx-auto-arrange',
              label: '自动排列(A)',
              checked: autoArrange,
              action: () => setAutoArrange((v) => !v),
            },
          ],
        },
        {
          id: 'ctx-align-grid',
          label: '按网格对齐(G)',
          checked: alignToGrid,
          action: () => setAlignToGrid((v) => !v),
        },
        { id: 'ctx-sep-1', label: '', separator: true },
        {
          id: 'ctx-refresh',
          label: '刷新(E)',
          action: () => {
            setSelectedIconId(null);
            setDesktopRefreshNonce((n) => n + 1);
          },
        },
        { id: 'ctx-sep-2', label: '', separator: true },
        {
          id: 'ctx-paste',
          label: '粘贴(P)',
          disabled: !canPaste,
          action: handlePasteToDesktop,
        },
        {
          id: 'ctx-paste-shortcut',
          label: '粘贴快捷方式(S)',
          disabled: !canPaste,
          action: handlePasteToDesktop,
        },
        { id: 'ctx-sep-3', label: '', separator: true },
        {
          id: 'ctx-new',
          label: '新建(N)',
          submenu: [
            {
              id: 'ctx-new-folder',
              label: '文件夹(F)',
              icon: '/icons/16/folder.png',
              action: () => {
                const { nextVfs, created } = createNode(vfs, DESKTOP_FOLDER_ID, '新建文件夹', 'folder');
                setVfs(nextVfs);
                const sid = `desk-vfs-${created.id}`;
                setSelectedIconId(sid);
                setRenamingShortcutId(sid);
              },
            },
            {
              id: 'ctx-new-shortcut',
              label: '快捷方式(S)',
              icon: '/icons/ui/ctx-shortcut.png',
              action: () => {
                const { nextVfs, created } = createNode(
                  vfs,
                  DESKTOP_FOLDER_ID,
                  '新建快捷方式.lnk',
                  'file',
                  ''
                );
                setVfs(nextVfs);
                setSelectedIconId(`desk-vfs-${created.id}`);
              },
            },
            { id: 'ctx-new-sep', label: '', separator: true },
            {
              id: 'ctx-new-briefcase',
              label: '公文包',
              icon: '/icons/ui/ctx-briefcase.png',
              action: () => {
                setVfs((prev) => createNode(prev, DESKTOP_FOLDER_ID, '我的公文包', 'folder').nextVfs);
              },
            },
            {
              id: 'ctx-new-bmp',
              label: 'BMP 图像',
              icon: '/icons/ui/ctx-bmp.png',
              action: () => {
                setVfs((prev) =>
                  createNode(prev, DESKTOP_FOLDER_ID, '新建 BMP 图像.bmp', 'file', '').nextVfs
                );
                launchApp('paint');
              },
            },
            {
              id: 'ctx-new-rtf',
              label: '写字板文档',
              icon: '/icons/ui/ctx-rtf.png',
              action: () => {
                const { nextVfs, created } = createNode(
                  vfs,
                  DESKTOP_FOLDER_ID,
                  '新建 写字板文档.rtf',
                  'file',
                  ''
                );
                setVfs(nextVfs);
                launchApp('notepad', { fileId: created.id, fileName: created.name });
              },
            },
            {
              id: 'ctx-new-txt',
              label: '文本文档',
              icon: '/icons/ui/ctx-txt.png',
              action: () => {
                const { nextVfs, created } = createNode(
                  vfs,
                  DESKTOP_FOLDER_ID,
                  '新建文本文档.txt',
                  'file',
                  ''
                );
                setVfs(nextVfs);
                launchApp('notepad', { fileId: created.id, fileName: created.name });
              },
            },
            {
              id: 'ctx-new-wav',
              label: '声音',
              icon: '/icons/ui/ctx-wav.png',
              action: () => {
                setVfs((prev) =>
                  createNode(prev, DESKTOP_FOLDER_ID, '新建声音.wav', 'file', '').nextVfs
                );
              },
            },
          ],
        },
        { id: 'ctx-sep-4', label: '', separator: true },
        {
          id: 'ctx-props',
          label: '属性(R)',
          bold: true,
          action: () => launchApp('display'),
        },
      ],
    });
  };

  const handleIconContextMenu = (
    e: React.MouseEvent,
    shortcut: DesktopShortcut,
    _selectedIds: string[]
  ) => {
    setStartMenuOpen(false);
    const pt = toScreenPoint(e.clientX, e.clientY);
    const recycleCount = listChildren(vfs, RECYCLE_BIN_ID).length;

    if (shortcut.id === 'desk-recycle') {
      setContextMenu({
        x: pt.x,
        y: pt.y,
        items: [
          {
            id: 'ico-open',
            label: '打开(O)',
            bold: true,
            icon: recycleCount === 0 ? '/icons/16/recycle-empty.png' : '/icons/16/recycle-full.png',
            action: () => launchApp('explorer', { path: RECYCLE_BIN_ID }),
          },
          {
            id: 'ico-explore',
            label: '资源管理器(X)',
            action: () => launchApp('explorer', { path: RECYCLE_BIN_ID }),
          },
          { id: 'ico-sep-1', label: '', separator: true },
          {
            id: 'ico-empty-bin',
            label: '清空回收站(B)',
            disabled: recycleCount === 0,
            action: () => setVfs((prev) => emptyRecycleBin(prev)),
          },
          { id: 'ico-sep-2', label: '', separator: true },
          {
            id: 'ico-shortcut',
            label: '创建快捷方式(S)',
            disabled: true,
          },
          {
            id: 'ico-props',
            label: '属性(R)',
            action: () => launchApp('display'),
          },
        ],
      });
      return;
    }

    if (shortcut.id === 'desk-mycomputer') {
      setContextMenu({
        x: pt.x,
        y: pt.y,
        items: [
          {
            id: 'ico-open',
            label: '打开(O)',
            bold: true,
            icon: '/icons/16/my-computer.png',
            action: () => launchApp('explorer', { path: ROOT_ID }),
          },
          {
            id: 'ico-explore',
            label: '资源管理器(X)',
            action: () => launchApp('explorer', { path: ROOT_ID }),
          },
          {
            id: 'ico-search',
            label: '搜索(F)...',
            icon: '/icons/16/search.png',
            action: () => launchApp('explorer', { path: 'drive-c' }),
          },
          {
            id: 'ico-manage',
            label: '管理(G)',
            action: () => launchApp('taskmgr'),
          },
          { id: 'ico-sep-1', label: '', separator: true },
          {
            id: 'ico-map-net',
            label: '映射网络驱动器(N)...',
            action: () => launchApp('netstatus'),
          },
          {
            id: 'ico-disc-net',
            label: '断开网络驱动器(D)...',
            disabled: true,
          },
          { id: 'ico-sep-2', label: '', separator: true },
          {
            id: 'ico-shortcut',
            label: '创建快捷方式(S)',
            action: () =>
              setVfs((prev) =>
                createNode(prev, DESKTOP_FOLDER_ID, '我的电脑 快捷方式.lnk', 'file', '').nextVfs
              ),
          },
          { id: 'ico-sep-3', label: '', separator: true },
          {
            id: 'ico-props',
            label: '属性(R)',
            action: () => launchApp('system'),
          },
        ],
      });
      return;
    }

    if (shortcut.id === 'desk-network') {
      setContextMenu({
        x: pt.x,
        y: pt.y,
        items: [
          {
            id: 'ico-open',
            label: '打开(O)',
            bold: true,
            icon: '/icons/16/network.png',
            action: () => launchApp('explorer', { path: NETWORK_ID }),
          },
          {
            id: 'ico-explore',
            label: '资源管理器(X)',
            action: () => launchApp('explorer', { path: NETWORK_ID }),
          },
          { id: 'ico-sep-1', label: '', separator: true },
          {
            id: 'ico-props',
            label: '属性(R)',
            action: () => launchApp('netstatus'),
          },
        ],
      });
      return;
    }

    if (shortcut.id === 'desk-mydocs') {
      setContextMenu({
        x: pt.x,
        y: pt.y,
        items: [
          {
            id: 'ico-open',
            label: '打开(O)',
            bold: true,
            icon: '/icons/16/my-documents.png',
            action: () => launchApp('explorer', { path: MY_DOCS_ID }),
          },
          {
            id: 'ico-explore',
            label: '资源管理器(X)',
            action: () => launchApp('explorer', { path: MY_DOCS_ID }),
          },
          {
            id: 'ico-search',
            label: '搜索(F)...',
            icon: '/icons/16/search.png',
            action: () => launchApp('explorer', { path: MY_DOCS_ID }),
          },
          { id: 'ico-sep-1', label: '', separator: true },
          {
            id: 'ico-props',
            label: '属性(R)',
            action: () => launchApp('display'),
          },
        ],
      });
      return;
    }

    setContextMenu({
      x: pt.x,
      y: pt.y,
      items: [
        {
          id: 'ico-open',
          label: '打开(O)',
          bold: true,
          action: () => launchApp(shortcut.appId, shortcut.payload),
        },
        ...(shortcut.vfsNodeId
          ? [
              { id: 'ico-sep-0', label: '', separator: true },
              {
                id: 'ico-cut',
                label: '剪切(T)',
                action: () =>
                  setDesktopClipboard({ vfsNodeId: shortcut.vfsNodeId!, mode: 'cut' }),
              },
              {
                id: 'ico-copy',
                label: '复制(C)',
                action: () =>
                  setDesktopClipboard({ vfsNodeId: shortcut.vfsNodeId!, mode: 'copy' }),
              },
              { id: 'ico-sep-1', label: '', separator: true },
              {
                id: 'ico-del',
                label: '删除(D)',
                icon: '/icons/ui/delete.png',
                action: () =>
                  setVfs((prev) => deleteToRecycleBin(prev, shortcut.vfsNodeId!)),
              },
              {
                id: 'ico-rename',
                label: '重命名(M)',
                action: () => setRenamingShortcutId(shortcut.id),
              },
            ]
          : [
              {
                id: 'ico-shortcut',
                label: '创建快捷方式(S)',
                action: () =>
                  setVfs((prev) =>
                    createNode(
                      prev,
                      DESKTOP_FOLDER_ID,
                      `${shortcut.label} 快捷方式.lnk`,
                      'file',
                      ''
                    ).nextVfs
                  ),
              },
            ]),
        { id: 'ico-sep-2', label: '', separator: true },
        {
          id: 'ico-props',
          label: '属性(R)',
          action: () => launchApp('display'),
        },
      ],
    });
  };

  const handleTaskbarContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setStartMenuOpen(false);
    const pt = toScreenPoint(e.clientX, e.clientY);
    const hasVisibleWindows = windows.some((w) => !w.isMinimized);
    setContextMenu({
      x: pt.x,
      y: pt.y,
      items: [
        {
          id: 'tb-toolbars',
          label: '工具栏(T)',
          submenu: [
            {
              id: 'tb-bar-quick',
              label: '快速启动(Q)',
              checked: showQuickLaunch,
              action: () => setShowQuickLaunch((v) => !v),
            },
            { id: 'tb-bar-addr', label: '地址(A)', checked: false, disabled: true },
            { id: 'tb-bar-links', label: '链接(L)', checked: false, disabled: true },
            { id: 'tb-bar-desk', label: '桌面(D)', checked: false, disabled: true },
          ],
        },
        { id: 'tb-sep-1', label: '', separator: true },
        {
          id: 'tb-cascade',
          label: '层叠窗口(C)',
          disabled: !hasVisibleWindows,
          action: handleCascadeWindows,
        },
        {
          id: 'tb-tile-h',
          label: '横向平铺窗口(H)',
          disabled: !hasVisibleWindows,
          action: handleTileWindowsHorizontal,
        },
        {
          id: 'tb-tile-v',
          label: '纵向平铺窗口(V)',
          disabled: !hasVisibleWindows,
          action: handleTileWindowsVertical,
        },
        {
          id: 'tb-min-all',
          label: '最小化所有窗口(M)',
          disabled: !hasVisibleWindows,
          action: () => {
            setWindows((prev) => prev.map((w) => ({ ...w, isMinimized: true })));
            setActiveWindowId(null);
          },
        },
        { id: 'tb-sep-2', label: '', separator: true },
        {
          id: 'tb-timedate',
          label: '调整日期/时间(A)',
          icon: '/icons/ui/date-16.png',
          action: () => launchApp('timedate'),
        },
        { id: 'tb-sep-3', label: '', separator: true },
        {
          id: 'tb-taskmgr',
          label: '任务管理器(K)',
          bold: true,
          icon: '/icons/16/taskmgr.png',
          action: () => launchApp('taskmgr'),
        },
        { id: 'tb-sep-4', label: '', separator: true },
        {
          id: 'tb-props',
          label: '属性(R)',
          action: () => launchApp('display'),
        },
      ],
    });
  };

  const handleStartButtonContextMenu = (e: React.MouseEvent) => {
    setStartMenuOpen(false);
    const pt = toScreenPoint(e.clientX, e.clientY);
    setContextMenu({
      x: pt.x,
      y: pt.y,
      items: [
        {
          id: 'start-ctx-open',
          label: '打开(O)',
          bold: true,
          action: () => launchApp('explorer', { path: ROOT_ID }),
        },
        {
          id: 'start-ctx-explore',
          label: '资源管理器(X)',
          action: () => launchApp('explorer', { path: 'drive-c' }),
        },
        {
          id: 'start-ctx-search',
          label: '搜索(S)...',
          icon: '/icons/16/search.png',
          action: () => launchApp('explorer', { path: 'drive-c' }),
        },
      ],
    });
  };

  const handleWindowSystemContextMenu = (
    e: React.MouseEvent,
    win: WindowState,
    anchor?: { x: number; y: number }
  ) => {
    setStartMenuOpen(false);
    const pt = anchor ?? toScreenPoint(e.clientX, e.clientY);
    setContextMenu({
      x: pt.x,
      y: pt.y,
      items: [
        {
          id: 'win-sys-restore',
          label: '还原(R)',
          disabled: !win.isMaximized && !win.isMinimized,
          action: () => {
            if (win.isMinimized) focusWindow(win.id);
            if (win.isMaximized) toggleMaximizeWindow(win.id);
          },
        },
        {
          id: 'win-sys-min',
          label: '最小化(N)',
          disabled: !win.minimizable || win.isMinimized,
          action: () => minimizeWindow(win.id),
        },
        {
          id: 'win-sys-max',
          label: '最大化(X)',
          disabled: !win.maximizable || win.isMaximized,
          action: () => {
            if (win.isMinimized) focusWindow(win.id);
            if (!win.isMaximized) toggleMaximizeWindow(win.id);
          },
        },
        { id: 'win-sys-sep', label: '', separator: true },
        {
          id: 'win-sys-close',
          label: '关闭(C)',
          shortcut: 'Alt+F4',
          bold: true,
          action: () => closeWindow(win.id),
        },
      ],
    });
  };

  const handleTrayContextMenu = (e: React.MouseEvent, target: 'volume' | 'lan' | 'clock') => {
    setStartMenuOpen(false);
    const pt = toScreenPoint(e.clientX, e.clientY);
    if (target === 'volume') {
      setContextMenu({
        x: pt.x,
        y: pt.y,
        items: [
          {
            id: 'tray-vol-open',
            label: '打开音量控制(O)',
            bold: true,
            action: () => launchApp('sndvol'),
          },
          {
            id: 'tray-vol-mute',
            label: '全部静音(M)',
            checked: muted,
            action: () => setMuted((m) => !m),
          },
        ],
      });
      return;
    }
    if (target === 'lan') {
      setContextMenu({
        x: pt.x,
        y: pt.y,
        items: [
          {
            id: 'tray-lan-status',
            label: '状态(S)',
            bold: true,
            action: () => launchApp('netstatus'),
          },
          {
            id: 'tray-lan-toggle',
            label: network.enabled ? '禁用(D)' : '启用(E)',
            action: () =>
              setNetwork((prev) => ({
                ...prev,
                enabled: !prev.enabled,
                activityTick: prev.activityTick + 1,
              })),
          },
        ],
      });
      return;
    }
    handleTaskbarContextMenu(e);
  };

  const themeCssVars = useMemo(
    () =>
      ({
        '--w2k-desktop': activeScheme.desktopBg,
        '--w2k-face': activeScheme.face,
        '--w2k-highlight': activeScheme.highlight,
        '--w2k-light': activeScheme.light,
        '--w2k-shadow': activeScheme.shadow,
        '--w2k-dark-shadow': activeScheme.darkShadow,
        '--w2k-title-active-start': activeScheme.activeTitleStart,
        '--w2k-title-active-end': activeScheme.activeTitleEnd,
        '--w2k-title-active-text': activeScheme.activeTitleText,
        '--w2k-title-inactive-start': activeScheme.inactiveTitleStart,
        '--w2k-title-inactive-end': activeScheme.inactiveTitleEnd,
        '--w2k-title-inactive-text': activeScheme.inactiveTitleText,
        '--w2k-window-bg': activeScheme.windowBg,
        '--w2k-window-text': activeScheme.windowText,
        '--w2k-menu-bg': activeScheme.menuBg,
        '--w2k-menu-text': activeScheme.menuText,
        '--w2k-selection-bg': activeScheme.selectionBg,
        '--w2k-selection-text': activeScheme.selectionText,
      }) as React.CSSProperties,
    [activeScheme]
  );

  const renderWindowBody = (win: WindowState) => {
    switch (win.appId) {
      case 'explorer':
        return (
          <ExplorerApp
            initialPath={win.payload?.path ?? ROOT_ID}
            vfs={vfs}
            setVfs={setVfs}
            onLaunchApp={launchApp}
            onUpdateTitle={(title, icon) => updateWindowMeta(win.id, title, icon)}
            onClose={() => closeWindow(win.id)}
          />
        );
      case 'notepad':
        return (
          <NotepadApp
            fileId={win.payload?.fileId}
            fileName={win.payload?.fileName}
            vfs={vfs}
            setVfs={setVfs}
            onUpdateTitle={(title) => updateWindowMeta(win.id, title)}
            onClose={() => closeWindow(win.id)}
          />
        );
      case 'minesweeper':
        return (
          <MinesweeperApp
            onClose={() => closeWindow(win.id)}
            onResizeForDifficulty={(w, h) => resizeWindow(win.id, w, h)}
          />
        );
      case 'calculator':
        return <CalculatorApp />;
      case 'paint':
        return <PaintApp />;
      case 'cmd':
        return (
          <CommandPromptApp
            vfs={vfs}
            setVfs={setVfs}
            onLaunchApp={launchApp}
            onClose={() => closeWindow(win.id)}
          />
        );
      case 'ie':
        return (
          <InternetExplorerApp
            initialUrl={win.payload?.initialUrl}
            onUpdateTitle={(title) => updateWindowMeta(win.id, title)}
            onNetworkActivity={() =>
              setNetwork((prev) => ({
                ...tickNetworkStats(prev, { sentDelta: 18, recvDelta: 42 }),
                activityTick: prev.activityTick + 1,
              }))
            }
          />
        );
      case 'display':
        return (
          <DisplayPropsApp
            wallpaper={wallpaper}
            colorScheme={colorSchemeId}
            crtEnabled={crtEnabled}
            onApply={(wp, sc, crt) => {
              setWallpaper(wp);
              setColorSchemeId(sc);
              setCrtEnabled(crt);
            }}
            onClose={() => closeWindow(win.id)}
          />
        );
      case 'system':
        return <SystemPropsApp onClose={() => closeWindow(win.id)} />;
      case 'taskmgr':
        return (
          <TaskManagerApp
            windows={windows}
            onFocusWindow={focusWindow}
            onCloseWindow={closeWindow}
            onLaunchApp={(appId) => launchApp(appId)}
            onCascadeWindows={handleCascadeWindows}
            onTileHorizontal={handleTileWindowsHorizontal}
            onTileVertical={handleTileWindowsVertical}
            onClose={() => closeWindow(win.id)}
          />
        );
      case 'run':
        return <RunDialogApp onLaunchApp={launchApp} onClose={() => closeWindow(win.id)} />;
      case 'shutdown':
        return (
          <ShutdownDialogApp
            initialAction={win.payload?.initialTab === 'logoff' ? 'logoff' : 'shutdown'}
            onExecutePower={(next) => setPowerState(next)}
            onClose={() => closeWindow(win.id)}
          />
        );
      case 'about':
        return <AboutWinApp onClose={() => closeWindow(win.id)} />;
      case 'help':
        return <HelpApp onClose={() => closeWindow(win.id)} />;
      case 'sndvol':
        return (
          <SndVolApp
            volume={volume}
            muted={muted}
            onChangeMasterVolume={setVolume}
            onChangeMasterMuted={setMuted}
            onClose={() => closeWindow(win.id)}
          />
        );
      case 'timedate':
        return <DateTimePropsApp onClose={() => closeWindow(win.id)} />;
      case 'netstatus':
        return (
          <LocalAreaStatusApp
            network={network}
            onToggleEnabled={() =>
              setNetwork((prev) => ({
                ...prev,
                enabled: !prev.enabled,
                activityTick: prev.activityTick + 1,
              }))
            }
            onClose={() => closeWindow(win.id)}
          />
        );
      case 'royal-hawaii':
        return (
          <RoyalHawaiiApp
            selectedDrinkId={royalBarDrinkId}
            systemVolume={volume}
            systemMuted={muted}
            onOpenMenu={() => launchApp('royal-hawaii-menu')}
            onUpdateTitle={(title) => updateWindowMeta(win.id, title)}
            onClose={() => closeWindow(win.id)}
          />
        );
      case 'royal-hawaii-menu':
        return (
          <RoyalHawaiiMenuApp
            selectedDrinkId={royalBarDrinkId}
            onSelectDrink={(drinkId) => setRoyalBarDrinkId(drinkId)}
          />
        );
      case 'palm-bath':
        return (
          <PalmBathApp
            systemVolume={volume}
            systemMuted={muted}
            onUpdateTitle={(title) => updateWindowMeta(win.id, title)}
            onSplashReady={() =>
              setPalmBathReadyIds((prev) => (prev[win.id] ? prev : { ...prev, [win.id]: true }))
            }
            onClose={() => closeWindow(win.id)}
          />
        );
      case 'tiki-pool':
        return (
          <TikiPoolApp
            systemVolume={volume}
            systemMuted={muted}
            onUpdateTitle={(title) => updateWindowMeta(win.id, title)}
            onClose={() => closeWindow(win.id)}
          />
        );
      case 'tiki-cascade':
        return (
          <TikiCascadeApp
            windowZIndex={win.zIndex}
            landedFruits={landedFruits}
            onFruitLanded={(fruit) =>
              setLandedFruits((prev) => ({
                ...prev,
                [fruit.kind]: fruit,
              }))
            }
            onClose={() => closeWindow(win.id)}
          />
        );
      case 'imaging':
        return (
          <ImagingApp
            initialMediaId={win.payload?.mediaId}
            onUpdateTitle={(title) => updateWindowMeta(win.id, title)}
            onClose={() => closeWindow(win.id)}
          />
        );
      case 'mplayer':
        return (
          <MediaPlayerApp
            initialMediaId={win.payload?.mediaId}
            autoPlay={Boolean(win.payload?.autoPlay)}
            onUpdateTitle={(title) => updateWindowMeta(win.id, title)}
            onOpenVideosFolder={() => launchApp('explorer', { path: 'doc-videos' })}
            onClose={() => closeWindow(win.id)}
          />
        );
    }
  };

  const screenMetrics = getScreenMetrics();

  return (
    <main className="w-screen h-screen overflow-hidden relative">
      {crtEnabled && <CrtOpticsSvgDefs />}
      <div
        ref={screenRef}
        style={{
          ...themeCssVars,
          ...getWallpaperStyle(wallpaper, activeScheme.desktopBg),
        }}
        className={`w2k-crt-screen select-none ${crtEnabled ? 'is-crt-optics' : ''}`}
        onClick={() => {
          setSelectedIconId(null);
          setStartMenuOpen(false);
          setContextMenu(null);
        }}
        onContextMenu={handleDesktopContextMenu}
      >
        {/* Centered Windows 2000 Classic Logo Wallpaper (when selected) */}
        {wallpaper === 'win2000' && (
          <div className="pointer-events-none absolute inset-0 bottom-[28px] flex items-center justify-center">
            <div className="bg-white/10 border border-white/25 px-8 py-6 flex items-center gap-4 text-white">
              <WinFlagIcon size={48} />
              <div>
                <div className="text-[12px] opacity-90">Microsoft®</div>
                <div className="text-[28px] font-bold leading-none">Windows 2000</div>
                <div className="text-[14px] opacity-90 mt-1">Professional</div>
              </div>
            </div>
          </div>
        )}

        {/* Desktop Icons (Real Windows 2000 75x75 Grid with Drag-Snapping, XOR Marquee & Keyboard Nav) */}
        <DesktopIconGrid
          vfs={vfs}
          selectedId={selectedIconId}
          showIcons={showDesktopIcons}
          sortMode={iconSort}
          sortNonce={iconSortNonce}
          refreshNonce={desktopRefreshNonce}
          autoArrange={autoArrange}
          alignToGrid={alignToGrid}
          hasActiveWindow={Boolean(activeWindowId && windows.some((w) => w.id === activeWindowId && !w.isMinimized))}
          renamingShortcutId={renamingShortcutId}
          desktopWidth={screenMetrics.width}
          desktopHeight={screenMetrics.height}
          onSelect={setSelectedIconId}
          onLaunchApp={launchApp}
          onContextMenuIcon={handleIconContextMenu}
          onRenameVfsNode={(vfsNodeId, nextName) => {
            setVfs((prev) => renameNode(prev, vfsNodeId, nextName));
          }}
          onCancelRename={() => setRenamingShortcutId(null)}
          onStartRenameShortcut={(shortcutId) => setRenamingShortcutId(shortcutId)}
          onDeleteVfsNodes={(vfsNodeIds) => {
            setVfs((prev) => {
              let next = prev;
              for (const id of vfsNodeIds) next = deleteToRecycleBin(next, id);
              return next;
            });
          }}
          onCopyVfsNode={(vfsNodeId, mode) => setDesktopClipboard({ vfsNodeId, mode })}
          onPasteToDesktop={handlePasteToDesktop}
          onRefreshDesktop={() => setDesktopRefreshNonce((n) => n + 1)}
          onClearDesktopMenus={() => {
            setStartMenuOpen(false);
            setContextMenu(null);
          }}
        />

        {/* Landed PixelCore Waterfall Fruits -> Realistic Desktop Icons (Pineapple & Coconut) */}
        {showDesktopIcons &&
          (['pineapple', 'coconut'] as CascadeFruitKind[]).map((kind) => {
            const fruit = landedFruits[kind];
            if (!fruit) return null;
            const iconId = `desk-cascade-${kind}`;
            const isSelected = selectedIconId === iconId;
            const label = kind === 'pineapple' ? 'Pineapple' : 'Coconut';
            const iconSrc = kind === 'pineapple' ? iconPineappleUrl : iconCoconutUrl;
            return (
              <button
                key={kind}
                type="button"
                aria-label={label}
                data-testid={`cascade-fruit-icon-${kind}`}
                style={{ left: `${fruit.x}px`, top: `${fruit.y}px` }}
                className={`w2k-desktop-icon absolute z-20 w-[74px] py-1 px-1 flex flex-col items-center gap-1 bg-transparent border-0 cursor-pointer focus:outline-none ${
                  isSelected ? 'selected' : ''
                }`}
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedIconId(iconId);
                  setActiveFruitPopup(kind);
                }}
              >
                <img
                  src={iconSrc}
                  alt={label}
                  width={36}
                  height={36}
                  draggable={false}
                  style={{ imageRendering: 'pixelated' }}
                  className="block w-[36px] h-[36px] object-contain"
                />
                <span className="w2k-desktop-label line-clamp-2">{label}</span>
              </button>
            );
          })}

        {/* Pure Image-Only Popup for Pineapple / Coconut (portaled above desktop waterfall) */}
        {activeFruitPopup &&
          typeof document !== 'undefined' &&
          createPortal(
            <div
              data-testid={`cascade-fruit-popup-${activeFruitPopup}`}
              className="fixed inset-0 flex items-center justify-center bg-black/35"
              style={{ zIndex: 10050 }}
              onClick={(e) => {
                e.stopPropagation();
                setActiveFruitPopup(null);
              }}
            >
              <div
                className="w2k-window-frame p-[2px] bg-[var(--w2k-face)] shadow-lg"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="w2k-titlebar flex items-center justify-end px-1 py-[2px]">
                  <button
                    type="button"
                    aria-label="关闭"
                    className="w2k-win-btn text-[10px]"
                    onClick={() => setActiveFruitPopup(null)}
                  >
                    ×
                  </button>
                </div>
                <img
                  src={activeFruitPopup === 'pineapple' ? pineapplePhotoUrl : coconutPhotoUrl}
                  alt={activeFruitPopup === 'pineapple' ? 'Pineapple' : 'Coconut'}
                  draggable={false}
                  className="block w-[460px] max-w-[84vw] max-h-[80vh] aspect-square object-cover"
                />
              </div>
            </div>,
            document.body
          )}

        {/* Open Application Windows */}
        {windows.map((win) => (
          <WindowFrame
            key={win.id}
            win={win}
            isActive={win.id === activeWindowId}
            isSplashHidden={win.appId === 'palm-bath' && !palmBathReadyIds[win.id]}
            onFocus={focusWindow}
            onClose={closeWindow}
            onMinimize={minimizeWindow}
            onToggleMaximize={toggleMaximizeWindow}
            onMove={moveWindow}
            onResize={resizeWindow}
            onContextMenuTitlebar={handleWindowSystemContextMenu}
          >
            <Suspense
              fallback={
                <div className="w-full h-full flex items-center justify-center bg-[var(--w2k-face)] text-[11px] text-[var(--w2k-window-text)]">
                  正在启动应用程序...
                </div>
              }
            >
              {renderWindowBody(win)}
            </Suspense>
          </WindowFrame>
        ))}

        {/* Start Menu */}
        <StartMenu
          open={startMenuOpen}
          vfs={vfs}
          onClose={() => setStartMenuOpen(false)}
          onLaunchApp={launchApp}
        />

        {/* Context Menu */}
        <ContextMenu
          menu={contextMenu}
          containerWidth={screenMetrics.width}
          containerHeight={screenMetrics.height}
          onClose={() => setContextMenu(null)}
        />

        {/* Bottom Taskbar */}
        <Taskbar
          windows={windows}
          activeWindowId={activeWindowId}
          startMenuOpen={startMenuOpen}
          showQuickLaunch={showQuickLaunch}
          volume={volume}
          muted={muted}
          imeId={imeId}
          network={network}
          onChangeVolume={setVolume}
          onChangeMuted={setMuted}
          onChangeIme={setImeId}
          onToggleStartMenu={() => {
            setContextMenu(null);
            setStartMenuOpen((o) => !o);
          }}
          onSelectWindow={handleTaskbarSelect}
          onShowDesktop={handleShowDesktop}
          onLaunchApp={launchApp}
          onContextMenuTaskbar={handleTaskbarContextMenu}
          onContextMenuStart={handleStartButtonContextMenu}
          onContextMenuWindowButton={handleWindowSystemContextMenu}
          onContextMenuTray={handleTrayContextMenu}
        />

        {/* Boot / SAS / Logon / Shutdown Screens */}
        <BootAndShutdownScreen
          powerState={powerState}
          onChangePowerState={setPowerState}
        />
      </div>

      {/* Shadow-Mask Dot Triads & Spherical CRT Glass Reflection Overlay */}
      {crtEnabled && <CrtGlassOverlay />}
    </main>
  );
}
