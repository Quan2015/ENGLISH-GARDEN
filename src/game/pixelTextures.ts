import { CropId } from '../types/game';

/**
 * Hand-crafted 16-bit pixel-art texture & sprite generator.
 * All canvases are rendered at low logical resolution and stamped with
 * imageSmoothingEnabled = false for razor-sharp retro pixels.
 */

export function makePixelCanvas(
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D) => void
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  draw(ctx);
  return canvas;
}

export function drawMatrix(
  ctx: CanvasRenderingContext2D,
  rows: string[],
  palette: Record<string, string>,
  offsetX = 0,
  offsetY = 0
) {
  for (let y = 0; y < rows.length; y++) {
    const row = rows[y];
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch === '.' || ch === ' ') continue;
      const color = palette[ch];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(offsetX + x, offsetY + y, 1, 1);
    }
  }
}

export interface PixelTextureAtlas {
  grassA: HTMLCanvasElement;
  grassB: HTMLCanvasElement;
  grassFlower: HTMLCanvasElement;
  roadAvenue: HTMLCanvasElement;
  roadDirt: HTMLCanvasElement;
  waterA: HTMLCanvasElement;
  waterB: HTMLCanvasElement;
  lakeA: HTMLCanvasElement;
  lakeB: HTMLCanvasElement;
  woodPlank: HTMLCanvasElement;
  soilUntilled: HTMLCanvasElement;
  soilDry: HTMLCanvasElement;
  soilWet: HTMLCanvasElement;
  soilLocked: HTMLCanvasElement;
  well: HTMLCanvasElement;
  shippingBin: HTMLCanvasElement;
  stone: HTMLCanvasElement;
  branch: HTMLCanvasElement;
  stump: HTMLCanvasElement;
  cropSeed: HTMLCanvasElement;
  cropSprout: HTMLCanvasElement;
  cropRipe: Record<CropId, HTMLCanvasElement>;
}

let cachedAtlas: PixelTextureAtlas | null = null;

function buildGrassTile(variant: 'a' | 'b' | 'flower'): HTMLCanvasElement {
  return makePixelCanvas(32, 32, (ctx) => {
    // Rich cozy meadow base
    ctx.fillStyle = '#4e9141';
    ctx.fillRect(0, 0, 32, 32);

    // Subtle dithered checker moss patches
    const light = '#5ca34b';
    const mid = '#47863b';
    const dark = '#356b2e';

    const patches =
      variant === 'a'
        ? [[2, 4, 6, 4], [18, 12, 8, 4], [6, 22, 6, 4], [22, 26, 6, 3]]
        : [[10, 3, 7, 4], [2, 16, 6, 4], [19, 19, 8, 4], [12, 27, 6, 3]];

    for (const [px, py, pw, ph] of patches) {
      ctx.fillStyle = light;
      ctx.fillRect(px, py, pw, ph);
      ctx.fillStyle = '#65ae53';
      ctx.fillRect(px + 1, py + 1, pw - 2, 1);
    }

    // Little grass blades (pixel V-tufts)
    const tufts =
      variant === 'a'
        ? [[5, 9], [20, 6], [13, 18], [27, 22], [4, 28]]
        : variant === 'b'
          ? [[9, 6], [24, 10], [4, 20], [18, 25], [28, 3]]
          : [[6, 12], [22, 8], [14, 26]];

    for (const [tx, ty] of tufts) {
      ctx.fillStyle = dark;
      ctx.fillRect(tx, ty + 1, 1, 2);
      ctx.fillRect(tx + 2, ty + 1, 1, 2);
      ctx.fillStyle = mid;
      ctx.fillRect(tx + 1, ty, 1, 3);
      ctx.fillStyle = '#73bd5f';
      ctx.fillRect(tx, ty, 1, 1);
    }

    if (variant === 'flower') {
      // Tiny white daisy
      ctx.fillStyle = '#fef9c3';
      ctx.fillRect(9, 7, 1, 3);
      ctx.fillRect(8, 8, 3, 1);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(9, 8, 1, 1);

      // Tiny pink meadow flower
      ctx.fillStyle = '#f9a8d4';
      ctx.fillRect(23, 21, 1, 3);
      ctx.fillRect(22, 22, 3, 1);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(23, 22, 1, 1);

      // Tiny buttercup
      ctx.fillStyle = '#fde047';
      ctx.fillRect(15, 14, 2, 2);
      ctx.fillStyle = '#ca8a04';
      ctx.fillRect(16, 15, 1, 1);
    }

    // Fine pixel grain specks
    ctx.fillStyle = '#3f7835';
    ctx.fillRect(1, 1, 1, 1);
    ctx.fillRect(16, 11, 1, 1);
    ctx.fillRect(29, 15, 1, 1);
    ctx.fillRect(11, 29, 1, 1);
  });
}

