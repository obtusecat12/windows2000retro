import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { AppId, DesktopIconSort, IconKind, VfsNode, WindowState } from '../../types/os';
import {
  DESKTOP_FOLDER_ID,
  MY_DOCS_ID,
  NETWORK_ID,
  RECYCLE_BIN_ID,
  ROOT_ID,
  listChildren,
} from '../../core/vfs';
import { getAppForVfsNode } from '../../core/mediaCatalog';
import {
  DesktopIconPosition,
  WIN2K_GRID_CELL_H,
  WIN2K_GRID_CELL_W,
  WIN2K_ICON_SIZE,
  WIN2K_TASKBAR_HEIGHT,
  computeAutoArrangedPositions,
  getGridDimensions,
  moveIconsOnDesktop,
  reconcileDesktopPositions,
} from '../../core/desktopGrid';
import { Win2kIcon } from '../icons/Win2kIcons';

export interface DesktopShortcut {
  id: string;
  label: string;
  icon: IconKind;
  appId: AppId;
  payload?: WindowState['payload'];
  vfsNodeId?: string;
  sortTypeRank?: number;
  sortSize?: number;
  sortDate?: string;
}

interface DesktopIconGridProps {
  vfs: Record<string, VfsNode>;
  selectedId: string | null;
  showIcons?: boolean;
  sortMode?: DesktopIconSort | null;
  sortNonce?: number;
  refreshNonce?: number;
  autoArrange?: boolean;
  alignToGrid?: boolean;
  hasActiveWindow?: boolean;
  renamingShortcutId?: string | null;
  desktopWidth: number;
  desktopHeight: number;
  onSelect: (id: string | null) => void;
  onLaunchApp: (appId: AppId, payload?: WindowState['payload']) => void;
  onContextMenuIcon: (e: React.MouseEvent, shortcut: DesktopShortcut, selectedIds: string[]) => void;
  onRenameVfsNode?: (vfsNodeId: string, nextName: string) => void;
  onCancelRename?: () => void;
  onStartRenameShortcut?: (shortcutId: string) => void;
  onDeleteVfsNodes?: (vfsNodeIds: string[]) => void;
  onCopyVfsNode?: (vfsNodeId: string, mode: 'copy' | 'cut') => void;
  onPasteToDesktop?: () => void;
  onRefreshDesktop?: () => void;
  onClearDesktopMenus?: () => void;
}

const STORAGE_KEY = 'win2k-desktop-grid-positions-v1';

function loadStoredPositions(): Record<string, DesktopIconPosition> {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, DesktopIconPosition>;
    if (!parsed || typeof parsed !== 'object') return {};
    return parsed;
  } catch {
    return {};
  }
}

interface DragState {
  ids: string[];
  startClientX: number;
  startClientY: number;
  deltaX: number;
  deltaY: number;
  active: boolean;
}

interface MarqueeState {
  startX: number;
  startY: number;
  curX: number;
  curY: number;
  additive: boolean;
  baseSelected: string[];
  active: boolean;
}

