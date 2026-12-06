import test from 'node:test';
import assert from 'node:assert/strict';
import {
  copyNode,
  createInitialVfs,
  createNode,
  deleteToRecycleBin,
  emptyRecycleBin,
  getDisplayPath,
  listChildren,
  moveNode,
  MY_DOCS_ID,
  NETWORK_ID,
  RECYCLE_BIN_ID,
  resolveDosPath,
  restoreFromRecycleBin,
} from './vfs';
import {
  createEmptyBoard,
  cycleMark,
  MINE_DIFFICULTIES,
  placeMinesSafe,
  revealCell,
} from './minesweeper';
import {
  calcBinaryOp,
  calcClearAll,
  calcEquals,
  calcInputDigit,
  calcMemory,
  calcUnary,
  createCalcState,
} from './calculator';
import { executeCmdCommand } from './cmd';
import {
  buildCalendarMatrix,
  formatConnectionDuration,
  tickNetworkStats,
  transitionPowerState,
} from './systemState';
import { WIN2K_WALLPAPERS, getWallpaperStyle } from './themes';

test('VFS: create, recycle, restore, and empty cycle works cleanly', () => {
  const vfs0 = createInitialVfs();
  const { nextVfs: vfs1, created } = createNode(vfs0, MY_DOCS_ID, '测试笔记.txt', 'file', '你好 2000');
  assert.equal(listChildren(vfs1, MY_DOCS_ID).some((n) => n.id === created.id), true);

  const vfs2 = deleteToRecycleBin(vfs1, created.id);
  assert.equal(listChildren(vfs2, RECYCLE_BIN_ID).some((n) => n.id === created.id), true);
  assert.equal(listChildren(vfs2, MY_DOCS_ID).some((n) => n.id === created.id), false);

  const vfs3 = restoreFromRecycleBin(vfs2, created.id);
  assert.equal(listChildren(vfs3, MY_DOCS_ID).some((n) => n.id === created.id), true);

  const vfs4 = deleteToRecycleBin(vfs3, created.id);
  const vfs5 = emptyRecycleBin(vfs4);
  assert.equal(listChildren(vfs5, RECYCLE_BIN_ID).length, 0);
});

test('VFS: copyNode, moveNode, and Network Places hierarchy work cleanly', () => {
  const vfs0 = createInitialVfs();
  const netItems = listChildren(vfs0, NETWORK_ID);
  assert.equal(netItems.some((n) => n.id === 'net-entire'), true);
  assert.equal(netItems.some((n) => n.id === 'net-add-place'), true);
  assert.equal(getDisplayPath(vfs0, 'net-workgroup'), '网上邻居\\整个网络\\WORKGROUP');

  const { nextVfs: vfs1, copiedId } = copyNode(vfs0, 'doc-welcome', MY_DOCS_ID);
  assert.ok(copiedId);
  assert.equal(vfs1[copiedId!].name, '复件 欢迎使用 Windows 2000.txt');

  const vfs2 = moveNode(vfs1, copiedId!, 'drive-d');
  assert.equal(vfs2[copiedId!].parentId, 'drive-d');
  assert.equal(listChildren(vfs2, MY_DOCS_ID).some((n) => n.id === copiedId), false);
});

test('VFS: DOS path resolution handles relative and drive paths', () => {
  const vfs = createInitialVfs();
  const winntId = resolveDosPath(vfs, 'drive-c', 'WINNT\\system32');
  assert.equal(winntId, 'c-winnt-system32');
  assert.equal(getDisplayPath(vfs, winntId!), 'C:\\WINNT\\system32');

  const backToC = resolveDosPath(vfs, winntId!, '..\\..');
  assert.equal(backToC, 'drive-c');
});

