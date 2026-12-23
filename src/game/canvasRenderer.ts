import { CHARACTERS, CROPS } from '../data/items';
import {
  BRIDGES,
  BUILDINGS,
  GARDEN_BOUNDS,
  NPCS,
  ROADS,
  SHIPPING_BIN,
  WATER_BODIES,
  WATER_WELL,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from '../data/worldData';
import {
  BuildingDef,
  CharacterId,
  Direction,
  FloatingText,
  GardenPlot,
  Particle,
  PlayerAnimState,
  RemotePlayer,
  WeatherType,
  WorldResourceNode,
  WorldTree,
} from '../types/game';
import { getPixelAtlas, PixelTextureAtlas } from './pixelTextures';
import { NearbyTarget } from './worldPhysics';

export interface RenderState {
  playerX: number;
  playerY: number;
  playerDir: Direction;
  playerAnim: PlayerAnimState;
  animTimer: number;
  displayName: string;
  characterId: CharacterId;
  level: number;
  timeOfDay: number; // 0..1440
  weather: WeatherType;
  gardenPlots: GardenPlot[];
  targetPlotId: string | null;
  trees: WorldTree[];
  resources: WorldResourceNode[];
  remotePlayers: RemotePlayer[];
  particles: Particle[];
  floatingTexts: FloatingText[];
  nearbyTarget: NearbyTarget | null;
  frameTime: number;
  chatBubbles: Record<string, { text: string; expiresAt: number }>;
}

const P = 3; // Crisp 3px pixel block scale for characters & props

function px(v: number): number {
  return Math.round(v);
}

/** Crisp pixel-bordered rectangle (retro RPG UI style) */
function drawPixelBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
  border: string,
  b = 2
) {
  const rx = px(x);
  const ry = px(y);
  const rw = px(w);
  const rh = px(h);
  ctx.fillStyle = border;
  ctx.fillRect(rx + b, ry, rw - b * 2, rh);
  ctx.fillRect(rx, ry + b, rw, rh - b * 2);
  ctx.fillStyle = fill;
  ctx.fillRect(rx + b, ry + b, rw - b * 2, rh - b * 2);
}

/** Stepped pixel oval shadow (no smooth ellipses) */
function drawPixelShadow(ctx: CanvasRenderingContext2D, cx: number, cy: number, halfW: number, halfH: number) {
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  const rx = px(cx);
  const ry = px(cy);
  const hw = px(halfW);
  const hh = px(halfH);
  ctx.fillRect(rx - hw, ry - Math.floor(hh / 2), hw * 2, hh);
  ctx.fillRect(rx - Math.floor(hw * 0.72), ry - hh, Math.floor(hw * 1.44), hh * 2);
}