function buildRoadTile(style: 'avenue' | 'dirt'): HTMLCanvasElement {
  return makePixelCanvas(16, 16, (ctx) => {
    if (style === 'avenue') {
      // Warm village cobblestone
      ctx.fillStyle = '#a89668';
      ctx.fillRect(0, 0, 16, 16);

      const stones = [
        [1, 1, 6, 4],
        [8, 1, 7, 4],
        [0, 6, 4, 4],
        [5, 6, 6, 4],
        [12, 6, 4, 4],
        [1, 11, 7, 4],
        [9, 11, 6, 4],
      ];
      for (const [sx, sy, sw, sh] of stones) {
        ctx.fillStyle = '#c9b885';
        ctx.fillRect(sx, sy, sw, sh);
        ctx.fillStyle = '#dcd0a2';
        ctx.fillRect(sx + 1, sy, sw - 2, 1);
        ctx.fillStyle = '#8d7b52';
        ctx.fillRect(sx, sy + sh - 1, sw, 1);
      }
      ctx.fillStyle = '#99875c';
      ctx.fillRect(3, 2, 1, 1);
      ctx.fillRect(11, 8, 1, 1);
      ctx.fillRect(5, 13, 1, 1);
    } else {
      // Packed sandy earth trail
      ctx.fillStyle = '#a88754';
      ctx.fillRect(0, 0, 16, 16);
      ctx.fillStyle = '#b99966';
      ctx.fillRect(1, 2, 5, 3);
      ctx.fillRect(9, 7, 6, 3);
      ctx.fillRect(2, 11, 6, 3);
      ctx.fillStyle = '#8c6d3e';
      ctx.fillRect(7, 1, 2, 1);
      ctx.fillRect(3, 7, 2, 2);
      ctx.fillRect(12, 12, 2, 1);
      ctx.fillStyle = '#cbb082';
      ctx.fillRect(2, 3, 1, 1);
      ctx.fillRect(10, 8, 1, 1);
      ctx.fillRect(4, 12, 1, 1);
    }
  });
}

function buildWaterTile(kind: 'river' | 'lake', frame: 0 | 1): HTMLCanvasElement {
  return makePixelCanvas(16, 16, (ctx) => {
    ctx.fillStyle = kind === 'lake' ? '#0b74b8' : '#1490d1';
    ctx.fillRect(0, 0, 16, 16);

    // Deeper horizontal bands
    ctx.fillStyle = kind === 'lake' ? '#095f99' : '#0f7ebd';
    ctx.fillRect(0, frame === 0 ? 4 : 6, 16, 3);
    ctx.fillRect(0, frame === 0 ? 12 : 14, 16, 2);

    // Pixel ripple crests
    const ox = frame === 0 ? 0 : 4;
    ctx.fillStyle = '#7dd3fc';
    ctx.fillRect((2 + ox) % 16, 3, 4, 1);
    ctx.fillRect((10 + ox) % 16, 9, 5, 1);
    ctx.fillStyle = '#e0f2fe';
    ctx.fillRect((3 + ox) % 16, 3, 2, 1);
    ctx.fillRect((12 + ox) % 16, 9, 2, 1);

    // Subtle twinkle speck
    ctx.fillStyle = '#bae6fd';
    ctx.fillRect(frame === 0 ? 7 : 13, frame === 0 ? 13 : 5, 1, 1);
  });
}