test('Minesweeper: first click is always safe and flood-fill reveals board', () => {
  let state = createEmptyBoard(MINE_DIFFICULTIES.beginner);
  state = revealCell(state, 4, 4, () => 0.123);
  assert.equal(state.status, 'playing');
  assert.equal(state.board[4][4].hasMine, false);
  assert.equal(state.board[4][4].revealed, true);

  let mineCount = 0;
  for (const row of state.board) {
    for (const cell of row) {
      if (cell.hasMine) mineCount++;
    }
  }
  assert.equal(mineCount, 10);
});

test('Minesweeper: flag and question cycle updates flag counter', () => {
  let state = createEmptyBoard(MINE_DIFFICULTIES.beginner);
  state = placeMinesSafe(state, 0, 0, () => 0.5);
  state = cycleMark(state, 1, 1, true);
  assert.equal(state.board[1][1].mark, 'flag');
  assert.equal(state.flagsCount, 1);

  state = cycleMark(state, 1, 1, true);
  assert.equal(state.board[1][1].mark, 'question');
  assert.equal(state.flagsCount, 0);

  state = cycleMark(state, 1, 1, true);
  assert.equal(state.board[1][1].mark, 'none');
});

test('Calculator: arithmetic, unary sqrt, memory, and division by zero', () => {
  let c = createCalcState();
  c = calcInputDigit(c, '1');
  c = calcInputDigit(c, '2');
  c = calcBinaryOp(c, '+');
  c = calcInputDigit(c, '8');
  c = calcEquals(c);
  assert.equal(c.display, '20');

  c = calcMemory(c, 'MS');
  c = calcClearAll(c);
  c = calcMemory(c, 'MR');
  assert.equal(c.display, '20');

  c = calcInputDigit(calcClearAll(c), '9');
  c = calcUnary(c, 'sqrt');
  assert.equal(c.display, '3');

  c = calcBinaryOp(c, '/');
  c = calcInputDigit(c, '0');
  c = calcEquals(c);
  assert.equal(c.error, true);
});

test('CMD: ver, cd, dir, mkdir, and type work against VFS', () => {
  const vfs = createInitialVfs();
  const verRes = executeCmdCommand('ver', 'drive-c', vfs);
  assert.equal(verRes.output.some((l) => l.includes('5.00.2195')), true);

  const cdRes = executeCmdCommand('cd WINNT', 'drive-c', vfs);
  assert.equal(cdRes.nextCwdId, 'c-winnt');

  const mdRes = executeCmdCommand('mkdir TestDir', 'drive-c', vfs);
  assert.equal(listChildren(mdRes.nextVfs, 'drive-c').some((n) => n.name === 'TestDir'), true);

  const typeRes = executeCmdCommand('type boot.ini', 'drive-c', vfs);
  assert.equal(typeRes.output.some((l) => l.includes('Windows 2000 Professional')), true);
});

test('SystemState: power lifecycle, network stats, and calendar matrix work cleanly', () => {
  let power = transitionPowerState('booting', 'boot-complete');
  assert.equal(power, 'sas-prompt');
  power = transitionPowerState(power, 'press-cad');
  assert.equal(power, 'logon');
  power = transitionPowerState(power, 'submit-login');
  assert.equal(power, 'loading-settings');
  power = transitionPowerState(power, 'settings-loaded');
  assert.equal(power, 'running');
  power = transitionPowerState(power, 'request-logoff');
  assert.equal(power, 'saving-settings');
  power = transitionPowerState(power, 'settings-saved');
  assert.equal(power, 'logon');

  assert.equal(formatConnectionDuration(3661), '01:01:01');
  const net0 = {
    enabled: true,
    speedMbps: '100.0 Mbps',
    durationSeconds: 10,
    packetsSent: 100,
    packetsReceived: 200,
    activityTick: 0,
  };
  const net1 = tickNetworkStats(net0);
  assert.equal(net1.durationSeconds, 11);
  assert.equal(net1.packetsSent, 102);

  const disabled = tickNetworkStats({ ...net0, enabled: false });
  assert.equal(disabled.packetsSent, 100);

  const cal = buildCalendarMatrix(2000, 1); // Feb 2000 (leap year)
  assert.equal(cal.length, 42);
  const currentDays = cal.filter((c) => c.inCurrentMonth);
  assert.equal(currentDays.length, 29);
});