/** Adjust a hex color brightness by delta (-255..255) for crisp pixel shading */
function shadeHex(hex: string, delta: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const r = Math.max(0, Math.min(255, parseInt(clean.slice(0, 2), 16) + delta));
  const g = Math.max(0, Math.min(255, parseInt(clean.slice(2, 4), 16) + delta));
  const b = Math.max(0, Math.min(255, parseInt(clean.slice(4, 6), 16) + delta));
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

function drawCharacterSprite(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  dir: Direction,
  anim: string,
  frameTime: number,
  shirt: string,
  hat: string,
  hair: string,
  skin: string,
  nameLabel: string,
  subLabel?: string,
  isFainted?: boolean
) {
  const cx = px(x);
  const cy = px(y);

  ctx.save();
  ctx.translate(cx, cy);

  // Pixel shadow
  drawPixelShadow(ctx, 0, 15, 13, 4);

  if (isFainted || anim === 'fainted') {
    ctx.rotate(Math.PI / 2);
  }

  const moving = anim === 'walk' || anim === 'run';
  const speed = anim === 'run' ? 14 : 9;
  const stepFrame = moving ? Math.floor(frameTime * speed) % 2 : 0;
  const bob = moving ? (stepFrame === 0 ? 0 : P) : Math.floor(frameTime * 2) % 2 === 0 ? 0 : 1;
  const outline = '#1b1410';
  const pants = '#2f3d4f';
  const pantsDark = '#1e293b';
  const boots = '#5c3416';
  const shirtDark = shadeHex(shirt, -28);
  const shirtLight = shadeHex(shirt, 26);
  const hatDark = shadeHex(hat, -30);
  const hatLight = shadeHex(hat, 26);
  const hairDark = shadeHex(hair, -22);
  const skinDark = shadeHex(skin, -18);

  const legL = moving ? (stepFrame === 0 ? -2 : 2) : 0;
  const legR = -legL;

  const r = (gx: number, gy: number, gw: number, gh: number, col: string) => {
    ctx.fillStyle = col;
    ctx.fillRect(px(gx * P), px(gy * P - bob), px(gw * P), px(gh * P));
  };

  // --- LEGS & BOOTS (16x22 pixel grid centered at x=0, ground=y+18) ---
  // Left leg
  ctx.fillStyle = outline;
  ctx.fillRect(-3 * P, 1 * P + legL, 3 * P, 5 * P);
  ctx.fillStyle = pants;
  ctx.fillRect(-2 * P, 1 * P + legL, 2 * P, 3 * P);
  ctx.fillStyle = boots;
  ctx.fillRect(-2 * P, 4 * P + legL, 2 * P, 1 * P);

  // Right leg
  ctx.fillStyle = outline;
  ctx.fillRect(0, 1 * P + legR, 3 * P, 5 * P);
  ctx.fillStyle = pantsDark;
  ctx.fillRect(0, 1 * P + legR, 2 * P, 3 * P);
  ctx.fillStyle = boots;
  ctx.fillRect(0, 4 * P + legR, 2 * P, 1 * P);

  // --- TORSO / SHIRT ---
  r(-4, -3, 8, 5, outline);
  r(-3, -2, 6, 3, shirt);
  r(-3, -2, 6, 1, shirtLight);
  r(-3, 0, 6, 1, shirtDark);
  // Belt
  r(-3, 1, 6, 1, '#5a3214');
  r(-1, 1, 2, 1, '#fbbf24');

  // Arms
  const armSwing = moving ? (stepFrame === 0 ? 1 : -1) : 0;
  ctx.fillStyle = outline;
  ctx.fillRect(-5 * P, -2 * P - bob + armSwing, 2 * P, 4 * P);
  ctx.fillRect(3 * P, -2 * P - bob - armSwing, 2 * P, 4 * P);
  ctx.fillStyle = shirt;
  ctx.fillRect(-4 * P, -1 * P - bob + armSwing, 1 * P, 2 * P);
  ctx.fillRect(3 * P, -1 * P - bob - armSwing, 1 * P, 2 * P);
  ctx.fillStyle = skin;
  ctx.fillRect(-4 * P, 1 * P - bob + armSwing, 1 * P, 1 * P);
  ctx.fillRect(3 * P, 1 * P - bob - armSwing, 1 * P, 1 * P);

  // Tool Swing (blocky pixel axe / hoe / watering can)
  if (anim === 'chop' || anim === 'hoe' || anim === 'water' || anim === 'harvest' || anim === 'plant') {
    const phase = Math.floor(frameTime * 14) % 2;
    const tx = (dir === 'left' ? -5 : 4) * P;
    const ty = -2 * P - bob + (phase === 0 ? -4 : 3);
    if (anim === 'water') {
      ctx.fillStyle = outline;
      ctx.fillRect(tx - 2, ty - 2, 14, 11);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(tx, ty, 10, 7);
      ctx.fillStyle = '#bae6fd';
      ctx.fillRect(tx + (dir === 'left' ? -6 : 10), ty + 2, 6, 3);
    } else {
      ctx.fillStyle = outline;
      ctx.fillRect(tx - 1, ty - 14, 7, 18);
      ctx.fillStyle = '#a16207';
      ctx.fillRect(tx + 1, ty - 12, 3, 15);
      if (anim === 'chop' || anim === 'hoe') {
        ctx.fillStyle = outline;
        ctx.fillRect(tx - 6, ty - 18, 15, 8);
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(tx - 4, ty - 16, 11, 4);
      }
    }
  }

  // --- HEAD ---
  r(-4, -9, 8, 6, outline);
  r(-3, -8, 6, 5, skin);
  r(-3, -4, 6, 1, skinDark);

  // Hair (varies slightly by facing direction)
  if (dir === 'up') {
    r(-3, -8, 6, 5, hair);
    r(-3, -5, 6, 2, hairDark);
  } else {
    r(-3, -8, 6, 2, hair);
    if (dir === 'left') {
      r(2, -7, 1, 3, hairDark);
    } else if (dir === 'right') {
      r(-3, -7, 1, 3, hairDark);
    } else {
      r(-3, -7, 1, 2, hairDark);
      r(2, -7, 1, 2, hairDark);
    }

    // Crisp Pixel Eyes & Blush
    const eyeShift = dir === 'left' ? -1 : dir === 'right' ? 1 : 0;
    r(-2 + eyeShift, -6, 1, 2, '#1e293b');
    r(1 + eyeShift, -6, 1, 2, '#1e293b');
    // Subtle cheek blush
    r(-3 + eyeShift, -4, 1, 1, '#f4a29e');
    r(2 + eyeShift, -4, 1, 1, '#f4a29e');
  }

  // --- PIXEL STRAW HAT ---
  // Brim
  r(-6, -10, 12, 2, outline);
  r(-5, -9, 10, 1, hat);
  r(-4, -10, 8, 1, hatLight);
  // Crown
  r(-4, -13, 8, 4, outline);
  r(-3, -12, 6, 2, hat);
  r(-3, -12, 6, 1, hatLight);
  // Hatband
  r(-3, -10, 6, 1, hatDark);

  ctx.restore();

  // Pixel-bordered Nameplate
  ctx.save();
  ctx.font = '700 10px "JetBrains Mono", monospace';
  const textW = Math.ceil(ctx.measureText(nameLabel).width);
  const boxW = textW + 12;
  drawPixelBox(ctx, cx - boxW / 2, cy - 58, boxW, 18, 'rgba(15, 25, 19, 0.9)', '#2d4a36', 2);
  ctx.fillStyle = '#f8fafc';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(nameLabel, cx, cy - 49);

  if (subLabel) {
    ctx.font = '700 10px "JetBrains Mono", monospace';
    const subW = Math.ceil(ctx.measureText(subLabel).width) + 10;
    drawPixelBox(ctx, cx - subW / 2, cy - 78, subW, 16, '#14532d', '#fde047', 2);
    ctx.fillStyle = '#fef08a';
    ctx.fillText(subLabel, cx, cy - 70);
  }
  ctx.restore();
}

function drawPixelBuilding(
  ctx: CanvasRenderingContext2D,
  b: BuildingDef,
  isNight: boolean,
  isNear: boolean
) {
  const bx = px(b.x);
  const by = px(b.y);
  const bw = px(b.w);
  const bh = px(b.h);

  ctx.save();

  // Blocky drop shadow
  ctx.fillStyle = 'rgba(0,0,0,0.24)';
  ctx.fillRect(bx + 8, by + 16, bw, bh - 4);

  const wallTop = by + 44;
  const wallH = bh - 44;
  const outline = '#26180f';
  const wallShade = shadeHex(b.wallColor, -22);
  const wallBase = shadeHex(b.wallColor, -42);

  // Outer wall block
  ctx.fillStyle = outline;
  ctx.fillRect(bx - 3, wallTop - 3, bw + 6, wallH + 6);
  ctx.fillStyle = b.wallColor;
  ctx.fillRect(bx, wallTop, bw, wallH);

  // Subtle pixel plaster brick speckles & side shade
  ctx.fillStyle = wallShade;
  ctx.fillRect(bx, wallTop, 8, wallH);
  ctx.fillRect(bx + bw - 8, wallTop, 8, wallH);
  ctx.fillStyle = '#64748b';
  // Stone foundation strip
  ctx.fillRect(bx, by + bh - 12, bw, 12);
  ctx.fillStyle = '#94a3b8';
  for (let sx = bx + 4; sx < bx + bw - 8; sx += 16) {
    ctx.fillRect(sx, by + bh - 10, 12, 4);
    ctx.fillRect(sx + 6, by + bh - 5, 10, 3);
  }
  ctx.fillStyle = '#475569';
  ctx.fillRect(bx, by + bh - 13, bw, 2);

  // Timber framing beams
  ctx.fillStyle = '#5c3416';
  ctx.fillRect(bx, wallTop, 6, wallH - 12);
  ctx.fillRect(bx + bw - 6, wallTop, 6, wallH - 12);
  ctx.fillRect(bx, wallTop + 26, bw, 4);

  // Stepped Pixel Pitched Roof with Shingle Pattern
  const roofDark = shadeHex(b.roofColor, -34);
  const roofLight = shadeHex(b.roofColor, 26);
  const rows = 9;
  const roofTopY = by - 8;
  const stepH = 6;
  for (let row = 0; row < rows; row++) {
    const shrink = Math.max(0, (rows - 1 - row) * 10);
    const rx = bx - 10 + shrink;
    const rw = bw + 20 - shrink * 2;
    const ry = roofTopY + row * stepH;

    // Dark pixel outline
    ctx.fillStyle = outline;
    ctx.fillRect(rx - 3, ry - 2, rw + 6, stepH + 4);
    // Shingle band
    ctx.fillStyle = row % 2 === 0 ? b.roofColor : roofDark;
    ctx.fillRect(rx, ry, rw, stepH);
    // Top highlight on shingle row
    if (row === 0 || row === rows - 1) {
      ctx.fillStyle = row === 0 ? roofLight : roofDark;
      ctx.fillRect(rx, ry, rw, 2);
    }
    // Vertical pixel shingle notches
    ctx.fillStyle = roofDark;
    const offset = (row % 2) * 8;
    for (let sx = rx + 6 + offset; sx < rx + rw - 4; sx += 16) {
      ctx.fillRect(sx, ry, 2, stepH);
    }
    // Tiny highlight pixel on alternating shingles
    ctx.fillStyle = roofLight;
    for (let sx = rx + 10 + offset; sx < rx + rw - 8; sx += 16) {
      ctx.fillRect(sx, ry + 1, 4, 2);
    }
  }

  // Pixel Brick Chimney on right side of roof
  const chX = bx + bw - 38;
  const chY = by - 14;
  ctx.fillStyle = outline;
  ctx.fillRect(chX - 2, chY - 2, 20, 26);
  ctx.fillStyle = '#9b3e2b';
  ctx.fillRect(chX, chY, 16, 22);
  ctx.fillStyle = '#c2543d';
  ctx.fillRect(chX, chY, 16, 4);
  ctx.fillStyle = '#712819';
  ctx.fillRect(chX, chY + 8, 8, 2);
  ctx.fillRect(chX + 8, chY + 14, 8, 2);

  // Door (pixel wooden plank door)
  const doorW = 36;
  const doorH = 48;
  const dx = px(b.doorX - doorW / 2);
  const dy = by + bh - doorH;
  ctx.fillStyle = outline;
  ctx.fillRect(dx - 3, dy - 3, doorW + 6, doorH + 3);
  ctx.fillStyle = '#78350f';
  ctx.fillRect(dx, dy, doorW, doorH);
  ctx.fillStyle = '#92400e';
  ctx.fillRect(dx + 4, dy + 4, 12, 18);
  ctx.fillRect(dx + 20, dy + 4, 12, 18);
  ctx.fillRect(dx + 4, dy + 26, 12, 16);
  ctx.fillRect(dx + 20, dy + 26, 12, 16);
  ctx.fillStyle = '#fbbf24';
  ctx.fillRect(dx + doorW - 9, dy + 24, 4, 4);
  // Door mat
  ctx.fillStyle = wallBase;
  ctx.fillRect(dx + 2, by + bh, doorW - 4, 6);
  ctx.fillStyle = '#b45309';
  ctx.fillRect(dx + 4, by + bh + 1, doorW - 8, 4);

  // Windows (pixel cross-pane windows, glowing warm yellow at night!)
  const winColor = isNight ? '#fde047' : '#7dd3fc';
  const winShine = isNight ? '#fef9c3' : '#e0f2fe';
  const winOffsets = [bx + 24, bx + bw - 56];
  for (const wx of winOffsets) {
    const wy = by + 78;
    if (isNight) {
      ctx.fillStyle = 'rgba(253, 224, 71, 0.2)';
      ctx.fillRect(wx - 12, wy - 10, 56, 50);
    }
    ctx.fillStyle = outline;
    ctx.fillRect(wx - 3, wy - 3, 38, 36);
    ctx.fillStyle = winColor;
    ctx.fillRect(wx, wy, 32, 30);
    ctx.fillStyle = winShine;
    ctx.fillRect(wx + 2, wy + 2, 8, 6);
    ctx.fillRect(wx + 2, wy + 18, 6, 4);
    // Window cross-frame
    ctx.fillStyle = '#451a03';
    ctx.fillRect(wx + 15, wy, 3, 30);
    ctx.fillRect(wx, wy + 14, 32, 3);
    // Window sill
    ctx.fillStyle = '#92400e';
    ctx.fillRect(wx - 4, wy + 30, 40, 5);
  }

  // Pixel Signboard
  const signW = Math.min(bw + 16, 212);
  const signX = px(bx + bw / 2 - signW / 2);
  const signY = by + 34;
  drawPixelBox(ctx, signX, signY, signW, 24, '#241811', '#f59e0b', 2);
  ctx.fillStyle = '#fef3c7';
  ctx.font = '700 10px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(b.name, px(bx + bw / 2), signY + 12);

  // Pixel [E] Enter prompt
  if (isNear) {
    drawPixelBox(ctx, px(b.doorX - 46), px(b.doorY - 22), 92, 22, '#059669', '#ecfdf5', 2);
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 10px "JetBrains Mono", monospace';
    ctx.fillText('[E] ENTER', px(b.doorX), px(b.doorY - 11));
  }

  ctx.restore();
}

function drawGardenPlot(
  ctx: CanvasRenderingContext2D,
  atlas: PixelTextureAtlas,
  plot: GardenPlot,
  isTarget: boolean,
  frameTime: number
) {
  const size = 68;
  const x = px(plot.x);
  const y = px(plot.y);

  ctx.save();

  const tile = !plot.unlocked
    ? atlas.soilLocked
    : !plot.tilled
      ? atlas.soilUntilled
      : plot.watered
        ? atlas.soilWet
        : atlas.soilDry;

  ctx.drawImage(tile, x, y, size, size);

  // Fertilized golden pixel sparkles
  if (plot.fertilized && plot.unlocked) {
    ctx.fillStyle = '#fde047';
    ctx.fillRect(x + 8, y + 8, 4, 4);
    ctx.fillRect(x + size - 12, y + 8, 4, 4);
    ctx.fillStyle = '#fef9c3';
    ctx.fillRect(x + 9, y + 9, 2, 2);
    ctx.fillRect(x + size - 11, y + 9, 2, 2);
  }

  // Pixel target highlight bracket
  if (isTarget) {
    ctx.fillStyle = '#facc15';
    const b = 4;
    // Top / Bottom / Left / Right crisp pixel corners
    ctx.fillRect(x - 2, y - 2, 16, b);
    ctx.fillRect(x - 2, y - 2, b, 16);
    ctx.fillRect(x + size - 14, y - 2, 16, b);
    ctx.fillRect(x + size - 2, y - 2, b, 16);
    ctx.fillRect(x - 2, y + size - 2, 16, b);
    ctx.fillRect(x - 2, y + size - 14, b, 16);
    ctx.fillRect(x + size - 14, y + size - 2, 16, b);
    ctx.fillRect(x + size - 2, y + size - 14, b, 16);
  }

  // Pixel Crop Growth Stage Sprites (no emojis!)
  if (plot.cropId && plot.unlocked) {
    const crop = CROPS[plot.cropId];
    if (plot.stage === 1) {
      ctx.drawImage(atlas.cropSeed, x + 8, y + 6, 52, 52);
    } else if (plot.stage === 2) {
      ctx.drawImage(atlas.cropSprout, x + 6, y + 4, 56, 56);
    } else if (plot.stage === 3) {
      // Growing leafy pixel bush
      const cx = x + 34;
      const cy = y + 36;
      ctx.fillStyle = '#143819';
      ctx.fillRect(cx - 20, cy - 12, 40, 26);
      ctx.fillRect(cx - 12, cy - 20, 24, 34);
      ctx.fillStyle = crop.accentColor;
      ctx.fillRect(cx - 16, cy - 8, 32, 18);
      ctx.fillRect(cx - 8, cy - 16, 16, 26);
      ctx.fillStyle = '#86efac';
      ctx.fillRect(cx - 12, cy - 12, 8, 4);
      ctx.fillRect(cx + 4, cy - 6, 6, 4);
      // Emerging pixel bud
      ctx.fillStyle = crop.color;
      ctx.fillRect(cx - 4, cy - 4, 8, 8);
      ctx.fillStyle = '#fef9c3';
      ctx.fillRect(cx - 2, cy - 2, 3, 3);
    } else if (plot.stage === 4) {
      // Ripe pixel crop bobbing cleanly on integer pixels
      const bob = Math.floor(Math.sin(frameTime * 4 + plot.row + plot.col) * 1.6) * 2;
      ctx.drawImage(atlas.cropRipe[plot.cropId], x + 6, y + 4 + bob, 56, 56);

      // Ready indicator pixel cross-sparkle
      const spOn = Math.floor(frameTime * 5 + plot.col) % 2 === 0;
      if (spOn) {
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(x + size - 14, y + 6 + bob, 4, 10);
        ctx.fillRect(x + size - 17, y + 9 + bob, 10, 4);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(x + size - 13, y + 10 + bob, 2, 2);
      }
    }
  }

  ctx.restore();
}

function drawPixelTree(ctx: CanvasRenderingContext2D, atlas: PixelTextureAtlas, t: WorldTree, frameTime: number) {
  const shakeX = t.shakeTimer > 0 ? (Math.floor(frameTime * 30) % 2 === 0 ? -4 : 4) : 0;
  const tx = px(t.x + shakeX);
  const ty = px(t.y);

  ctx.save();
  ctx.translate(tx, ty);

  if (t.regrowTimer > 0) {
    ctx.drawImage(atlas.stump, -24, -14, 48, 36);
    ctx.restore();
    return;
  }

  // Pixel shadow
  drawPixelShadow(ctx, 4, 14, 28, 10);

  // Pixel trunk
  ctx.fillStyle = '#261408';
  ctx.fillRect(-12, -16, 24, 34);
  ctx.fillStyle = '#6b3e1b';
  ctx.fillRect(-9, -14, 18, 30);
  ctx.fillStyle = '#8b5528';
  ctx.fillRect(-6, -14, 6, 30);
  ctx.fillStyle = '#4a2910';
  ctx.fillRect(3, -14, 6, 30);

  if (t.kind === 'pine') {
    // Stepped 3-tier pixel pine tree
    const tiers = [
      { y: -26, w: 72, h: 20 },
      { y: -46, w: 56, h: 22 },
      { y: -64, w: 40, h: 20 },
      { y: -78, w: 22, h: 16 },
    ];
    for (const tier of tiers) {
      const hw = tier.w / 2;
      ctx.fillStyle = '#0b2916';
      ctx.fillRect(-hw - 3, tier.y - 3, tier.w + 6, tier.h + 6);
      ctx.fillStyle = '#14532d';
      ctx.fillRect(-hw, tier.y, tier.w, tier.h);
      ctx.fillStyle = '#166534';
      ctx.fillRect(-hw + 4, tier.y, tier.w - 8, tier.h - 6);
      ctx.fillStyle = '#22c55e';
      ctx.fillRect(-hw + 8, tier.y + 2, 12, 4);
    }
  } else {
    const dark = t.kind === 'banana' ? '#3f6212' : '#14532d';
    const mid = t.kind === 'banana' ? '#65a30d' : '#15803d';
    const hi = t.kind === 'banana' ? '#a3e635' : '#4ade80';
    const outline = '#0d2b16';

    // Stepped blocky pixel oak/fruit canopy
    ctx.fillStyle = outline;
    ctx.fillRect(-38, -50, 76, 36);
    ctx.fillRect(-26, -68, 52, 62);
    ctx.fillRect(-16, -74, 32, 70);

    ctx.fillStyle = dark;
    ctx.fillRect(-35, -47, 70, 30);
    ctx.fillRect(-23, -65, 46, 56);

    ctx.fillStyle = mid;
    ctx.fillRect(-31, -51, 62, 26);
    ctx.fillRect(-21, -67, 42, 44);

    // Leaf highlight clusters
    ctx.fillStyle = hi;
    ctx.fillRect(-18, -63, 18, 10);
    ctx.fillRect(-28, -45, 14, 8);
    ctx.fillRect(6, -54, 12, 8);

    // Pixel Fruits on tree
    if (t.kind === 'apple' || t.kind === 'orange' || t.kind === 'banana') {
      const fCol = t.kind === 'apple' ? '#ef4444' : t.kind === 'orange' ? '#fb923c' : '#facc15';
      const fHi = t.kind === 'apple' ? '#fecaca' : t.kind === 'orange' ? '#fed7aa' : '#fef9c3';
      for (const [fx, fy] of [
        [-20, -36],
        [12, -32],
        [-2, -52],
      ]) {
        ctx.fillStyle = outline;
        ctx.fillRect(fx - 2, fy - 2, 12, 12);
        ctx.fillStyle = fCol;
        ctx.fillRect(fx, fy, 8, 8);
        ctx.fillStyle = fHi;
        ctx.fillRect(fx + 1, fy + 1, 3, 3);
      }
    }
  }

  // Pixel HP bar when chopped
  if (t.hp < t.maxHp) {
    const ratio = Math.max(0, t.hp / t.maxHp);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(-22, 18, 44, 8);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(-20, 20, Math.round(40 * ratio), 4);
  }

  ctx.restore();
}

function drawPixelFence(ctx: CanvasRenderingContext2D) {
  const { x, y, w, h } = GARDEN_BOUNDS;
  const postGap = 64;
  const drawPost = (fx: number, fy: number) => {
    ctx.fillStyle = '#2a160a';
    ctx.fillRect(fx - 6, fy - 14, 12, 22);
    ctx.fillStyle = '#92400e';
    ctx.fillRect(fx - 4, fy - 12, 8, 18);
    ctx.fillStyle = '#d97706';
    ctx.fillRect(fx - 4, fy - 12, 8, 4);
  };

  // Top & Bottom rails
  ctx.fillStyle = '#2a160a';
  ctx.fillRect(x, y - 6, w, 12);
  ctx.fillStyle = '#b45309';
  ctx.fillRect(x, y - 4, w, 4);
  ctx.fillRect(x, y + 2, w, 2);

  // Leave a gate opening on bottom center-right and right center for easy walking
  const gateBottomX = x + Math.floor(w * 0.44);
  const gateRightY = y + Math.floor(h * 0.45);

  ctx.fillStyle = '#2a160a';
  ctx.fillRect(x, y + h - 6, gateBottomX - x, 12);
  ctx.fillRect(gateBottomX + 110, y + h - 6, x + w - (gateBottomX + 110), 12);
  ctx.fillStyle = '#b45309';
  ctx.fillRect(x, y + h - 4, gateBottomX - x, 4);
  ctx.fillRect(gateBottomX + 110, y + h - 4, x + w - (gateBottomX + 110), 4);

  // Left & Right rails
  ctx.fillStyle = '#2a160a';
  ctx.fillRect(x - 4, y, 8, h);
  ctx.fillStyle = '#b45309';
  ctx.fillRect(x - 2, y, 4, h);

  ctx.fillStyle = '#2a160a';
  ctx.fillRect(x + w - 4, y, 8, gateRightY - y);
  ctx.fillRect(x + w - 4, gateRightY + 110, 8, y + h - (gateRightY + 110));
  ctx.fillStyle = '#b45309';
  ctx.fillRect(x + w - 2, y, 4, gateRightY - y);
  ctx.fillRect(x + w - 2, gateRightY + 110, 4, y + h - (gateRightY + 110));

  for (let fx = x; fx <= x + w; fx += postGap) {
    drawPost(fx, y);
    if (fx < gateBottomX || fx > gateBottomX + 110) {
      drawPost(fx, y + h);
    }
  }
  for (let fy = y + postGap; fy < y + h; fy += postGap) {
    drawPost(x, fy);
    if (fy < gateRightY || fy > gateRightY + 110) {
      drawPost(x + w, fy);
    }
  }
}

export function renderGameWorld(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  state: RenderState
) {
  const atlas = getPixelAtlas();
  const camX = px(Math.max(0, Math.min(WORLD_WIDTH - width, state.playerX - width / 2)));
  const camY = px(Math.max(0, Math.min(WORLD_HEIGHT - height, state.playerY - height / 2)));
  const isNight = state.timeOfDay >= 1170 || state.timeOfDay < 340;
  const waterFrame = Math.floor(state.frameTime * 2) % 2;

  ctx.save();
  ctx.imageSmoothingEnabled = false;

  // Base meadow green
  ctx.fillStyle = '#4e9141';
  ctx.fillRect(0, 0, width, height);

  ctx.translate(-camX, -camY);

  // Tiled 64x64 Pixel Grass Meadow (32x32 logical scaled 2x)
  const grassStep = 64;
  const startGX = Math.floor(camX / grassStep) * grassStep;
  const startGY = Math.floor(camY / grassStep) * grassStep;
  for (let gx = startGX; gx < camX + width + grassStep; gx += grassStep) {
    for (let gy = startGY; gy < camY + height + grassStep; gy += grassStep) {
      const hash = Math.abs((gx * 7 + gy * 13) / grassStep) % 11;
      const tile = hash === 0 ? atlas.grassFlower : ((gx / grassStep + gy / grassStep) & 1) === 0 ? atlas.grassA : atlas.grassB;
      ctx.drawImage(tile, gx, gy, grassStep, grassStep);
    }
  }

  // Pixel Cobblestone & Dirt Roads
  const roadTileSize = 32;
  for (const r of ROADS) {
    if (r.x + r.w < camX - 64 || r.x > camX + width + 64 || r.y + r.h < camY - 64 || r.y > camY + height + 64) continue;
    const tile = r.style === 'avenue' ? atlas.roadAvenue : atlas.roadDirt;
    const borderCol = r.style === 'avenue' ? '#6d5e3a' : '#5e4522';
    ctx.fillStyle = borderCol;
    ctx.fillRect(px(r.x - 4), px(r.y - 4), px(r.w + 8), px(r.h + 8));

    const rx0 = Math.max(r.x, Math.floor((camX - roadTileSize) / roadTileSize) * roadTileSize);
    const ry0 = Math.max(r.y, Math.floor((camY - roadTileSize) / roadTileSize) * roadTileSize);
    const rx1 = Math.min(r.x + r.w, camX + width + roadTileSize);
    const ry1 = Math.min(r.y + r.h, camY + height + roadTileSize);
    for (let tx = rx0; tx < rx1; tx += roadTileSize) {
      for (let ty = ry0; ty < ry1; ty += roadTileSize) {
        const dw = Math.min(roadTileSize, r.x + r.w - tx);
        const dh = Math.min(roadTileSize, r.y + r.h - ty);
        ctx.drawImage(tile, 0, 0, (dw / roadTileSize) * 16, (dh / roadTileSize) * 16, px(tx), px(ty), px(dw), px(dh));
      }
    }
  }

  // Pixel Animated Water Bodies (River + Blue Lake)
  const waterTileSize = 32;
  for (const w of WATER_BODIES) {
    if (w.x + w.w < camX - 64 || w.x > camX + width + 64 || w.y + w.h < camY - 64 || w.y > camY + height + 64) continue;
    // Sandy pixel bank border
    ctx.fillStyle = '#c8b17b';
    ctx.fillRect(px(w.x - 6), px(w.y - 6), px(w.w + 12), px(w.h + 12));
    ctx.fillStyle = '#074870';
    ctx.fillRect(px(w.x - 2), px(w.y - 2), px(w.w + 4), px(w.h + 4));

    const tile = w.kind === 'lake' ? (waterFrame === 0 ? atlas.lakeA : atlas.lakeB) : waterFrame === 0 ? atlas.waterA : atlas.waterB;
    const wx0 = Math.max(w.x, Math.floor((camX - waterTileSize) / waterTileSize) * waterTileSize);
    const wy0 = Math.max(w.y, Math.floor((camY - waterTileSize) / waterTileSize) * waterTileSize);
    const wx1 = Math.min(w.x + w.w, camX + width + waterTileSize);
    const wy1 = Math.min(w.y + w.h, camY + height + waterTileSize);
    for (let tx = wx0; tx < wx1; tx += waterTileSize) {
      for (let ty = wy0; ty < wy1; ty += waterTileSize) {
        const dw = Math.min(waterTileSize, w.x + w.w - tx);
        const dh = Math.min(waterTileSize, w.y + w.h - ty);
        ctx.drawImage(tile, 0, 0, (dw / waterTileSize) * 16, (dh / waterTileSize) * 16, px(tx), px(ty), px(dw), px(dh));
      }
    }
  }

  // Pixel Wooden Bridges
  for (const br of BRIDGES) {
    ctx.fillStyle = '#261408';
    ctx.fillRect(px(br.x - 4), px(br.y - 6), px(br.w + 8), px(br.h + 12));
    for (let tx = br.x; tx < br.x + br.w; tx += 32) {
      const dw = Math.min(32, br.x + br.w - tx);
      ctx.drawImage(atlas.woodPlank, 0, 0, (dw / 32) * 16, 16, px(tx), px(br.y), px(dw), px(br.h));
    }
    // Wooden guard rails
    ctx.fillStyle = '#d97706';
    ctx.fillRect(px(br.x), px(br.y - 4), px(br.w), 6);
    ctx.fillRect(px(br.x), px(br.y + br.h - 2), px(br.w), 6);
  }

  // Player Private Garden Zone + Pixel Fence
  ctx.fillStyle = 'rgba(245, 226, 178, 0.1)';
  ctx.fillRect(GARDEN_BOUNDS.x, GARDEN_BOUNDS.y, GARDEN_BOUNDS.w, GARDEN_BOUNDS.h);
  drawPixelFence(ctx);
  drawPixelBox(ctx, GARDEN_BOUNDS.x + 20, GARDEN_BOUNDS.y + 12, 236, 22, 'rgba(30, 20, 12, 0.88)', '#d97706', 2);
  ctx.fillStyle = '#fef3c7';
  ctx.font = '700 10px "JetBrains Mono", monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('PRIVATE GARDEN (OWNER ONLY)', GARDEN_BOUNDS.x + 30, GARDEN_BOUNDS.y + 23);

  // Pixel Garden Soil Plots & Crops
  for (const plot of state.gardenPlots) {
    drawGardenPlot(ctx, atlas, plot, plot.id === state.targetPlotId, state.frameTime);
  }

  // Pixel Water Well
  drawPixelShadow(ctx, WATER_WELL.x, WATER_WELL.y + 26, 30, 8);
  ctx.drawImage(atlas.well, px(WATER_WELL.x - 36), px(WATER_WELL.y - 46), 72, 78);
  drawPixelBox(ctx, WATER_WELL.x - 52, WATER_WELL.y + 34, 104, 18, 'rgba(15, 25, 19, 0.88)', '#38bdf8', 2);
  ctx.fillStyle = '#e0f2fe';
  ctx.font = '700 10px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('Water Well [E]', WATER_WELL.x, WATER_WELL.y + 43);

  // Pixel Shipping Bin
  drawPixelShadow(ctx, SHIPPING_BIN.x + SHIPPING_BIN.w / 2, SHIPPING_BIN.y + SHIPPING_BIN.h + 2, 32, 8);
  ctx.drawImage(atlas.shippingBin, px(SHIPPING_BIN.x - 6), px(SHIPPING_BIN.y - 6), 66, 54);
  drawPixelBox(ctx, SHIPPING_BIN.x - 22, SHIPPING_BIN.y - 26, 98, 18, 'rgba(15, 25, 19, 0.88)', '#f59e0b', 2);
  ctx.fillStyle = '#fef3c7';
  ctx.fillText('Sell Crate [E]', SHIPPING_BIN.x + SHIPPING_BIN.w / 2, SHIPPING_BIN.y - 17);

  // Pixel Resource Nodes (Stones & Branches)
  for (const node of state.resources) {
    if (node.regrowTimer > 0) continue;
    if (node.x < camX - 64 || node.x > camX + width + 64 || node.y < camY - 64 || node.y > camY + height + 64) continue;
    drawPixelShadow(ctx, node.x, node.y + 12, 20, 6);
    const sprite = node.kind === 'stone' ? atlas.stone : atlas.branch;
    ctx.drawImage(sprite, px(node.x - 24), px(node.y - 20), 48, 42);
  }

  // Pixel Buildings
  for (const b of BUILDINGS) {
    if (b.x + b.w < camX - 96 || b.x > camX + width + 96 || b.y + b.h < camY - 96 || b.y > camY + height + 96) continue;
    const isNear = state.nearbyTarget?.kind === 'building' && state.nearbyTarget.building.id === b.id;
    drawPixelBuilding(ctx, b, isNight, isNear);
  }

  // Pixel Trees
  for (const t of state.trees) {
    if (t.x < camX - 96 || t.x > camX + width + 96 || t.y < camY - 96 || t.y > camY + height + 120) continue;
    drawPixelTree(ctx, atlas, t, state.frameTime);
  }

  // NPCs
  for (const npc of NPCS) {
    if (npc.x < camX - 80 || npc.x > camX + width + 80 || npc.y < camY - 80 || npc.y > camY + height + 80) continue;
    const isNear = state.nearbyTarget?.kind === 'npc' && state.nearbyTarget.npc.id === npc.id;
    drawCharacterSprite(
      ctx,
      npc.x,
      npc.y,
      'down',
      'idle',
      state.frameTime,
      npc.shirtColor,
      npc.hatColor,
      npc.hairColor,
      '#f2c8a2',
      npc.name,
      isNear ? '[T] Talk (AI)' : undefined
    );
  }

  // Remote Multiplayer Players (visible in public areas)
  for (const rp of state.remotePlayers) {
    if (rp.inPrivateGarden) continue;
    if (rp.x < camX - 80 || rp.x > camX + width + 80 || rp.y < camY - 80 || rp.y > camY + height + 80) continue;
    const charMeta = CHARACTERS.find((c) => c.id === rp.characterId) || CHARACTERS[0];
    drawCharacterSprite(
      ctx,
      rp.x,
      rp.y,
      rp.dir,
      rp.anim,
      state.frameTime,
      charMeta.shirt,
      charMeta.hat,
      charMeta.hair,
      charMeta.skin,
      `${rp.displayName} Lv.${rp.level}`
    );
    const bubble = state.chatBubbles[rp.uid];
    if (bubble && bubble.expiresAt > Date.now()) {
      ctx.font = '700 10px "JetBrains Mono", monospace';
      const bw = Math.min(210, Math.ceil(ctx.measureText(bubble.text).width) + 18);
      drawPixelBox(ctx, rp.x - bw / 2, rp.y - 88, bw, 22, '#f8fafc', '#1e293b', 2);
      ctx.fillStyle = '#0f172a';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(bubble.text.slice(0, 32), px(rp.x), px(rp.y - 77));
    }
  }

  // Local Player
  const localChar = CHARACTERS.find((c) => c.id === state.characterId) || CHARACTERS[0];
  drawCharacterSprite(
    ctx,
    state.playerX,
    state.playerY,
    state.playerDir,
    state.playerAnim,
    state.frameTime,
    localChar.shirt,
    localChar.hat,
    localChar.hair,
    localChar.skin,
    `${state.displayName} Lv.${state.level}`
  );

  // Local chat bubble
  const myBubble = state.chatBubbles['__local__'];
  if (myBubble && myBubble.expiresAt > Date.now()) {
    ctx.font = '700 10px "JetBrains Mono", monospace';
    const bw = Math.min(210, Math.ceil(ctx.measureText(myBubble.text).width) + 18);
    drawPixelBox(ctx, state.playerX - bw / 2, state.playerY - 88, bw, 22, '#fef9c3', '#451a03', 2);
    ctx.fillStyle = '#1e293b';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(myBubble.text.slice(0, 32), px(state.playerX), px(state.playerY - 77));
  }

  // Square Pixel Particles (leaves, water droplets, soil crumbs)
  for (const p of state.particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    const sz = Math.max(3, px(p.size * 1.8));
    ctx.fillRect(px(p.x - sz / 2), px(p.y - sz / 2), sz, sz);
  }
  ctx.globalAlpha = 1;

  // Pixel-crisp Floating XP / Coin / Vocab texts
  for (const ft of state.floatingTexts) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, ft.life);
    ctx.font = '700 12px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#0f172a';
    ctx.fillText(ft.text, px(ft.x + 2), px(ft.y + 2));
    ctx.fillStyle = ft.color;
    ctx.fillText(ft.text, px(ft.x), px(ft.y));
    ctx.restore();
  }

  ctx.restore();

  // Pixel Raindrops (Screen Space)
  if (state.weather === 'rainy') {
    ctx.fillStyle = 'rgba(186, 230, 253, 0.55)';
    for (let i = 0; i < 70; i++) {
      const rx = px((i * 197 + state.frameTime * 280) % width);
      const ry = px((i * 313 + state.frameTime * 540) % height);
      ctx.fillRect(rx, ry, 2, 6);
      ctx.fillRect(rx - 2, ry + 6, 2, 6);
    }
  }

  // Day/Night Ambient Lighting Overlay
  let overlayColor = '';
  const t = state.timeOfDay;
  if (t < 330 || t >= 1230) {
    overlayColor = 'rgba(10, 18, 42, 0.5)';
  } else if (t >= 330 && t < 440) {
    const k = 1 - (t - 330) / 110;
    overlayColor = `rgba(249, 168, 112, ${(0.22 * k).toFixed(3)})`;
  } else if (t >= 1060 && t < 1230) {
    const k = (t - 1060) / 170;
    overlayColor = `rgba(180, 75, 45, ${(0.26 * (1 - Math.abs(k - 0.4))).toFixed(3)})`;
  }
  if (overlayColor) {
    ctx.fillStyle = overlayColor;
    ctx.fillRect(0, 0, width, height);
  }
}

