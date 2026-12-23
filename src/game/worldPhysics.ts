import {
  BRIDGES,
  BUILDINGS,
  GARDEN_BOUNDS,
  NPCS,
  SHIPPING_BIN,
  WATER_BODIES,
  WATER_WELL,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from '../data/worldData';
import { BuildingDef, GardenPlot, NpcDef, WorldResourceNode, WorldTree } from '../types/game';

const PLAYER_RADIUS = 16;

function circleIntersectsRect(cx: number, cy: number, r: number, rx: number, ry: number, rw: number, rh: number): boolean {
  const closestX = Math.max(rx, Math.min(cx, rx + rw));
  const closestY = Math.max(ry, Math.min(cy, ry + rh));
  const dx = cx - closestX;
  const dy = cy - closestY;
  return dx * dx + dy * dy < r * r;
}

function pointInRect(px: number, py: number, rx: number, ry: number, rw: number, rh: number): boolean {
  return px >= rx && px <= rx + rw && py >= ry && py <= ry + rh;
}

export function isWaterBlocked(x: number, y: number): boolean {
  // Bridges allow walking over water
  for (const br of BRIDGES) {
    if (pointInRect(x, y, br.x, br.y, br.w, br.h)) {
      return false;
    }
  }
  for (const w of WATER_BODIES) {
    if (circleIntersectsRect(x, y, PLAYER_RADIUS, w.x, w.y, w.w, w.h)) {
      return true;
    }
  }
  return false;
}

export function isPositionBlocked(
  x: number,
  y: number,
  trees: WorldTree[],
  resources: WorldResourceNode[]
): boolean {
  if (x < PLAYER_RADIUS + 12 || x > WORLD_WIDTH - PLAYER_RADIUS - 12) return true;
  if (y < PLAYER_RADIUS + 12 || y > WORLD_HEIGHT - PLAYER_RADIUS - 12) return true;

  if (isWaterBlocked(x, y)) return true;

  // Buildings solid footprint (leave bottom 18px slightly softer around door)
  for (const b of BUILDINGS) {
    if (circleIntersectsRect(x, y, PLAYER_RADIUS, b.x + 8, b.y + 18, b.w - 16, b.h - 22)) {
      return true;
    }
  }

  // Water well & shipping bin
  if (Math.hypot(x - WATER_WELL.x, y - WATER_WELL.y) < WATER_WELL.r + PLAYER_RADIUS - 4) {
    return true;
  }
  if (circleIntersectsRect(x, y, PLAYER_RADIUS, SHIPPING_BIN.x, SHIPPING_BIN.y, SHIPPING_BIN.w, SHIPPING_BIN.h)) {
    return true;
  }

  // Living trees
  for (const t of trees) {
    if (t.regrowTimer <= 0) {
      if (Math.hypot(x - t.x, y - t.y) < 22 + PLAYER_RADIUS * 0.7) {
        return true;
      }
    }
  }

  // Solid stones
  for (const r of resources) {
    if (r.regrowTimer <= 0 && r.kind === 'stone') {
      if (Math.hypot(x - r.x, y - r.y) < 18 + PLAYER_RADIUS * 0.7) {
        return true;
      }
    }
  }

  return false;
}

export function moveWithCollision(
  x: number,
  y: number,
  dx: number,
  dy: number,
  trees: WorldTree[],
  resources: WorldResourceNode[]
): { x: number; y: number } {
  let nextX = x;
  let nextY = y;

  if (dx !== 0 && !isPositionBlocked(x + dx, y, trees, resources)) {
    nextX = x + dx;
  }
  if (dy !== 0 && !isPositionBlocked(nextX, y + dy, trees, resources)) {
    nextY = y + dy;
  }

  return { x: nextX, y: nextY };
}

export type NearbyTarget =
  | { kind: 'building'; building: BuildingDef; dist: number }
  | { kind: 'npc'; npc: NpcDef; dist: number }
  | { kind: 'well'; dist: number }
  | { kind: 'shipping_bin'; dist: number };

export function findNearestInteractable(px: number, py: number): NearbyTarget | null {
  let best: NearbyTarget | null = null;
  let bestDist = 92;

  for (const npc of NPCS) {
    const d = Math.hypot(px - npc.x, py - npc.y);
    if (d < bestDist) {
      bestDist = d;
      best = { kind: 'npc', npc, dist: d };
    }
  }

  for (const b of BUILDINGS) {
    const d = Math.hypot(px - b.doorX, py - b.doorY);
    if (d < 85 && d < bestDist + 10) {
      bestDist = d;
      best = { kind: 'building', building: b, dist: d };
    }
  }

  const wellDist = Math.hypot(px - WATER_WELL.x, py - WATER_WELL.y);
  if (wellDist < 82 && wellDist < bestDist) {
    bestDist = wellDist;
    best = { kind: 'well', dist: wellDist };
  }

  const binDist = Math.hypot(px - (SHIPPING_BIN.x + SHIPPING_BIN.w / 2), py - (SHIPPING_BIN.y + SHIPPING_BIN.h / 2));
  if (binDist < 84 && binDist < bestDist) {
    bestDist = binDist;
    best = { kind: 'shipping_bin', dist: binDist };
  }

  return best;
}

export function findNearestNpc(px: number, py: number): NpcDef | null {
  let best: NpcDef | null = null;
  let bestDist = 115;
  for (const npc of NPCS) {
    const d = Math.hypot(px - npc.x, py - npc.y);
    if (d < bestDist) {
      bestDist = d;
      best = npc;
    }
  }
  return best;
}

export function findTargetGardenPlot(px: number, py: number, plots: GardenPlot[]): GardenPlot | null {
  let best: GardenPlot | null = null;
  let bestDist = 66;
  for (const plot of plots) {
    const cx = plot.x + 34;
    const cy = plot.y + 34;
    const d = Math.hypot(px - cx, py - cy);
    if (d < bestDist) {
      bestDist = d;
      best = plot;
    }
  }
  return best;
}

export function findNearestTree(px: number, py: number, trees: WorldTree[]): WorldTree | null {
  let best: WorldTree | null = null;
  let bestDist = 78;
  for (const t of trees) {
    if (t.regrowTimer > 0) continue;
    const d = Math.hypot(px - t.x, py - t.y);
    if (d < bestDist) {
      bestDist = d;
      best = t;
    }
  }
  return best;
}

export function findNearestResourceNode(px: number, py: number, nodes: WorldResourceNode[]): WorldResourceNode | null {
  let best: WorldResourceNode | null = null;
  let bestDist = 74;
  for (const n of nodes) {
    if (n.regrowTimer > 0) continue;
    const d = Math.hypot(px - n.x, py - n.y);
    if (d < bestDist) {
      bestDist = d;
      best = n;
    }
  }
  return best;
}

export function isNearWater(px: number, py: number): boolean {
  for (const w of WATER_BODIES) {
    const cx = Math.max(w.x, Math.min(px, w.x + w.w));
    const cy = Math.max(w.y, Math.min(py, w.y + w.h));
    if (Math.hypot(px - cx, py - cy) < 260) return true;
  }
  return false;
}

export function isInsidePrivateGarden(px: number, py: number): boolean {
  return (
    px >= GARDEN_BOUNDS.x &&
    px <= GARDEN_BOUNDS.x + GARDEN_BOUNDS.w &&
    py >= GARDEN_BOUNDS.y &&
    py <= GARDEN_BOUNDS.y + GARDEN_BOUNDS.h
  );
}
