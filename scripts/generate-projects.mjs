import { existsSync, readFileSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(SCRIPT_DIR, '..');
const DATA_PATH = path.join(ROOT_DIR, 'assets', 'data', 'github.json');
const OUTPUT_PATH = path.join(ROOT_DIR, 'assets', 'generated', 'projects.svg');
const PROFILE_REPOSITORY = 'Taha777-ma';
const VIEWBOX_WIDTH = 1280;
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
const LOOP_SECONDS = 12;
const CARD_ANIMATION = Object.freeze({
  inEndPercent: 5,
  holdEndPercent: 89,
  outEndPercent: 94,
  slidePixels: 8,
});
const TAG_ANIMATION = Object.freeze({
  firstStartPercent: 6,
  staggerSeconds: 0.1,
  popPercent: 2.5,
});
const FIXED_TAGS = Object.freeze({
  'TS-Multi-Techniques': Object.freeze(['Laravel', 'PHP', 'MySQL']),
});
const LAYOUT = Object.freeze({
  outerPadding: 40,
  innerRight: 1240,
  title: Object.freeze({
    squareX: 40,
    squareY: 43,
    squareSize: 8,
    projectsX: 58,
    subtitleX: 141,
    baselineY: 55,
    dividerY: 86,
  }),
  project: Object.freeze({
    top: 108,
    height: 184,
    gap: 20,
    radius: 16,
    paddingX: 32,
    bottomPadding: 28,
    nameBaselineOffset: 44,
    descriptionBaselineOffset: 81,
    descriptionLineHeight: 24,
    descriptionFontSize: 16,
    descriptionMaxChars: 60,
    bottomRowOffset: 134,
    bottomRowHeight: 28,
    bottomRowBaselineOffset: 152,
    pillRadius: 14,
    pillPaddingX: 14,
    pillGap: 10,
    pillFontSize: 12,
    metaFontSize: 15,
    metaGap: 24,
  }),
});

function escapeXml(value) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function monoTextWidth(text, fontSize) {
  return Array.from(text).length * fontSize * 0.6;
}

function formatNumber(value) {
  return String(Math.round(value * 100) / 100);
}

function formatPercent(value) {
  return String(Math.round(value * 1000) / 1000);
}

function readRepositories() {
  if (!existsSync(DATA_PATH)) {
    throw new Error('assets/data/github.json is missing; run the GitHub fetch step first');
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

  if (!Array.isArray(parsed.repositories)) {
    throw new Error('assets/data/github.json field "repositories" must be an array');
  }

  return parsed.repositories;
}

function selectProjects(repositories) {
  return repositories
    .filter(
      (repository) =>
        repository &&
        typeof repository === 'object' &&
        !Array.isArray(repository) &&
        repository.fork === false &&
        repository.name !== PROFILE_REPOSITORY,
    )
    .map((repository) => {
      const name =
        typeof repository.name === 'string' && repository.name.length > 0 ? repository.name : null;
      const description =
        typeof repository.description === 'string' && repository.description.trim().length > 0
          ? repository.description.trim()
          : null;
      const rawLanguage =
        typeof repository.language === 'string' && repository.language.length > 0
          ? repository.language
          : null;
      const language = rawLanguage === 'Blade' ? 'PHP' : rawLanguage;
      const stars =
        typeof repository.stars === 'number' && Number.isFinite(repository.stars)
          ? repository.stars
          : null;
      const tags = name && Object.hasOwn(FIXED_TAGS, name) ? [...FIXED_TAGS[name]] : [];

      return { name, description, language, stars, tags };
    });
}

function truncateLine(value, maxChars) {
  if (value.length <= maxChars) {
    return value;
  }

  const ellipsis = '\u2026';
  const limit = Math.max(1, maxChars - 1);
  let cut = value.slice(0, limit);
  const lastSpace = cut.lastIndexOf(' ');

  if (lastSpace > 0) {
    cut = cut.slice(0, lastSpace);
  }

  return `${cut.replace(/[,\s]+$/, '')}${ellipsis}`;
}

function wrapDescription(text, maxChars) {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) {
    return [];
  }

  const greedyLines = [];
  let current = '';

  for (const word of words) {
    if (!current) {
      current = word;
    } else if (current.length + 1 + word.length <= maxChars) {
      current += ` ${word}`;
    } else {
      greedyLines.push(current);
      current = word;
    }
  }

  if (current) {
    greedyLines.push(current);
  }

  if (greedyLines.length === 1) {
    return [truncateLine(greedyLines[0], maxChars)];
  }

  if (greedyLines.length === 2) {
    let best = greedyLines;
    let bestScore = Math.max(greedyLines[0].length, greedyLines[1].length);

    for (let index = 1; index < words.length; index += 1) {
      const first = words.slice(0, index).join(' ');
      const second = words.slice(index).join(' ');

      if (first.length > maxChars || second.length > maxChars) {
        continue;
      }

      const score = Math.max(first.length, second.length);
      if (score < bestScore) {
        best = [first, second];
        bestScore = score;
      }
    }

    return best;
  }

  return [
    truncateLine(greedyLines[0], maxChars),
    truncateLine(greedyLines.slice(1).join(' '), maxChars),
  ];
}

function buildDescriptionMarkup(description, leftX, firstBaselineY) {
  const project = LAYOUT.project;
  const lines = wrapDescription(description, project.descriptionMaxChars);
  if (lines.length === 0) {
    return '';
  }

  if (lines.length === 1) {
    return `<text class="project-description" x="${leftX}" y="${firstBaselineY}" fill="${PALETTE.muted}" font-size="${project.descriptionFontSize}">${escapeXml(lines[0])}</text>`;
  }

  const spans = lines
    .map(
      (line, index) =>
        `<tspan x="${leftX}" y="${firstBaselineY + index * project.descriptionLineHeight}">${escapeXml(line)}</tspan>`,
    )
    .join(' ');
  return `<text class="project-description" fill="${PALETTE.muted}" font-size="${project.descriptionFontSize}">${spans}</text>`;
}

function buildTagsMarkup(tags, leftX, topY, baselineY) {
  if (tags.length === 0) {
    return '';
  }

  const project = LAYOUT.project;
  let currentX = leftX;
  const items = tags.map((tag, index) => {
    const width = Math.ceil(monoTextWidth(tag, project.pillFontSize) + project.pillPaddingX * 2);
    const markup = `<g class="tag tag-${index + 1}" data-tag="${escapeXml(tag)}"><rect x="${currentX}" y="${topY}" width="${width}" height="${project.bottomRowHeight}" rx="${project.pillRadius}" fill="${PALETTE.background}" stroke="${PALETTE.border}" stroke-width="1"/><text x="${currentX + project.pillPaddingX}" y="${baselineY}" fill="${PALETTE.text}" font-size="${project.pillFontSize}" font-weight="500">${escapeXml(tag)}</text></g>`;
    currentX += width + project.pillGap;
    return markup;
  });

  return `<g class="project-tags">${items.join('')}</g>`;
}

function buildMetaMarkup(projectData, rightX, baselineY) {
  const project = LAYOUT.project;
  const hasLanguage = projectData.language !== null;
  const hasStars = projectData.stars !== null;

  if (!hasLanguage && !hasStars) {
    return '';
  }

  const languageWidth = hasLanguage
    ? 8 + 8 + monoTextWidth(projectData.language, project.metaFontSize)
    : 0;
  const starGlyphWidth = monoTextWidth('\u2605', 14);
  const starCount = hasStars ? String(projectData.stars) : '';
  const starCountWidth = hasStars
    ? monoTextWidth(starCount, project.metaFontSize)
    : 0;
  const starsWidth = hasStars ? starGlyphWidth + 6 + starCountWidth : 0;
  const gap = hasLanguage && hasStars ? project.metaGap : 0;
  let x = rightX - (languageWidth + gap + starsWidth);
  const elements = [];

  if (hasLanguage) {
    elements.push(
      `<circle class="language-dot" cx="${formatNumber(x + 4)}" cy="${formatNumber(baselineY - 5)}" r="4" fill="${PALETTE.accent}"/>`,
    );
    elements.push(
      `<text class="language-name" x="${formatNumber(x + 16)}" y="${baselineY}" fill="${PALETTE.muted}" font-size="${project.metaFontSize}">${escapeXml(projectData.language)}</text>`,
    );
    x += languageWidth + gap;
  }

  if (hasStars) {
    elements.push(
      `<text class="star-glyph" x="${formatNumber(x)}" y="${baselineY}" fill="${PALETTE.accent}" font-size="14">\u2605</text>`,
    );
    elements.push(
      `<text class="star-count" x="${formatNumber(x + starGlyphWidth + 6)}" y="${baselineY}" fill="${PALETTE.muted}" font-size="${project.metaFontSize}">${escapeXml(starCount)}</text>`,
    );
  }

  const attributes = ['class="project-meta"'];
  if (hasLanguage) {
    attributes.push(`data-language="${escapeXml(projectData.language)}"`);
  }
  if (hasStars) {
    attributes.push(`data-stars="${escapeXml(starCount)}"`);
  }

  return `<g ${attributes.join(' ')}>${elements.join('')}</g>`;
}

function buildProjectCard(projectData, index, top) {
  const project = LAYOUT.project;
  const cardX = LAYOUT.outerPadding;
  const cardWidth = LAYOUT.innerRight - LAYOUT.outerPadding;
  const leftX = cardX + project.paddingX;
  const rightX = LAYOUT.innerRight - project.paddingX;
  const repositoryAttribute =
    projectData.name !== null ? ` data-repository="${escapeXml(projectData.name)}"` : '';
  const lines = [
    `      <g id="project-${index + 1}" class="project-card"${repositoryAttribute}>`,
    `        <rect class="project-surface" x="${cardX}" y="${top}" width="${cardWidth}" height="${project.height}" rx="${project.radius}" fill="${PALETTE.surface}" stroke="${PALETTE.border}" stroke-width="1"/>`,
  ];

  if (projectData.name !== null) {
    lines.push(
      `        <text class="project-name" x="${leftX}" y="${top + project.nameBaselineOffset}" fill="${PALETTE.text}" font-size="22" font-weight="700">${escapeXml(projectData.name)}</text>`,
    );
  }

  if (projectData.description !== null) {
    const descriptionMarkup = buildDescriptionMarkup(
      projectData.description,
      leftX,
      top + project.descriptionBaselineOffset,
    );
    if (descriptionMarkup) {
      lines.push(`        ${descriptionMarkup}`);
    }
  }

  const tagsMarkup = buildTagsMarkup(
    projectData.tags,
    leftX,
    top + project.bottomRowOffset,
    top + project.bottomRowBaselineOffset,
  );
  if (tagsMarkup) {
    lines.push(`        ${tagsMarkup}`);
  }

  const metaMarkup = buildMetaMarkup(
    projectData,
    rightX,
    top + project.bottomRowBaselineOffset,
  );
  if (metaMarkup) {
    lines.push(`        ${metaMarkup}`);
  }

  lines.push('      </g>');
  return lines.join('\n');
}

function buildTagKeyframes(maxTagCount) {
  const staggerPercent = (TAG_ANIMATION.staggerSeconds / LOOP_SECONDS) * 100;

  return Array.from({ length: maxTagCount }, (_, index) => {
    const start = TAG_ANIMATION.firstStartPercent + index * staggerPercent;
    const visible = start + TAG_ANIMATION.popPercent;
    const hidden = `0%,${formatPercent(start)}%`;

    return `@keyframes tag-pop-${index + 1}{${hidden}{opacity:0;transform:scale(.82)}${formatPercent(visible)}%,${CARD_ANIMATION.holdEndPercent}%{opacity:1;transform:scale(1)}${CARD_ANIMATION.outEndPercent}%,100%{opacity:0;transform:scale(1)}}`;
  }).join('\n    ');
}

function buildTagAnimations(maxTagCount) {
  return Array.from(
    { length: maxTagCount },
    (_, index) =>
      `      .tag.tag-${index + 1}{animation:tag-pop-${index + 1} ${LOOP_SECONDS}s ease-out 0s infinite both}`,
  ).join('\n');
}

function buildAccessibleDescription(projects) {
  if (projects.length === 0) {
    return 'No public project repositories are currently listed.';
  }

  const summaries = projects.map((projectData) => {
    const parts = [];
    if (projectData.name !== null && projectData.description !== null) {
      parts.push(`${projectData.name} \u2014 ${projectData.description}`);
    } else if (projectData.name !== null) {
      parts.push(projectData.name);
    } else if (projectData.description !== null) {
      parts.push(projectData.description);
    }
    if (projectData.language !== null) {
      parts.push(`Language: ${projectData.language}.`);
    }
    if (projectData.stars !== null) {
      parts.push(`Stars: ${projectData.stars}.`);
    }
    if (projectData.tags.length > 0) {
      parts.push(`Tags: ${projectData.tags.join(', ')}.`);
    }
    return parts.join(' ');
  });

  return `Selected repositories: ${summaries.join(' | ')}`;
}

function calculateViewBoxHeight(projectCount) {
  const project = LAYOUT.project;
  if (projectCount === 0) {
    return project.top + project.bottomPadding;
  }

  return project.top + projectCount * project.height + (projectCount - 1) * project.gap + project.bottomPadding;
}

function buildSvg(projects) {
  const project = LAYOUT.project;
  const title = LAYOUT.title;
  const viewBoxHeight = calculateViewBoxHeight(projects.length);
  const maxTagCount = projects.reduce(
    (maximum, projectData) => Math.max(maximum, projectData.tags.length),
    0,
  );
  const tagKeyframes = maxTagCount > 0 ? `\n    ${buildTagKeyframes(maxTagCount)}` : '';
  const tagAnimations = maxTagCount > 0 ? `\n${buildTagAnimations(maxTagCount)}` : '';
  const cards = projects
    .map((projectData, index) =>
      buildProjectCard(
        projectData,
        index,
        project.top + index * (project.height + project.gap),
      ),
    )
    .join('\n');
  const projectList = cards ? `\n${cards}\n    ` : '';
  const description = buildAccessibleDescription(projects);

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${VIEWBOX_WIDTH} ${viewBoxHeight}" width="${VIEWBOX_WIDTH}" height="${viewBoxHeight}" preserveAspectRatio="xMidYMid meet" role="img" aria-labelledby="projects-title projects-desc">
  <title id="projects-title">Projects</title>
  <desc id="projects-desc">${escapeXml(description)}</desc>
  <style>
    .project-card,.tag{opacity:1;transform:none}
    .tag{transform-box:fill-box;transform-origin:50% 50%}
    @keyframes projects-card{0%{opacity:0;transform:translateY(${CARD_ANIMATION.slidePixels}px)}${CARD_ANIMATION.inEndPercent}%,${CARD_ANIMATION.holdEndPercent}%{opacity:1;transform:translateY(0)}${CARD_ANIMATION.outEndPercent}%,100%{opacity:0;transform:translateY(0)}}${tagKeyframes}
    @media (prefers-reduced-motion:no-preference){
      .project-card{animation:projects-card ${LOOP_SECONDS}s ease-in-out 0s infinite both}${tagAnimations}
    }
    @media (prefers-reduced-motion:reduce){.project-card,.tag{animation:none;opacity:1;transform:none}}
  </style>
  <rect id="card" x="0.5" y="0.5" width="${VIEWBOX_WIDTH - 1}" height="${viewBoxHeight - 1}" rx="24" fill="${PALETTE.background}" stroke="${PALETTE.border}" stroke-width="1"/>
  <g id="projects-content" font-family="${MONO_FONT}">
    <g id="title-bar">
      <rect id="title-mark" x="${title.squareX}" y="${title.squareY}" width="${title.squareSize}" height="${title.squareSize}" rx="1" fill="${PALETTE.accent}"/>
      <text class="title-projects" x="${title.projectsX}" y="${title.baselineY}" fill="${PALETTE.text}" font-size="14" font-weight="700">projects</text>
      <text class="title-subtitle" x="${title.subtitleX}" y="${title.baselineY}" fill="${PALETTE.muted}" font-size="14" font-weight="400">selected repositories</text>
      <rect x="${LAYOUT.outerPadding}" y="${title.dividerY}" width="${LAYOUT.innerRight - LAYOUT.outerPadding}" height="1" fill="${PALETTE.border}"/>
    </g>
    <g id="project-list">${projectList}</g>
  </g>
</svg>
`;
}

async function main() {
  const repositories = readRepositories();
  const projects = selectProjects(repositories);
  const svg = buildSvg(projects);

  await mkdir(path.dirname(OUTPUT_PATH), { recursive: true });
  await writeFile(OUTPUT_PATH, svg, 'utf8');

  const displayPath = path.relative(ROOT_DIR, OUTPUT_PATH).replaceAll(path.sep, '/');
  console.log(
    `Generated ${displayPath}: ${Buffer.byteLength(svg, 'utf8')} bytes, ${projects.length} project card${projects.length === 1 ? '' : 's'}.`,
  );
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