function buildWoodPlankTile(): HTMLCanvasElement {
  return makePixelCanvas(16, 16, (ctx) => {
    ctx.fillStyle = '#8b4e1e';
    ctx.fillRect(0, 0, 16, 16);
    for (let x = 0; x < 16; x += 4) {
      ctx.fillStyle = x % 8 === 0 ? '#a4622b' : '#965724';
      ctx.fillRect(x, 0, 3, 16);
      ctx.fillStyle = '#b97538';
      ctx.fillRect(x, 0, 1, 16);
      ctx.fillStyle = '#572d0e';
      ctx.fillRect(x + 3, 0, 1, 16);
      // Iron nail pixels
      ctx.fillStyle = '#3b200a';
      ctx.fillRect(x + 1, 2, 1, 1);
      ctx.fillRect(x + 1, 13, 1, 1);
    }
  });
}

function buildSoilTile(mode: 'untilled' | 'dry' | 'wet' | 'locked'): HTMLCanvasElement {
  return makePixelCanvas(17, 17, (ctx) => {
    if (mode === 'locked') {
      ctx.fillStyle = '#407439';
      ctx.fillRect(0, 0, 17, 17);
      // Dashed border pixels
      ctx.fillStyle = '#86b57d';
      for (let i = 1; i < 16; i += 2) {
        ctx.fillRect(i, 0, 1, 1);
        ctx.fillRect(i, 16, 1, 1);
        ctx.fillRect(0, i, 1, 1);
        ctx.fillRect(16, i, 1, 1);
      }
      // Corner wooden stakes
      ctx.fillStyle = '#6b4226';
      ctx.fillRect(0, 0, 2, 2);
      ctx.fillRect(15, 0, 2, 2);
      ctx.fillRect(0, 15, 2, 2);
      ctx.fillRect(15, 15, 2, 2);
      // Crisp pixel padlock in center
      const lockRows = [
        '..###..',
        '.#...#.',
        '.#...#.',
        '#######',
        '#GGGGG#',
        '#GGKGG#',
        '#GGKGG#',
        '#######',
      ];
      drawMatrix(
        ctx,
        lockRows,
        {
          '#': '#2f2923',
          G: '#cbd5e1',
          K: '#475569',
        },
        5,
        4
      );
      return;
    }

    if (mode === 'untilled') {
      ctx.fillStyle = '#639e4c';
      ctx.fillRect(0, 0, 17, 17);
      ctx.fillStyle = '#73b058';
      ctx.fillRect(2, 2, 13, 13);
      ctx.fillStyle = '#4d823a';
      ctx.fillRect(0, 0, 17, 1);
      ctx.fillRect(0, 16, 17, 1);
      ctx.fillRect(0, 0, 1, 17);
      ctx.fillRect(16, 0, 1, 17);
      // Small grass specks
      ctx.fillStyle = '#4c8039';
      ctx.fillRect(4, 5, 2, 1);
      ctx.fillRect(11, 10, 2, 1);
      ctx.fillRect(6, 12, 1, 2);
      return;
    }

    const base = mode === 'wet' ? '#4a2b14' : '#85562f';
    const furrow = mode === 'wet' ? '#2e190b' : '#5e391b';
    const ridge = mode === 'wet' ? '#5e391d' : '#9c6b40';
    const edge = mode === 'wet' ? '#241308' : '#4a2b14';

    ctx.fillStyle = base;
    ctx.fillRect(0, 0, 17, 17);

    // Outer pixel soil lip
    ctx.fillStyle = edge;
    ctx.fillRect(0, 0, 17, 1);
    ctx.fillRect(0, 16, 17, 1);
    ctx.fillRect(0, 0, 1, 17);
    ctx.fillRect(16, 0, 1, 17);

    // Crisp horizontal hoed furrows
    for (const ry of [3, 7, 11, 14]) {
      ctx.fillStyle = furrow;
      ctx.fillRect(2, ry, 13, 1);
      ctx.fillStyle = ridge;
      ctx.fillRect(2, ry - 1, 13, 1);
    }

    // Little pebble/moisture crumb pixels
    ctx.fillStyle = mode === 'wet' ? '#6d98ba' : '#b28356';
    ctx.fillRect(4, 4, 1, 1);
    ctx.fillRect(12, 9, 1, 1);
    ctx.fillRect(7, 12, 1, 1);
  });
}

