import { existsSync, readFileSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(SCRIPT_DIR, '..');
const DATA_PATH = path.join(ROOT_DIR, 'assets', 'data', 'github.json');
const OUTPUT_PATH = path.join(ROOT_DIR, 'assets', 'generated', 'stats.svg');

const VIEWBOX = Object.freeze({ width: 1280, height: 440 });
const CARD = Object.freeze({
  x: 0.5,
  y: 0.5,
  width: 1279,
  height: 439,
  radius: 24,
});
const PALETTE = Object.freeze({
  background: '#0B0506',
  border: '#2A1416',
  accent: '#E1141A',
  accentDim: '#9A0B10',
  text: '#FBF3EC',
  muted: '#A98F8B',
});
const MONO_FONT =
  "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace";
const LAYOUT = Object.freeze({
  innerLeft: 40,
  innerRight: 1240,
  title: Object.freeze({
    squareX: 40,
    squareY: 43,
    squareSize: 8,
    statsX: 58,
    subtitleX: 116,
    baselineY: 55,
    dividerY: 86,
  }),
  chart: Object.freeze({
    columns: 5,
    firstCenterX: 160,
    columnSpacing: 240,
    baseY: 382,
    blockSize: 14,
    blockGap: 2,
    blockPitch: 16,
    radius: 2,
    maxBlocks: 15,
    numberOffset: 20,
    labelBaselineY: 414,
  }),
  sampleLabel: Object.freeze({
    x: 1240,
    y: 55,
    fontSize: 12,
  }),
});
const ANIMATION = Object.freeze({
  seconds: 12,
  blockDelaySeconds: 0.05,
  towerDelaySeconds: 0.2,
  dropStartY: -18,
});
const SAMPLE_VALUES = Object.freeze({
  commits: 1248,
  pullRequests: 37,
  issues: 12,
  stars: 21,
  repositories: 18,
});
const METRICS = Object.freeze([
  Object.freeze({
    id: 'commits',
    label: 'COMMITS',
    description: 'commits',
    keys: Object.freeze(['commits']),
  }),
  Object.freeze({
    id: 'pullRequests',
    label: 'PRS',
    description: 'pull requests',
    keys: Object.freeze(['pullRequests', 'pull_requests', 'prs']),
  }),
  Object.freeze({
    id: 'issues',
    label: 'ISSUES',
    description: 'issues',
    keys: Object.freeze(['issues']),
  }),
  Object.freeze({
    id: 'stars',
    label: 'STARS',
    description: 'stars',
    keys: Object.freeze(['stars']),
  }),
  Object.freeze({
    id: 'repositories',
    label: 'REPOS',
    description: 'repositories',
    keys: Object.freeze(['publicRepos', 'repositories', 'repos']),
  }),
]);

function escapeXml(value) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function formatSeconds(value) {
  const rounded = Math.round(value * 100) / 100;
  return `${rounded}s`;
}

function readStatsData() {
  if (!existsSync(DATA_PATH)) {
    return {
      isSample: true,
      source: 'sample data',
      values: SAMPLE_VALUES,
    };
  }

  let raw;
  try {
    raw = readFileSync(DATA_PATH, 'utf8');
  } catch (error) {
    throw new Error(`Unable to read assets/data/github.json: ${error.message}`);
  }

  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    throw new Error(`Invalid JSON in assets/data/github.json: ${error.message}`);
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('assets/data/github.json must contain a JSON object');
  }

  const values = {};
  for (const metric of METRICS) {
    const key = metric.keys.find((candidate) => Object.hasOwn(parsed, candidate));
    if (!key) {
      throw new Error(
        `assets/data/github.json is missing "${metric.keys[0]}" for ${metric.description}`,
      );
    }

    const value = parsed[key];
    if (!Number.isSafeInteger(value) || value < 0) {
      throw new Error(`assets/data/github.json field "${key}" must be a non-negative integer`);
    }

    values[metric.id] = value;
  }

  return {
    isSample: false,
    source: 'assets/data/github.json',
    values,
  };
}

function calculateBlockCount(value, maxValue) {
  const { maxBlocks } = LAYOUT.chart;

  if (value <= 0 || maxValue <= 0) {
    return 0;
  }

  if (value === maxValue) {
    return maxBlocks;
  }

  const scaled = Math.ceil((maxBlocks * Math.log1p(value)) / Math.log1p(maxValue));
  return Math.min(maxBlocks, Math.max(1, scaled));
}

function getTowerHeight(blockCount) {
  if (blockCount === 0) {
    return 0;
  }

  const { blockSize, blockGap } = LAYOUT.chart;
  return blockCount * blockSize + (blockCount - 1) * blockGap;
}

function buildBlocks(blockCount, centerX, towerIndex) {
  const chart = LAYOUT.chart;
  const blockX = centerX - chart.blockSize / 2;

  return Array.from({ length: blockCount }, (_, rowIndex) => {
    const y = chart.baseY - chart.blockSize - rowIndex * chart.blockPitch;
    const fill = rowIndex % 2 === 0 ? PALETTE.accent : PALETTE.accentDim;
    const startSeconds =
      towerIndex * ANIMATION.towerDelaySeconds + rowIndex * ANIMATION.blockDelaySeconds;

    return `          <rect class="tower-block" x="${blockX}" y="${y}" width="${chart.blockSize}" height="${chart.blockSize}" rx="${chart.radius}" fill="${fill}" style="--block-delay:${formatSeconds(startSeconds)}"/>`;
  }).join('\n');
}

