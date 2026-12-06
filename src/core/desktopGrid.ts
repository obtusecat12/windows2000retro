/**
 * Authentic Windows 2000 (96 DPI, SimSun 9pt / Tahoma 8pt) Desktop Icon Grid Engine.
 *
 * Real Windows 2000 Registry / GetSystemMetrics defaults:
 *  - SM_CXICON / SM_CYICON             = 32 x 32 px
 *  - SM_CXICONSPACING / SM_CYICONSPACING = 75 x 75 px (-1125 twips)
 *  - Taskbar single-row height         = 28 px
 *  - Column-first auto-arrange order   = top-to-bottom, left-to-right
 */

export const WIN2K_ICON_SIZE = 32;
export const WIN2K_GRID_CELL_W = 75;
export const WIN2K_GRID_CELL_H = 75;
export const WIN2K_GRID_ORIGIN_X = 0;
export const WIN2K_GRID_ORIGIN_Y = 0;
export const WIN2K_TASKBAR_HEIGHT = 28;

export interface DesktopIconPosition {
  /** Pixel X relative to desktop top-left (snapped to grid when alignToGrid is enabled) */
  x: number;
  /** Pixel Y relative to desktop top-left (snapped to grid when alignToGrid is enabled) */
  y: number;
  /** Grid column index (0-based) */
  col: number;
  /** Grid row index (0-based) */
  row: number;
}

export interface GridDimensions {
  cols: number;
  rows: number;
  workWidth: number;
  workHeight: number;
}

export function getGridDimensions(desktopWidth: number, desktopHeight: number): GridDimensions {
  const workWidth = Math.max(WIN2K_GRID_CELL_W, desktopWidth - WIN2K_GRID_ORIGIN_X * 2);
  const workHeight = Math.max(
    WIN2K_GRID_CELL_H,
    desktopHeight - WIN2K_TASKBAR_HEIGHT - WIN2K_GRID_ORIGIN_Y * 2
  );
  const cols = Math.max(1, Math.floor(workWidth / WIN2K_GRID_CELL_W));
  const rows = Math.max(1, Math.floor(workHeight / WIN2K_GRID_CELL_H));
  return { cols, rows, workWidth, workHeight };
}

export function cellKey(col: number, row: number): string {
  return `${col},${row}`;
}

export function cellToPixel(col: number, row: number): { x: number; y: number } {
  return {
    x: WIN2K_GRID_ORIGIN_X + col * WIN2K_GRID_CELL_W,
    y: WIN2K_GRID_ORIGIN_Y + row * WIN2K_GRID_CELL_H,
  };
}

export function pixelToCell(
  x: number,
  y: number,
  cols: number,
  rows: number
): { col: number; row: number } {
  const rawCol = Math.round((x - WIN2K_GRID_ORIGIN_X) / WIN2K_GRID_CELL_W);
  const rawRow = Math.round((y - WIN2K_GRID_ORIGIN_Y) / WIN2K_GRID_CELL_H);
  return {
    col: Math.max(0, Math.min(cols - 1, rawCol)),
    row: Math.max(0, Math.min(rows - 1, rawRow)),
  };
}

/**
 * Finds the nearest unoccupied grid cell to (targetCol, targetRow).
 * Uses squared Euclidean distance with column-major tie-breaking (faithful to Win2K ListView).
 */
export function findNearestFreeCell(
  targetCol: number,
  targetRow: number,
  occupied: Set<string>,
  cols: number,
  rows: number
): { col: number; row: number } {
  const clampedCol = Math.max(0, Math.min(cols - 1, targetCol));
  const clampedRow = Math.max(0, Math.min(rows - 1, targetRow));
  if (!occupied.has(cellKey(clampedCol, clampedRow))) {
    return { col: clampedCol, row: clampedRow };
  }

  let best: { col: number; row: number; dist: number } | null = null;
  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < rows; r++) {
      if (occupied.has(cellKey(c, r))) continue;
      const dc = c - clampedCol;
      const dr = r - clampedRow;
      const dist = dc * dc + dr * dr;
      if (
        !best ||
        dist < best.dist ||
        (dist === best.dist && (c < best.col || (c === best.col && r < best.row)))
      ) {
        best = { col: c, row: r, dist };
      }
    }
  }
  if (best) return { col: best.col, row: best.row };
  // Overflow column if desktop is completely packed
  return { col: cols, row: 0 };
}

/**
 * Packs icons column-first (top-to-bottom, left-to-right), exact Windows 2000 default order.
 */
export function computeAutoArrangedPositions(
  ids: string[],
  rows: number
): Record<string, DesktopIconPosition> {
  const safeRows = Math.max(1, rows);
  const result: Record<string, DesktopIconPosition> = {};
  ids.forEach((id, idx) => {
    const col = Math.floor(idx / safeRows);
    const row = idx % safeRows;
    const { x, y } = cellToPixel(col, row);
    result[id] = { x, y, col, row };
  });
  return result;
}