test('Themes: Tiki island 640x480 256-color wallpaper and classic solid teal-blue resolve cleanly', () => {
  assert.equal(WIN2K_WALLPAPERS.some((w) => w.id === 'tiki-island'), true);
  const tikiStyle = getWallpaperStyle('tiki-island', '#3A6EA5');
  assert.equal(tikiStyle.backgroundImage?.includes('tiki-island-640x480.png'), true);
  assert.equal(tikiStyle.backgroundSize, '100% 100%');
  assert.equal(tikiStyle.imageRendering, 'pixelated');

  const noneStyle = getWallpaperStyle('none', '#3A6EA5');
  assert.equal(noneStyle.backgroundColor, '#3A6EA5');
  assert.equal(noneStyle.backgroundImage, undefined);
});

test('VFS: Desktop ShellNew items create cleanly and recycle bin empties completely', () => {
  const vfs0 = createInitialVfs();
  const { nextVfs: vfs1, created: folderNode } = createNode(vfs0, 'folder-desktop', '我的公文包', 'folder');
  const { nextVfs: vfs2, created: lnkNode } = createNode(vfs1, 'folder-desktop', '新建快捷方式.lnk', 'file', '');
  const { nextVfs: vfs3, created: bmpNode } = createNode(vfs2, 'folder-desktop', '新建 BMP 图像.bmp', 'file', '');
  assert.equal(listChildren(vfs3, 'folder-desktop').length >= 3, true);

  let next = deleteToRecycleBin(vfs3, folderNode.id);
  next = deleteToRecycleBin(next, lnkNode.id);
  next = deleteToRecycleBin(next, bmpNode.id);
  assert.equal(listChildren(next, RECYCLE_BIN_ID).length, 3);

  next = emptyRecycleBin(next);
  assert.equal(listChildren(next, RECYCLE_BIN_ID).length, 0);
});

import {
  TROPICAL_PHOTOS,
  TROPICAL_VIDEOS,
  clampZoomPercent,
  cycleIndex,
  formatMediaTime,
  getAppForVfsNode,
} from './mediaCatalog';

test('MediaCatalog: tropical photos, videos, formatters, and VFS associations work cleanly', () => {
  assert.equal(TROPICAL_PHOTOS.length, 6);
  assert.equal(TROPICAL_VIDEOS.length, 3);
  assert.equal(formatMediaTime(0), '00:00');
  assert.equal(formatMediaTime(65.9), '01:05');
  assert.equal(formatMediaTime(-3), '00:00');

  assert.equal(cycleIndex(0, -1, 6), 5);
  assert.equal(cycleIndex(5, 1, 6), 0);
  assert.equal(clampZoomPercent(10), 25);
  assert.equal(clampZoomPercent(550), 400);

  const vfs = createInitialVfs();
  const picChildren = listChildren(vfs, 'doc-pics');
  const vidChildren = listChildren(vfs, 'doc-videos');
  assert.equal(picChildren.filter((n) => n.mimeKind === 'image').length, 6);
  assert.equal(vidChildren.filter((n) => n.mimeKind === 'video').length, 3);

  const firstPhoto = picChildren.find((n) => n.mimeKind === 'image')!;
  const firstVideo = vidChildren.find((n) => n.mimeKind === 'video')!;
  assert.equal(getAppForVfsNode(firstPhoto).appId, 'imaging');
  assert.equal(getAppForVfsNode(firstVideo).appId, 'mplayer');
  assert.equal(getAppForVfsNode({ type: 'file', name: 'notes.txt' }).appId, 'notepad');
  assert.equal(getAppForVfsNode({ type: 'folder', name: '我的图片' }).appId, 'explorer');
});

import { TROPICAL_VIDEO_GEN_SPECS, buildRetroTranscodeArgs } from './videoGenSpecs';

