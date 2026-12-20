import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(SCRIPT_DIR, '..');
const INPUT_PATH = path.join(ROOT_DIR, 'assets', 'avatar.webp');
const OUTPUT_PATH = path.join(ROOT_DIR, 'assets', 'generated', 'header.svg');

const VIEWBOX = Object.freeze({ width: 1280, height: 400 });
const CARD = Object.freeze({
  x: 20,
  y: 20,
  width: 1240,
  height: 360,
  radius: 24,
});
const PALETTE = Object.freeze({
  background: '#0B0506',
  border: '#2A1416',
  grid: '#1C0B0D',
  accent: '#E1141A',
  highlight: '#FF5A5E',
  label: '#FBF3EC',
  muted: '#A98F8B',
  portraitBackground: '#140708',
});
const RED_RAMP = Object.freeze([
  '#1A0607',
  '#3A0A0D',
  '#5C0F14',
  '#8A1419',
  '#B81D24',
  '#E1141A',
  '#FF5A5E',
]);
const NOISE_REDS = Object.freeze(['#3A0A0D', '#5C0F14', '#8A1419']);
const PORTRAIT = Object.freeze({
  size: 40,
  x: 56,
  y: 40,
  cell: 7,
  gap: 1,
  pitch: 8,
  radius: 1,
  backgroundLuma: 18,
  rampBandWidth: 19,
  startDelay: 90,
  columnStagger: 13,
  rowStagger: 9,
});
const NAME = 'TAHA';
const BITMAP_FONT = Object.freeze({
  T: Object.freeze([
    '11111',
    '00100',
    '00100',
    '00100',
    '00100',
    '00100',
    '00100',
  ]),
  A: Object.freeze([
    '01110',
    '10001',
    '10001',
    '11111',
    '10001',
    '10001',
    '10001',
  ]),
  H: Object.freeze([
    '10001',
    '10001',
    '10001',
    '11111',
    '10001',
    '10001',
    '10001',
  ]),
});
const GLYPH = Object.freeze({
  columns: 5,
  rows: 7,
  spacingColumns: 2,
});
const NAME_GRID = Object.freeze({
  columns: 36,
  rows: 9,
  x: 425,
  y: 60,
  cell: 21,
  gap: 1,
  pitch: 22,
  radius: 2,
  letterColumnOffset: 5,
  letterRowOffset: 1,
});
const NAME_GRID_WIDTH = NAME_GRID.columns * NAME_GRID.pitch - NAME_GRID.gap;
const NAME_GRID_HEIGHT = NAME_GRID.rows * NAME_GRID.pitch - NAME_GRID.gap;
const NAME_START_DELAY = 260;
const NAME_STAGGER = 20;

