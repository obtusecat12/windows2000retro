import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { AppId, WindowState } from '../../types/os';
import { Win2kIcon } from '../icons/Win2kIcons';
import { PixelCheckmark, PixelRadioDot } from '../icons/Win2kPixelGlyphs';

interface TaskManagerAppProps {
  windows: WindowState[];
  onFocusWindow: (id: string) => void;
  onCloseWindow: (id: string) => void;
  onLaunchApp: (appId: AppId) => void;
  onCascadeWindows?: () => void;
  onTileHorizontal?: () => void;
  onTileVertical?: () => void;
  onClose: () => void;
}

type TaskTab = 'apps' | 'procs' | 'perf';
type UpdateSpeed = 'high' | 'normal' | 'low' | 'paused';
type ProcSortKey = 'name' | 'pid' | 'cpu' | 'time' | 'mem';

interface ProcessRow {
  key: string;
  name: string;
  pid: number;
  cpu: number;
  cpuSeconds: number;
  memK: number;
  windowId?: string;
}

const BASE_WIN2K_PROCESSES: Omit<ProcessRow, 'key'>[] = [
  { name: 'System Idle Process', pid: 0, cpu: 92, cpuSeconds: 927, memK: 16 },
  { name: 'System', pid: 8, cpu: 1, cpuSeconds: 60, memK: 212 },
  { name: 'smss.exe', pid: 136, cpu: 0, cpuSeconds: 3, memK: 344 },
  { name: 'csrss.exe', pid: 164, cpu: 1, cpuSeconds: 18, memK: 1596 },
  { name: 'winlogon.exe', pid: 184, cpu: 0, cpuSeconds: 18, memK: 436 },
  { name: 'services.exe', pid: 208, cpu: 0, cpuSeconds: 59, memK: 13048 },
  { name: 'lsass.exe', pid: 220, cpu: 0, cpuSeconds: 4, memK: 932 },
  { name: 'svchost.exe', pid: 400, cpu: 0, cpuSeconds: 1, memK: 2056 },
  { name: 'SPOOLSV.EXE', pid: 428, cpu: 0, cpuSeconds: 1, memK: 2440 },
  { name: 'svchost.exe', pid: 464, cpu: 0, cpuSeconds: 7, memK: 5084 },
  { name: 'regsvc.exe', pid: 504, cpu: 0, cpuSeconds: 0, memK: 816 },
  { name: 'mstask.exe', pid: 520, cpu: 0, cpuSeconds: 1, memK: 1788 },
  { name: 'winmgmt.exe', pid: 620, cpu: 0, cpuSeconds: 13, memK: 204 },
  { name: 'explorer.exe', pid: 828, cpu: 1, cpuSeconds: 25, memK: 1964 },
];

const APP_EXE_NAMES: Partial<Record<AppId, { exe: string; memK: number }>> = {
  explorer: { exe: 'explorer.exe', memK: 4120 },
  notepad: { exe: 'notepad.exe', memK: 1488 },
  paint: { exe: 'mspaint.exe', memK: 2664 },
  cmd: { exe: 'cmd.exe', memK: 864 },
  ie: { exe: 'IEXPLORE.EXE', memK: 9840 },
  calculator: { exe: 'calc.exe', memK: 1120 },
  minesweeper: { exe: 'winmine.exe', memK: 1340 },
  taskmgr: { exe: 'taskmgr.exe', memK: 1708 },
  imaging: { exe: 'kodakimg.exe', memK: 5420 },
  mplayer: { exe: 'mplayer2.exe', memK: 6180 },
  'royal-hawaii': { exe: 'royalhaw.exe', memK: 12480 },
  'palm-bath': { exe: 'palmbath.exe', memK: 14620 },
  'tiki-pool': { exe: 'tikipool.exe', memK: 13840 },
  'tiki-cascade': { exe: 'tikicasc.exe', memK: 8640 },
};

/**
 * Authentic 7-segment / pixel bitmap glyphs (7x11 pixels inside 8px advance)
 * matching Windows 2000 taskmgr.exe LED readouts ("7%", "55676K").
 */
