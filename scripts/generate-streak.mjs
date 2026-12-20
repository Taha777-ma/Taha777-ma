import { existsSync, readFileSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(SCRIPT_DIR, '..');
const DATA_PATH = path.join(ROOT_DIR, 'assets', 'data', 'github.json');
const OUTPUT_PATH = path.join(ROOT_DIR, 'assets', 'generated', 'streak.svg');

const VIEWBOX = Object.freeze({ width: 1280, height: 350 });
const CARD = Object.freeze({
  x: 0.5,
  y: 0.5,
  width: 1279,
  height: 349,
  radius: 24,
});
const PALETTE = Object.freeze({
  background: '#0B0506',
  border: '#2A1416',
  text: '#FBF3EC',
  muted: '#A98F8B',
  accent: '#E1141A',
  highlight: '#FF5A5E',
  shades: Object.freeze({
    zero: '#140708',
    low: '#3A0A0D',
    medium: '#5C0F14',
    high: '#9A0B10',
    max: '#E1141A',
  }),
});
const MONO_FONT =
  "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace";
const MONTHS = Object.freeze([
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
]);
const LAYOUT = Object.freeze({
  innerLeft: 40,
  innerRight: 1240,
  title: Object.freeze({
    squareX: 40,
    squareY: 43,
    squareSize: 8,
    streakX: 58,
    subtitleX: 124,
    baselineY: 55,
    dividerY: 86,
  }),
  grid: Object.freeze({
    left: 270.5,
    top: 110,
    cellSize: 11,
    gap: 3,
    pitch: 14,
    radius: 2,
    columns: 53,
    rows: 7,
  }),
  stats: Object.freeze({
    ruleY: 221,
    col1X: 40,
    col2X: 440,
    col3X: 840,
    totalValueY: 269,
    totalLabelY: 291,
    privateDotX: 43,
    privateDotY: 306,
    privateTextX: 54,
    privateTextY: 310,
    streakLabelY: 250,
    streakValueY: 282,
    streakDateY: 306,
  }),
});
const LOOP_SECONDS = 12;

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

function parseIsoDateUtc(dateStr) {
  if (typeof dateStr !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    throw new Error(`Invalid date string in contributionDays: "${dateStr}"`);
  }
  const [year, month, day] = dateStr.split('-').map(Number);
  const ms = Date.UTC(year, month - 1, day);
  const check = new Date(ms);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    throw new Error(`Invalid calendar date in contributionDays: "${dateStr}"`);
  }
  return check;
}

function formatDisplayDate(dateStr) {
  const d = parseIsoDateUtc(dateStr);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

function formatDateRange(startDate, endDate) {
  if (!startDate || !endDate) {
    return '—';
  }
  if (startDate === endDate) {
    return formatDisplayDate(startDate);
  }
  return `${formatDisplayDate(startDate)} – ${formatDisplayDate(endDate)}`;
}

function getCountColor(count) {
  if (count <= 0) return PALETTE.shades.zero;
  if (count <= 2) return PALETTE.shades.low;
  if (count <= 5) return PALETTE.shades.medium;
  if (count <= 9) return PALETTE.shades.high;
  return PALETTE.shades.max;
}

function readStreakData() {
  if (!existsSync(DATA_PATH)) {
    throw new Error('assets/data/github.json is missing. Run "npm run fetch" first.');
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

  const contributionsTotal = parsed.contributionsTotal;
  if (!Number.isSafeInteger(contributionsTotal) || contributionsTotal < 0) {
    throw new Error(
      'assets/data/github.json is missing a valid non-negative integer "contributionsTotal"',
    );
  }

  const restrictedContributions = parsed.restrictedContributions;
  if (!Number.isSafeInteger(restrictedContributions) || restrictedContributions < 0) {
    throw new Error(
      'assets/data/github.json is missing a valid non-negative integer "restrictedContributions"',
    );
  }

  if (!Array.isArray(parsed.contributionDays) || parsed.contributionDays.length === 0) {
    throw new Error('assets/data/github.json is missing a non-empty "contributionDays" array');
  }

  const contributionDays = parsed.contributionDays.map((entry, index) => {
    if (!entry || typeof entry !== 'object') {
      throw new Error(`Invalid entry at contributionDays[${index}]`);
    }
    parseIsoDateUtc(entry.date);
    if (!Number.isSafeInteger(entry.count) || entry.count < 0) {
      throw new Error(`Invalid count at contributionDays[${index}] (${entry.date})`);
    }
    return { date: entry.date, count: entry.count };
  });

  contributionDays.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));

  return {
    contributionsTotal,
    restrictedContributions,
    contributionDays,
  };
}