function mulberry32(seed) {
  let state = seed >>> 0;

  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function validateBitmapFont() {
  for (const character of new Set(NAME)) {
    const bitmap = BITMAP_FONT[character];
    const valid =
      Array.isArray(bitmap) &&
      bitmap.length === GLYPH.rows &&
      bitmap.every((row) => row.length === GLYPH.columns && /^[01]+$/.test(row));

    if (!valid) {
      throw new Error(`Invalid 5x7 bitmap glyph for "${character}"`);
    }
  }
}

function luminanceToFill(red, green, blue) {
  const luminance = 0.2126 * red + 0.7152 * green + 0.0722 * blue;

  if (luminance < PORTRAIT.backgroundLuma) {
    return PALETTE.portraitBackground;
  }

  const band = Math.min(
    RED_RAMP.length - 1,
    Math.floor((luminance - PORTRAIT.backgroundLuma) / PORTRAIT.rampBandWidth),
  );

  return RED_RAMP[band];
}

async function buildPortraitCells() {
  const { data, info } = await sharp(INPUT_PATH)
    .rotate()
    .resize(PORTRAIT.size, PORTRAIT.size, {
      fit: 'cover',
      position: 'centre',
    })
    .removeAlpha()
    .toColourspace('srgb')
    .raw()
    .toBuffer({ resolveWithObject: true });

  if (
    info.width !== PORTRAIT.size ||
    info.height !== PORTRAIT.size ||
    info.channels !== 3 ||
    data.length !== PORTRAIT.size * PORTRAIT.size * 3
  ) {
    throw new Error(
      `Expected 40x40 RGB data, received ${info.width}x${info.height} with ${info.channels} channels`,
    );
  }

  const cells = [];
  const shadeCounts = new Map(
    [PALETTE.portraitBackground, ...RED_RAMP].map((shade) => [shade, 0]),
  );

  for (let row = 0; row < PORTRAIT.size; row += 1) {
    for (let column = 0; column < PORTRAIT.size; column += 1) {
      const offset = (row * PORTRAIT.size + column) * 3;
      const fill = luminanceToFill(data[offset], data[offset + 1], data[offset + 2]);
      const x = PORTRAIT.x + column * PORTRAIT.pitch;
      const y = PORTRAIT.y + row * PORTRAIT.pitch;
      const delay =
        PORTRAIT.startDelay +
        column * PORTRAIT.columnStagger +
        row * PORTRAIT.rowStagger;

      shadeCounts.set(fill, shadeCounts.get(fill) + 1);

      cells.push(
        `<rect class="portrait-cell" x="${x}" y="${y}" width="${PORTRAIT.cell}" height="${PORTRAIT.cell}" rx="${PORTRAIT.radius}" fill="${fill}" style="--delay:${delay}ms"/>`,
      );
    }
  }

  if (cells.length !== PORTRAIT.size * PORTRAIT.size) {
    throw new Error(`Expected 1600 portrait cells, built ${cells.length}`);
  }

  for (const shade of RED_RAMP) {
    if (!shadeCounts.get(shade)) {
      throw new Error(`Portrait red ramp shade ${shade} was not used`);
    }
  }

  return { cells, shadeCounts };
}

function buildNameCells(random) {
  const letters = [...NAME];
  const litDefinitions = [];

  for (let glyphIndex = 0; glyphIndex < letters.length; glyphIndex += 1) {
    const character = letters[glyphIndex];
    const bitmap = BITMAP_FONT[character];
    const glyphColumnOffset =
      NAME_GRID.letterColumnOffset +
      glyphIndex * (GLYPH.columns + GLYPH.spacingColumns);

    for (let row = 0; row < GLYPH.rows; row += 1) {
      for (let column = 0; column < GLYPH.columns; column += 1) {
        if (bitmap[row][column] === '1') {
          litDefinitions.push({
            gridColumn: glyphColumnOffset + column,
            gridRow: NAME_GRID.letterRowOffset + row,
          });
        }
      }
    }
  }

  litDefinitions.sort(
    (first, second) =>
      first.gridColumn - second.gridColumn || first.gridRow - second.gridRow,
  );

  const activeCells = new Set(
    litDefinitions.map(({ gridRow, gridColumn }) => `${gridRow}:${gridColumn}`),
  );
  const litCells = litDefinitions.map(({ gridRow, gridColumn }, index) => {
    const x = NAME_GRID.x + gridColumn * NAME_GRID.pitch;
    const y = NAME_GRID.y + gridRow * NAME_GRID.pitch;
    const delay = NAME_START_DELAY + index * NAME_STAGGER;
    const seed = NOISE_REDS[Math.floor(random() * NOISE_REDS.length)];
    const dim = (0.28 + random() * 0.18).toFixed(2);

    return `<rect class="glyph-on" x="${x}" y="${y}" width="${NAME_GRID.cell}" height="${NAME_GRID.cell}" rx="${NAME_GRID.radius}" fill="${PALETTE.accent}" style="--delay:${delay}ms;--seed:${seed};--dim:${dim}"/>`;
  });

  const noiseCells = [];

  for (let row = 0; row < NAME_GRID.rows; row += 1) {
    for (let column = 0; column < NAME_GRID.columns; column += 1) {
      if (activeCells.has(`${row}:${column}`)) {
        continue;
      }

      const x = NAME_GRID.x + column * NAME_GRID.pitch;
      const y = NAME_GRID.y + row * NAME_GRID.pitch;
      const delay = 80 + Math.floor(random() * 560);
      const tone = NOISE_REDS[Math.floor(random() * NOISE_REDS.length)];
      const dim = (0.24 + random() * 0.3).toFixed(2);

      noiseCells.push(
        `<rect class="glyph-noise" opacity="0" x="${x}" y="${y}" width="${NAME_GRID.cell}" height="${NAME_GRID.cell}" rx="${NAME_GRID.radius}" fill="${tone}" style="--delay:${delay}ms;--dim:${dim}"/>`,
      );
    }
  }

  if (litCells.length + noiseCells.length !== NAME_GRID.columns * NAME_GRID.rows) {
    throw new Error(
      `Expected ${NAME_GRID.columns * NAME_GRID.rows} name-grid cells, built ${litCells.length + noiseCells.length}`,
    );
  }

  return { noiseCells, litCells };
}

function buildSvg(portraitCells, noiseCells, litCells) {
  const portraitMarkup = Array.from({ length: PORTRAIT.size }, (_, row) =>
    portraitCells
      .slice(row * PORTRAIT.size, (row + 1) * PORTRAIT.size)
      .join(''),
  ).join('\n      ');

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${VIEWBOX.width} ${VIEWBOX.height}" width="${VIEWBOX.width}" height="${VIEWBOX.height}" preserveAspectRatio="xMidYMid meet" role="img" aria-labelledby="header-title header-desc">
  <title id="header-title">TAHA - Full-Stack Web Developer</title>
  <desc id="header-desc">Simple dark rounded profile header for Taha with a 40 by 40 monochrome-red pixel portrait on the left, a 36 by 9 contribution-style grid on the right whose bright red squares illuminate from left to right to spell TAHA, and the label Full-Stack Web Developer with Marrakech, Morocco beneath it. Reduced motion shows the final illuminated state without animation.</desc>
  <defs>
    <radialGradient id="portrait-halo" cx="50%" cy="50%" r="50%">
      <stop offset="0" stop-color="#E1141A" stop-opacity=".17"/>
      <stop offset=".52" stop-color="#E1141A" stop-opacity=".06"/>
      <stop offset="1" stop-color="#E1141A" stop-opacity="0"/>
    </radialGradient>
    <pattern id="name-grid-pattern" x="${NAME_GRID.x}" y="${NAME_GRID.y}" width="${NAME_GRID.pitch}" height="${NAME_GRID.pitch}" patternUnits="userSpaceOnUse">
      <rect width="${NAME_GRID.cell}" height="${NAME_GRID.cell}" rx="${NAME_GRID.radius}" fill="${PALETTE.grid}"/>
    </pattern>
    <clipPath id="card-clip">
      <rect x="${CARD.x}" y="${CARD.y}" width="${CARD.width}" height="${CARD.height}" rx="${CARD.radius}"/>
    </clipPath>
  </defs>
  <style>
    .portrait-cell{opacity:1}
    .glyph-on{fill:#E1141A;opacity:1}
    .glyph-noise{opacity:0}
    .glyph-layer{filter:drop-shadow(0 0 5px rgba(225,20,26,.34))}
    @keyframes portrait-in{0%{opacity:0}100%{opacity:1}}
    @keyframes glyph-on{0%{fill:var(--seed,#5C0F14);opacity:var(--dim,.32)}44%{fill:#FF5A5E;opacity:1}72%{fill:#E1141A;opacity:.96}100%{fill:#E1141A;opacity:1}}
    @keyframes noise-out{0%,30%{opacity:var(--dim,.3)}100%{opacity:0}}
    @media (prefers-reduced-motion:no-preference){
      .portrait-cell{animation:portrait-in 360ms ease-out both;animation-delay:var(--delay,0ms)}
      .glyph-on{animation:glyph-on 620ms cubic-bezier(.2,.8,.28,1) both;animation-delay:var(--delay,0ms)}
      .glyph-noise{animation:noise-out 760ms ease-out both;animation-delay:var(--delay,0ms)}
    }
    @media (prefers-reduced-motion:reduce){
      .portrait-cell{animation:none;opacity:1}
      .glyph-on{animation:none;fill:#E1141A;opacity:1}
      .glyph-noise{display:none}
    }
  </style>
  <rect width="${VIEWBOX.width}" height="${VIEWBOX.height}" fill="${PALETTE.background}"/>
  <g clip-path="url(#card-clip)" aria-hidden="true">
    <ellipse cx="215.5" cy="199.5" rx="232" ry="212" fill="url(#portrait-halo)"/>
  </g>
  <rect x="${CARD.x}" y="${CARD.y}" width="${CARD.width}" height="${CARD.height}" rx="${CARD.radius}" fill="none" stroke="${PALETTE.border}" stroke-width="1"/>
  <g id="portrait-grid" aria-hidden="true">
    ${portraitMarkup}
  </g>
  <rect id="name-grid" x="${NAME_GRID.x}" y="${NAME_GRID.y}" width="${NAME_GRID_WIDTH}" height="${NAME_GRID_HEIGHT}" fill="url(#name-grid-pattern)" aria-hidden="true"/>
  <g id="pixel-name" aria-hidden="true">
    <g id="name-noise">
      ${noiseCells.join('\n      ')}
    </g>
    <g id="glyph-layer" class="glyph-layer">
      ${litCells.join('\n      ')}
    </g>
  </g>
  <g id="developer-label">
    <text x="${NAME_GRID.x}" y="306" fill="${PALETTE.label}" font-family="ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif" font-size="22" font-weight="700">Full-Stack Web Developer</text>
    <rect x="${NAME_GRID.x}" y="332" width="8" height="8" fill="${PALETTE.accent}"/>
    <text x="444" y="342" fill="${PALETTE.muted}" font-family="ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif" font-size="15" font-weight="500">Marrakech, Morocco</text>
  </g>
</svg>
`;
}

async function main() {
  validateBitmapFont();

  const { cells: portraitCells, shadeCounts } = await buildPortraitCells();
  const random = mulberry32(0x54414841);
  const { noiseCells, litCells } = buildNameCells(random);
  const svg = buildSvg(portraitCells, noiseCells, litCells);

  await mkdir(path.dirname(OUTPUT_PATH), { recursive: true });
  await writeFile(OUTPUT_PATH, svg, 'utf8');

  const displayPath = path.relative(ROOT_DIR, OUTPUT_PATH).replaceAll(path.sep, '/');
  console.log(
    `Generated ${displayPath}: ${Buffer.byteLength(svg, 'utf8')} bytes, 1,600 portrait cells (${shadeCounts.get(PALETTE.portraitBackground)} background, 7 red shades used), ${litCells.length} illuminated letter cells, ${noiseCells.length} reveal-noise cells.`,
  );
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