test('VideoGenSpecs: specs match catalog and build 320x240 15fps retro ffmpeg arguments', () => {
  assert.equal(TROPICAL_VIDEO_GEN_SPECS.length, 3);
  for (const spec of TROPICAL_VIDEO_GEN_SPECS) {
    assert.equal(TROPICAL_VIDEOS.some((v) => v.id === spec.id), true);
    const { webmArgs, mp4Args } = buildRetroTranscodeArgs({
      inputPath: '/tmp/in.mp4',
      outputWebmPath: '/tmp/out.webm',
      outputMp4Path: '/tmp/out.mp4',
      hasAudioStream: false,
      fontPath: '/app/applet/public/fonts/fixedsys-excelsior-301.ttf',
      spec,
    });
    assert.equal(webmArgs.includes('scale=320:240:flags=bilinear,fps=15,eq=contrast=1.06:saturation=0.92,noise=alls=5:allf=t') || webmArgs.some((a) => a.includes('scale=320:240:flags=bilinear') && a.includes('fps=15')), true);
    assert.equal(mp4Args.includes('libx264'), true);
    assert.equal(webmArgs.includes('libvpx'), true);
  }
});

import {
  TROPICAL_COCKTAILS,
  computeLayerSlices,
  getGlassGeometrySpec,
  sipLiquidLevel,
} from './cocktailCatalog';
import {
  createInitialBathState,
  cycleShowerMode,
  stepBathSimulation,
} from './palmBathSim';

test('CocktailCatalog: 4 classic PS1 presets, faceted lathe specs, and sipping work cleanly', () => {
  assert.equal(TROPICAL_COCKTAILS.length, 4);
  for (const drink of TROPICAL_COCKTAILS) {
    const spec = getGlassGeometrySpec(drink.glassShape);
    assert.equal(spec.outerPoints.length >= 7, true);
    assert.equal(spec.cavityTopY > spec.cavityBottomY, true);
    const slices = computeLayerSlices(drink.layers, 0.9, spec.cavityBottomY, spec.cavityTopY);
    assert.equal(slices.length, drink.layers.length);
    assert.equal(Math.abs(slices[0].yBottom - spec.cavityBottomY) < 1e-6, true);
  }

  let lvl = 0.92;
  lvl = sipLiquidLevel(lvl, 0.2);
  assert.equal(lvl, 0.72);
  assert.equal(sipLiquidLevel(0.05, 0.2), 0.04);
});

test('PalmBathSim: isometric shower spray, steam ventilation, rain, and radio notes work cleanly', () => {
  const s = createInitialBathState();
  assert.equal(cycleShowerMode('off'), 'hot');
  assert.equal(cycleShowerMode('hot'), 'cold');
  assert.equal(cycleShowerMode('cold'), 'off');

  s.showerMode = 'hot';
  s.windowOpen = false;
  const startSteam = s.steamLevel;
  for (let i = 0; i < 25; i++) {
    stepBathSimulation(s);
  }
  assert.equal(s.waterDrops.length > 0, true);
  assert.equal(s.steamLevel > startSteam, true);
  assert.equal(s.waterTempC, 43);

  s.showerMode = 'cold';
  s.windowOpen = true;
  const peakSteam = s.steamLevel;
  for (let i = 0; i < 20; i++) {
    stepBathSimulation(s);
  }
  assert.equal(s.steamLevel < peakSteam, true);
  assert.equal(s.waterTempC, 21);
});

import { evaluateCounterRadiosity } from './retroRadiosityBaker';
import { projectIso, sortIsoRenderItems } from './palmBathIsoEngine';