function computeStreaks(days) {
  let longest = { length: 0, startDate: null, endDate: null, dates: [] };
  let active = { length: 0, startDate: null, endDate: null, dates: [] };
  let prevMs = null;

  for (const day of days) {
    const ms = parseIsoDateUtc(day.date).getTime();
    const isConsecutive = prevMs !== null && ms - prevMs === 86_400_000;

    if (day.count > 0) {
      if (active.length > 0 && isConsecutive) {
        active.length += 1;
        active.endDate = day.date;
        active.dates.push(day.date);
      } else {
        active = {
          length: 1,
          startDate: day.date,
          endDate: day.date,
          dates: [day.date],
        };
      }

      if (active.length > longest.length) {
        longest = {
          length: active.length,
          startDate: active.startDate,
          endDate: active.endDate,
          dates: [...active.dates],
        };
      }
    } else {
      active = { length: 0, startDate: null, endDate: null, dates: [] };
    }

    prevMs = ms;
  }

  let current = { length: 0, startDate: null, endDate: null };
  let endMs = null;
  for (let i = days.length - 1; i >= 0; i -= 1) {
    const day = days[i];
    if (day.count <= 0) {
      break;
    }
    const ms = parseIsoDateUtc(day.date).getTime();
    if (endMs !== null && endMs - ms !== 86_400_000) {
      break;
    }
    current.length += 1;
    current.startDate = day.date;
    if (!current.endDate) {
      current.endDate = day.date;
    }
    endMs = ms;
  }

  return { longest, current };
}

function buildGridSlots(days) {
  const firstDate = parseIsoDateUtc(days[0].date);
  const firstWeekday = firstDate.getUTCDay(); // 0 (Sun) .. 6 (Sat)
  const firstMs = firstDate.getTime();
  const byDate = new Map(days.map((d) => [d.date, d.count]));

  const slots = [];
  for (let col = 0; col < LAYOUT.grid.columns; col += 1) {
    const weekCells = [];
    for (let row = 0; row < LAYOUT.grid.rows; row += 1) {
      const offsetDays = col * 7 + row - firstWeekday;
      const cellDate = new Date(firstMs + offsetDays * 86_400_000);
      const iso = cellDate.toISOString().slice(0, 10);
      const count = byDate.get(iso);
      weekCells.push({
        col,
        row,
        date: iso,
        count: count ?? null,
      });
    }
    slots.push(weekCells);
  }
  return slots;
}

function buildStreakKeyframes(streakDates) {
  if (streakDates.length === 0) {
    return '';
  }

  const revealEnd = 30;
  const stepWindow = 22;
  const holdEnd = 88;
  const fadeEnd = 94;

  return streakDates
    .map((_, index) => {
      const step = streakDates.length === 1 ? 0 : (index / (streakDates.length - 1)) * stepWindow;
      const startPct = Math.round((revealEnd + step) * 100) / 100;
      const litPct = Math.round((startPct + 2) * 100) / 100;
      return `@keyframes streak-day-${index + 1}{0%,${startPct}%{fill:var(--base-fill)} ${litPct}%,${holdEnd}%{fill:${PALETTE.highlight}} ${fadeEnd}%,100%{fill:var(--base-fill)}}`;
    })
    .join('\n    ');
}

function buildStreakAnimations(streakDates) {
  return streakDates
    .map(
      (_, index) =>
        `      .day-streak.streak-${index + 1}{animation:streak-day-${index + 1} ${LOOP_SECONDS}s ease-out 0s infinite both}`,
    )
    .join('\n');
}