function buildWellSprite(): HTMLCanvasElement {
  return makePixelCanvas(24, 26, (ctx) => {
    const pal: Record<string, string> = {
      O: '#1f1b16',
      R: '#9c4221',
      r: '#c05621',
      h: '#dd6b20',
      W: '#744210',
      w: '#975a16',
      S: '#64748b',
      s: '#94a3b8',
      l: '#cbd5e1',
      B: '#0284c7',
      b: '#38bdf8',
      c: '#e0f2fe',
    };
    const rows = [
      '........OOOOOOOO........',
      '......OORrrrrrrROO......',
      '....OORrhhrrrrhhRROO....',
      '...ORrrrrRRRRrrrrrrRO...',
      '..ORrhhRRRRRRRRhhrrrRO..',
      '..OOOOOOOOOOOOOOOOOOOO..',
      '...OWw............wWO...',
      '...OWw...OOOOOO...wWO...',
      '...OWw..O..WW..O..wWO...',
      '...OWw.....WW.....wWO...',
      '...OWw............wWO...',
      '....OO.OOSSSSSSOO.OO....',
      '....OOSssllllssSSSOO....',
      '...OSsllBBBBBBBBllsSO...',
      '...OSsBBbbccbbbbBBsSO...',
      '...OSsBBbbbbbbbbBBsSO...',
      '...OSsBBBBBBBBBBBBsSO...',
      '...OSSSSssSSSSssSSSSO...',
      '...OSssSSSssSSSssSSSO...',
      '...OSSSSssSSSSssSSSSO...',
      '....OSSSSSSSSSSSSSSO....',
      '.....OOOOOOOOOOOOOO.....',
    ];
    drawMatrix(ctx, rows, pal, 0, 2);
  });
}

function buildShippingBinSprite(): HTMLCanvasElement {
  return makePixelCanvas(22, 18, (ctx) => {
    const pal: Record<string, string> = {
      O: '#261408',
      L: '#d97706',
      l: '#f59e0b',
      W: '#92400e',
      w: '#b45309',
      d: '#78350f',
      M: '#94a3b8',
      m: '#cbd5e1',
      G: '#fde047',
    };
    const rows = [
      '.OOOOOOOOOOOOOOOOOOOO.',
      'OLLLLLLLLLLLLLLLLLLLLО',
      'OllllllllllllllllllllO',
      'OWWWWWWWWWWWWWWWWWWWWO',
      'OwwwwwwwwwwwwwwwwwwwwO',
      'OwwwwwwwwmGGmwwwwwwwwO',
      'OddddddddOMMOddddddddO',
      'OWWWWWWWWddddWWWWWWWWO',
      'OwwwwwwwwwwwwwwwwwwwwO',
      'OwwwwwwwwwwwwwwwwwwwwO',
      'OddddddddddddddddddddO',
      'OWWWWWWWWWWWWWWWWWWWWO',
      'OwwwwwwwwwwwwwwwwwwwwO',
      'OMdWWWWWWWWWWWWWWWWdMO',
      'OmmWWWWWWWWWWWWWWWWmmO',
      'OddddddddddddddddddddO',
      '.OOOOOOOOOOOOOOOOOOOO.',
    ];
    // Fix stray Cyrillic O just in case -> replace with ASCII O in draw
    const cleanRows = rows.map((r) => r.replace(/О/g, 'O'));
    drawMatrix(ctx, cleanRows, pal, 0, 1);
  });
}

