import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ASSETS_DIR = resolve(__dirname, '..', 'assets');
const USERNAME = process.env.GITHUB_USERNAME || 'BrikalAdhitama';

const QUERY = `
query($login: String!) {
  user(login: $login) {
    name
    login
    followers { totalCount }
    repositories(first: 100, ownerAffiliations: OWNER, isFork: false) {
      totalCount
      nodes {
        name
        isPrivate
        stargazerCount
        languages(first: 10, orderBy: { field: SIZE, direction: DESC }) {
          edges {
            size
            node { name color }
          }
        }
      }
    }
    pullRequests(first: 1) { totalCount }
    contributionsCollection {
      totalCommitContributions
      totalPullRequestContributions
      totalIssueContributions
      restrictedContributionsCount
      contributionCalendar {
        totalContributions
        weeks {
          contributionDays {
            contributionCount
            date
          }
        }
      }
    }
  }
}
`;

async function loadUserData() {
  const inputIdx = process.argv.indexOf('--input');
  if (inputIdx !== -1 && process.argv[inputIdx + 1]) {
    const raw = readFileSync(process.argv[inputIdx + 1], 'utf8');
    return JSON.parse(raw).data.user;
  }
  const token = process.env.GITHUB_TOKEN;
  if (!token) {
    throw new Error('Provide GITHUB_TOKEN env var or --input <graphql-json-path>');
  }
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'User-Agent': 'BrikalAdhitama-Profile-Stats',
    },
    body: JSON.stringify({ query: QUERY, variables: { login: USERNAME } }),
  });
  if (!res.ok) throw new Error(`GitHub GraphQL failed: HTTP ${res.status}`);
  const json = await res.json();
  if (json.errors) throw new Error(`GraphQL errors: ${JSON.stringify(json.errors)}`);
  return json.data.user;
}

const THEMES = {
  dark: {
    bg: '#14161C',
    card: '#1B1E27',
    border: '#2A2D3C',
    cardBorder: '#262A38',
    title: '#F3F4F8',
    value: '#F4F5FA',
    muted: '#8D93A8',
    subtle: '#646A7F',
    accent: '#8B86C4',
    accentSoft: '#726DA0',
    track: '#232634',
  },
  light: {
    bg: '#F7F8FB',
    card: '#FFFFFF',
    border: '#D8DCE9',
    cardBorder: '#E3E6F0',
    title: '#14161F',
    value: '#14161F',
    muted: '#5A6075',
    subtle: '#7B8299',
    accent: '#645F94',
    accentSoft: '#726DA0',
    track: '#E7EAF3',
  },
};