const LED_GLYPHS: Record<string, string[]> = {
  '0': [
    '.#####.',
    '#.....#',
    '#.....#',
    '#.....#',
    '#.....#',
    '.......',
    '#.....#',
    '#.....#',
    '#.....#',
    '#.....#',
    '.#####.',
  ],
  '1': [
    '.......',
    '......#',
    '......#',
    '......#',
    '......#',
    '.......',
    '......#',
    '......#',
    '......#',
    '......#',
    '.......',
  ],
  '2': [
    '.#####.',
    '......#',
    '......#',
    '......#',
    '......#',
    '.#####.',
    '#......',
    '#......',
    '#......',
    '#......',
    '.#####.',
  ],
  '3': [
    '.#####.',
    '......#',
    '......#',
    '......#',
    '......#',
    '.#####.',
    '......#',
    '......#',
    '......#',
    '......#',
    '.#####.',
  ],
  '4': [
    '.......',
    '#.....#',
    '#.....#',
    '#.....#',
    '#.....#',
    '.#####.',
    '......#',
    '......#',
    '......#',
    '......#',
    '.......',
  ],
  '5': [
    '.#####.',
    '#......',
    '#......',
    '#......',
    '#......',
    '.#####.',
    '......#',
    '......#',
    '......#',
    '......#',
    '.#####.',
  ],
  '6': [
    '.#####.',
    '#......',
    '#......',
    '#......',
    '#......',
    '.#####.',
    '#.....#',
    '#.....#',
    '#.....#',
    '#.....#',
    '.#####.',
  ],
  '7': [
    '.#####.',
    '......#',
    '......#',
    '......#',
    '......#',
    '.......',
    '......#',
    '......#',
    '......#',
    '......#',
    '.......',
  ],
  '8': [
    '.#####.',
    '#.....#',
    '#.....#',
    '#.....#',
    '#.....#',
    '.#####.',
    '#.....#',
    '#.....#',
    '#.....#',
    '#.....#',
    '.#####.',
  ],
  '9': [
    '.#####.',
    '#.....#',
    '#.....#',
    '#.....#',
    '#.....#',
    '.#####.',
    '......#',
    '......#',
    '......#',
    '......#',
    '.#####.',
  ],
  '%': [
    '.......',
    '.##...#',
    '.##..#.',
    '....#..',
    '...#...',
    '..#....',
    '.#..##.',
    '#...##.',
    '.......',
    '.......',
    '.......',
  ],
  K: [
    '.......',
    '#....#.',
    '#...#..',
    '#..#...',
    '#.#....',
    '##.....',
    '#.#....',
    '#..#...',
    '#...#..',
    '#....#.',
    '.......',
  ],
};

function drawLedText(ctx: CanvasRenderingContext2D, text: string, canvasW: number, y: number) {
  const charAdvance = 8;
  const totalW = text.length * charAdvance - 1;
  let x = Math.floor((canvasW - totalW) / 2);
  ctx.fillStyle = '#00FF00';
  for (const ch of text) {
    const glyph = LED_GLYPHS[ch];
    if (glyph) {
      for (let row = 0; row < glyph.length; row++) {
        const line = glyph[row];
        for (let col = 0; col < line.length; col++) {
          if (line[col] === '#') {
            ctx.fillRect(x + col, y + row, 1, 1);
          }
        }
      }
    }
    x += charAdvance;
  }
}

function formatCpuTime(totalSec: number): string {
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * 1:1 Windows 2000 Dual-Column Segmented LED Meter (CPU Usage / MEM Usage).
 * Exact colors measured from real Win2K Pro taskmgr.exe:
 *   - Background: #000000
 *   - Unused LEDs: #008000 (stippled 2px rows, 3px pitch, two 16px columns with 1px center gap)
 *   - Used LEDs: #00FF00 solid
 *   - Kernel LEDs (optional): #FF0000 solid
 */
const Win2kLedMeter: React.FC<{
  percent: number;
  kernelPercent?: number;
  label: string;
  ariaLabel: string;
}> = ({ percent, kernelPercent = 0, label, ariaLabel }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const w = 68;
    const h = 68;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, w, h);

    // Dual 16px columns separated by 1px black gap (total 33px centered)
    const leftX = Math.floor((w - 33) / 2);
    const rightX = leftX + 17;
    const topMargin = 5;
    const barAreaH = h - 25; // bottom 20px reserved for 8x11 LED digits
    const nBars = Math.max(1, Math.floor(barAreaH / 3));
    const clampedPct = Math.max(0, Math.min(100, percent));
    const nUsed = Math.max(clampedPct > 0 ? 1 : 0, Math.round((nBars * clampedPct) / 100));
    const nKernel = Math.min(nUsed, Math.round((nBars * Math.max(0, kernelPercent)) / 100));
    const nFree = Math.max(0, nBars - nUsed);

    for (let i = 0; i < nBars; i++) {
      const y = topMargin + i * 3;
      const fromBottom = nBars - 1 - i;
      if (i < nFree) {
        // Authentic Win2K 1px checkerboard dark-green (#008000) unlit LED stipple
        ctx.fillStyle = '#008000';
        for (let dy = 0; dy < 2; dy++) {
          for (let dx = dy % 2; dx < 16; dx += 2) {
            ctx.fillRect(leftX + dx, y + dy, 1, 1);
            ctx.fillRect(rightX + dx, y + dy, 1, 1);
          }
        }
      } else if (fromBottom < nKernel) {
        ctx.fillStyle = '#FF0000';
        ctx.fillRect(leftX, y, 16, 2);
        ctx.fillRect(rightX, y, 16, 2);
      } else {
        ctx.fillStyle = '#00FF00';
        ctx.fillRect(leftX, y, 16, 2);
        ctx.fillRect(rightX, y, 16, 2);
      }
    }

    drawLedText(ctx, label, w, h - 15);
  }, [percent, kernelPercent, label]);

  return (
    <canvas
      ref={canvasRef}
      aria-label={ariaLabel}
      className="block w-full h-full"
      style={{ imageRendering: 'pixelated' }}
    />
  );
};