export function renderMinimap(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  playerX: number,
  playerY: number,
  remotePlayers: RemotePlayer[]
) {
  ctx.imageSmoothingEnabled = false;
  const sx = w / WORLD_WIDTH;
  const sy = h / WORLD_HEIGHT;

  // Pixel meadow base with subtle checker
  ctx.fillStyle = '#2d5a36';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#33643d';
  for (let gx = 0; gx < w; gx += 16) {
    for (let gy = 0; gy < h; gy += 16) {
      if (((gx + gy) / 16) % 2 === 0) ctx.fillRect(gx, gy, 16, 16);
    }
  }

  // Roads
  ctx.fillStyle = '#c2b280';
  for (const r of ROADS) {
    ctx.fillRect(px(r.x * sx), px(r.y * sy), Math.max(2, px(r.w * sx)), Math.max(2, px(r.h * sy)));
  }

  // Water
  ctx.fillStyle = '#0ea5e9';
  for (const wb of WATER_BODIES) {
    ctx.fillRect(px(wb.x * sx), px(wb.y * sy), px(wb.w * sx), px(wb.h * sy));
  }

  // Bridges
  ctx.fillStyle = '#92400e';
  for (const br of BRIDGES) {
    ctx.fillRect(px(br.x * sx), px(br.y * sy), Math.max(2, px(br.w * sx)), Math.max(2, px(br.h * sy)));
  }

  // Garden zone
  ctx.fillStyle = 'rgba(253, 224, 71, 0.16)';
  ctx.fillRect(px(GARDEN_BOUNDS.x * sx), px(GARDEN_BOUNDS.y * sy), px(GARDEN_BOUNDS.w * sx), px(GARDEN_BOUNDS.h * sy));
  ctx.strokeStyle = '#fde047';
  ctx.lineWidth = 1;
  ctx.strokeRect(
    px(GARDEN_BOUNDS.x * sx) + 0.5,
    px(GARDEN_BOUNDS.y * sy) + 0.5,
    px(GARDEN_BOUNDS.w * sx),
    px(GARDEN_BOUNDS.h * sy)
  );

  // Buildings (crisp pixel squares)
  for (const b of BUILDINGS) {
    ctx.fillStyle = '#141e18';
    ctx.fillRect(px(b.x * sx) - 1, px(b.y * sy) - 1, Math.max(4, px(b.w * sx)) + 2, Math.max(4, px(b.h * sy)) + 2);
    ctx.fillStyle =
      b.kind === 'player_house'
        ? '#f59e0b'
        : b.kind === 'shop'
          ? '#10b981'
          : b.kind === 'english_house'
            ? '#ec4899'
            : '#cbd5e1';
    ctx.fillRect(px(b.x * sx), px(b.y * sy), Math.max(4, px(b.w * sx)), Math.max(4, px(b.h * sy)));
  }

  // Remote Players (square pixel markers: sky blue public, violet private Homestead)
  for (const rp of remotePlayers) {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(px(rp.x * sx) - 3, px(rp.y * sy) - 3, 6, 6);
    ctx.fillStyle = rp.inPrivateGarden ? '#a78bfa' : '#38bdf8';
    ctx.fillRect(px(rp.x * sx) - 2, px(rp.y * sy) - 2, 4, 4);
  }

  // Local Player (crisp red-outlined white pixel marker)
  const lx = px(playerX * sx);
  const ly = px(playerY * sy);
  ctx.fillStyle = '#ef4444';
  ctx.fillRect(lx - 4, ly - 4, 8, 8);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(lx - 2, ly - 2, 4, 4);
}