export const DesktopIconGrid: React.FC<DesktopIconGridProps> = ({
  vfs,
  selectedId,
  showIcons = true,
  sortMode = null,
  sortNonce = 0,
  refreshNonce = 0,
  autoArrange = false,
  alignToGrid = true,
  hasActiveWindow = false,
  renamingShortcutId = null,
  desktopWidth,
  desktopHeight,
  onSelect,
  onLaunchApp,
  onContextMenuIcon,
  onRenameVfsNode,
  onCancelRename,
  onStartRenameShortcut,
  onDeleteVfsNodes,
  onCopyVfsNode,
  onPasteToDesktop,
  onRefreshDesktop,
  onClearDesktopMenus,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>(() => (selectedId ? [selectedId] : []));
  const [storedPositions, setStoredPositions] = useState<Record<string, DesktopIconPosition>>(() =>
    loadStoredPositions()
  );
  const [drag, setDrag] = useState<DragState | null>(null);
  const [marquee, setMarquee] = useState<MarqueeState | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [isRefreshFlashing, setIsRefreshFlashing] = useState(false);

  const suppressNextClickRef = useRef(false);
  const suppressTimerRef = useRef<number | null>(null);
  const lastSortNonceRef = useRef(sortNonce);
  const lastRefreshNonceRef = useRef(refreshNonce);
  const anchorIdRef = useRef<string | null>(selectedId);

  const recycleEmpty = listChildren(vfs, RECYCLE_BIN_ID).length === 0;

  const allShortcuts = useMemo<DesktopShortcut[]>(() => {
    const builtInShortcuts: DesktopShortcut[] = [
      {
        id: 'desk-mydocs',
        label: '我的文档',
        icon: 'my-documents',
        appId: 'explorer',
        payload: { path: MY_DOCS_ID },
        sortTypeRank: 0,
        sortSize: 0,
        sortDate: '2000-02-17',
      },
      {
        id: 'desk-mycomputer',
        label: '我的电脑',
        icon: 'my-computer',
        appId: 'explorer',
        payload: { path: ROOT_ID },
        sortTypeRank: 0,
        sortSize: 0,
        sortDate: '2000-02-17',
      },
      {
        id: 'desk-network',
        label: '网上邻居',
        icon: 'network',
        appId: 'explorer',
        payload: { path: NETWORK_ID },
        sortTypeRank: 0,
        sortSize: 0,
        sortDate: '2000-02-17',
      },
      {
        id: 'desk-recycle',
        label: '回收站',
        icon: recycleEmpty ? 'recycle-empty' : 'recycle-full',
        appId: 'explorer',
        payload: { path: RECYCLE_BIN_ID },
        sortTypeRank: 0,
        sortSize: 0,
        sortDate: '2000-02-17',
      },
      {
        id: 'desk-ie',
        label: 'Internet Explorer',
        icon: 'ie',
        appId: 'ie',
        sortTypeRank: 1,
        sortSize: 92,
        sortDate: '2000-02-17',
      },
      {
        id: 'desk-notepad',
        label: '记事本',
        icon: 'notepad',
        appId: 'notepad',
        sortTypeRank: 2,
        sortSize: 51,
        sortDate: '2000-02-17',
      },
      {
        id: 'desk-minesweeper',
        label: '扫雷',
        icon: 'minesweeper',
        appId: 'minesweeper',
        sortTypeRank: 2,
        sortSize: 118,
        sortDate: '2000-02-17',
      },
      {
        id: 'desk-paint',
        label: '画图',
        icon: 'paint',
        appId: 'paint',
        sortTypeRank: 2,
        sortSize: 344,
        sortDate: '2000-02-17',
      },
      {
        id: 'desk-calc',
        label: '计算器',
        icon: 'calculator',
        appId: 'calculator',
        sortTypeRank: 2,
        sortSize: 94,
        sortDate: '2000-02-17',
      },
      {
        id: 'desk-cmd',
        label: '命令提示符',
        icon: 'cmd',
        appId: 'cmd',
        sortTypeRank: 2,
        sortSize: 231,
        sortDate: '2000-02-17',
      },
      {
        id: 'desk-royal-hawaii',
        label: 'Royal Hawaii',
        icon: 'royal-hawaii',
        appId: 'royal-hawaii',
        sortTypeRank: 2,
        sortSize: 384,
        sortDate: '2000-05-05',
      },
      {
        id: 'desk-palm-bath',
        label: '棕榈浴场',
        icon: 'palm-bath',
        appId: 'palm-bath',
        sortTypeRank: 2,
        sortSize: 256,
        sortDate: '2000-05-05',
      },
      {
        id: 'desk-tiki-pool',
        label: '提基泳池',
        icon: 'tiki-pool',
        appId: 'tiki-pool',
        sortTypeRank: 2,
        sortSize: 512,
        sortDate: '2000-05-06',
      },
      {
        id: 'desk-tiki-cascade',
        label: '提基石泉',
        icon: 'tiki-cascade',
        appId: 'tiki-cascade',
        sortTypeRank: 2,
        sortSize: 428,
        sortDate: '2000-05-08',
      },
      {
        id: 'desk-imaging',
        label: '图像处理',
        icon: 'imaging',
        appId: 'imaging',
        sortTypeRank: 2,
        sortSize: 412,
        sortDate: '2000-05-04',
      },
      {
        id: 'desk-mplayer',
        label: 'Windows Media Player',
        icon: 'mplayer',
        appId: 'mplayer',
        sortTypeRank: 2,
        sortSize: 468,
        sortDate: '2000-05-04',
      },
    ];

    const desktopFiles: DesktopShortcut[] = listChildren(vfs, DESKTOP_FOLDER_ID).map((node) => {
      const assoc = getAppForVfsNode(node);
      return {
        id: `desk-vfs-${node.id}`,
        label: node.name,
        icon: node.icon ?? (node.type === 'folder' ? 'folder' : 'text-file'),
        appId: assoc.appId,
        payload:
          node.type === 'folder'
            ? { path: node.id }
            : assoc.appId === 'imaging' || assoc.appId === 'mplayer'
            ? {
                fileId: node.id,
                fileName: node.name,
                mediaId: node.mediaId,
                autoPlay: assoc.appId === 'mplayer',
              }
            : { fileId: node.id, fileName: node.name },
        vfsNodeId: node.id,
        sortTypeRank: node.type === 'folder' ? 3 : 4,
        sortSize: node.size ?? 0,
        sortDate: node.modifiedAt,
      };
    });

    const list = [...builtInShortcuts, ...desktopFiles];
    if (sortMode === 'name') {
      return list.sort((a, b) => a.label.localeCompare(b.label, 'zh-CN'));
    }
    if (sortMode === 'type') {
      return list.sort(
        (a, b) =>
          (a.sortTypeRank ?? 9) - (b.sortTypeRank ?? 9) ||
          a.label.localeCompare(b.label, 'zh-CN')
      );
    }
    if (sortMode === 'size') {
      return list.sort((a, b) => (b.sortSize ?? 0) - (a.sortSize ?? 0));
    }
    if (sortMode === 'date') {
      return list.sort((a, b) => (b.sortDate ?? '').localeCompare(a.sortDate ?? ''));
    }
    return list;
  }, [vfs, recycleEmpty, sortMode]);

  const shortcutIds = useMemo(() => allShortcuts.map((s) => s.id), [allShortcuts]);
  const shortcutMap = useMemo(() => {
    const map = new Map<string, DesktopShortcut>();
    for (const s of allShortcuts) map.set(s.id, s);
    return map;
  }, [allShortcuts]);

  // Sync external selectedId clears (e.g. clicking desktop/menus)
  useEffect(() => {
    if (selectedId === null) {
      setSelectedIds([]);
    } else {
      setSelectedIds((prev) => (prev.includes(selectedId) ? prev : [selectedId]));
      anchorIdRef.current = selectedId;
    }
  }, [selectedId]);

  // Initialize inline rename draft when entering rename mode
  useEffect(() => {
    if (!renamingShortcutId) return;
    const item = shortcutMap.get(renamingShortcutId);
    if (item) setRenameDraft(item.label);
  }, [renamingShortcutId, shortcutMap]);

  // Authentic Win2K brief icon repaint flash on F5 / 刷新(E)
  useEffect(() => {
    if (refreshNonce === lastRefreshNonceRef.current) return;
    lastRefreshNonceRef.current = refreshNonce;
    setIsRefreshFlashing(true);
    const t = window.setTimeout(() => setIsRefreshFlashing(false), 95);
    return () => window.clearTimeout(t);
  }, [refreshNonce]);

  // Re-pack immediately when the user explicitly triggers a sort from the right-click menu
  useEffect(() => {
    if (sortNonce === lastSortNonceRef.current) return;
    lastSortNonceRef.current = sortNonce;
    const { rows } = getGridDimensions(desktopWidth, desktopHeight);
    const packed = computeAutoArrangedPositions(shortcutIds, rows);
    setStoredPositions(packed);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(packed));
    } catch {
      // ignore storage quota
    }
  }, [sortNonce, shortcutIds, desktopWidth, desktopHeight]);

  // Reconcile positions cleanly on viewport resize, new files, or align/autoArrange toggle
  const positions = useMemo(
    () =>
      reconcileDesktopPositions(
        shortcutIds,
        storedPositions,
        desktopWidth,
        desktopHeight,
        autoArrange,
        alignToGrid
      ),
    [shortcutIds, storedPositions, desktopWidth, desktopHeight, autoArrange, alignToGrid]
  );

  // Persist custom grid positions whenever user commits a drag or aligns to grid
  const commitPositions = (next: Record<string, DesktopIconPosition>) => {
    setStoredPositions(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota
    }
  };

  const armClickSuppress = () => {
    suppressNextClickRef.current = true;
    if (suppressTimerRef.current !== null) {
      window.clearTimeout(suppressTimerRef.current);
    }
    suppressTimerRef.current = window.setTimeout(() => {
      suppressNextClickRef.current = false;
      suppressTimerRef.current = null;
    }, 80);
  };

  useEffect(() => {
    return () => {
      if (suppressTimerRef.current !== null) window.clearTimeout(suppressTimerRef.current);
    };
  }, []);

  // Desktop keyboard navigation & actions (Arrow keys, Enter, F2, Delete, Ctrl+A, Ctrl+C/X/V, F5)
  useEffect(() => {
    if (hasActiveWindow || renamingShortcutId || !showIcons) return;

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.key === 'F5') {
        e.preventDefault();
        onRefreshDesktop?.();
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        setSelectedIds(shortcutIds);
        onSelect(shortcutIds[0] ?? null);
        return;
      }

      if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'c' || e.key.toLowerCase() === 'x')) {
        const primary = selectedIds[0] ? shortcutMap.get(selectedIds[0]) : undefined;
        if (primary?.vfsNodeId) {
          e.preventDefault();
          onCopyVfsNode?.(primary.vfsNodeId, e.key.toLowerCase() === 'x' ? 'cut' : 'copy');
        }
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'v') {
        e.preventDefault();
        onPasteToDesktop?.();
        return;
      }

      if (e.key === 'F2') {
        const primary = selectedIds[0] ? shortcutMap.get(selectedIds[0]) : undefined;
        if (primary?.vfsNodeId) {
          e.preventDefault();
          onStartRenameShortcut?.(primary.id);
        }
        return;
      }

      if (e.key === 'Delete') {
        const deletable = selectedIds
          .map((id) => shortcutMap.get(id)?.vfsNodeId)
          .filter((v): v is string => Boolean(v));
        if (deletable.length > 0) {
          e.preventDefault();
          onDeleteVfsNodes?.(deletable);
          setSelectedIds([]);
          onSelect(null);
        }
        return;
      }

      if (e.key === 'Enter' && selectedIds.length > 0) {
        e.preventDefault();
        for (const id of selectedIds) {
          const item = shortcutMap.get(id);
          if (item) onLaunchApp(item.appId, item.payload);
        }
        return;
      }

      if (
        e.key === 'ArrowUp' ||
        e.key === 'ArrowDown' ||
        e.key === 'ArrowLeft' ||
        e.key === 'ArrowRight'
      ) {
        e.preventDefault();
        if (shortcutIds.length === 0) return;
        const currId = selectedIds[0] ?? shortcutIds[0];
        const currPos = positions[currId];
        if (!currPos) {
          setSelectedIds([shortcutIds[0]]);
          onSelect(shortcutIds[0]);
          return;
        }
        const dirX = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
        const dirY = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
        let bestId: string | null = null;
        let bestScore = Infinity;

        for (const id of shortcutIds) {
          if (id === currId) continue;
          const p = positions[id];
          if (!p) continue;
          const dx = p.x - currPos.x;
          const dy = p.y - currPos.y;
          const primaryDist = dirX !== 0 ? dx * dirX : dy * dirY;
          if (primaryDist <= 4) continue;
          const crossDist = Math.abs(dirX !== 0 ? dy : dx);
          const score = primaryDist + crossDist * 2.5;
          if (score < bestScore) {
            bestScore = score;
            bestId = id;
          }
        }
        if (bestId) {
          setSelectedIds([bestId]);
          anchorIdRef.current = bestId;
          onSelect(bestId);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    hasActiveWindow,
    renamingShortcutId,
    showIcons,
    selectedIds,
    shortcutIds,
    shortcutMap,
    positions,
    onSelect,
    onLaunchApp,
    onDeleteVfsNodes,
    onCopyVfsNode,
    onPasteToDesktop,
    onRefreshDesktop,
    onStartRenameShortcut,
  ]);

  // Global pointer tracking for smooth icon dragging & rubber-band marquee
  useEffect(() => {
    if (!drag && !marquee) return;

    const onPointerMove = (e: PointerEvent) => {
      if (drag) {
        const dx = e.clientX - drag.startClientX;
        const dy = e.clientY - drag.startClientY;
        const active = drag.active || Math.hypot(dx, dy) > 4;
        setDrag((prev) => (prev ? { ...prev, deltaX: dx, deltaY: dy, active } : null));
      } else if (marquee && containerRef.current) {
        const rect = containerRef.current.getBoundingClientRect();
        const cx = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
        const cy = Math.max(0, Math.min(rect.height, e.clientY - rect.top));
        const active =
          marquee.active || Math.hypot(cx - marquee.startX, cy - marquee.startY) > 4;
        setMarquee((prev) => (prev ? { ...prev, curX: cx, curY: cy, active } : null));

        if (active) {
          const rx0 = Math.min(marquee.startX, cx);
          const rx1 = Math.max(marquee.startX, cx);
          const ry0 = Math.min(marquee.startY, cy);
          const ry1 = Math.max(marquee.startY, cy);
          const hit: string[] = [];
          for (const id of shortcutIds) {
            const pos = positions[id];
            if (!pos) continue;
            const ix0 = pos.x + 6;
            const ix1 = pos.x + WIN2K_GRID_CELL_W - 6;
            const iy0 = pos.y + 2;
            const iy1 = pos.y + WIN2K_GRID_CELL_H - 4;
            if (ix1 >= rx0 && ix0 <= rx1 && iy1 >= ry0 && iy0 <= ry1) {
              hit.push(id);
            }
          }
          let nextSel = hit;
          if (marquee.additive) {
            const set = new Set(marquee.baseSelected);
            for (const id of hit) {
              if (set.has(id)) set.delete(id);
              else set.add(id);
            }
            nextSel = Array.from(set);
          }
          setSelectedIds(nextSel);
          onSelect(nextSel[0] ?? null);
        }
      }
    };

    const onPointerUp = () => {
      if (drag) {
        if (drag.active) {
          armClickSuppress();
          if (!autoArrange) {
            const moved = moveIconsOnDesktop(
              drag.ids,
              drag.deltaX,
              drag.deltaY,
              positions,
              shortcutIds,
              desktopWidth,
              desktopHeight,
              alignToGrid
            );
            commitPositions(moved);
          }
        }
        setDrag(null);
      }
      if (marquee) {
        if (marquee.active) {
          armClickSuppress();
        }
        setMarquee(null);
      }
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
  }, [
    drag,
    marquee,
    positions,
    shortcutIds,
    desktopWidth,
    desktopHeight,
    autoArrange,
    alignToGrid,
    onSelect,
  ]);

  // Collision-accurate snapped target ghost cells while dragging with alignToGrid enabled
  const ghostCells = useMemo(() => {
    if (!drag?.active || autoArrange || !alignToGrid) return [];
    const preview = moveIconsOnDesktop(
      drag.ids,
      drag.deltaX,
      drag.deltaY,
      positions,
      shortcutIds,
      desktopWidth,
      desktopHeight,
      true
    );
    return drag.ids
      .map((id) => {
        const p = preview[id];
        return p ? { id, x: p.x, y: p.y } : null;
      })
      .filter((v): v is { id: string; x: number; y: number } => v !== null);
  }, [drag, autoArrange, alignToGrid, positions, shortcutIds, desktopWidth, desktopHeight]);

  if (!showIcons) return null;

  const draggingSet = new Set(drag?.active ? drag.ids : []);

  const commitInlineRename = (shortcut: DesktopShortcut) => {
    if (shortcut.vfsNodeId && renameDraft.trim()) {
      onRenameVfsNode?.(shortcut.vfsNodeId, renameDraft.trim());
    }
    onCancelRename?.();
  };

  return (
    <div
      ref={containerRef}
      data-testid="desktop-icon-grid"
      className="absolute top-0 left-0 right-0 z-10 overflow-hidden"
      style={{
        bottom: `${WIN2K_TASKBAR_HEIGHT}px`,
        opacity: isRefreshFlashing ? 0.15 : 1,
      }}
      aria-label="桌面图标"
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        if (e.target !== e.currentTarget) return;
        onClearDesktopMenus?.();
        onCancelRename?.();
        const additive = e.ctrlKey || e.metaKey;
        if (!additive) {
          setSelectedIds([]);
          onSelect(null);
        }
        const rect = e.currentTarget.getBoundingClientRect();
        const sx = e.clientX - rect.left;
        const sy = e.clientY - rect.top;
        setMarquee({
          startX: sx,
          startY: sy,
          curX: sx,
          curY: sy,
          additive,
          baseSelected: additive ? selectedIds : [],
          active: false,
        });
      }}
      onClick={(e) => {
        if (suppressNextClickRef.current) {
          suppressNextClickRef.current = false;
          e.stopPropagation();
        }
      }}
    >
      {/* Collision-Accurate Target Grid Cell Snapping Preview while dragging */}
      {ghostCells.map((gc) => (
        <div
          key={`snap-${gc.id}`}
          data-testid="desktop-snap-preview"
          className="pointer-events-none absolute border border-dotted border-white/85 bg-[#0A246A]/18"
          style={{
            left: `${gc.x}px`,
            top: `${gc.y}px`,
            width: `${WIN2K_GRID_CELL_W}px`,
            height: `${WIN2K_GRID_CELL_H}px`,
          }}
        />
      ))}

      {/* Desktop Icons Positioned on 1:1 Verified 75x75 Windows 2000 Grid (x=col*75+21, y=row*75+2, gap=5px+1px=6px) */}
      {allShortcuts.map((item) => {
        const pos = positions[item.id] ?? { x: 0, y: 0, col: 0, row: 0 };
        const isSelected = selectedIds.includes(item.id);
        const isDragging = draggingSet.has(item.id);
        const isRenaming = renamingShortcutId === item.id;

        return (
          <button
            key={item.id}
            type="button"
            data-icon-id={item.id}
            data-grid-col={pos.col}
            data-grid-row={pos.row}
            aria-label={item.label}
            className={`w2k-desktop-icon absolute flex flex-col items-center justify-start pt-[2px] px-[2px] gap-[5px] bg-transparent border-0 cursor-default focus:outline-none ${
              isSelected ? 'selected' : ''
            }`}
            style={{
              left: `${pos.x}px`,
              top: `${pos.y}px`,
              width: `${WIN2K_GRID_CELL_W}px`,
              height: `${WIN2K_GRID_CELL_H}px`,
              opacity: isDragging ? 0.35 : 1,
            }}
            onPointerDown={(e) => {
              if (e.button !== 0 || isRenaming) return;
              e.stopPropagation();
              onClearDesktopMenus?.();
              onCancelRename?.();

              let nextSel: string[];
              if (e.shiftKey && anchorIdRef.current) {
                const aIdx = shortcutIds.indexOf(anchorIdRef.current);
                const bIdx = shortcutIds.indexOf(item.id);
                if (aIdx >= 0 && bIdx >= 0) {
                  const lo = Math.min(aIdx, bIdx);
                  const hi = Math.max(aIdx, bIdx);
                  nextSel = shortcutIds.slice(lo, hi + 1);
                } else {
                  nextSel = [item.id];
                }
              } else if (e.ctrlKey || e.metaKey) {
                nextSel = isSelected
                  ? selectedIds.filter((x) => x !== item.id)
                  : [...selectedIds, item.id];
                anchorIdRef.current = item.id;
              } else if (isSelected) {
                nextSel = selectedIds;
              } else {
                nextSel = [item.id];
                anchorIdRef.current = item.id;
              }
              setSelectedIds(nextSel);
              onSelect(nextSel[0] ?? null);

              setDrag({
                ids: nextSel.length > 0 ? nextSel : [item.id],
                startClientX: e.clientX,
                startClientY: e.clientY,
                deltaX: 0,
                deltaY: 0,
                active: false,
              });
            }}
            onClick={(e) => {
              e.stopPropagation();
              if (isRenaming) return;
              if (suppressNextClickRef.current) {
                suppressNextClickRef.current = false;
                return;
              }
              if (!e.ctrlKey && !e.metaKey && !e.shiftKey) {
                setSelectedIds([item.id]);
                anchorIdRef.current = item.id;
                onSelect(item.id);
              }
            }}
            onDoubleClick={(e) => {
              e.stopPropagation();
              if (isRenaming) return;
              onLaunchApp(item.appId, item.payload);
            }}
            onContextMenu={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onCancelRename?.();
              let nextSel = selectedIds;
              if (!isSelected) {
                nextSel = [item.id];
                setSelectedIds(nextSel);
                anchorIdRef.current = item.id;
                onSelect(item.id);
              }
              onContextMenuIcon(e, item, nextSel);
            }}
          >
            <Win2kIcon kind={item.icon} size={WIN2K_ICON_SIZE} className="shrink-0" />
            {isRenaming ? (
              <input
                type="text"
                autoFocus
                aria-label="重命名图标"
                value={renameDraft}
                onChange={(e) => setRenameDraft(e.target.value)}
                onClick={(e) => e.stopPropagation()}
                onDoubleClick={(e) => e.stopPropagation()}
                onPointerDown={(e) => e.stopPropagation()}
                onBlur={() => commitInlineRename(item)}
                onKeyDown={(e) => {
                  e.stopPropagation();
                  if (e.key === 'Enter') {
                    commitInlineRename(item);
                  } else if (e.key === 'Escape') {
                    onCancelRename?.();
                  }
                }}
                className="w-[71px] bg-white text-black border border-black px-[2px] py-0 text-[12px] leading-[14px] text-center outline-none select-text"
              />
            ) : (
              <span className="w2k-desktop-label line-clamp-2 max-w-[71px]">{item.label}</span>
            )}
          </button>
        );
      })}

      {/* Semi-Transparent Win2K Drag Ghost Following Cursor */}
      {drag?.active &&
        drag.ids.map((id) => {
          const item = shortcutMap.get(id);
          const pos = positions[id];
          if (!item || !pos) return null;
          return (
            <div
              key={`ghost-${id}`}
              className="pointer-events-none absolute flex flex-col items-center justify-start pt-[2px] px-[2px] gap-[5px] z-30"
              style={{
                left: `${pos.x + drag.deltaX}px`,
                top: `${pos.y + drag.deltaY}px`,
                width: `${WIN2K_GRID_CELL_W}px`,
                height: `${WIN2K_GRID_CELL_H}px`,
                opacity: 0.62,
              }}
            >
              <Win2kIcon kind={item.icon} size={WIN2K_ICON_SIZE} className="shrink-0" />
              <span className="w2k-desktop-label line-clamp-2 max-w-[71px]">{item.label}</span>
            </div>
          );
        })}

      {/* Authentic Windows 2000 1px Dotted XOR Marquee Selection Frame */}
      {marquee?.active && (
        <div
          data-testid="desktop-marquee"
          className="w2k-marquee pointer-events-none absolute z-30"
          style={{
            left: `${Math.min(marquee.startX, marquee.curX)}px`,
            top: `${Math.min(marquee.startY, marquee.curY)}px`,
            width: `${Math.abs(marquee.curX - marquee.startX)}px`,
            height: `${Math.abs(marquee.curY - marquee.startY)}px`,
          }}
        />
      )}
    </div>
  );
};
