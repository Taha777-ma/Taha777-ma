import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(SCRIPT_DIR, '..');
const OUTPUT_PATH = path.join(ROOT_DIR, 'assets', 'generated', 'about.svg');

const VIEWBOX = Object.freeze({ width: 1280, height: 420 });
const CARD = Object.freeze({
  x: 0.5,
  y: 0.5,
  width: 1279,
  height: 419,
  radius: 24,
});
const PALETTE = Object.freeze({
  background: '#0B0506',
  border: '#2A1416',
  accent: '#E1141A',
  highlight: '#FF5A5E',
  text: '#FBF3EC',
  muted: '#A98F8B',
});
const MONO_FONT =
  "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace";
const LAYOUT = Object.freeze({
  innerLeft: 40,
  innerRight: 1240,
  node: Object.freeze({
    x: 40,
    size: 14,
    radius: 2,
    strokeWidth: 2,
    lineX: 47,
  }),
  hashX: 80,
  messageX: 200,
  headMessageX: 356,
  rowStartY: 156,
  rowSpacing: 64,
  title: Object.freeze({
    squareX: 40,
    squareY: 43,
    squareSize: 8,
    aboutX: 58,
    logX: 116,
    baselineY: 55,
    dividerY: 86,
  }),
});
const COMMITS = Object.freeze([
  Object.freeze({
    message: 'Building modern digital experiences through code, creativity & innovation.',
    date: 'Present',
  }),
  Object.freeze({
    message: 'Full-Stack Developer \u2014 Freelance',
    date: '2024 \u2013 Present',
  }),
  Object.freeze({
    message: 'Multimedia Development \u2014 Institut Quasar',
    date: '2024 \u2013 2026',
  }),
  Object.freeze({
    message: 'Baccalaur\u00e9at \u2014 Physical Sciences',
    date: '2022 \u2013 2023',
  }),
]);
const LOOP_SECONDS = 12;
const ROW_START_STEP_PERCENT = 5;
const ROW_FADE_PERCENT = 4;
const FADE_OUT_START_PERCENT = 89;
const FADE_OUT_END_PERCENT = 94;
const utf8Encoder = new TextEncoder();

function escapeXml(value) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function fnv1a32(value) {
  let hash = 0x811c9dc5;

  for (const byte of utf8Encoder.encode(value)) {
    hash ^= byte;
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }

  return hash >>> 0;
}

function buildShortHash(message, date) {
  return fnv1a32(`${message}|${date}`).toString(16).padStart(8, '0').slice(0, 7);
}

function buildCommitRows() {
  const nodeX = LAYOUT.node.x;
  const nodeSize = LAYOUT.node.size;
  const nodeRadius = LAYOUT.node.radius;

  return COMMITS.map((commit, index) => {
    const rowNumber = index + 1;
    const centerY = LAYOUT.rowStartY + index * LAYOUT.rowSpacing;
    const nodeY = centerY - nodeSize / 2;
    const hash = buildShortHash(commit.message, commit.date);
    const node =
      index === 0
        ? `<rect id="node-1" class="node node-head" x="${nodeX}" y="${nodeY}" width="${nodeSize}" height="${nodeSize}" rx="${nodeRadius}" fill="none" stroke="${PALETTE.accent}" stroke-width="${LAYOUT.node.strokeWidth}"/>`
        : `<rect id="node-${rowNumber}" class="node" x="${nodeX}" y="${nodeY}" width="${nodeSize}" height="${nodeSize}" rx="${nodeRadius}" fill="${PALETTE.accent}"/>`;
    const headReference =
      index === 0
        ? `\n      <text class="head-ref" x="${LAYOUT.messageX}" y="${centerY + 5}" fill="${PALETTE.highlight}" font-size="16" font-weight="600">(HEAD -&gt; main)</text>`
        : '';
    const messageX = index === 0 ? LAYOUT.headMessageX : LAYOUT.messageX;
    const markup = `    <g class="commit-row row-${rowNumber}" data-row="${rowNumber}">
      ${node}
      <text class="hash" x="${LAYOUT.hashX}" y="${centerY + 5}" fill="${PALETTE.muted}" font-size="16">${hash}</text>${headReference}
      <text class="message" x="${messageX}" y="${centerY + 6}" fill="${PALETTE.text}" font-size="18" font-weight="400">${escapeXml(commit.message)}</text>
      <text class="date" x="${LAYOUT.innerRight}" y="${centerY + 5}" text-anchor="end" fill="${PALETTE.muted}" font-size="16">${escapeXml(commit.date)}</text>
    </g>`;

    return { markup, hash };
  });
}