test('RetroRadiosityBaker: 3-bounce counter radiosity lifts shadows and differentiates beach moods', () => {
  const noonOpen = evaluateCounterRadiosity(0.6, 0.4, 'noon');
  const noonContact = evaluateCounterRadiosity(-1.72, -0.45, 'noon');
  const sunsetOpen = evaluateCounterRadiosity(0.6, 0.4, 'sunset');
  const torchNearFlame = evaluateCounterRadiosity(-2.38, -1.25, 'torch');
  const torchCenter = evaluateCounterRadiosity(0.0, 0.8, 'torch');

  // Airy 1999 CG luminance: open sunlit surface is bright, contact AO darkens softly without crushing to black
  assert.equal(noonOpen.r > 0.72 && noonOpen.g > 0.72 && noonOpen.b > 0.68, true);
  assert.equal(noonContact.r < noonOpen.r && noonContact.r > 0.35, true);
  // Sunset has warmer red > blue balance
  assert.equal(sunsetOpen.r > sunsetOpen.b + 0.12, true);
  // Torchlight bounce is measurably warmer & brighter near the flanking Tiki torch
  assert.equal(torchNearFlame.r > torchCenter.r, true);
});

test('PalmBathIsoEngine: 2:1 isometric projection and painter depth sorting enforce strict occlusion order', () => {
  const pOrigin = projectIso(0, 0, 0);
  const pRight = projectIso(2, 0, 0);
  const pLeft = projectIso(0, 2, 0);
  assert.equal(pRight.x > pOrigin.x && pRight.y > pOrigin.y, true);
  assert.equal(pLeft.x < pOrigin.x && pLeft.y > pOrigin.y, true);

  const sorted = sortIsoRenderItems([
    { id: 'monstera', u: 6.35, v: 6.45, z: 0, priority: 2 },
    { id: 'tub-front', u: 1.65, v: 4.75, z: 1.22, priority: 9 },
    { id: 'duckboard', u: 2.05, v: 1.38, z: 0.05, priority: -15 },
    { id: 'tub-water', u: 1.65, v: 4.75, z: 0.96, priority: -6 },
    { id: 'tub-back', u: 1.65, v: 4.75, z: 0.4, priority: -12 },
    { id: 'tub-ducky', u: 1.65, v: 4.75, z: 1.16, priority: -2 },
    { id: 'tub-caddy', u: 1.65, v: 4.75, z: 1.3, priority: 2 },
  ]);

  assert.deepEqual(
    sorted.map((item) => item.id),
    ['duckboard', 'tub-back', 'tub-water', 'tub-ducky', 'tub-caddy', 'tub-front', 'monstera']
  );
});

import {
  FIRE_PIT_ISLAND_WORLD,
  POOL_CAMERA_PRESETS,
  POOL_ZONES,
  WATERFALL_IMPACTS,
  getPoolDepthAt,
  lagoonSDF,
  zoneLocalToWorld,
} from './tikiPoolLayout';
import {
  CYCLES_RADIOSITY_BOUNCES,
  evaluateBarLocalCyclesRadiosity,
  evaluatePoolCyclesRadiosity,
  getSolvedCyclesRadiosityField,
} from './tikiPoolCyclesBaker';

test('TikiPoolLayout: unified lagoon SDF, depth bathymetry, 16 waterfall impacts, and 6 camera presets are coherent', () => {
  // Lagoon center is deep water; distant resort yard is dry land
  assert.equal(lagoonSDF(0, 0) < -2.0, true);
  assert.equal(lagoonSDF(11.5, 11.5) > 2.0, true);

  // NW Grotto plunge pool is deeper than NE swim-up bar shallow shelf
  const grottoPlungeDepth = getPoolDepthAt(-3.6, -2.5);
  const barShelfDepth = getPoolDepthAt(3.4, -2.2);
  assert.equal(grottoPlungeDepth > barShelfDepth, true);
  assert.equal(getPoolDepthAt(12, 12), 0);

  // Fire-pit island stands inside the pool water; all 16 waterfall/fan impacts & 6 presets (incl. bar close-up) registered
  assert.equal(lagoonSDF(FIRE_PIT_ISLAND_WORLD[0], FIRE_PIT_ISLAND_WORLD[2]) < 0, true);
  assert.equal(WATERFALL_IMPACTS.length, 16);
  assert.equal(Object.keys(POOL_CAMERA_PRESETS).length, 6);
  assert.equal(Boolean(POOL_CAMERA_PRESETS.bar), true);
});

