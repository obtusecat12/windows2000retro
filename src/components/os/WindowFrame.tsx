import React, { useRef } from 'react';
import type { WindowState } from '../../types/os';
import { Win2kIcon } from '../icons/Win2kIcons';

interface WindowFrameProps {
  win: WindowState;
  isActive: boolean;
  isSplashHidden?: boolean;
  onFocus: (id: string) => void;
  onClose: (id: string) => void;
  onMinimize: (id: string) => void;
  onToggleMaximize: (id: string) => void;
  onMove: (id: string, x: number, y: number) => void;
  onResize: (id: string, width: number, height: number, x?: number, y?: number) => void;
  onContextMenuTitlebar?: (
    e: React.MouseEvent,
    win: WindowState,
    anchor?: { x: number; y: number }
  ) => void;
  children: React.ReactNode;
}

type ResizeDir = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';

export const WindowFrame: React.FC<WindowFrameProps> = ({
  win,
  isActive,
  isSplashHidden = false,
  onFocus,
  onClose,
  onMinimize,
  onToggleMaximize,
  onMove,
  onResize,
  onContextMenuTitlebar,
  children,
}) => {
  const dragRef = useRef<{
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  if (win.isMinimized) return null;

  const handleTitleMouseDown = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest('button')) return;
    onFocus(win.id);
    if (win.isMaximized || e.button !== 0) return;

    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: win.x,
      origY: win.y,
    };

    const screenEl = (e.currentTarget as HTMLElement).closest('.w2k-crt-screen') as HTMLElement | null;
    const cw = screenEl?.clientWidth ?? window.innerWidth;
    const ch = screenEl?.clientHeight ?? window.innerHeight;

    const onMouseMove = (ev: MouseEvent) => {
      if (!dragRef.current) return;
      const dx = ev.clientX - dragRef.current.startX;
      const dy = ev.clientY - dragRef.current.startY;
      const maxX = Math.max(0, cw - 120);
      const maxY = Math.max(0, ch - 56);
      const nextX = Math.max(-win.width + 120, Math.min(maxX, dragRef.current.origX + dx));
      const nextY = Math.max(0, Math.min(maxY, dragRef.current.origY + dy));
      onMove(win.id, nextX, nextY);
    };

    const onMouseUp = () => {
      dragRef.current = null;
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
  };

  const startResize = (dir: ResizeDir) => (e: React.MouseEvent) => {
    if (!win.resizable || win.isMaximized) return;
    e.stopPropagation();
    e.preventDefault();
    onFocus(win.id);

    const startX = e.clientX;
    const startY = e.clientY;
    const origW = win.width;
    const origH = win.height;
    const origX = win.x;
    const origY = win.y;

    const onMouseMove = (ev: MouseEvent) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;

      let nextW = origW;
      let nextH = origH;
      let nextX = origX;
      let nextY = origY;

      if (dir.includes('e')) {
        nextW = Math.max(win.minWidth, origW + dx);
      }
      if (dir.includes('s')) {
        nextH = Math.max(win.minHeight, origH + dy);
      }
      if (dir.includes('w')) {
        const clampedDx = Math.min(dx, origW - win.minWidth);
        nextW = origW - clampedDx;
        nextX = origX + clampedDx;
      }
      if (dir.includes('n')) {
        const clampedDy = Math.min(dy, origH - win.minHeight);
        nextH = origH - clampedDy;
        nextY = Math.max(0, origY + clampedDy);
      }
      onResize(win.id, nextW, nextH, nextX, nextY);
    };

    const onMouseUp = () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
  };

  const frameStyle: React.CSSProperties = {
    ...(win.isMaximized
      ? {
          left: 0,
          top: 0,
          width: '100%',
          height: 'calc(100% - 28px)',
          zIndex: win.zIndex,
        }
      : {
          left: win.x,
          top: win.y,
          width: win.width,
          height: win.height,
          zIndex: win.zIndex,
        }),
    ...(isSplashHidden ? { visibility: 'hidden', pointerEvents: 'none' } : {}),
  };

  return (
    <section
      role="dialog"
      aria-label={win.title}
      data-testid={`window-${win.appId}`}
      data-active={isActive ? 'true' : 'false'}
      className="w2k-window-frame absolute flex flex-col"
      style={frameStyle}
      onMouseDown={() => onFocus(win.id)}
      onContextMenu={(e) => {
        // Prevent window right-clicks from leaking to the desktop background menu
        e.stopPropagation();
      }}
    >
      {/* Title Bar */}
      <div
        className={`w2k-titlebar shrink-0 ${isActive ? '' : 'inactive'}`}
        onMouseDown={handleTitleMouseDown}
        onDoubleClick={() => {
          if (win.maximizable) onToggleMaximize(win.id);
        }}
        onContextMenu={(e) => {
          if (!onContextMenuTitlebar) return;
          e.preventDefault();
          e.stopPropagation();
          onFocus(win.id);
          onContextMenuTitlebar(e, win);
        }}
      >
        <div className="flex items-center gap-1.5 min-w-0 flex-1">
          {/* Top-left Window System Menu Icon: single-click opens System Menu, double-click closes window! */}
          <button
            type="button"
            aria-label={`${win.title} 系统菜单`}
            title="单击打开系统菜单，双击关闭窗口"
            className="bg-transparent border-0 p-0 m-0 flex items-center justify-center shrink-0 cursor-default focus:outline-none"
            onClick={(e) => {
              e.stopPropagation();
              onFocus(win.id);
              onContextMenuTitlebar?.(e, win, {
                x: win.isMaximized ? 3 : win.x + 3,
                y: win.isMaximized ? 21 : win.y + 21,
              });
            }}
            onDoubleClick={(e) => {
              e.stopPropagation();
              onClose(win.id);
            }}
          >
            <Win2kIcon kind={win.icon} size={16} className="shrink-0" />
          </button>
          <span className="truncate leading-none">{win.title}</span>
        </div>

        <div className="flex items-center gap-[2px] shrink-0">
          {win.minimizable && (
            <button
              type="button"
              className="w2k-win-btn"
              aria-label={`最小化 ${win.title}`}
              onClick={(e) => {
                e.stopPropagation();
                onMinimize(win.id);
              }}
            >
              <img
                src="/icons/ui/win-minimize.svg"
                alt=""
                aria-hidden="true"
                draggable={false}
                className="w-[6px] h-[2px] mt-[5px] mr-[1px] block pointer-events-none"
                style={{ imageRendering: 'pixelated' }}
              />
            </button>
          )}
          {win.maximizable && (
            <button
              type="button"
              className="w2k-win-btn"
              aria-label={win.isMaximized ? `还原 ${win.title}` : `最大化 ${win.title}`}
              onClick={(e) => {
                e.stopPropagation();
                onToggleMaximize(win.id);
              }}
            >
              <img
                src={win.isMaximized ? '/icons/ui/win-restore.svg' : '/icons/ui/win-maximize.svg'}
                alt=""
                aria-hidden="true"
                draggable={false}
                className={
                  win.isMaximized
                    ? 'w-[8px] h-[9px] block pointer-events-none'
                    : 'w-[9px] h-[9px] block pointer-events-none'
                }
                style={{ imageRendering: 'pixelated' }}
              />
            </button>
          )}
          <button
            type="button"
            className="w2k-win-btn ml-[2px]"
            aria-label={`关闭 ${win.title}`}
            onClick={(e) => {
              e.stopPropagation();
              onClose(win.id);
            }}
          >
            <img
              src="/icons/ui/win-close.svg"
              alt=""
              aria-hidden="true"
              draggable={false}
              className="w-[8px] h-[7px] block pointer-events-none"
              style={{ imageRendering: 'pixelated' }}
            />
          </button>
        </div>
      </div>

      {/* Window Content */}
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden mt-[2px]">
        {children}
      </div>

      {/* Authentic 8-Direction Resize Handles */}
      {win.resizable && !win.isMaximized && (
        <>
          <div
            onMouseDown={startResize('n')}
            className="absolute top-0 left-2 right-2 h-[4px] cursor-ns-resize"
          />
          <div
            onMouseDown={startResize('s')}
            className="absolute bottom-0 left-2 right-2 h-[4px] cursor-ns-resize"
          />
          <div
            onMouseDown={startResize('w')}
            className="absolute top-2 bottom-2 left-0 w-[4px] cursor-ew-resize"
          />
          <div
            onMouseDown={startResize('e')}
            className="absolute top-2 bottom-2 right-0 w-[4px] cursor-ew-resize"
          />
          <div
            onMouseDown={startResize('nw')}
            className="absolute top-0 left-0 w-[8px] h-[8px] cursor-nwse-resize"
          />
          <div
            onMouseDown={startResize('ne')}
            className="absolute top-0 right-0 w-[8px] h-[8px] cursor-nesw-resize"
          />
          <div
            onMouseDown={startResize('sw')}
            className="absolute bottom-0 left-0 w-[8px] h-[8px] cursor-nesw-resize"
          />
          <div
            onMouseDown={startResize('se')}
            className="absolute bottom-0 right-0 w-[10px] h-[10px] cursor-nwse-resize"
          />
        </>
      )}
    </section>
  );
};