/**
 * Reconciles stored icon positions with current shortcut list & viewport grid dimensions.
 */
export function reconcileDesktopPositions(
  ids: string[],
  existing: Record<string, DesktopIconPosition>,
  desktopWidth: number,
  desktopHeight: number,
  autoArrange: boolean,
  alignToGrid: boolean
): Record<string, DesktopIconPosition> {
  const { cols, rows, workWidth, workHeight } = getGridDimensions(desktopWidth, desktopHeight);
  if (autoArrange) {
    return computeAutoArrangedPositions(ids, rows);
  }

  const next: Record<string, DesktopIconPosition> = {};
  const occupied = new Set<string>();
  const missing: string[] = [];

  for (const id of ids) {
    const prev = existing[id];
    if (!prev) {
      missing.push(id);
      continue;
    }
    if (alignToGrid) {
      const snapped = findNearestFreeCell(
        Math.max(0, Math.min(cols - 1, prev.col)),
        Math.max(0, Math.min(rows - 1, prev.row)),
        occupied,
        cols,
        rows
      );
      occupied.add(cellKey(snapped.col, snapped.row));
      const { x, y } = cellToPixel(snapped.col, snapped.row);
      next[id] = { x, y, col: snapped.col, row: snapped.row };
    } else {
      const x = Math.max(
        WIN2K_GRID_ORIGIN_X,
        Math.min(WIN2K_GRID_ORIGIN_X + workWidth - WIN2K_GRID_CELL_W, Math.round(prev.x))
      );
      const y = Math.max(
        WIN2K_GRID_ORIGIN_Y,
        Math.min(WIN2K_GRID_ORIGIN_Y + workHeight - WIN2K_GRID_CELL_H, Math.round(prev.y))
      );
      const cell = pixelToCell(x, y, cols, rows);
      occupied.add(cellKey(cell.col, cell.row));
      next[id] = { x, y, col: cell.col, row: cell.row };
    }
  }

  // Place newly created desktop items into the first free column-major cell
  for (const id of missing) {
    let placed = false;
    for (let c = 0; c < cols && !placed; c++) {
      for (let r = 0; r < rows && !placed; r++) {
        if (!occupied.has(cellKey(c, r))) {
          occupied.add(cellKey(c, r));
          const { x, y } = cellToPixel(c, r);
          next[id] = { x, y, col: c, row: r };
          placed = true;
        }
      }
    }
    if (!placed) {
      const fallback = findNearestFreeCell(0, 0, occupied, cols, rows);
      occupied.add(cellKey(fallback.col, fallback.row));
      const { x, y } = cellToPixel(fallback.col, fallback.row);
      next[id] = { x, y, col: fallback.col, row: fallback.row };
    }
  }

  return next;
}

/**
 * Moves one or more selected icons by (deltaX, deltaY) with authentic Win2K grid snapping
 * and collision avoidance (or free pixel placement when alignToGrid is false).
 */
export function moveIconsOnDesktop(
  movingIds: string[],
  deltaX: number,
  deltaY: number,
  currentPositions: Record<string, DesktopIconPosition>,
  allIds: string[],
  desktopWidth: number,
  desktopHeight: number,
  alignToGrid: boolean
): Record<string, DesktopIconPosition> {
  if (movingIds.length === 0) return currentPositions;
  const { cols, rows, workWidth, workHeight } = getGridDimensions(desktopWidth, desktopHeight);
  const movingSet = new Set(movingIds);
  const next: Record<string, DesktopIconPosition> = { ...currentPositions };
  const occupied = new Set<string>();

  // Mark stationary icons as occupied first so moved icons never overlap them
  for (const id of allIds) {
    if (movingSet.has(id)) continue;
    const pos = currentPositions[id];
    if (pos) {
      occupied.add(cellKey(pos.col, pos.row));
    }
  }

  for (const id of movingIds) {
    const pos = currentPositions[id];
    if (!pos) continue;
    const rawX = pos.x + deltaX;
    const rawY = pos.y + deltaY;

    if (alignToGrid) {
      const desired = pixelToCell(rawX, rawY, cols, rows);
      const free = findNearestFreeCell(desired.col, desired.row, occupied, cols, rows);
      occupied.add(cellKey(free.col, free.row));
      const { x, y } = cellToPixel(free.col, free.row);
      next[id] = { x, y, col: free.col, row: free.row };
    } else {
      const x = Math.max(
        WIN2K_GRID_ORIGIN_X,
        Math.min(WIN2K_GRID_ORIGIN_X + workWidth - WIN2K_GRID_CELL_W, Math.round(rawX))
      );
      const y = Math.max(
        WIN2K_GRID_ORIGIN_Y,
        Math.min(WIN2K_GRID_ORIGIN_Y + workHeight - WIN2K_GRID_CELL_H, Math.round(rawY))
      );
      const cell = pixelToCell(x, y, cols, rows);
      next[id] = { x, y, col: cell.col, row: cell.row };
    }
  }

  return next;
}