test('TikiPoolCyclesBaker: 6-bounce progressive radiosity, bar-local baking, soft shadows, and Night architecture GI behave physically', () => {
  assert.equal(CYCLES_RADIOSITY_BOUNCES, 6);

  // 6-bounce progressive radiosity solver accumulates positive multi-bounce indirect irradiance at Night!
  const nightPatches = getSolvedCyclesRadiosityField('night');
  assert.equal(nightPatches.length >= 25, true);
  const maxIndirectNight = nightPatches.reduce(
    (acc, p) => Math.max(acc, p.accumulatedIndirect.r + p.accumulatedIndirect.g + p.accumulatedIndirect.b),
    0
  );
  assert.equal(maxIndirectNight > 0.15, true);

  const openSunDeck = evaluatePoolCyclesRadiosity(-7.5, 0.28, 3.0, 0, 1, 0, 'noon');
  const underHutDeck = zoneLocalToWorld(POOL_ZONES.hut, 1.0, 0.3, -0.5);
  const shadedBarFloor = evaluatePoolCyclesRadiosity(
    underHutDeck[0],
    underHutDeck[1],
    underHutDeck[2],
    0,
    1,
    0,
    'noon'
  );
  // Two-story thatch hut casts a measurable Cycles soft shadow compared to open noon deck
  assert.equal(openSunDeck.r > shadedBarFloor.r + 0.08, true);
  // Shaded floor is still lifted by 6-bounce radiosity & turquoise water bounce (never crushed black!)
  assert.equal(shadedBarFloor.g > 0.3 && shadedBarFloor.b > 0.32, true);

  // Sunset mood shifts toward warm golden-red (R > B)
  const sunsetDeck = evaluatePoolCyclesRadiosity(-7.5, 0.28, 3.0, 0, 1, 0, 'sunset');
  assert.equal(sunsetDeck.r > sunsetDeck.b + 0.12, true);

  // Night mode: glowing fire-pit illuminates nearby stone strongly AND surrounding architecture (hut/grotto/Tikis) is warmly lit!
  const nearPitNight = evaluatePoolCyclesRadiosity(
    FIRE_PIT_ISLAND_WORLD[0],
    0.85,
    FIRE_PIT_ISLAND_WORLD[2] + 0.45,
    0,
    0.5,
    0.8,
    'night'
  );
  const farDarkDeck = evaluatePoolCyclesRadiosity(-9.5, 0.28, 7.5, 0, 1, 0, 'night');
  assert.equal(nearPitNight.r > farDarkDeck.r + 0.16, true);

  const nightHutWall = zoneLocalToWorld(POOL_ZONES.hut, 1.1, 1.75, 0.5);
  const nightHutGi = evaluatePoolCyclesRadiosity(nightHutWall[0], nightHutWall[1], nightHutWall[2], -0.4, 0.2, 0.8, 'night');
  assert.equal(nightHutGi.r > 0.42 && nightHutGi.g > 0.36, true);

  const nightGrottoFace = zoneLocalToWorld(POOL_ZONES.grotto, 0, 1.7, 0.5);
  const nightGrottoGi = evaluatePoolCyclesRadiosity(nightGrottoFace[0], nightGrottoFace[1], nightGrottoFace[2], 0.5, 0.3, 0.7, 'night');
  assert.equal(nightGrottoGi.r > 0.36 && nightGrottoGi.b > 0.34, true);

  // Dedicated Bar-Local 6-Bounce Cycles Bake: warm orb-lamp glow, green neon post bleed & contact AO under Scorpion Bowl!
  const nearOrbNight = evaluateBarLocalCyclesRadiosity(0.78, 0.65, 0.65, 0, 1, 0, 'night');
  const nearNeonNight = evaluateBarLocalCyclesRadiosity(0.14, 1.54, -0.45, 0, 0, 1, 'night');
  const underScorpionAo = evaluateBarLocalCyclesRadiosity(2.16, 0.65, 1.04, 0, 1, 0, 'noon');
  const openCounterNoon = evaluateBarLocalCyclesRadiosity(1.5, 0.65, 1.05, 0, 1, 0, 'noon');
  assert.equal(nearOrbNight.r > nearOrbNight.b + 0.15, true);
  assert.equal(nearNeonNight.g > nearNeonNight.r + 0.05, true);
  assert.equal(underScorpionAo.r < openCounterNoon.r - 0.12, true);
});