function escapeXml(str) {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function buildSparkline(weeks, x0, y0, width, height) {
  const recent = weeks.slice(-24).map((w) =>
    w.contributionDays.reduce((sum, d) => sum + d.contributionCount, 0),
  );
  const max = Math.max(1, ...recent);
  const step = recent.length > 1 ? width / (recent.length - 1) : width;
  const pts = recent.map((val, i) => {
    const x = x0 + i * step;
    const y = y0 + height - (val / max) * (height - 4) - 2;
    return [Number(x.toFixed(1)), Number(y.toFixed(1))];
  });
  const line = pts.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x},${y}`).join(' ');
  const area = `${line} L${(x0 + width).toFixed(1)},${(y0 + height).toFixed(1)} L${x0.toFixed(1)},${(y0 + height).toFixed(1)} Z`;
  const last = pts[pts.length - 1] || [x0, y0 + height];
  return { line, area, last };
}

function renderStatsSvg(stats, mode) {
  const t = THEMES[mode];
  const spark = buildSparkline(stats.weeks, 24, 152, 394, 34);

  const cells = [
    { label: 'Contributions (1y)', value: stats.totalContribs.toLocaleString('en-US'), x: 24, y: 54 },
    { label: 'Pull Requests', value: stats.prs.toLocaleString('en-US'), x: 228, y: 54 },
    { label: 'Repositories', value: stats.repos.toLocaleString('en-US'), x: 24, y: 100 },
    { label: 'Followers', value: stats.followers.toLocaleString('en-US'), x: 228, y: 100 },
  ];

  const cellsSvg = cells
    .map(
      (c) => `
    <g transform="translate(${c.x}, ${c.y})">
      <rect width="190" height="38" rx="8" fill="${t.card}" stroke="${t.cardBorder}" stroke-width="1"/>
      <text x="12" y="23.5" fill="${t.muted}" font-size="11.5" font-weight="500" class="sans">${escapeXml(c.label)}</text>
      <text x="178" y="24" text-anchor="end" fill="${t.value}" font-size="14" font-weight="700" class="mono">${escapeXml(c.value)}</text>
    </g>`,
    )
    .join('');

  return `<svg width="442" height="210" viewBox="0 0 442 210" fill="none" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="GitHub Overview for ${escapeXml(USERNAME)}">
  <title>GitHub Overview — ${escapeXml(USERNAME)}</title>
  <defs>
    <linearGradient id="sparkFill-${mode}" x1="0" y1="152" x2="0" y2="188" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="${t.accent}" stop-opacity="0.28"/>
      <stop offset="100%" stop-color="${t.accent}" stop-opacity="0"/>
    </linearGradient>
    <style>
      .sans { font-family: 'Segoe UI', -apple-system, BlinkMacSystemFont, 'Inter', Arial, sans-serif; }
      .mono { font-family: 'Cascadia Code', 'JetBrains Mono', ui-monospace, SFMono-Regular, Consolas, monospace; }
    </style>
  </defs>
  <rect x="0.5" y="0.5" width="441" height="209" rx="14" fill="${t.bg}" stroke="${t.border}" stroke-width="1"/>
  <circle cx="28" cy="29" r="4" fill="${t.accent}"/>
  <text x="40" y="33.5" fill="${t.title}" font-size="13.5" font-weight="700" class="sans">GitHub Overview</text>
  <text x="418" y="33" text-anchor="end" fill="${t.subtle}" font-size="10.5" class="mono">@${escapeXml(USERNAME)}</text>
  ${cellsSvg}
  <path d="${spark.area}" fill="url(#sparkFill-${mode})"/>
  <path d="${spark.line}" stroke="${t.accent}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
  <circle cx="${spark.last[0]}" cy="${spark.last[1]}" r="3" fill="${t.accent}"/>
  <text x="24" y="198" fill="${t.subtle}" font-size="10" class="mono">Last 24 weeks activity</text>
  <text x="418" y="198" text-anchor="end" fill="${t.subtle}" font-size="10" class="mono">${stats.commits} commits · ${stats.stars} stars</text>
</svg>
`;
}

function renderLangsSvg(topLangs, mode) {
  const t = THEMES[mode];
  const barX = 24;
  const barY = 56;
  const barW = 394;
  const barH = 10;

  let cursor = 0;
  const segments = topLangs
    .map((lang, idx) => {
      const segW = idx === topLangs.length - 1 ? Math.max(0, barW - cursor) : (lang.pct / 100) * barW;
      const rect = `<rect x="${(barX + cursor).toFixed(2)}" y="${barY}" width="${Math.max(0, segW).toFixed(2)}" height="${barH}" fill="${lang.color}"/>`;
      cursor += segW;
      return rect;
    })
    .join('\n    ');

  const legendItems = topLangs
    .map((lang, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const x = 24 + col * 204;
      const y = 92 + row * 34;
      return `
  <g transform="translate(${x}, ${y})">
    <rect width="190" height="26" rx="7" fill="${t.card}" stroke="${t.cardBorder}" stroke-width="1"/>
    <circle cx="13" cy="13" r="4" fill="${lang.color}"/>
    <text x="24" y="16.8" fill="${t.title}" font-size="11.5" font-weight="600" class="sans">${escapeXml(lang.name)}</text>
    <text x="178" y="16.8" text-anchor="end" fill="${t.muted}" font-size="11" font-weight="500" class="mono">${lang.pct.toFixed(1)}%</text>
  </g>`;
    })
    .join('');

  return `<svg width="442" height="210" viewBox="0 0 442 210" fill="none" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Most Used Languages for ${escapeXml(USERNAME)}">
  <title>Most Used Languages — ${escapeXml(USERNAME)}</title>
  <defs>
    <clipPath id="barClip-${mode}">
      <rect x="${barX}" y="${barY}" width="${barW}" height="${barH}" rx="5"/>
    </clipPath>
    <style>
      .sans { font-family: 'Segoe UI', -apple-system, BlinkMacSystemFont, 'Inter', Arial, sans-serif; }
      .mono { font-family: 'Cascadia Code', 'JetBrains Mono', ui-monospace, SFMono-Regular, Consolas, monospace; }
    </style>
  </defs>
  <rect x="0.5" y="0.5" width="441" height="209" rx="14" fill="${t.bg}" stroke="${t.border}" stroke-width="1"/>
  <circle cx="28" cy="29" r="4" fill="${t.accent}"/>
  <text x="40" y="33.5" fill="${t.title}" font-size="13.5" font-weight="700" class="sans">Most Used Languages</text>
  <text x="418" y="33" text-anchor="end" fill="${t.subtle}" font-size="10.5" class="mono">Non-fork repos</text>
  <rect x="${barX}" y="${barY}" width="${barW}" height="${barH}" rx="5" fill="${t.track}"/>
  <g clip-path="url(#barClip-${mode})">
    ${segments}
  </g>
  ${legendItems}
</svg>
`;
}

async function main() {
  const user = await loadUserData();
  const repos = user.repositories.nodes;
  const langTotals = new Map();
  for (const repo of repos) {
    for (const edge of repo.languages.edges) {
      const prev = langTotals.get(edge.node.name) || { name: edge.node.name, color: edge.node.color || '#8B86C4', size: 0 };
      prev.size += edge.size;
      langTotals.set(edge.node.name, prev);
    }
  }
  const sorted = [...langTotals.values()].sort((a, b) => b.size - a.size);
  const top6 = sorted.slice(0, 6);
  const topTotal = top6.reduce((s, l) => s + l.size, 0) || 1;
  const topLangs = top6.map((l) => ({ ...l, pct: (l.size / topTotal) * 100 }));

  const stats = {
    repos: user.repositories.totalCount,
    stars: repos.reduce((s, r) => s + r.stargazerCount, 0),
    prs: user.pullRequests.totalCount,
    followers: user.followers.totalCount,
    totalContribs: user.contributionsCollection.contributionCalendar.totalContributions,
    commits: user.contributionsCollection.totalCommitContributions,
    weeks: user.contributionsCollection.contributionCalendar.weeks,
  };

  writeFileSync(resolve(ASSETS_DIR, 'stats-dark.svg'), renderStatsSvg(stats, 'dark'), 'utf8');
  writeFileSync(resolve(ASSETS_DIR, 'stats-light.svg'), renderStatsSvg(stats, 'light'), 'utf8');
  writeFileSync(resolve(ASSETS_DIR, 'langs-dark.svg'), renderLangsSvg(topLangs, 'dark'), 'utf8');
  writeFileSync(resolve(ASSETS_DIR, 'langs-light.svg'), renderLangsSvg(topLangs, 'light'), 'utf8');
  console.log('Generated stats & language SVGs:', { stats: { ...stats, weeks: stats.weeks.length }, topLangs });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
