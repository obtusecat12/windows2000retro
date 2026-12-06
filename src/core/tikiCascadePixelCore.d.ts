export type TikiCascadeTimeMode = 'day' | 'night';

export interface TikiCascadeFrameOpts {
  scrollX: number;
  mouseX: number;
  mouseY: number;
  flowMult: number;
  parallaxMult: number;
}

export interface TikiCascadePixelCoreController {
  getMode: () => TikiCascadeTimeMode;
  getCameraDeltaX: () => number;
  setMode: (mode: TikiCascadeTimeMode) => void;
  boostSpoutAt: (vx: number, vy: number) => void;
  renderFrame: (dt: number, opts: TikiCascadeFrameOpts) => void;
  dispose: () => void;
}

export declare const TIKI_PC_WIDTH: number;
export declare const TIKI_PC_HEIGHT: number;

export declare function createTikiCascadePixelCore(
  canvas: HTMLCanvasElement,
  initialMode?: TikiCascadeTimeMode
): TikiCascadePixelCoreController;
