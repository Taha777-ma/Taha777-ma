import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(SCRIPT_DIR, '..');
const OUTPUT_PATH = path.join(ROOT_DIR, 'assets', 'generated', 'footer.svg');

const VIEWBOX = Object.freeze({ width: 1280, height: 200 });
const CARD = Object.freeze({
  x: 0.5,
  y: 0.5,
  width: 1279,
  height: 199,
  radius: 24,
});
const PALETTE = Object.freeze({
  background: '#0B0506',
  border: '#2A1416',
  surface: '#140708',
  accent: '#E1141A',
  text: '#FBF3EC',
  muted: '#A98F8B',
});
const MONO_FONT =
  "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace";
const COMMAND_TEXT = 'git push origin main';
const FINAL_TEXT = 'Everything up-to-date';
const LOOP_SECONDS = 12;
const CELL_COUNT = 20;
const CELL_STEP_SECONDS = 0.08;
const CELL_START_SECONDS = 1.4;

const LAYOUT = Object.freeze({
  innerLeft: 40,
  innerRight: 1240,
  title: Object.freeze({
    squareX: 40,
    squareY: 43,
    squareSize: 8,
    footerX: 58,
    subtitleX: 124,
    baselineY: 55,
    dividerY: 86,
  }),
  command: Object.freeze({
    promptX: 40,
    textX: 58,
    y: 118,
    fontSize: 16,
  }),
  progress: Object.freeze({
    labelX: 40,
    labelY: 148,
    labelFontSize: 13,
    cellsX: 112,
    cellsY: 137,
    cellSize: 12,
    cellGap: 4,
    cellPitch: 16,
    cellRadius: 2,
  }),
  finalLine: Object.freeze({
    checkX: 40,
    checkY: 167,
    textX: 58,
    y: 178,
    fontSize: 14,
  }),
});

function escapeXml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function formatSeconds(value) {
  const rounded = Math.round(value * 1000) / 1000;
  return `${Object.is(rounded, -0) ? 0 : rounded}s`;
}

function buildProgressCells() {
  const { cellsX, cellsY, cellSize, cellPitch, cellRadius } = LAYOUT.progress;

  return Array.from({ length: CELL_COUNT }, (_, index) => {
    const x = cellsX + index * cellPitch;
    const delay = formatSeconds(CELL_START_SECONDS + index * CELL_STEP_SECONDS);
    return `        <rect class="progress-cell cell-${index + 1}" x="${x}" y="${cellsY}" width="${cellSize}" height="${cellSize}" rx="${cellRadius}" fill="${PALETTE.accent}" stroke="${PALETTE.border}" stroke-width="1" style="--cell-delay:${delay}"/>`;
  }).join('\n');
}

