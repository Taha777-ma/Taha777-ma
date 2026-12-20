import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(SCRIPT_DIR, '..');
const OUTPUT_PATH = path.join(ROOT_DIR, 'assets', 'generated', 'links.svg');

const VIEWBOX = Object.freeze({ width: 1280, height: 214 });
const CARD = Object.freeze({
  x: 0.5,
  y: 0.5,
  width: 1279,
  height: 213,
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
const LOOP_SECONDS = 12;
const BUTTON_ANIMATION = Object.freeze({
  staggerPercent: 1,
  slideInPercent: 4,
  holdEndPercent: 89,
  fadeEndPercent: 94,
  slidePixels: 6,
});
const LAYOUT = Object.freeze({
  innerLeft: 40,
  innerRight: 1240,
  title: Object.freeze({
    squareX: 40,
    squareY: 43,
    squareSize: 8,
    linksX: 58,
    subtitleX: 116,
    baselineY: 55,
    dividerY: 86,
  }),
  buttons: Object.freeze({
    top: 108,
    width: 260,
    height: 88,
    radius: 8,
    borderWidth: 1,
    paddingX: 16,
    iconSize: 24,
    iconTop: 18,
    labelGap: 10,
    labelBaselineOffset: 36,
    valueBaselineOffset: 66,
    labelFontSize: 16,
    valueFontSize: 13,
  }),
});
const SIMPLE_ICONS_VERSION = '16.41.0';

// Paths sourced from simple-icons release 16.41.0.
const SIMPLE_ICON_PATHS = Object.freeze({
  instagram:
    'M7.0301.084c-1.2768.0602-2.1487.264-2.911.5634-.7888.3075-1.4575.72-2.1228 1.3877-.6652.6677-1.075 1.3368-1.3802 2.127-.2954.7638-.4956 1.6365-.552 2.914-.0564 1.2775-.0689 1.6882-.0626 4.947.0062 3.2586.0206 3.6671.0825 4.9473.061 1.2765.264 2.1482.5635 2.9107.308.7889.72 1.4573 1.388 2.1228.6679.6655 1.3365 1.0743 2.1285 1.38.7632.295 1.6361.4961 2.9134.552 1.2773.056 1.6884.069 4.9462.0627 3.2578-.0062 3.668-.0207 4.9478-.0814 1.28-.0607 2.147-.2652 2.9098-.5633.7889-.3086 1.4578-.72 2.1228-1.3881.665-.6682 1.0745-1.3378 1.3795-2.1284.2957-.7632.4966-1.636.552-2.9124.056-1.2809.0692-1.6898.063-4.948-.0063-3.2583-.021-3.6668-.0817-4.9465-.0607-1.2797-.264-2.1487-.5633-2.9117-.3084-.7889-.72-1.4568-1.3876-2.1228C21.2982 1.33 20.628.9208 19.8378.6165 19.074.321 18.2017.1197 16.9244.0645 15.6471.0093 15.236-.005 11.977.0014 8.718.0076 8.31.0215 7.0301.0839m.1402 21.6932c-1.17-.0509-1.8053-.2453-2.2287-.408-.5606-.216-.96-.4771-1.3819-.895-.422-.4178-.6811-.8186-.9-1.378-.1644-.4234-.3624-1.058-.4171-2.228-.0595-1.2645-.072-1.6442-.079-4.848-.007-3.2037.0053-3.583.0607-4.848.05-1.169.2456-1.805.408-2.2282.216-.5613.4762-.96.895-1.3816.4188-.4217.8184-.6814 1.3783-.9003.423-.1651 1.0575-.3614 2.227-.4171 1.2655-.06 1.6447-.072 4.848-.079 3.2033-.007 3.5835.005 4.8495.0608 1.169.0508 1.8053.2445 2.228.408.5608.216.96.4754 1.3816.895.4217.4194.6816.8176.9005 1.3787.1653.4217.3617 1.056.4169 2.2263.0602 1.2655.0739 1.645.0796 4.848.0058 3.203-.0055 3.5834-.061 4.848-.051 1.17-.245 1.8055-.408 2.2294-.216.5604-.4763.96-.8954 1.3814-.419.4215-.8181.6811-1.3783.9-.4224.1649-1.0577.3617-2.2262.4174-1.2656.0595-1.6448.072-4.8493.079-3.2045.007-3.5825-.006-4.848-.0608M16.953 5.5864A1.44 1.44 0 1 0 18.39 4.144a1.44 1.44 0 0 0-1.437 1.4424M5.8385 12.012c.0067 3.4032 2.7706 6.1557 6.173 6.1493 3.4026-.0065 6.157-2.7701 6.1506-6.1733-.0065-3.4032-2.771-6.1565-6.174-6.1498-3.403.0067-6.156 2.771-6.1496 6.1738M8 12.0077a4 4 0 1 1 4.008 3.9921A3.9996 3.9996 0 0 1 8 12.0077',
  github:
    'M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12',
});

const LINKS = Object.freeze([
  Object.freeze({
    label: 'Instagram',
    value: '@mohamedtaha.dev',
    url: 'https://www.instagram.com/mohamedtaha.dev/',
    icon: 'simple-icons',
    slug: 'instagram',
  }),
  Object.freeze({
    label: 'GitHub',
    value: 'Taha777-ma',
    url: 'https://github.com/Taha777-ma',
    icon: 'simple-icons',
    slug: 'github',
  }),
  Object.freeze({
    label: 'Portfolio',
    value: 'mohamed-taha-el-aomari.vercel.app',
    url: 'https://mohamed-taha-el-aomari.vercel.app/',
    icon: 'globe',
  }),
  Object.freeze({
    label: 'Email',
    value: 'aomaritaha@gmail.com',
    url: 'mailto:aomaritaha@gmail.com',
    icon: 'email',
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

function formatNumber(value) {
  const rounded = Math.round(value * 100) / 100;
  return Object.is(rounded, -0) ? '0' : String(rounded);
}

function monoTextWidth(text, fontSize) {
  return Array.from(text).length * fontSize * 0.6;
}

function calculateButtonX(index) {
  const { width } = LAYOUT.buttons;
  const usableWidth = LAYOUT.innerRight - LAYOUT.innerLeft;
  const gap = (usableWidth - LINKS.length * width) / (LINKS.length - 1);
  return LAYOUT.innerLeft + index * (width + gap);
}

function validateLinks() {
  const expectedLabels = ['Instagram', 'GitHub', 'Portfolio', 'Email'];

  if (
    LINKS.length !== expectedLabels.length ||
    LINKS.some(({ label }, index) => label !== expectedLabels[index])
  ) {
    throw new Error('Link order does not match the approved four-button row');
  }

  for (const link of LINKS) {
    if (link.icon !== 'simple-icons') continue;
    const pathData = SIMPLE_ICON_PATHS[link.slug];
    if (typeof pathData !== 'string' || !pathData.startsWith('M') || pathData.includes('__')) {
      throw new Error(`Missing or invalid inline icon path for ${link.label}`);
    }
  }
}

function buildIcon(link, x, y) {
  const transform = `translate(${formatNumber(x)} ${formatNumber(y)})`;

  if (link.icon === 'simple-icons') {
    const pathData = SIMPLE_ICON_PATHS[link.slug];
    return `<g class="logo logo-simple-icons" data-source="simple-icons" transform="${transform}" fill="${PALETTE.text}" aria-hidden="true"><path d="${pathData}"/></g>`;
  }

  if (link.icon === 'globe') {
    return `<g class="logo logo-globe" data-source="drawn" transform="${transform}" fill="none" stroke="${PALETTE.text}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><ellipse cx="12" cy="12" rx="4.4" ry="10"/><line x1="2" y1="12" x2="22" y2="12"/></g>`;
  }

  if (link.icon === 'email') {
    return `<g class="logo logo-email" data-source="drawn" transform="${transform}" fill="none" stroke="${PALETTE.text}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2.5" y="4.5" width="19" height="15" rx="2.5"/><path d="M4 7l8 6 8-6"/></g>`;
  }

  throw new Error(`Unsupported icon type for ${link.label}`);
}

function buildButton(link, index) {
  const buttons = LAYOUT.buttons;
  const number = index + 1;
  const x = calculateButtonX(index);
  const y = buttons.top;
  const iconX = x + buttons.paddingX;
  const iconY = y + buttons.iconTop;
  const labelX = iconX + buttons.iconSize + buttons.labelGap;
  const labelY = y + buttons.labelBaselineOffset;
  const valueX = x + buttons.paddingX;
  const valueY = y + buttons.valueBaselineOffset;
  const maxValueWidth = buttons.width - buttons.paddingX * 2;
  const valueWidth = monoTextWidth(link.value, buttons.valueFontSize);
  const fitAttributes =
    valueWidth > maxValueWidth
      ? ` textLength="${formatNumber(maxValueWidth)}" lengthAdjust="spacingAndGlyphs"`
      : '';

  return `      <g id="link-${number}" class="link-button button-${number}" data-name="${escapeXml(link.label)}">
        <rect class="link-button-bg" x="${formatNumber(x)}" y="${y}" width="${buttons.width}" height="${buttons.height}" rx="${buttons.radius}" fill="${PALETTE.surface}" stroke="${PALETTE.border}" stroke-width="${buttons.borderWidth}"/>
        ${buildIcon(link, iconX, iconY)}
        <text class="link-label" x="${formatNumber(labelX)}" y="${labelY}" fill="${PALETTE.text}" font-size="${buttons.labelFontSize}" font-weight="600">${escapeXml(link.label)}</text>
        <text class="link-value" x="${formatNumber(valueX)}" y="${valueY}" fill="${PALETTE.muted}" font-size="${buttons.valueFontSize}"${fitAttributes}>${escapeXml(link.value)}</text>
      </g>`;
}

function buildButtonKeyframes(count) {
  const { staggerPercent, slideInPercent, holdEndPercent, fadeEndPercent, slidePixels } =
    BUTTON_ANIMATION;

  return Array.from({ length: count }, (_, index) => {
    const start = index * staggerPercent;
    const visible = start + slideInPercent;
    const hidden = start === 0 ? '0%' : `0%,${start}%`;

    return `@keyframes link-${index + 1}{${hidden}{opacity:0;transform:translateY(${slidePixels}px)}${visible}%,${holdEndPercent}%{opacity:1;transform:translateY(0)}${fadeEndPercent}%,100%{opacity:0;transform:translateY(0)}}`;
  }).join('\n    ');
}

function buildButtonAnimations(count) {
  return Array.from(
    { length: count },
    (_, index) =>
      `      .link-button.button-${index + 1}{animation:link-${index + 1} ${LOOP_SECONDS}s ease-out 0s infinite both}`,
  ).join('\n');
}

function buildDescription() {
  const entries = LINKS.map(({ label, value, url }) => `${label} (${value}) at ${url}`);
  return `Links card with four visual buttons: ${entries.join('; ')}. No clickable links or external resources are embedded in the SVG.`;
}

function buildSvg() {
  const title = LAYOUT.title;
  const buttonKeyframes = buildButtonKeyframes(LINKS.length);
  const buttonAnimations = buildButtonAnimations(LINKS.length);
  const buttons = LINKS.map((link, index) => buildButton(link, index)).join('\n');
  const description = buildDescription();

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${VIEWBOX.width} ${VIEWBOX.height}" width="${VIEWBOX.width}" height="${VIEWBOX.height}" preserveAspectRatio="xMidYMid meet" role="img" aria-labelledby="links-title links-desc">
  <title id="links-title">Links</title>
  <desc id="links-desc">${escapeXml(description)}</desc>
  <style>
    .link-button{opacity:1;transform:none}
    ${buttonKeyframes}
    @media (prefers-reduced-motion:no-preference){
${buttonAnimations}
    }
    @media (prefers-reduced-motion:reduce){.link-button{animation:none;opacity:1;transform:none}}
  </style>
  <rect id="card" x="${CARD.x}" y="${CARD.y}" width="${CARD.width}" height="${CARD.height}" rx="${CARD.radius}" fill="${PALETTE.background}" stroke="${PALETTE.border}" stroke-width="1"/>
  <g id="links-content" font-family="${MONO_FONT}">
    <g id="title-bar">
      <rect id="title-mark" x="${title.squareX}" y="${title.squareY}" width="${title.squareSize}" height="${title.squareSize}" rx="1" fill="${PALETTE.accent}"/>
      <text class="title-links" x="${title.linksX}" y="${title.baselineY}" fill="${PALETTE.text}" font-size="14" font-weight="700">links</text>
      <text class="title-subtitle" x="${title.subtitleX}" y="${title.baselineY}" fill="${PALETTE.muted}" font-size="14" font-weight="400">find me online</text>
      <rect x="${LAYOUT.innerLeft}" y="${title.dividerY}" width="${LAYOUT.innerRight - LAYOUT.innerLeft}" height="1" fill="${PALETTE.border}"/>
    </g>
    <g id="link-list">
${buttons}
    </g>
  </g>
</svg>
`;
}

async function main() {
  validateLinks();
  const svg = buildSvg();

  await mkdir(path.dirname(OUTPUT_PATH), { recursive: true });
  await writeFile(OUTPUT_PATH, svg, 'utf8');

  const simpleIconsCount = LINKS.filter(({ icon }) => icon === 'simple-icons').length;
  const drawnCount = LINKS.length - simpleIconsCount;
  const displayPath = path.relative(ROOT_DIR, OUTPUT_PATH).replaceAll(path.sep, '/');
  console.log(
    `Generated ${displayPath}: ${Buffer.byteLength(svg, 'utf8')} bytes, ${LINKS.length} link buttons (${simpleIconsCount} simple-icons ${SIMPLE_ICONS_VERSION} paths, ${drawnCount} drawn line icons).`,
  );
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