import {
  BATH_ROOM_DIMS,
  PALM_BATH_RADIOSITY_BOUNCES,
  evaluatePalmBathRadiosity,
  solvePalmBathRadiosityField,
} from './palmBathRadiosityBaker';

test('PalmBathRadiosityBaker: 12-bounce progressive diffuse radiosity converges and differentiates louvered shutter & emerald water GI', () => {
  assert.equal(PALM_BATH_RADIOSITY_BOUNCES >= 10, true);
  assert.equal(PALM_BATH_RADIOSITY_BOUNCES, 12);

  const openRainField = solvePalmBathRadiosityField({
    atmosphere: 'rain',
    shutterOpen: 1,
    candleOn: true,
    tubFlow: 1,
    sinkFlow: 1,
  });
  const closedRainField = solvePalmBathRadiosityField({
    atmosphere: 'rain',
    shutterOpen: 0,
    candleOn: true,
    tubFlow: 1,
    sinkFlow: 1,
  });
  const openSunnyField = solvePalmBathRadiosityField({
    atmosphere: 'sunny',
    shutterOpen: 1,
    candleOn: true,
    tubFlow: 1,
    sinkFlow: 1,
  });

  // All 12 diffuse radiosity bounces must execute, emit positive energy, and converge monotonically
  assert.equal(openRainField.bounceEnergies.length, 12);
  assert.equal(openRainField.bounceEnergies[0] > 0, true);
  assert.equal(openRainField.bounceEnergies[11] > 0, true);
  assert.equal(openRainField.bounceEnergies[11] < openRainField.bounceEnergies[0], true);
  assert.equal(openRainField.totalIndirectEnergy > closedRainField.totalIndirectEnergy, true);

  // Open louvered window delivers higher lush emerald irradiance to the floor & tub area than closed shutters
  const floorOpen = evaluatePalmBathRadiosity(openRainField, 0, 0.02, 0.4, 0, 1, 0);
  const floorClosed = evaluatePalmBathRadiosity(closedRainField, 0, 0.02, 0.4, 0, 1, 0);
  const floorSunny = evaluatePalmBathRadiosity(openSunnyField, 0, 0.02, 0.4, 0, 1, 0);
  assert.equal(floorOpen[1] > floorClosed[1] + 0.04, true);
  assert.equal(floorSunny[1] > floorOpen[1] + 0.03, true);

  // Upward emerald-jade caustic bounce above the horizontal tub shows green > red dominance
  const aboveTub = evaluatePalmBathRadiosity(
    openRainField,
    BATH_ROOM_DIMS.tubCenterX,
    BATH_ROOM_DIMS.tubWaterY + 0.35,
    BATH_ROOM_DIMS.tubCenterZ,
    0,
    -1,
    0,
  );
  assert.equal(aboveTub[1] > aboveTub[0] + 0.08, true);

  // Contact AO directly under the clawfoot tub darkens the floor compared to open wet slate
  const underTubFloor = evaluatePalmBathRadiosity(
    openRainField,
    BATH_ROOM_DIMS.tubCenterX,
    0.01,
    BATH_ROOM_DIMS.tubCenterZ,
    0,
    1,
    0,
  );
  assert.equal(underTubFloor[1] < floorOpen[1] - 0.06, true);
});