function buildGridMarkup(weeks, longestDates) {
  const { left, top, cellSize, pitch, radius } = LAYOUT.grid;
  const streakIndexByDate = new Map(longestDates.map((d, i) => [d, i + 1]));

  return weeks
    .map((week, col) => {
      const weekDelay = formatSeconds((col / LAYOUT.grid.columns) * 3.2);
      const cells = week
        .map((cell) => {
          const x = left + cell.col * pitch;
          const y = top + cell.row * pitch;
          if (cell.count === null) {
            return `        <rect class="day-empty" x="${x}" y="${y}" width="${cellSize}" height="${cellSize}" rx="${radius}" fill="none"/>`;
          }
          const baseColor = getCountColor(cell.count);
          const streakIdx = streakIndexByDate.get(cell.date);
          if (streakIdx) {
            return `        <rect class="day-cell day-streak streak-${streakIdx}" data-date="${cell.date}" data-count="${cell.count}" x="${x}" y="${y}" width="${cellSize}" height="${cellSize}" rx="${radius}" fill="${baseColor}" style="--base-fill:${baseColor}"/>`;
          }
          return `        <rect class="day-cell" data-date="${cell.date}" data-count="${cell.count}" x="${x}" y="${y}" width="${cellSize}" height="${cellSize}" rx="${radius}" fill="${baseColor}"/>`;
        })
        .join('\n');

      return `      <g class="week-col" data-week="${col}" style="--week-delay:${weekDelay}">\n${cells}\n      </g>`;
    })
    .join('\n');
}

