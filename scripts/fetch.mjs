import { mkdir, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(SCRIPT_DIR, '..');
const OUTPUT_DIR = path.join(ROOT_DIR, 'assets', 'data');
const OUTPUT_PATH = path.join(OUTPUT_DIR, 'github.json');
const USERNAME = 'Taha777-ma';
const API_ROOT = 'https://api.github.com';
const API_VERSION = '2022-11-28';
const USER_AGENT = 'Taha777-ma-profile-fetch';
const PER_PAGE = 100;
const MAX_SERVER_RETRIES = 2;
const RETRY_DELAY_MS = 500;
const REQUEST_TIMEOUT_MS = 30_000;

const CONTRIBUTIONS_QUERY = `query ProfileContributions {
  user(login: "${USERNAME}") {
    contributionsCollection {
      totalCommitContributions
      restrictedContributionsCount
      totalPullRequestContributions
      totalPullRequestReviewContributions
      totalIssueContributions
      totalRepositoryContributions
      contributionCalendar {
        totalContributions
        weeks {
          contributionDays {
            date
            contributionCount
          }
        }
      }
    }
  }
}`;

class GitHubHttpError extends Error {
  constructor(message, status, isRateLimit = false) {
    super(message);
    this.name = 'GitHubHttpError';
    this.status = status;
    this.isRateLimit = isRateLimit;
  }
}

function sleep(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

function sanitizeText(value, token) {
  let text = String(value ?? '');
  if (token) {
    text = text.split(token).join('[redacted]');
  }
  text = text.replace(/Bearer\s+[^\s"']+/gi, 'Bearer [redacted]');
  return text.replace(/\b(?:gh[pousr]_[A-Za-z0-9_]{8,}|github_pat_[A-Za-z0-9_]{8,})\b/g, '[redacted]');
}

function describeNetworkFailure(error, token) {
  if (
    error &&
    typeof error === 'object' &&
    (error.name === 'TimeoutError' || error.name === 'AbortError')
  ) {
    return 'request timed out';
  }

  const cause = error && typeof error === 'object' ? error.cause : null;
  const causeCode =
    cause && typeof cause === 'object' && typeof cause.code === 'string' ? cause.code : null;
  const causeMessage =
    cause && typeof cause === 'object' && typeof cause.message === 'string'
      ? cause.message
      : null;
  const pieces = [causeCode, causeMessage].filter(Boolean);

  if (pieces.length > 0) {
    return sanitizeText(pieces.join(': '), token);
  }

  if (error instanceof Error) {
    return sanitizeText(error.message, token);
  }

  return 'unknown network failure';
}

function getRateLimitDetails(headers) {
  const details = [];
  const retryAfter = headers.get('retry-after');

  if (retryAfter) {
    const seconds = Number(retryAfter);
    if (Number.isFinite(seconds) && seconds >= 0) {
      details.push(`retry after ${seconds} seconds`);
    } else {
      const retryDate = new Date(retryAfter);
      if (!Number.isNaN(retryDate.getTime())) {
        details.push(`retry after ${retryDate.toISOString()}`);
      }
    }
  }

  const reset = headers.get('x-ratelimit-reset');
  if (reset) {
    const seconds = Number(reset);
    if (Number.isFinite(seconds) && seconds > 0) {
      const resetAt = new Date(seconds * 1000);
      if (!Number.isNaN(resetAt.getTime())) {
        details.push(`rate limit resets at ${resetAt.toISOString()}`);
      }
    }
  }

  return details;
}

function makeHttpError(response, description, attempts) {
  const status = response.status;
  const headers = response.headers;
  const attemptNote = attempts > 1 ? ` after ${attempts} attempts` : '';

  if (status === 401) {
    return new GitHubHttpError(
      `GitHub API authentication failed (HTTP 401) while ${description}. Check GITHUB_TOKEN.`,
      status,
    );
  }

  if (status === 403 || status === 429) {
    const remaining = headers.get('x-ratelimit-remaining');
    const retryAfter = headers.get('retry-after');
    const isRateLimit = status === 429 || remaining === '0' || retryAfter !== null;

    if (isRateLimit) {
      const details = getRateLimitDetails(headers);
      const detailNote = details.length > 0 ? ` (${details.join('; ')})` : '';
      return new GitHubHttpError(
        `GitHub API rate limit exceeded (HTTP ${status}) while ${description}${detailNote}.`,
        status,
        true,
      );
    }

    return new GitHubHttpError(
      `GitHub API request was forbidden (HTTP 403) while ${description}. Check that GITHUB_TOKEN has read-only access to the required public data.`,
      status,
    );
  }

  return new GitHubHttpError(
    `GitHub API request failed (HTTP ${status})${attemptNote} while ${description}.`,
    status,
  );
}

async function discardBody(response) {
  try {
    await response.body?.cancel();
  } catch {}
}

async function requestJson(url, options) {
  const { token, description, method = 'GET', body, headers = {} } = options;
  const requestHeaders = {
    Accept: 'application/vnd.github+json',
    Authorization: `Bearer ${token}`,
    'User-Agent': USER_AGENT,
    'X-GitHub-Api-Version': API_VERSION,
    ...headers,
  };

  for (let attempts = 1; ; attempts += 1) {
    let response;
    try {
      response = await fetch(url, {
        method,
        headers: requestHeaders,
        body,
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (error) {
      const detail = describeNetworkFailure(error, token);
      throw new Error(`Network error while ${description} (${detail}).`);
    }

    if (response.status >= 500 && response.status <= 599 && attempts <= MAX_SERVER_RETRIES) {
      await discardBody(response);
      await sleep(RETRY_DELAY_MS * attempts);
      continue;
    }

    if (!response.ok) {
      const error = makeHttpError(response, description, attempts);
      await discardBody(response);
      throw error;
    }

    let text;
    try {
      text = await response.text();
    } catch (error) {
      const detail = describeNetworkFailure(error, token);
      throw new Error(`Network error while reading the GitHub API response for ${description} (${detail}).`);
    }

    if (!text.trim()) {
      throw new Error(`GitHub API returned an empty response while ${description}.`);
    }

    try {
      return { data: JSON.parse(text), headers: response.headers };
    } catch {
      throw new Error(`GitHub API returned invalid JSON while ${description}.`);
    }
  }
}

function toNonNegativeInteger(value) {
  return Number.isSafeInteger(value) && value >= 0 ? value : null;
}

function isOwnedPublicRepository(repository) {
  if (!repository || typeof repository !== 'object') {
    return false;
  }

  const ownerLogin = repository.owner?.login;
  if (typeof ownerLogin !== 'string' || ownerLogin.toLowerCase() !== USERNAME.toLowerCase()) {
    return false;
  }

  if (repository.private === true) {
    return false;
  }

  if (typeof repository.visibility === 'string' && repository.visibility !== 'public') {
    return false;
  }

  return true;
}

function toRepositoryRecord(repository) {
  return {
    name: typeof repository.name === 'string' ? repository.name : null,
    description: typeof repository.description === 'string' ? repository.description : null,
    url: typeof repository.html_url === 'string' ? repository.html_url : null,
    language: typeof repository.language === 'string' ? repository.language : null,
    stars: toNonNegativeInteger(repository.stargazers_count),
    fork: typeof repository.fork === 'boolean' ? repository.fork : null,
  };
}

async function fetchRepositories(token) {
  const repositories = [];

  for (let page = 1; ; page += 1) {
    const url = new URL(`${API_ROOT}/users/${encodeURIComponent(USERNAME)}/repos`);
    url.searchParams.set('per_page', String(PER_PAGE));
    url.searchParams.set('page', String(page));
    url.searchParams.set('type', 'owner');
    url.searchParams.set('sort', 'full_name');
    url.searchParams.set('direction', 'asc');

    const { data } = await requestJson(url, {
      token,
      description: `fetching public repositories (page ${page})`,
    });

    if (!Array.isArray(data)) {
      throw new Error(`GitHub API returned an unexpected repository payload on page ${page}.`);
    }

    for (const repository of data) {
      if (isOwnedPublicRepository(repository)) {
        repositories.push(toRepositoryRecord(repository));
      }
    }

    if (data.length < PER_PAGE) {
      break;
    }
  }

  return repositories;
}

function calculateStars(repositories) {
  let total = 0;

  for (const repository of repositories) {
    if (repository.fork === true) {
      continue;
    }

    if (repository.fork === null || repository.stars === null) {
      return null;
    }

    total += repository.stars;
  }

  return total;
}

function compareText(left, right) {
  if (left < right) {
    return -1;
  }
  if (left > right) {
    return 1;
  }
  return 0;
}

async function fetchLanguages(token, repositories) {
  const totals = new Map();
  let complete = true;

  for (const repository of repositories) {
    if (!repository.name) {
      complete = false;
      continue;
    }

    const url = `${API_ROOT}/repos/${encodeURIComponent(USERNAME)}/${encodeURIComponent(repository.name)}/languages`;
    let result;

    try {
      result = await requestJson(url, {
        token,
        description: `fetching languages for ${repository.name}`,
      });
    } catch (error) {
      if (error instanceof GitHubHttpError && error.status === 404) {
        complete = false;
        continue;
      }
      throw error;
    }

    const data = result.data;
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      complete = false;
      continue;
    }

    for (const [language, bytes] of Object.entries(data)) {
      if (!Number.isSafeInteger(bytes) || bytes < 0) {
        complete = false;
        continue;
      }

      totals.set(language, (totals.get(language) ?? 0) + bytes);
    }
  }

  if (!complete) {
    return null;
  }

  const sorted = [...totals.entries()]
    .filter(([, bytes]) => bytes > 0)
    .sort((left, right) => right[1] - left[1] || compareText(left[0], right[0]));
  const totalBytes = sorted.reduce((sum, [, bytes]) => sum + bytes, 0);

  if (totalBytes === 0) {
    return [];
  }

  return sorted.map(([name, bytes]) => ({
    name,
    bytes,
    percent: Math.round((bytes / totalBytes) * 10000) / 100,
  }));
}

function normalizeContributionDays(calendar) {
  if (!calendar || typeof calendar !== 'object' || !Array.isArray(calendar.weeks)) {
    return null;
  }

  const days = [];
  for (const week of calendar.weeks) {
    if (!week || typeof week !== 'object' || !Array.isArray(week.contributionDays)) {
      return null;
    }

    for (const day of week.contributionDays) {
      if (!day || typeof day !== 'object' || typeof day.date !== 'string') {
        return null;
      }

      days.push({
        date: day.date,
        count: toNonNegativeInteger(day.contributionCount),
      });
    }
  }

  return days;
}

async function fetchContributions(token) {
  const { data, headers } = await requestJson(`${API_ROOT}/graphql`, {
    token,
    method: 'POST',
    description: 'fetching contribution statistics',
    body: JSON.stringify({ query: CONTRIBUTIONS_QUERY }),
    headers: { 'Content-Type': 'application/json' },
  });

  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('GitHub GraphQL API returned an unexpected response while fetching contribution statistics.');
  }

  const graphQlErrors = Array.isArray(data.errors)
    ? data.errors.filter((error) => error && typeof error === 'object')
    : [];

  const rateLimitError = graphQlErrors.find(
    (error) =>
      error.type === 'RATE_LIMITED' ||
      (typeof error.message === 'string' && /rate limit/i.test(error.message)),
  );

  if (rateLimitError) {
    const details = getRateLimitDetails(headers);
    const detailNote = details.length > 0 ? ` (${details.join('; ')})` : '';
    throw new Error(
      `GitHub API rate limit exceeded while fetching contribution statistics${detailNote}.`,
    );
  }

  const permissionError = graphQlErrors.find(
    (error) =>
      ['FORBIDDEN', 'INSUFFICIENT_SCOPES', 'UNAUTHENTICATED', 'UNAUTHORIZED'].includes(error.type) ||
      (typeof error.message === 'string' &&
        /bad credentials|requires authentication|not authorized|resource not accessible/i.test(
          error.message,
        )),
  );

  if (permissionError) {
    throw new Error(
      'GitHub GraphQL authentication or permission error while fetching contribution statistics. Check GITHUB_TOKEN.',
    );
  }

  const collection = data.data?.user?.contributionsCollection;
  if (!collection || typeof collection !== 'object' || Array.isArray(collection)) {
    return {
      commits: null,
      pullRequests: null,
      issues: null,
      contributionsTotal: null,
      restrictedContributions: null,
      repositoriesCreated: null,
      reviews: null,
      contributionDays: null,
    };
  }

  return {
    commits: toNonNegativeInteger(collection.totalCommitContributions),
    pullRequests: toNonNegativeInteger(collection.totalPullRequestContributions),
    issues: toNonNegativeInteger(collection.totalIssueContributions),
    contributionsTotal: toNonNegativeInteger(collection.contributionCalendar?.totalContributions),
    restrictedContributions: toNonNegativeInteger(collection.restrictedContributionsCount),
    repositoriesCreated: toNonNegativeInteger(collection.totalRepositoryContributions),
    reviews: toNonNegativeInteger(collection.totalPullRequestReviewContributions),
    contributionDays: normalizeContributionDays(collection.contributionCalendar),
  };
}

async function writeOutput(data) {
  await mkdir(OUTPUT_DIR, { recursive: true });
  const temporaryPath = `${OUTPUT_PATH}.${process.pid}.tmp`;

  try {
    await writeFile(temporaryPath, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
    await rename(temporaryPath, OUTPUT_PATH);
  } catch (error) {
    await rm(temporaryPath, { force: true }).catch(() => {});
    throw error;
  }
}

function readToken() {
  const value = process.env.GITHUB_TOKEN;
  if (typeof value !== 'string') {
    return null;
  }

  const token = value.trim();
  return token.length > 0 ? token : null;
}

async function main() {
  const token = readToken();

  if (!token) {
    console.log('GITHUB_TOKEN is not set. Skipping GitHub data fetch; assets/data/github.json was not written.');
    return;
  }

  try {
    const repositories = await fetchRepositories(token);
    const stars = calculateStars(repositories);
    const contributions = await fetchContributions(token);
    const languages = await fetchLanguages(token, repositories);

    const output = {
      fetchedAt: new Date().toISOString(),
      user: USERNAME,
      publicRepos: repositories.length,
      stars,
      commits: contributions.commits,
      pullRequests: contributions.pullRequests,
      issues: contributions.issues,
      contributionsTotal: contributions.contributionsTotal,
      restrictedContributions: contributions.restrictedContributions,
      repositoriesCreated: contributions.repositoriesCreated,
      reviews: contributions.reviews,
      repositories,
      languages,
      contributionDays: contributions.contributionDays,
    };

    await writeOutput(output);

    const displayPath = path.relative(ROOT_DIR, OUTPUT_PATH).replaceAll(path.sep, '/');
    const nullFields = Object.entries(output)
      .filter(([, value]) => value === null)
      .map(([key]) => key);
    const nullNote =
      nullFields.length > 0 ? ` Unavailable fields written as null: ${nullFields.join(', ')}.` : '';
    console.log(`Fetched GitHub data for ${USERNAME} and wrote ${displayPath}.${nullNote}`);
  } catch (error) {
    const message = sanitizeText(error instanceof Error ? error.message : String(error), token);
    console.error(`GitHub fetch failed: ${message}`);
    process.exitCode = 1;
  }
}

main().catch((error) => {
  const message = sanitizeText(error instanceof Error ? error.message : String(error), readToken());
  console.error(`GitHub fetch failed: ${message}`);
  process.exitCode = 1;
});