function buildTower(metric, index, value, maxValue) {
  const chart = LAYOUT.chart;
  const centerX = chart.firstCenterX + index * chart.columnSpacing;
  const blockCount = calculateBlockCount(value, maxValue);
  const towerHeight = getTowerHeight(blockCount);
  const towerTop = chart.baseY - towerHeight;
  const numberY = towerTop - chart.numberOffset;
  const blocks = buildBlocks(blockCount, centerX, index);
  const blocksMarkup = blocks ? `\n${blocks}` : '';

  return `      <g id="tower-${index + 1}" class="tower" data-metric="${metric.id}" data-value="${value}" data-blocks="${blockCount}">
        <text class="metric-value" x="${centerX}" y="${numberY}" text-anchor="middle" fill="${PALETTE.text}" font-size="28" font-weight="700">${value}</text>${blocksMarkup}
        <text class="metric-label" x="${centerX}" y="${chart.labelBaselineY}" text-anchor="middle" fill="${PALETTE.muted}" font-size="14" font-weight="400">${escapeXml(metric.label)}</text>
      </g>`;
}

function buildDescription(metrics, isSample) {
  const parts = metrics.map(({ description, value }) => `${value} ${description}`);
  const summary = `${parts.slice(0, -1).join(', ')}, and ${parts.at(-1)}`;
  return `${isSample ? 'Sample data. ' : ''}GitHub activity stats: ${summary}.`;
}

function buildSvg(data) {
  const chart = LAYOUT.chart;
  const title = LAYOUT.title;
  const sample = LAYOUT.sampleLabel;
  const metrics = METRICS.map((metric) => Object.freeze({ ...metric, value: data.values[metric.id] }));
  const maxValue = Math.max(...metrics.map(({ value }) => value));
  const towers = metrics.map((metric, index) => buildTower(metric, index, metric.value, maxValue)).join('\n');
  const sampleLabel = data.isSample
    ? `\n      <text id="sample-data" x="${sample.x}" y="${sample.y}" text-anchor="end" fill="${PALETTE.muted}" font-size="${sample.fontSize}" font-weight="400">Sample data</text>`
    : '';
  const description = buildDescription(metrics, data.isSample);

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${VIEWBOX.width} ${VIEWBOX.height}" width="${VIEWBOX.width}" height="${VIEWBOX.height}" preserveAspectRatio="xMidYMid meet" role="img" aria-labelledby="stats-title stats-desc">
  <title id="stats-title">Stats</title>
  <desc id="stats-desc">${escapeXml(description)}</desc>
  <style>
    .chart,.tower-block{opacity:1}
    .tower-block{transform-box:fill-box;transform-origin:50% 50%}
    @keyframes chart-cycle{0%{opacity:0}2.5%{opacity:1}84%{opacity:1}90%,100%{opacity:0}}
    @keyframes block-drop{0%{opacity:0;transform:translateY(${ANIMATION.dropStartY}px)}2.5%{opacity:1;transform:translateY(0)}89.9%{opacity:1;transform:translateY(0)}90%,100%{opacity:0;transform:translateY(0)}}
    @media (prefers-reduced-motion:no-preference){
      .chart{animation:chart-cycle ${ANIMATION.seconds}s linear 0s infinite both}
      .tower-block{animation:block-drop ${ANIMATION.seconds}s ease-out infinite both;animation-delay:calc(var(--block-delay) - ${ANIMATION.seconds}s)}
    }
    @media (prefers-reduced-motion:reduce){.chart,.tower-block{animation:none;opacity:1;transform:none}}
  </style>
  <rect id="card" x="${CARD.x}" y="${CARD.y}" width="${CARD.width}" height="${CARD.height}" rx="${CARD.radius}" fill="${PALETTE.background}" stroke="${PALETTE.border}" stroke-width="1"/>
  <g id="stats-content" font-family="${MONO_FONT}">
    <g id="title-bar">
      <rect id="title-mark" x="${title.squareX}" y="${title.squareY}" width="${title.squareSize}" height="${title.squareSize}" rx="1" fill="${PALETTE.accent}"/>
      <text class="title-stats" x="${title.statsX}" y="${title.baselineY}" fill="${PALETTE.text}" font-size="14" font-weight="700">stats</text>
      <text class="title-subtitle" x="${title.subtitleX}" y="${title.baselineY}" fill="${PALETTE.muted}" font-size="14" font-weight="400">github activity</text>${sampleLabel}
      <rect x="${LAYOUT.innerLeft}" y="${title.dividerY}" width="${LAYOUT.innerRight - LAYOUT.innerLeft}" height="1" fill="${PALETTE.border}"/>
    </g>
    <g id="stats-chart" class="chart" data-columns="${chart.columns}">
${towers}
    </g>
  </g>
</svg>
`;
}

async function main() {
  const data = readStatsData();
  const svg = buildSvg(data);

  await mkdir(path.dirname(OUTPUT_PATH), { recursive: true });
  await writeFile(OUTPUT_PATH, svg, 'utf8');

  const metrics = METRICS.map((metric) => data.values[metric.id]);
  const maxValue = Math.max(...metrics);
  const blockCounts = metrics.map((value) => calculateBlockCount(value, maxValue));
  const displayPath = path.relative(ROOT_DIR, OUTPUT_PATH).replaceAll(path.sep, '/');
  console.log(
    `Generated ${displayPath}: ${Buffer.byteLength(svg, 'utf8')} bytes, 5 towers (${blockCounts.reduce((total, count) => total + count, 0)} blocks), source: ${data.source}.`,
  );
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