import {
  WIN2K_GRID_CELL_H,
  WIN2K_GRID_CELL_W,
  WIN2K_GRID_ORIGIN_X,
  WIN2K_GRID_ORIGIN_Y,
  WIN2K_ICON_SIZE,
  WIN2K_TASKBAR_HEIGHT,
  cellToPixel,
  computeAutoArrangedPositions,
  getGridDimensions,
  moveIconsOnDesktop,
  reconcileDesktopPositions,
} from './desktopGrid';

test('DesktopGrid: authentic Windows 2000 96 DPI 75x75 grid snapping, collision avoidance, and free move work cleanly', () => {
  assert.equal(WIN2K_ICON_SIZE, 32);
  assert.equal(WIN2K_GRID_CELL_W, 75);
  assert.equal(WIN2K_GRID_CELL_H, 75);
  assert.equal(WIN2K_TASKBAR_HEIGHT, 28);

  const dims = getGridDimensions(1280, 800);
  // workWidth = 1280 - 4 = 1276 -> 17 cols; workHeight = 800 - 28 - 4 = 768 -> 10 rows
  assert.equal(dims.cols, 17);
  assert.equal(dims.rows, 10);

  const ids = ['icon-a', 'icon-b', 'icon-c', 'icon-d'];
  const initial = computeAutoArrangedPositions(ids, dims.rows);
  assert.deepEqual(initial['icon-a'], {
    x: WIN2K_GRID_ORIGIN_X,
    y: WIN2K_GRID_ORIGIN_Y,
    col: 0,
    row: 0,
  });
  assert.deepEqual(initial['icon-b'], {
    x: WIN2K_GRID_ORIGIN_X,
    y: WIN2K_GRID_ORIGIN_Y + WIN2K_GRID_CELL_H,
    col: 0,
    row: 1,
  });

  // Single-icon drag snaps cleanly to exact 75x75 cell (col=5, row=2)
  const movedSingle = moveIconsOnDesktop(
    ['icon-a'],
    5 * WIN2K_GRID_CELL_W + 14,
    2 * WIN2K_GRID_CELL_H - 11,
    initial,
    ids,
    1280,
    800,
    true
  );
  assert.equal(movedSingle['icon-a'].col, 5);
  assert.equal(movedSingle['icon-a'].row, 2);
  assert.deepEqual(cellToPixel(5, 2), {
    x: movedSingle['icon-a'].x,
    y: movedSingle['icon-a'].y,
  });

  // Dropping icon-b directly onto occupied (5, 2) resolves collision to nearest free cell without overlap
  const movedCollision = moveIconsOnDesktop(
    ['icon-b'],
    5 * WIN2K_GRID_CELL_W,
    1 * WIN2K_GRID_CELL_H,
    movedSingle,
    ids,
    1280,
    800,
    true
  );
  assert.notEqual(
    `${movedCollision['icon-b'].col},${movedCollision['icon-b'].row}`,
    `${movedCollision['icon-a'].col},${movedCollision['icon-a'].row}`
  );
  const dc = Math.abs(movedCollision['icon-b'].col - 5);
  const dr = Math.abs(movedCollision['icon-b'].row - 2);
  assert.equal(dc + dr, 1);

  // Free placement (alignToGrid = false) preserves exact pixel position, then re-enabling alignToGrid snaps back
  const movedFree = moveIconsOnDesktop(
    ['icon-c'],
    113,
    47,
    movedCollision,
    ids,
    1280,
    800,
    false
  );
  assert.equal(movedFree['icon-c'].x, initial['icon-c'].x + 113);
  assert.equal(movedFree['icon-c'].y, initial['icon-c'].y + 47);

  const reSnapped = reconcileDesktopPositions(ids, movedFree, 1280, 800, false, true);
  assert.equal(
    (reSnapped['icon-c'].x - WIN2K_GRID_ORIGIN_X) % WIN2K_GRID_CELL_W,
    0
  );
  assert.equal(
    (reSnapped['icon-c'].y - WIN2K_GRID_ORIGIN_Y) % WIN2K_GRID_CELL_H,
    0
  );
});