/**
 * 1:1 Windows 2000 Oscilloscope History Graph (CPU Usage History / Memory Usage History).
 * Exact specs measured from real Win2K Pro taskmgr.exe:
 *   - Background: #000000
 *   - Grid: 12x12 px cells in #008040, scrolling left 2px per tick
 *   - Primary trace: 1px #00FF00 (CPU) or #FFFF00 (Memory)
 *   - Kernel trace (optional): 1px #FF0000
 */
const Win2kHistoryGraph: React.FC<{
  samples: number[];
  secondarySamples?: number[];
  strokeColor: string;
  secondaryColor?: string;
  gridOffset: number;
  ariaLabel: string;
}> = ({ samples, secondarySamples, strokeColor, secondaryColor = '#FF0000', gridOffset, ariaLabel }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(120, Math.round(rect.width) || 236);
    const h = Math.max(48, Math.round(rect.height) || 68);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, w, h);

    // 12x12 px #008040 scrolling grid (measured 1:1 from tm_tasks_1_3.png)
    const cell = 12;
    ctx.fillStyle = '#008040';
    for (let y = cell - 1; y < h; y += cell) {
      ctx.fillRect(0, y, w, 1);
    }
    const phase = ((gridOffset * 2) % cell + cell) % cell;
    for (let x = w - 1 - phase; x >= 0; x -= cell) {
      ctx.fillRect(x, 0, 1, h);
    }

    const drawSeries = (arr: number[], color: string) => {
      if (arr.length < 2) return;
      ctx.strokeStyle = color;
      ctx.lineWidth = 1;
      ctx.beginPath();
      const stepX = 2;
      const startIdx = Math.max(0, arr.length - Math.ceil(w / stepX) - 1);
      for (let i = arr.length - 1; i >= startIdx; i--) {
        const px = w - 1 - (arr.length - 1 - i) * stepX;
        const val = Math.max(0, Math.min(100, arr[i]));
        const py = Math.round((h - 2) - (val / 100) * (h - 4)) + 0.5;
        if (i === arr.length - 1) {
          ctx.moveTo(px + 0.5, py);
        } else {
          ctx.lineTo(px + 0.5, py);
        }
      }
      ctx.stroke();
    };

    drawSeries(samples, strokeColor);
    if (secondarySamples && secondarySamples.length > 1) {
      drawSeries(secondarySamples, secondaryColor);
    }
  }, [samples, secondarySamples, strokeColor, secondaryColor, gridOffset]);

  return (
    <canvas
      ref={canvasRef}
      aria-label={ariaLabel}
      className="block w-full h-full"
      style={{ imageRendering: 'pixelated' }}
    />
  );
};