function buildStoneSprite(): HTMLCanvasElement {
  return makePixelCanvas(16, 14, (ctx) => {
    const rows = [
      '......OOOOO.....',
      '....OOllsssOO...',
      '...OlllssssssO..',
      '..OllsssssssssO.',
      '.OOlssssddssssOO',
      '.OsssssdddsssssO',
      'OssssssddssssssO',
      'OssddddddddssssO',
      'OsddddddddddddsO',
      '.OddddddddddddO.',
      '..OOOOOOOOOOOO..',
    ];
    drawMatrix(
      ctx,
      rows,
      {
        O: '#1f2937',
        l: '#cbd5e1',
        s: '#94a3b8',
        d: '#475569',
      },
      0,
      2
    );
  });
}

function buildBranchSprite(): HTMLCanvasElement {
  return makePixelCanvas(16, 14, (ctx) => {
    const rows = [
      '..........GG....',
      '.........GggG...',
      '....OO...OggO...',
      '...ObwO.ObwOO...',
      '..ObwwOObwOO....',
      '...OObwwbOO.....',
      '....OObwOO......',
      '...ObwOObwO.....',
      '..ObwO..ObwO....',
      '..OOO....OOO....',
    ];
    drawMatrix(
      ctx,
      rows,
      {
        O: '#2a160a',
        b: '#7c4319',
        w: '#a86532',
        G: '#166534',
        g: '#4ade80',
      },
      0,
      2
    );
  });
}

function buildStumpSprite(): HTMLCanvasElement {
  return makePixelCanvas(16, 12, (ctx) => {
    const rows = [
      '....OOOOOOOO....',
      '..OOTTTTTTTTOO..',
      '.OOTttlltttTTOO.',
      '.OOTTTttttTTTOO.',
      '.OOBBBBBBBBBBOO.',
      '.OBbbBBbbBBbbBO.',
      'OBBbbBBbbBBbbBBO',
      'OOBBBBBBBBBBBBOO',
      '..OOOOOOOOOOOO..',
    ];
    drawMatrix(
      ctx,
      rows,
      {
        O: '#261408',
        T: '#d6a468',
        t: '#b88346',
        l: '#f0c890',
        B: '#6b3b18',
        b: '#874c20',
      },
      0,
      2
    );
  });
}

function buildCropSeedSprite(): HTMLCanvasElement {
  return makePixelCanvas(16, 16, (ctx) => {
    ctx.fillStyle = '#fef3c7';
    ctx.fillRect(4, 9, 2, 2);
    ctx.fillRect(8, 6, 2, 2);
    ctx.fillRect(11, 10, 2, 2);
    ctx.fillStyle = '#d97706';
    ctx.fillRect(5, 10, 1, 1);
    ctx.fillRect(9, 7, 1, 1);
    ctx.fillRect(12, 11, 1, 1);
  });
}

function buildCropSproutSprite(): HTMLCanvasElement {
  return makePixelCanvas(16, 16, (ctx) => {
    const rows = [
      '...OOO...OOO...',
      '..OggGO.OgllO..',
      '..OggggOggggO..',
      '...OOOOgOOOO...',
      '......OgO......',
      '......OgO......',
      '......OGO......',
      '.....OGGGO.....',
    ];
    drawMatrix(
      ctx,
      rows,
      {
        O: '#143819',
        G: '#16a34a',
        g: '#4ade80',
        l: '#bbf7d0',
      },
      1,
      6
    );
  });
}