function buildSvg(data) {
  const { contributionsTotal, restrictedContributions, contributionDays } = data;
  const { longest, current } = computeStreaks(contributionDays);
  const weeks = buildGridSlots(contributionDays);
  const title = LAYOUT.title;
  const stats = LAYOUT.stats;

  const firstDate = contributionDays[0].date;
  const lastDate = contributionDays.at(-1).date;
  const fullRange = formatDateRange(firstDate, lastDate);
  const longestRange = formatDateRange(longest.startDate, longest.endDate);
  const currentRange = formatDateRange(current.startDate, current.endDate);
  const longestUnit = longest.length === 1 ? 'day' : 'days';
  const currentUnit = current.length === 1 ? 'day' : 'days';

  const streakKeyframes = buildStreakKeyframes(longest.dates);
  const streakAnimations = buildStreakAnimations(longest.dates);
  const gridMarkup = buildGridMarkup(weeks, longest.dates);

  const description = `Contribution streak card: ${contributionsTotal} total contributions (${restrictedContributions} private) from ${fullRange}. Longest streak: ${longest.length} ${longestUnit} (${longestRange}). Current streak: ${current.length} ${currentUnit} (${currentRange}).`;

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${VIEWBOX.width} ${VIEWBOX.height}" width="${VIEWBOX.width}" height="${VIEWBOX.height}" preserveAspectRatio="xMidYMid meet" role="img" aria-labelledby="streak-title streak-desc">
  <title id="streak-title">Streak</title>
  <desc id="streak-desc">${escapeXml(description)}</desc>
  <style>
    .week-col{opacity:1}
    .day-streak{fill:${PALETTE.highlight}}
    @keyframes week-reveal{0%{opacity:0}4%{opacity:1}88%{opacity:1}94%,100%{opacity:0}}
    ${streakKeyframes}
    @media (prefers-reduced-motion:no-preference){
      .week-col{animation:week-reveal ${LOOP_SECONDS}s ease-out infinite both;animation-delay:calc(var(--week-delay) - ${LOOP_SECONDS}s)}
${streakAnimations}
    }
    @media (prefers-reduced-motion:reduce){
      .week-col{animation:none;opacity:1}
      .day-streak{animation:none;fill:${PALETTE.highlight}}
    }
  </style>
  <rect id="card" x="${CARD.x}" y="${CARD.y}" width="${CARD.width}" height="${CARD.height}" rx="${CARD.radius}" fill="${PALETTE.background}" stroke="${PALETTE.border}" stroke-width="1"/>
  <g id="streak-content" font-family="${MONO_FONT}">
    <g id="title-bar">
      <rect id="title-mark" x="${title.squareX}" y="${title.squareY}" width="${title.squareSize}" height="${title.squareSize}" rx="1" fill="${PALETTE.accent}"/>
      <text class="title-streak" x="${title.streakX}" y="${title.baselineY}" fill="${PALETTE.text}" font-size="14" font-weight="700">streak</text>
      <text class="title-subtitle" x="${title.subtitleX}" y="${title.baselineY}" fill="${PALETTE.muted}" font-size="14" font-weight="400">contributions in the last year</text>
      <rect x="${LAYOUT.innerLeft}" y="${title.dividerY}" width="${LAYOUT.innerRight - LAYOUT.innerLeft}" height="1" fill="${PALETTE.border}"/>
    </g>
    <g id="contribution-grid" data-columns="${LAYOUT.grid.columns}" data-rows="${LAYOUT.grid.rows}" data-days="${contributionDays.length}">
${gridMarkup}
    </g>
    <rect class="stats-divider" x="${LAYOUT.innerLeft}" y="${stats.ruleY}" width="${LAYOUT.innerRight - LAYOUT.innerLeft}" height="1" fill="${PALETTE.border}"/>
    <g id="streak-stats">
      <g id="stat-total">
        <text class="total-value" x="${stats.col1X}" y="${stats.totalValueY}" fill="${PALETTE.text}" font-size="40" font-weight="700">${contributionsTotal}</text>
        <text class="total-label" x="${stats.col1X}" y="${stats.totalLabelY}" fill="${PALETTE.muted}" font-size="14" font-weight="400">contributions in the last year</text>
        <circle class="private-dot" cx="${stats.privateDotX}" cy="${stats.privateDotY}" r="3" fill="${PALETTE.accent}"/>
        <text class="private-label" x="${stats.privateTextX}" y="${stats.privateTextY}" fill="${PALETTE.muted}" font-size="12" font-weight="400">${restrictedContributions} private</text>
      </g>
      <g id="stat-longest">
        <text class="stat-label" x="${stats.col2X}" y="${stats.streakLabelY}" fill="${PALETTE.muted}" font-size="13" font-weight="400">longest streak</text>
        <text class="stat-value" x="${stats.col2X}" y="${stats.streakValueY}" fill="${PALETTE.accent}" font-size="28" font-weight="700">${longest.length} ${longestUnit}</text>
        <text class="stat-date" x="${stats.col2X}" y="${stats.streakDateY}" fill="${PALETTE.muted}" font-size="13" font-weight="400">${escapeXml(longestRange)}</text>
      </g>
      <g id="stat-current">
        <text class="stat-label" x="${stats.col3X}" y="${stats.streakLabelY}" fill="${PALETTE.muted}" font-size="13" font-weight="400">current streak</text>
        <text class="stat-value" x="${stats.col3X}" y="${stats.streakValueY}" fill="${PALETTE.text}" font-size="28" font-weight="700">${current.length} ${currentUnit}</text>
        <text class="stat-date" x="${stats.col3X}" y="${stats.streakDateY}" fill="${PALETTE.muted}" font-size="13" font-weight="400">${escapeXml(currentRange)}</text>
      </g>
    </g>
  </g>
</svg>
`;
}

async function main() {
  const data = readStreakData();
  const svg = buildSvg(data);

  await mkdir(path.dirname(OUTPUT_PATH), { recursive: true });
  await writeFile(OUTPUT_PATH, svg, 'utf8');

  const { longest, current } = computeStreaks(data.contributionDays);
  const displayPath = path.relative(ROOT_DIR, OUTPUT_PATH).replaceAll(path.sep, '/');
  console.log(
    `Generated ${displayPath}: ${Buffer.byteLength(svg, 'utf8')} bytes, total=${data.contributionsTotal}, private=${data.restrictedContributions}, longest=${longest.length}, current=${current.length}.`,
  );
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