function buildRowKeyframes(rowCount) {
  return Array.from({ length: rowCount }, (_, index) => {
    const start = index * ROW_START_STEP_PERCENT;
    const visible = start + ROW_FADE_PERCENT;
    const hiddenStart = start === 0 ? '0%' : `0%,${start}%`;

    return `@keyframes row-${index + 1}{${hiddenStart}{opacity:0}${visible}%{opacity:1}${FADE_OUT_START_PERCENT}%{opacity:1}${FADE_OUT_END_PERCENT}%,100%{opacity:0}}`;
  }).join('\n    ');
}

function buildSvg(rows) {
  const lineTop = LAYOUT.rowStartY + LAYOUT.node.size / 2;
  const lineBottom =
    LAYOUT.rowStartY +
    (COMMITS.length - 1) * LAYOUT.rowSpacing -
    LAYOUT.node.size / 2;
  const lineLength = lineBottom - lineTop;
  const rowKeyframes = buildRowKeyframes(rows.length);
  const rowAnimations = rows
    .map(
      (_, index) =>
        `      .commit-row.row-${index + 1}{animation:row-${index + 1} ${LOOP_SECONDS}s ease 0s infinite normal both}`,
    )
    .join('\n');
  const description = `Git log styled About card summarizing four commits on main: HEAD, ${COMMITS[0].message} (${COMMITS[0].date}); ${COMMITS[1].message} (${COMMITS[1].date}); ${COMMITS[2].message} (${COMMITS[2].date}); ${COMMITS[3].message} (${COMMITS[3].date}).`;

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${VIEWBOX.width} ${VIEWBOX.height}" width="${VIEWBOX.width}" height="${VIEWBOX.height}" preserveAspectRatio="xMidYMid meet" role="img" aria-labelledby="about-title about-desc">
  <title id="about-title">About</title>
  <desc id="about-desc">${escapeXml(description)}</desc>
  <style>
    .commit-row{opacity:1}
    .branch-line{opacity:1;stroke-dashoffset:0}
    @keyframes branch-cycle{0%{stroke-dashoffset:${lineLength};opacity:1}15%{stroke-dashoffset:0;opacity:1}${FADE_OUT_START_PERCENT}%{stroke-dashoffset:0;opacity:1}${FADE_OUT_END_PERCENT}%,100%{stroke-dashoffset:0;opacity:0}}
    ${rowKeyframes}
    @media (prefers-reduced-motion:no-preference){
${rowAnimations}
      .branch-line{animation:branch-cycle ${LOOP_SECONDS}s linear 0s infinite normal both}
    }
    @media (prefers-reduced-motion:reduce){
      .commit-row,.branch-line{animation:none;opacity:1}
      .branch-line{stroke-dashoffset:0}
    }
  </style>
  <rect id="card" x="${CARD.x}" y="${CARD.y}" width="${CARD.width}" height="${CARD.height}" rx="${CARD.radius}" fill="${PALETTE.background}" stroke="${PALETTE.border}" stroke-width="1"/>
  <g id="about-content" font-family="${MONO_FONT}">
    <g id="title-bar">
      <rect id="title-mark" x="${LAYOUT.title.squareX}" y="${LAYOUT.title.squareY}" width="${LAYOUT.title.squareSize}" height="${LAYOUT.title.squareSize}" rx="1" fill="${PALETTE.accent}"/>
      <text class="title-about" x="${LAYOUT.title.aboutX}" y="${LAYOUT.title.baselineY}" fill="${PALETTE.text}" font-size="14" font-weight="700">about</text>
      <text class="title-command" x="${LAYOUT.title.logX}" y="${LAYOUT.title.baselineY}" fill="${PALETTE.muted}" font-size="14" font-weight="400">git log --graph</text>
      <rect x="${LAYOUT.innerLeft}" y="${LAYOUT.title.dividerY}" width="${LAYOUT.innerRight - LAYOUT.innerLeft}" height="1" fill="${PALETTE.border}"/>
    </g>
    <line class="branch-line" x1="${LAYOUT.node.lineX}" y1="${lineTop}" x2="${LAYOUT.node.lineX}" y2="${lineBottom}" stroke-dasharray="${lineLength} ${lineLength}" stroke-dashoffset="0" stroke="${PALETTE.accent}" stroke-width="2" stroke-opacity=".72"/>
    <g id="commit-list">
${rows.map(({ markup }) => markup).join('\n')}
    </g>
  </g>
</svg>
`;
}

async function main() {
  const rows = buildCommitRows();
  const svg = buildSvg(rows);

  await mkdir(path.dirname(OUTPUT_PATH), { recursive: true });
  await writeFile(OUTPUT_PATH, svg, 'utf8');

  const displayPath = path.relative(ROOT_DIR, OUTPUT_PATH).replaceAll(path.sep, '/');
  console.log(
    `Generated ${displayPath}: ${Buffer.byteLength(svg, 'utf8')} bytes, ${rows.length} commit rows (${rows.map(({ hash }) => hash).join(', ')}).`,
  );
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