export const TaskManagerApp: React.FC<TaskManagerAppProps> = ({
  windows,
  onFocusWindow,
  onCloseWindow,
  onLaunchApp,
  onCascadeWindows,
  onTileHorizontal,
  onTileVertical,
  onClose,
}) => {
  const [tab, setTab] = useState<TaskTab>('apps');
  const [selectedWinId, setSelectedWinId] = useState<string | null>(null);
  const [selectedProcKey, setSelectedProcKey] = useState<string | null>(null);
  const [openMenu, setOpenMenu] = useState<'file' | 'options' | 'view' | 'windows' | 'help' | null>(null);
  const [alwaysOnTop, setAlwaysOnTop] = useState(true);
  const [minimizeOnUse, setMinimizeOnUse] = useState(false);
  const [hideWhenMinimized, setHideWhenMinimized] = useState(false);
  const [showKernelTimes, setShowKernelTimes] = useState(false);
  const [updateSpeed, setUpdateSpeed] = useState<UpdateSpeed>('normal');
  const [sortKey, setSortKey] = useState<ProcSortKey>('pid');
  const [sortAsc, setSortAsc] = useState(true);
  const [tick, setTick] = useState(0);

  const [cpuHistory, setCpuHistory] = useState<number[]>(() => [
    4, 6, 5, 9, 14, 11, 8, 6, 7, 12, 18, 13, 9, 7, 8, 10, 7,
  ]);
  const [kernelHistory, setKernelHistory] = useState<number[]>(() => [
    1, 2, 2, 3, 4, 3, 2, 2, 2, 3, 5, 4, 3, 2, 2, 3, 2,
  ]);
  const [memHistory, setMemHistory] = useState<number[]>(() =>
    Array.from({ length: 17 }, () => 14)
  );
  const [peakCommitK, setPeakCommitK] = useState(58940);

  const physicalTotalK = 261616;
  const commitLimitK = 472452;

  const commitTotalK = useMemo(() => {
    const appMem = windows.reduce((sum, w) => sum + (APP_EXE_NAMES[w.appId]?.memK ?? 3200), 0);
    return 54280 + appMem;
  }, [windows]);

  const sampleNow = () => {
    const baseLoad = Math.min(82, 4 + windows.length * 4);
    const wave = Math.round(Math.sin(Date.now() / 1700) * 4 + Math.random() * 7);
    const nextCpu = Math.max(2, Math.min(96, baseLoad + wave));
    const nextKernel = Math.max(1, Math.min(nextCpu - 1, Math.round(nextCpu * 0.28)));
    const memPct = Math.max(4, Math.min(96, Math.round((commitTotalK / commitLimitK) * 100)));

    setCpuHistory((prev) => [...prev.slice(-140), nextCpu]);
    setKernelHistory((prev) => [...prev.slice(-140), nextKernel]);
    setMemHistory((prev) => [...prev.slice(-140), memPct]);
    setPeakCommitK((p) => Math.max(p, commitTotalK));
    setTick((t) => t + 1);
  };

  useEffect(() => {
    if (updateSpeed === 'paused') return;
    const ms = updateSpeed === 'high' ? 500 : updateSpeed === 'low' ? 2000 : 1000;
    const timer = window.setInterval(sampleNow, ms);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [updateSpeed, commitTotalK, windows.length]);

  const latestCpu = cpuHistory[cpuHistory.length - 1] ?? 7;
  const latestKernel = kernelHistory[kernelHistory.length - 1] ?? 2;
  const memPct = Math.round((commitTotalK / commitLimitK) * 100);
  const physAvailK = Math.max(24000, physicalTotalK - commitTotalK - 34200);
  const sysCacheK = 90400;
  const kernelPagedK = 14188;
  const kernelNonPagedK = 2984;
  const kernelTotalK = kernelPagedK + kernelNonPagedK;

  const processRows = useMemo<ProcessRow[]>(() => {
    const appRows: ProcessRow[] = windows.map((w, idx) => {
      const meta = APP_EXE_NAMES[w.appId] ?? { exe: `${w.appId}.exe`, memK: 3200 };
      return {
        key: `win-${w.id}`,
        name: meta.exe,
        pid: 912 + idx * 44,
        cpu: idx === 0 ? Math.min(12, Math.max(1, Math.floor(latestCpu / 2))) : 0,
        cpuSeconds: 2 + tick + idx * 3,
        memK: meta.memK,
        windowId: w.id,
      };
    });

    const idleCpu = Math.max(0, 100 - latestCpu);
    const sysRows: ProcessRow[] = BASE_WIN2K_PROCESSES.map((p) => ({
      ...p,
      key: `sys-${p.pid}-${p.name}`,
      cpu: p.pid === 0 ? idleCpu : p.cpu,
      cpuSeconds: p.pid === 0 ? p.cpuSeconds + tick : p.cpuSeconds,
    }));

    const combined = [...sysRows, ...appRows];
    combined.sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'name') cmp = a.name.localeCompare(b.name);
      else if (sortKey === 'pid') cmp = a.pid - b.pid;
      else if (sortKey === 'cpu') cmp = a.cpu - b.cpu;
      else if (sortKey === 'time') cmp = a.cpuSeconds - b.cpuSeconds;
      else cmp = a.memK - b.memK;
      return sortAsc ? cmp : -cmp;
    });
    return combined;
  }, [windows, latestCpu, tick, sortKey, sortAsc]);

  const totalProcesses = processRows.length;
  const totalThreads = 162 + windows.length * 6;
  const totalHandles = 2640 + windows.length * 48;

  const selectedProc = processRows.find((p) => p.key === selectedProcKey);

  const toggleSort = (key: ProcSortKey) => {
    if (sortKey === key) setSortAsc((a) => !a);
    else {
      setSortKey(key);
      setSortAsc(key === 'name' || key === 'pid');
    }
  };

  return (
    <div
      className="flex-1 flex flex-col bg-[var(--w2k-face)] select-none min-h-0"
      onClick={() => setOpenMenu(null)}
    >
      {/* Authentic Windows 2000 Task Manager Menu Bar */}
      <div className="w2k-menubar relative shrink-0">
        {/* File(F) */}
        <div className="relative">
          <button
            type="button"
            className={`w2k-menubar-item ${openMenu === 'file' ? 'open' : ''}`}
            onClick={(e) => {
              e.stopPropagation();
              setOpenMenu(openMenu === 'file' ? null : 'file');
            }}
          >
            文件(F)
          </button>
          {openMenu === 'file' && (
            <div className="w2k-menu-popup absolute left-0 top-full z-40">
              <button
                type="button"
                className="w2k-menu-item"
                onClick={() => {
                  setOpenMenu(null);
                  onLaunchApp('run');
                }}
              >
                新建任务(运行...)(N)
              </button>
              <div className="w2k-menu-sep" />
              <button type="button" className="w2k-menu-item" onClick={onClose}>
                退出任务管理器(X)
              </button>
            </div>
          )}
        </div>

        {/* Options(O) */}
        <div className="relative">
          <button
            type="button"
            className={`w2k-menubar-item ${openMenu === 'options' ? 'open' : ''}`}
            onClick={(e) => {
              e.stopPropagation();
              setOpenMenu(openMenu === 'options' ? null : 'options');
            }}
          >
            选项(O)
          </button>
          {openMenu === 'options' && (
            <div className="w2k-menu-popup absolute left-0 top-full z-40">
              <button
                type="button"
                className="w2k-menu-item"
                onClick={() => {
                  setAlwaysOnTop((v) => !v);
                  setOpenMenu(null);
                }}
              >
                {alwaysOnTop && (
                  <PixelCheckmark className="absolute left-[7px] top-1/2 -translate-y-1/2" />
                )}
                <span>总在最前(A)</span>
              </button>
              <button
                type="button"
                className="w2k-menu-item"
                onClick={() => {
                  setMinimizeOnUse((v) => !v);
                  setOpenMenu(null);
                }}
              >
                {minimizeOnUse && (
                  <PixelCheckmark className="absolute left-[7px] top-1/2 -translate-y-1/2" />
                )}
                <span>使用时自动最小化(M)</span>
              </button>
              <button
                type="button"
                className="w2k-menu-item"
                onClick={() => {
                  setHideWhenMinimized((v) => !v);
                  setOpenMenu(null);
                }}
              >
                {hideWhenMinimized && (
                  <PixelCheckmark className="absolute left-[7px] top-1/2 -translate-y-1/2" />
                )}
                <span>最小化时隐藏(H)</span>
              </button>
            </div>
          )}
        </div>

        {/* View(V) */}
        <div className="relative">
          <button
            type="button"
            className={`w2k-menubar-item ${openMenu === 'view' ? 'open' : ''}`}
            onClick={(e) => {
              e.stopPropagation();
              setOpenMenu(openMenu === 'view' ? null : 'view');
            }}
          >
            查看(V)
          </button>
          {openMenu === 'view' && (
            <div className="w2k-menu-popup absolute left-0 top-full z-40">
              <button
                type="button"
                className="w2k-menu-item"
                onClick={() => {
                  sampleNow();
                  setOpenMenu(null);
                }}
              >
                <span>立即刷新(R)</span>
                <span className="opacity-75">F5</span>
              </button>
              <div className="w2k-menu-sep" />
              {(
                [
                  ['high', '更新速度: 高(H)'],
                  ['normal', '更新速度: 标准(N)'],
                  ['low', '更新速度: 低(L)'],
                  ['paused', '更新速度: 暂停(P)'],
                ] as const
              ).map(([spd, lbl]) => (
                <button
                  key={spd}
                  type="button"
                  className="w2k-menu-item"
                  onClick={() => {
                    setUpdateSpeed(spd);
                    setOpenMenu(null);
                  }}
                >
                  {updateSpeed === spd && (
                    <PixelRadioDot className="absolute left-[8px] top-1/2 -translate-y-1/2" />
                  )}
                  <span>{lbl}</span>
                </button>
              ))}
              {tab === 'perf' && (
                <>
                  <div className="w2k-menu-sep" />
                  <button
                    type="button"
                    className="w2k-menu-item"
                    onClick={() => {
                      setShowKernelTimes((v) => !v);
                      setOpenMenu(null);
                    }}
                  >
                    {showKernelTimes && (
                      <PixelCheckmark className="absolute left-[7px] top-1/2 -translate-y-1/2" />
                    )}
                    <span>显示内核时间(S)</span>
                  </button>
                </>
              )}
            </div>
          )}
        </div>

        {/* Windows(W) — Authentic Win2K behavior: shown on Applications tab only! */}
        {tab === 'apps' && (
          <div className="relative">
            <button
              type="button"
              className={`w2k-menubar-item ${openMenu === 'windows' ? 'open' : ''}`}
              onClick={(e) => {
                e.stopPropagation();
                setOpenMenu(openMenu === 'windows' ? null : 'windows');
              }}
            >
              窗口(W)
            </button>
            {openMenu === 'windows' && (
              <div className="w2k-menu-popup absolute left-0 top-full z-40">
                <button
                  type="button"
                  className="w2k-menu-item"
                  onClick={() => {
                    onTileHorizontal?.();
                    setOpenMenu(null);
                  }}
                >
                  横向平铺(H)
                </button>
                <button
                  type="button"
                  className="w2k-menu-item"
                  onClick={() => {
                    onTileVertical?.();
                    setOpenMenu(null);
                  }}
                >
                  纵向平铺(V)
                </button>
                <button
                  type="button"
                  className="w2k-menu-item"
                  onClick={() => {
                    onCascadeWindows?.();
                    setOpenMenu(null);
                  }}
                >
                  层叠(C)
                </button>
              </div>
            )}
          </div>
        )}

        {/* Help(H) */}
        <div className="relative">
          <button
            type="button"
            className={`w2k-menubar-item ${openMenu === 'help' ? 'open' : ''}`}
            onClick={(e) => {
              e.stopPropagation();
              setOpenMenu(openMenu === 'help' ? null : 'help');
            }}
          >
            帮助(H)
          </button>
          {openMenu === 'help' && (
            <div className="w2k-menu-popup absolute left-0 top-full z-40">
              <button
                type="button"
                className="w2k-menu-item"
                onClick={() => {
                  setOpenMenu(null);
                  onLaunchApp('help');
                }}
              >
                任务管理器帮助主题(H)
              </button>
              <div className="w2k-menu-sep" />
              <button
                type="button"
                className="w2k-menu-item"
                onClick={() => {
                  setOpenMenu(null);
                  onLaunchApp('about');
                }}
              >
                关于任务管理器(A)
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Main Tabbed Body (matches 404x447 Win2K Pro taskmgr.exe proportions) */}
      <div className="flex-1 flex flex-col px-[6px] pt-[6px] pb-[4px] min-h-0">
        <div className="w2k-tab-strip" role="tablist" aria-label="任务管理器选项卡">
          {(
            [
              ['apps', '应用程序'],
              ['procs', '进程'],
              ['perf', '性能'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              className={`w2k-tab ${tab === id ? 'active' : ''}`}
              onClick={() => setTab(id)}
            >
              {label}
            </button>
          ))}
        </div>

        <div role="tabpanel" className="w2k-tab-panel flex-1 flex flex-col min-h-0 p-[8px] gap-[8px]">
          {/* TAB 1: Applications (应用程序) */}
          {tab === 'apps' && (
            <>
              <div className="w2k-inset flex-1 bg-white overflow-y-auto w2k-scroll min-h-0">
                <table className="w-full border-collapse text-[12px]">
                  <thead>
                    <tr className="bg-[var(--w2k-face)] text-left select-none">
                      <th className="py-[2px] px-[6px] font-normal border-b border-r border-[#808080] shadow-[inset_1px_1px_0_#fff]">
                        任务
                      </th>
                      <th className="py-[2px] px-[6px] font-normal w-[88px] border-b border-[#808080] shadow-[inset_1px_1px_0_#fff]">
                        状态
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {windows.map((w) => {
                      const isSel = selectedWinId === w.id;
                      return (
                        <tr
                          key={w.id}
                          onClick={() => setSelectedWinId(w.id)}
                          onDoubleClick={() => onFocusWindow(w.id)}
                          className="cursor-default"
                        >
                          <td className="py-[2px] px-[4px]">
                            <div className="flex items-center gap-[5px] min-w-0">
                              <Win2kIcon kind={w.icon} size={16} className="shrink-0" />
                              <span
                                className={`truncate px-[2px] ${
                                  isSel
                                    ? 'bg-[var(--w2k-selection-bg)] text-[var(--w2k-selection-text)]'
                                    : 'text-black'
                                }`}
                              >
                                {w.title}
                              </span>
                            </div>
                          </td>
                          <td className="py-[2px] px-[6px] text-black">正在运行</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="flex justify-end gap-[6px] shrink-0">
                <button
                  type="button"
                  className="w2k-btn min-w-[78px] h-[23px] py-0 px-2"
                  disabled={!selectedWinId}
                  onClick={() => selectedWinId && onCloseWindow(selectedWinId)}
                >
                  结束任务(E)
                </button>
                <button
                  type="button"
                  className={`w2k-btn min-w-[78px] h-[23px] py-0 px-2 ${
                    selectedWinId ? 'default-btn' : ''
                  }`}
                  disabled={!selectedWinId}
                  onClick={() => selectedWinId && onFocusWindow(selectedWinId)}
                >
                  切换至(S)
                </button>
                <button
                  type="button"
                  className="w2k-btn min-w-[78px] h-[23px] py-0 px-2"
                  onClick={() => onLaunchApp('run')}
                >
                  新任务(N)...
                </button>
              </div>
            </>
          )}

          {/* TAB 2: Processes (进程) — exact 5 columns from Win2K Pro tm_tasks_1_2.png */}
          {tab === 'procs' && (
            <>
              <div className="w2k-inset flex-1 bg-white overflow-y-auto w2k-scroll min-h-0">
                <table className="w-full border-collapse text-[12px] tabular-nums">
                  <thead>
                    <tr className="bg-[var(--w2k-face)] text-left select-none">
                      <th
                        onClick={() => toggleSort('name')}
                        className="py-[2px] px-[5px] font-normal border-b border-r border-[#808080] shadow-[inset_1px_1px_0_#fff] cursor-default"
                      >
                        映像名称
                      </th>
                      <th
                        onClick={() => toggleSort('pid')}
                        className="py-[2px] px-[5px] font-normal text-right w-[42px] border-b border-r border-[#808080] shadow-[inset_1px_1px_0_#fff] cursor-default"
                      >
                        PID
                      </th>
                      <th
                        onClick={() => toggleSort('cpu')}
                        className="py-[2px] px-[5px] font-normal text-right w-[36px] border-b border-r border-[#808080] shadow-[inset_1px_1px_0_#fff] cursor-default"
                      >
                        CPU
                      </th>
                      <th
                        onClick={() => toggleSort('time')}
                        className="py-[2px] px-[5px] font-normal text-right w-[64px] border-b border-r border-[#808080] shadow-[inset_1px_1px_0_#fff] cursor-default"
                      >
                        CPU 时间
                      </th>
                      <th
                        onClick={() => toggleSort('mem')}
                        className="py-[2px] px-[5px] font-normal text-right w-[74px] border-b border-[#808080] shadow-[inset_1px_1px_0_#fff] cursor-default"
                      >
                        内存使用
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {processRows.map((p) => {
                      const isSel = selectedProcKey === p.key;
                      return (
                        <tr
                          key={p.key}
                          onClick={() => setSelectedProcKey(p.key)}
                          className={`cursor-default leading-[15px] ${
                            isSel
                              ? 'bg-[var(--w2k-selection-bg)] text-[var(--w2k-selection-text)]'
                              : 'text-black'
                          }`}
                        >
                          <td className="py-[1px] px-[5px] truncate max-w-[130px]">{p.name}</td>
                          <td className="py-[1px] px-[5px] text-right">{p.pid}</td>
                          <td className="py-[1px] px-[5px] text-right">
                            {String(p.cpu).padStart(2, '0')}
                          </td>
                          <td className="py-[1px] px-[5px] text-right">
                            {formatCpuTime(p.cpuSeconds)}
                          </td>
                          <td className="py-[1px] px-[5px] text-right">
                            {p.memK.toLocaleString('en-US')} K
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="flex justify-end shrink-0">
                <button
                  type="button"
                  className="w2k-btn min-w-[88px] h-[23px] py-0 px-3"
                  disabled={!selectedProc?.windowId}
                  onClick={() => {
                    if (selectedProc?.windowId) {
                      onCloseWindow(selectedProc.windowId);
                      setSelectedProcKey(null);
                    }
                  }}
                >
                  结束进程(E)
                </button>
              </div>
            </>
          )}

          {/* TAB 3: Performance (性能) — 1:1 pixel replica of Win2K Pro tm_tasks_1_3.png */}
          {tab === 'perf' && (
            <div className="flex-1 flex flex-col gap-[5px] min-h-0 overflow-hidden">
              {/* Row 1: CPU Usage LED + CPU Usage History */}
              <div className="grid grid-cols-[88px_1fr] gap-[8px] h-[84px] shrink-0">
                <fieldset className="w2k-fieldset p-[5px] pt-[2px] flex flex-col min-h-0">
                  <legend>CPU 使用</legend>
                  <div className="w2k-inset flex-1 bg-black p-0 overflow-hidden min-h-0">
                    <Win2kLedMeter
                      percent={latestCpu}
                      kernelPercent={showKernelTimes ? latestKernel : 0}
                      label={`${latestCpu}%`}
                      ariaLabel={`CPU 使用 ${latestCpu}%`}
                    />
                  </div>
                </fieldset>

                <fieldset className="w2k-fieldset p-[5px] pt-[2px] flex flex-col min-h-0">
                  <legend>CPU 使用记录</legend>
                  <div className="w2k-inset flex-1 bg-black p-0 overflow-hidden min-h-0">
                    <Win2kHistoryGraph
                      samples={cpuHistory}
                      secondarySamples={showKernelTimes ? kernelHistory : undefined}
                      strokeColor="#00FF00"
                      secondaryColor="#FF0000"
                      gridOffset={tick}
                      ariaLabel="CPU 使用记录曲线图"
                    />
                  </div>
                </fieldset>
              </div>

              {/* Row 2: MEM Usage LED + Memory Usage History (Yellow #FFFF00 trace!) */}
              <div className="grid grid-cols-[88px_1fr] gap-[8px] h-[84px] shrink-0">
                <fieldset className="w2k-fieldset p-[5px] pt-[2px] flex flex-col min-h-0">
                  <legend>内存使用</legend>
                  <div className="w2k-inset flex-1 bg-black p-0 overflow-hidden min-h-0">
                    <Win2kLedMeter
                      percent={memPct}
                      label={`${commitTotalK}K`}
                      ariaLabel={`内存使用 ${commitTotalK}K`}
                    />
                  </div>
                </fieldset>

                <fieldset className="w2k-fieldset p-[5px] pt-[2px] flex flex-col min-h-0">
                  <legend>内存使用记录</legend>
                  <div className="w2k-inset flex-1 bg-black p-0 overflow-hidden min-h-0">
                    <Win2kHistoryGraph
                      samples={memHistory}
                      strokeColor="#FFFF00"
                      gridOffset={tick}
                      ariaLabel="内存使用记录曲线图"
                    />
                  </div>
                </fieldset>
              </div>

              {/* Row 3 & 4: Authentic 2x2 Win2K Memory & Handle Tables */}
              <div className="grid grid-cols-2 gap-x-[10px] gap-y-[4px] text-[12px] leading-[14px] tabular-nums flex-1 min-h-0">
                <fieldset className="w2k-fieldset px-[7px] py-[2px] flex flex-col justify-center">
                  <legend>总数</legend>
                  <div className="flex justify-between">
                    <span>句柄数</span>
                    <span>{totalHandles}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>线程数</span>
                    <span>{totalThreads}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>进程数</span>
                    <span>{totalProcesses}</span>
                  </div>
                </fieldset>

                <fieldset className="w2k-fieldset px-[7px] py-[2px] flex flex-col justify-center">
                  <legend>物理内存 (K)</legend>
                  <div className="flex justify-between">
                    <span>总数</span>
                    <span>{physicalTotalK}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>可用数</span>
                    <span>{physAvailK}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>系统缓存</span>
                    <span>{sysCacheK}</span>
                  </div>
                </fieldset>

                <fieldset className="w2k-fieldset px-[7px] py-[2px] flex flex-col justify-center">
                  <legend>认可用量 (K)</legend>
                  <div className="flex justify-between">
                    <span>总数</span>
                    <span>{commitTotalK}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>限制</span>
                    <span>{commitLimitK}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>峰值</span>
                    <span>{peakCommitK}</span>
                  </div>
                </fieldset>

                <fieldset className="w2k-fieldset px-[7px] py-[2px] flex flex-col justify-center">
                  <legend>核心内存 (K)</legend>
                  <div className="flex justify-between">
                    <span>总数</span>
                    <span>{kernelTotalK}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>分页数</span>
                    <span>{kernelPagedK}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>未分页</span>
                    <span>{kernelNonPagedK}</span>
                  </div>
                </fieldset>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Authentic Win2K 3-Pane Sunken Status Bar + Diagonal Resize Grip */}
      <div className="flex items-center gap-[2px] px-[2px] pb-[2px] text-[12px] leading-[16px] tabular-nums shrink-0">
        <div className="w2k-sunken-bar px-[4px] py-[1px] w-[74px] shrink-0 whitespace-nowrap">
          进程数: {totalProcesses}
        </div>
        <div className="w2k-sunken-bar px-[4px] py-[1px] w-[114px] shrink-0 whitespace-nowrap">
          CPU 使用率: {latestCpu}%
        </div>
        <div className="w2k-sunken-bar px-[4px] py-[1px] flex-1 min-w-0 flex items-center justify-between">
          <span className="truncate">
            内存使用: {commitTotalK}K / {commitLimitK}K
          </span>
          {/* Classic Win2K 3-diagonal-dot status bar resize grip */}
          <svg width="11" height="11" viewBox="0 0 11 11" className="shrink-0 ml-0.5" aria-hidden="true">
            <rect x="8" y="2" width="1" height="1" fill="#FFFFFF" />
            <rect x="9" y="3" width="1" height="1" fill="#808080" />
            <rect x="5" y="5" width="1" height="1" fill="#FFFFFF" />
            <rect x="6" y="6" width="1" height="1" fill="#808080" />
            <rect x="8" y="5" width="1" height="1" fill="#FFFFFF" />
            <rect x="9" y="6" width="1" height="1" fill="#808080" />
            <rect x="2" y="8" width="1" height="1" fill="#FFFFFF" />
            <rect x="3" y="9" width="1" height="1" fill="#808080" />
            <rect x="5" y="8" width="1" height="1" fill="#FFFFFF" />
            <rect x="6" y="9" width="1" height="1" fill="#808080" />
            <rect x="8" y="8" width="1" height="1" fill="#FFFFFF" />
            <rect x="9" y="9" width="1" height="1" fill="#808080" />
          </svg>
        </div>
      </div>
    </div>
  );
};