function buildSvg() {
  const title = LAYOUT.title;
  const cmd = LAYOUT.command;
  const prog = LAYOUT.progress;
  const fin = LAYOUT.finalLine;
  const cells = buildProgressCells();
  const commandChars = Array.from(COMMAND_TEXT).length;

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${VIEWBOX.width} ${VIEWBOX.height}" width="${VIEWBOX.width}" height="${VIEWBOX.height}" preserveAspectRatio="xMidYMid meet" role="img" aria-labelledby="footer-title footer-desc">
  <title id="footer-title">Footer</title>
  <desc id="footer-desc">git push origin main, progress bar, Everything up-to-date</desc>
  <style>
    .terminal-group{opacity:1}
    .command-text{clip-path:inset(0 0 0 0)}
    .progress-cell{fill:${PALETTE.accent}}
    .final-line{opacity:1}
    @keyframes terminal-cycle{0%,88%{opacity:1}94%,100%{opacity:0}}
    @keyframes cmd-type{0%{clip-path:inset(0 100% 0 0)}10%,100%{clip-path:inset(0 0 0 0)}}
    @keyframes cell-fill{0%{fill:${PALETTE.surface}}1%,99%{fill:${PALETTE.accent}}100%{fill:${PALETTE.surface}}}
    @keyframes final-fade{0%,26%{opacity:0}30%,94%{opacity:1}100%{opacity:0}}
    @media (prefers-reduced-motion:no-preference){
      .terminal-group{animation:terminal-cycle ${LOOP_SECONDS}s linear 0s infinite both}
      .command-text{animation:cmd-type ${LOOP_SECONDS}s steps(${commandChars},end) 0s infinite both}
      .progress-cell{animation:cell-fill ${LOOP_SECONDS}s linear infinite both;animation-delay:calc(var(--cell-delay) - ${LOOP_SECONDS}s)}
      .final-line{animation:final-fade ${LOOP_SECONDS}s ease-out 0s infinite both}
    }
    @media (prefers-reduced-motion:reduce){
      .terminal-group,.command-text,.progress-cell,.final-line{animation:none}
      .terminal-group,.final-line{opacity:1}
      .command-text{clip-path:inset(0 0 0 0)}
      .progress-cell{fill:${PALETTE.accent}}
    }
  </style>
  <rect id="card" x="${CARD.x}" y="${CARD.y}" width="${CARD.width}" height="${CARD.height}" rx="${CARD.radius}" fill="${PALETTE.background}" stroke="${PALETTE.border}" stroke-width="1"/>
  <g id="footer-content" font-family="${MONO_FONT}">
    <g id="title-bar">
      <rect id="title-mark" x="${title.squareX}" y="${title.squareY}" width="${title.squareSize}" height="${title.squareSize}" rx="1" fill="${PALETTE.accent}"/>
      <text class="title-footer" x="${title.footerX}" y="${title.baselineY}" fill="${PALETTE.text}" font-size="14" font-weight="700">footer</text>
      <text class="title-subtitle" x="${title.subtitleX}" y="${title.baselineY}" fill="${PALETTE.muted}" font-size="14" font-weight="400">end of file</text>
      <rect x="${LAYOUT.innerLeft}" y="${title.dividerY}" width="${LAYOUT.innerRight - LAYOUT.innerLeft}" height="1" fill="${PALETTE.border}"/>
    </g>
    <g id="terminal" class="terminal-group">
      <g id="command-line">
        <text class="command-prompt" x="${cmd.promptX}" y="${cmd.y}" fill="${PALETTE.accent}" font-size="${cmd.fontSize}" font-weight="700">$</text>
        <text class="command-text" x="${cmd.textX}" y="${cmd.y}" fill="${PALETTE.text}" font-size="${cmd.fontSize}" font-weight="400">${escapeXml(COMMAND_TEXT)}</text>
      </g>
      <g id="progress-row">
        <text class="progress-label" x="${prog.labelX}" y="${prog.labelY}" fill="${PALETTE.muted}" font-size="${prog.labelFontSize}" font-weight="400">pushing</text>
        <g id="progress-bar" data-cells="${CELL_COUNT}">
${cells}
        </g>
      </g>
      <g id="final-status" class="final-line">
        <path class="status-check" transform="translate(${fin.checkX} ${fin.checkY})" d="M1 6.5l3.5 3.5L11 3" fill="none" stroke="${PALETTE.accent}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"/>
        <text class="status-text" x="${fin.textX}" y="${fin.y}" fill="${PALETTE.muted}" font-size="${fin.fontSize}" font-weight="400">${escapeXml(FINAL_TEXT)}</text>
      </g>
    </g>
  </g>
</svg>
`;
}

async function main() {
  const svg = buildSvg();

  await mkdir(path.dirname(OUTPUT_PATH), { recursive: true });
  await writeFile(OUTPUT_PATH, svg, 'utf8');

  const displayPath = path.relative(ROOT_DIR, OUTPUT_PATH).replaceAll(path.sep, '/');
  console.log(
    `Generated ${displayPath}: ${Buffer.byteLength(svg, 'utf8')} bytes, ${CELL_COUNT} progress cells.`,
  );
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