function buildRipeCrops(): Record<CropId, HTMLCanvasElement> {
  const mk = (rows: string[], pal: Record<string, string>) =>
    makePixelCanvas(16, 16, (ctx) => {
      drawMatrix(ctx, rows, pal, 0, 0);
    });

  return {
    carrot: mk(
      [
        '......OOOO......',
        '.....OGggGO.....',
        '...OOGgGGgGOO...',
        '..OGgGOOOOgGGO..',
        '...OOOOOOOOOO...',
        '....OOhCCOO.....',
        '....OhCCCCO.....',
        '....OCcCCCO.....',
        '.....OCCCO......',
        '.....OcCCO......',
        '......OCO.......',
        '......OCO.......',
        '.......O........',
      ],
      { O: '#23150a', G: '#15803d', g: '#4ade80', C: '#f97316', h: '#fdba74', c: '#c2410c' }
    ),
    tomato: mk(
      [
        '......OOOO......',
        '.....OGggGO.....',
        '...OOGGggGGOO...',
        '...OOORrrROOO...',
        '..ORhRRRRRRrRO..',
        '.ORhRRRRRRRRrRO.',
        '.ORRRRRRRRRRrRO.',
        '.ORRRRRRRRRRrRO.',
        '..ORRRRRRRRrRO..',
        '..OORrrrrrrROO..',
        '...OORRRRRROO...',
        '....OOOOOOOO....',
      ],
      { O: '#27100f', G: '#15803d', g: '#4ade80', R: '#ef4444', h: '#fecaca', r: '#b91c1c' }
    ),
    potato: mk(
      [
        '.....OOOOOO.....',
        '...OOhPPPPPPO...',
        '..OhPPPPPPpPPO..',
        '..OPPPdPPPPPpO..',
        '.OPPPPPPPdPPpO..',
        '.OPPPpPPPPPPpO..',
        '.OPdPPPPpPPppO..',
        '..OPPPPPppppO...',
        '..OOpppppppOO...',
        '....OOOOOOOO....',
      ],
      { O: '#2b1c0e', P: '#d4a359', h: '#f0cfa0', p: '#a47134', d: '#6d451e' }
    ),
    corn: mk(
      [
        '......OOOO......',
        '.....OhYYYO.....',
        '....OYyYYyYO....',
        '....OYYyYYYO....',
        '...GOYhYYyYOG...',
        '..OGGOYYYYOGGO..',
        '..OgGOYYYYOGgO..',
        '..OGgOYYYYOgGO..',
        '...OGgOYYOgGO...',
        '...OGggOOggGO...',
        '....OOGGGGOO....',
        '.....OOOOOO.....',
      ],
      { O: '#1f230a', Y: '#facc15', h: '#fef08a', y: '#ca8a04', G: '#15803d', g: '#4ade80' }
    ),
    strawberry: mk(
      [
        '....OO.OO.OO....',
        '...OGgOGgOgGO...',
        '...OOGGGGGGGO...',
        '..OORhRRRRRrOO..',
        '.ORhRSRRRSRRrRO.',
        '.ORRRRRSRRRRRrO.',
        '.ORRRSRRRRSrrRO.',
        '..ORRRRRRRrRRO..',
        '...ORRSRrrRRO...',
        '....ORrrrrRO....',
        '.....OrrrrO.....',
        '......OOOO......',
      ],
      { O: '#2b0d14', G: '#15803d', g: '#4ade80', R: '#e11d48', h: '#fda4af', r: '#9f1239', S: '#fde047' }
    ),
    watermelon: mk(
      [
        '.....OOOOOO.....',
        '...OOGlggllOO...',
        '..OGglGGggGGgO..',
        '.OGglGGggGGgGgO.',
        '.OGgGGggGGgGgGO.',
        '.ODgGGddGGgGdDO.',
        '.ODgGGddGGgGdDO.',
        '.ODdGGddGGdGdDO.',
        '..ODdGddGGdDDO..',
        '...OODDDDDDOO...',
        '.....OOOOOO.....',
      ],
      { O: '#0f2314', G: '#16a34a', g: '#4ade80', l: '#86efac', D: '#14532d', d: '#0d3b1e' }
    ),
    pumpkin: mk(
      [
        '......OOOO......',
        '......OBbO......',
        '....OOBOOOOBO...',
        '..OOhPPpPPpPPOO.',
        '.OhPPpPPPPpPPpO.',
        '.OPPPpPPPPpPPpO.',
        '.OPPPpPPPPpPPpO.',
        '.OPPPpPPPPpPPpO.',
        '..OPppPPPPppPO..',
        '...OOppppppOO...',
        '.....OOOOOO.....',
      ],
      { O: '#291306', B: '#78350f', b: '#4ade80', P: '#f97316', h: '#fdba74', p: '#c2410c' }
    ),
    apple: mk(
      [
        '.......OOBOO....',
        '......OBOGgO....',
        '....OO.OOOO.....',
        '...ORhRROrROO...',
        '..ORhRRRRRrrRO..',
        '.ORhRRRRRRRRrRO.',
        '.ORRRRRRRRRRrRO.',
        '.ORRRRRRRRRRrRO.',
        '..ORRRRRRRRrRO..',
        '...OORRRRRROO...',
        '....OOO..OOO....',
      ],
      { O: '#28100f', B: '#78350f', G: '#15803d', g: '#4ade80', R: '#ef4444', h: '#fecaca', r: '#b91c1c' }
    ),
    orange: mk(
      [
        '.......OOOO.....',
        '......OGgGGO....',
        '....OOOOGGOO....',
        '...OhRRRRRRRO...',
        '..OhRRRRRRRRrO..',
        '.ORRRRRRRRRRrRO.',
        '.ORRRRRdRRRRrRO.',
        '.ORRRRRRRRRRrRO.',
        '..ORRRRRRRRRrO..',
        '...OORrrrrROO...',
        '....OOOOOOOO....',
      ],
      { O: '#291706', G: '#15803d', g: '#4ade80', R: '#fb923c', h: '#fed7aa', r: '#ea580c', d: '#c2410c' }
    ),
    banana: mk(
      [
        '........OOO.....',
        '.......OBbO.....',
        '......OYYYOO....',
        '.....OYhYYyYO...',
        '....OYhYYYYyYO..',
        '...OYhYYYYYyYO..',
        '...OYYYYYyyYOO..',
        '..OYYYYyyyYO....',
        '..OYYyyyyOO.....',
        '..OBBBOOO.......',
        '...OOO..........',
      ],
      { O: '#292006', B: '#713f12', b: '#a16207', Y: '#facc15', h: '#fef08a', y: '#ca8a04' }
    ),
  };
}

export function getPixelAtlas(): PixelTextureAtlas {
  if (cachedAtlas) return cachedAtlas;
  cachedAtlas = {
    grassA: buildGrassTile('a'),
    grassB: buildGrassTile('b'),
    grassFlower: buildGrassTile('flower'),
    roadAvenue: buildRoadTile('avenue'),
    roadDirt: buildRoadTile('dirt'),
    waterA: buildWaterTile('river', 0),
    waterB: buildWaterTile('river', 1),
    lakeA: buildWaterTile('lake', 0),
    lakeB: buildWaterTile('lake', 1),
    woodPlank: buildWoodPlankTile(),
    soilUntilled: buildSoilTile('untilled'),
    soilDry: buildSoilTile('dry'),
    soilWet: buildSoilTile('wet'),
    soilLocked: buildSoilTile('locked'),
    well: buildWellSprite(),
    shippingBin: buildShippingBinSprite(),
    stone: buildStoneSprite(),
    branch: buildBranchSprite(),
    stump: buildStumpSprite(),
    cropSeed: buildCropSeedSprite(),
    cropSprout: buildCropSproutSprite(),
    cropRipe: buildRipeCrops(),
  };
  return cachedAtlas;
}
