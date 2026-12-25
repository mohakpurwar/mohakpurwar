#!/usr/bin/env node
// Builds the ledger-style stats cards for the profile README.
//
// Runs in GitHub Actions with the built-in GITHUB_TOKEN; no dependencies.
// Writes statement-{light,dark}.svg, languages-{light,dark}.svg and stats.json
// to OUT_DIR. Text is drawn from glyph outlines in glyphs.json (Archivo, OFL),
// because GitHub serves README images in a sandbox that can't load web fonts.
//
// Env:
//   GITHUB_TOKEN    token for the GraphQL API (the workflow passes the built-in one)
//   GH_USER         GitHub login (defaults to the repository owner)
//   OUT_DIR         output folder (default: dist)
//   EXCLUDE_LANGS   comma-separated languages to leave out, e.g. "HTML,Jupyter Notebook"
//   CARD_TIMEZONE   time zone for the "as of" date (default: UTC)
//   MOCK_FILE       read API responses from this JSON file instead of calling GitHub

import { readFile, writeFile, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const GLYPHS = JSON.parse(await readFile(join(here, "glyphs.json"), "utf8"));
const UPM = GLYPHS.upm;

const LOGIN = process.env.GH_USER || process.env.GITHUB_REPOSITORY_OWNER;
const TOKEN = process.env.GITHUB_TOKEN;
const OUT = process.env.OUT_DIR || "dist";
const TZ = process.env.CARD_TIMEZONE || "UTC";
const MOCK = process.env.MOCK_FILE;
const EXCLUDE = new Set(
  (process.env.EXCLUDE_LANGS || "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean),
);

const THEMES = {
  light: {
    paper: "#FFFFFF", rule: "#F2F2F2", head: "#EAEAEA", margin: "#FFFFFF",
    ink: "#000000", soft: "#444444", pencil: "#8F8F8F", dots: "#D4D4D4",
    up: "#000000", down: "#8F8F8F", gap: "#FFFFFF", border: "#EAEAEA",
    shades: ["#000000", "#333333", "#555555", "#777777", "#999999", "#BBBBBB", "#DDDDDD"],
  },
  dark: {
    paper: "#000000", rule: "#141414", head: "#2E2E2E", margin: "#000000",
    ink: "#EDEDED", soft: "#C4C4C4", pencil: "#7C7C7C", dots: "#3A3A3A",
    up: "#EDEDED", down: "#7C7C7C", gap: "#000000", border: "#2E2E2E",
    shades: ["#EDEDED", "#C4C4C4", "#9E9E9E", "#7C7C7C", "#5C5C5C", "#3F3F3F", "#2A2A2A"],
  },
};

// ---------------------------------------------------------------- GitHub API

async function gql(query, variables) {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch("https://api.github.com/graphql", {
      method: "POST",
      headers: {
        Authorization: `bearer ${TOKEN}`,
        "Content-Type": "application/json",
        "User-Agent": "profile-cards",
      },
      body: JSON.stringify({ query, variables }),
    });
    const body = await res.json().catch(() => ({}));
    if (res.ok && !body.errors) return body.data;
    const retryable = res.status >= 500 || res.status === 429;
    if (!retryable || attempt >= 3) {
      throw new Error(`GitHub GraphQL ${res.status}: ${JSON.stringify(body.errors ?? body).slice(0, 600)}`);
    }
    await new Promise((r) => setTimeout(r, 2000 * attempt));
  }
}

const PROFILE_QUERY = `
query Profile($login: String!, $cursor: String) {
  user(login: $login) {
    login
    pullRequests { totalCount }
    repositories(first: 100, after: $cursor, ownerAffiliations: OWNER, isFork: false, privacy: PUBLIC) {
      totalCount
      pageInfo { hasNextPage endCursor }
      nodes {
        stargazerCount
        languages(first: 12, orderBy: { field: SIZE, direction: DESC }) {
          edges { size node { name color } }
        }
      }
    }
    contributionsCollection { contributionYears }
  }
}`;

function yearsQuery(years, now) {
  const fields = years.map((y) => {
    const to = y === now.getUTCFullYear() ? now.toISOString() : `${y}-12-31T23:59:59Z`;
    return `y${y}: contributionsCollection(from: "${y}-01-01T00:00:00Z", to: "${to}") {
      totalCommitContributions
      contributionCalendar { totalContributions weeks { contributionDays { date contributionCount } } }
    }`;
  });
  return `query Years($login: String!) {\n  user(login: $login) {\n    ${fields.join("\n    ")}\n  }\n}`;
}

async function fetchData(now) {
  if (MOCK) return JSON.parse(await readFile(MOCK, "utf8"));
  if (!TOKEN) throw new Error("GITHUB_TOKEN is not set");
  if (!LOGIN) throw new Error("GH_USER is not set");

  const repos = [];
  let cursor = null;
  let first = null;
  do {
    const data = await gql(PROFILE_QUERY, { login: LOGIN, cursor });
    if (!data.user) throw new Error(`No GitHub user called ${LOGIN}`);
    first ??= data.user;
    repos.push(...data.user.repositories.nodes);
    const page = data.user.repositories.pageInfo;
    cursor = page.hasNextPage ? page.endCursor : null;
  } while (cursor);

  const years = new Set(first.contributionsCollection.contributionYears);
  years.add(now.getUTCFullYear());
  const yearList = [...years].sort();
  const yearsData = await gql(yearsQuery(yearList, now), { login: LOGIN });
  return { profile: first, repos, years: yearList, calendars: yearsData.user };
}

// ------------------------------------------------------------------ numbers

function summarise(data, now) {
  const { profile, repos, years, calendars } = data;
  const thisYear = now.getUTCFullYear();

  const byDate = new Map();
  let contributionsAll = 0;
  let commitsAll = 0;
  let contributionsYear = 0;
  for (const y of years) {
    const c = calendars[`y${y}`];
    if (!c) continue;
    contributionsAll += c.contributionCalendar.totalContributions;
    commitsAll += c.totalCommitContributions;
    if (y === thisYear) contributionsYear = c.contributionCalendar.totalContributions;
    for (const w of c.contributionCalendar.weeks) {
      for (const d of w.contributionDays) byDate.set(d.date, d.contributionCount);
    }
  }
  const days = [...byDate.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1));
  const counts = days.map(([, n]) => n);

  let longest = 0;
  let run = 0;
  for (const n of counts) {
    run = n > 0 ? run + 1 : 0;
    longest = Math.max(longest, run);
  }
  // Today not having a contribution yet doesn't break the streak.
  let i = counts.length - 1;
  if (i >= 0 && counts[i] === 0) i--;
  let current = 0;
  while (i >= 0 && counts[i] > 0) {
    current++;
    i--;
  }

  const last30 = counts.slice(-30);
  while (last30.length < 30) last30.unshift(0);
  const prev30 = counts.slice(-60, -30);
  const sum = (a) => a.reduce((s, n) => s + n, 0);

  const langs = new Map();
  let stars = 0;
  for (const r of repos) {
    stars += r.stargazerCount;
    for (const e of r.languages.edges) {
      const name = e.node.name;
      if (EXCLUDE.has(name.toLowerCase())) continue;
      const cur = langs.get(name) ?? { name, color: e.node.color || "#8B949E", size: 0 };
      cur.size += e.size;
      langs.set(name, cur);
    }
  }
  const sorted = [...langs.values()].sort((a, b) => b.size - a.size);
  const total = sum(sorted.map((l) => l.size));
  let top = sorted.slice(0, 6);
  const rest = sorted.slice(6);
  if (rest.length) top.push({ name: "Other", color: "#8B949E", size: sum(rest.map((l) => l.size)) });
  top = top.map((l) => ({ ...l, share: total ? l.size / total : 0 }));

  return {
    login: profile.login,
    contributionsYear,
    contributionsAll,
    commitsAll,
    pullRequests: profile.pullRequests.totalCount,
    stars,
    publicRepos: profile.repositories.totalCount,
    currentStreak: current,
    longestStreak: longest,
    last30,
    last30Total: sum(last30),
    prev30Total: prev30.length === 30 ? sum(prev30) : null,
    languages: top,
    year: thisYear,
  };
}

// ------------------------------------------------------------------- drawing

const fmt = new Intl.NumberFormat("en-IN");
const r2 = (n) => Math.round(n * 100) / 100;

class Svg {
  constructor(prefix) {
    this.prefix = prefix;
    this.used = new Map();
  }

  glyph(face, ch, tab) {
    const f = GLYPHS.faces[face];
    const useTab = tab && f.tnum[ch];
    const g = useTab ? f.tnum[ch] : f.glyphs[ch];
    if (!g) return null;
    const id = `${this.prefix}${face}${useTab ? "t" : ""}${ch.charCodeAt(0)}`;
    if (g[1] && !this.used.has(id)) this.used.set(id, g[1]);
    return { id, adv: g[0], blank: !g[1] };
  }

  width(str, face = "reg", size = 14, tab = false) {
    let w = 0;
    for (const ch of str) {
      const g = this.glyph(face, ch, tab);
      if (!g) return null;
      w += g.adv;
    }
    return (w * size) / UPM;
  }

  // Draws text from outlines; y is the baseline. Falls back to system fonts for
  // characters outside the glyph table (non-ASCII names, say).
  text(str, { face = "reg", size = 14, x = 0, y = 0, anchor = "start", fill, tab = false, attrs = "" } = {}) {
    const w = this.width(str, face, size, tab);
    const fillAttr = fill ? ` fill="${fill}"` : "";
    if (w === null) {
      const weight = face === "semi" ? 600 : 400;
      const a = { start: "start", middle: "middle", end: "end" }[anchor];
      return `<text x="${r2(x)}" y="${r2(y)}" text-anchor="${a}" font-family="'Segoe UI',Ubuntu,'Helvetica Neue',Arial,sans-serif" font-size="${size}" font-weight="${weight}"${fillAttr}${attrs ? " " + attrs : ""}>${escapeXml(str)}</text>`;
    }
    let pen = anchor === "middle" ? x - w / 2 : anchor === "end" ? x - w : x;
    const s = (size / UPM).toFixed(6);
    let out = "";
    for (const ch of str) {
      const g = this.glyph(face, ch, tab);
      if (!g.blank) out += `<use href="#${g.id}" transform="translate(${r2(pen)} ${r2(y)}) scale(${s} -${s})"/>`;
      pen += (g.adv * size) / UPM;
    }
    return `<g${fillAttr}${attrs ? " " + attrs : ""}>${out}</g>`;
  }

  // A number whose digits roll into place like an odometer. Right-aligned at x.
  odometer(str, { face = "semi", size = 15, x, y, fill, delay = 0, clipId }) {
    const lh = size * 1.3;
    const cells = [...str].map((ch) => {
      const g = this.glyph(face, ch, /\d/.test(ch));
      return { ch, g, w: (g.adv * size) / UPM };
    });
    // make sure every digit's outline is defined
    for (let d = 0; d <= 9; d++) this.glyph(face, String(d), true);
    const total = cells.reduce((s, c) => s + c.w, 0);
    let pen = x - total;
    const sc = (size / UPM).toFixed(6);
    let out = "";
    let col = 0;
    for (const c of cells) {
      if (/\d/.test(c.ch)) {
        const d = Number(c.ch);
        let strip = "";
        for (let k = 0; k < 20; k++) {
          const id = this.glyph(face, String(k % 10), true).id;
          strip += `<use href="#${id}" transform="translate(${r2(pen)} ${r2(y + k * lh)}) scale(${sc} -${sc})"/>`;
        }
        const ty = -(10 + d) * lh;
        out += `<g class="roll" style="--y:${r2(ty)}px;animation-delay:${r2(delay + col * 0.05)}s">${strip}</g>`;
        col++;
      } else if (!c.g.blank) {
        out += `<use href="#${c.g.id}" transform="translate(${r2(pen)} ${r2(y)}) scale(${sc} -${sc})"/>`;
      }
      pen += c.w;
    }
    const clip = `<clipPath id="${clipId}"><rect x="${r2(x - total - 4)}" y="${r2(y - size * 1.05)}" width="${r2(total + 8)}" height="${r2(size * 1.4)}"/></clipPath>`;
    return { svg: `<g clip-path="url(#${clipId})"${fill ? ` fill="${fill}"` : ""}>${out}</g>`, clip, width: total };
  }

  defs() {
    return [...this.used].map(([id, d]) => `<path id="${id}" d="${d}"/>`).join("");
  }
}

function escapeXml(s) {
  return String(s).replace(/[<>&"']/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" })[c]);
}

function dotLeader(x0, x1, y, color) {
  let d = "";
  for (let x = Math.ceil(x0 / 6) * 6; x <= x1; x += 6) d += `M${x} ${y}h0`;
  return d ? `<path d="${d}" stroke="${color}" stroke-width="1.8" stroke-linecap="round"/>` : "";
}

function paper(W, H, t) {
  let rules = "";
  for (let y = 108; y < H - 4; y += 30) rules += `M0 ${y}.5H${W}`;
  return (
    `<rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="12" fill="${t.paper}" stroke="${t.border}"/>` +
    `<path d="${rules}" stroke="${t.rule}" stroke-width="1"/>` +
    `<path d="M0 62.5H${W}M0 66.5H${W}" stroke="${t.head}" stroke-width="1"/>` +
    ""
  );
}

const W = 520;
const H = 356;

function wrap(title, desc, css, defs, body) {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="t d">` +
    `<title id="t">${escapeXml(title)}</title><desc id="d">${escapeXml(desc)}</desc>` +
    `<style>${css}</style><defs>${defs}</defs>${body}</svg>`
  );
}

function statementCard(s, theme, asOf) {
  const t = THEMES[theme];
  const svg = new Svg("s");
  const clips = [];
  let body = paper(W, H, t);

  body += svg.text("Account statement", { face: "semi", size: 20, x: 52, y: 46, fill: t.ink });
  body += svg.text(`as of ${asOf}`, { size: 13, x: W - 26, y: 46, anchor: "end", fill: t.pencil });

  const rows = [
    [`Contributions in ${s.year}`, fmt.format(s.contributionsYear), ""],
    ["Contributions, all time", fmt.format(s.contributionsAll), ""],
    ["Commits, all time", fmt.format(s.commitsAll), ""],
    ["Pull requests", fmt.format(s.pullRequests), ""],
    ["Stars earned", fmt.format(s.stars), ""],
    ["Current streak", fmt.format(s.currentStreak), s.currentStreak === 1 ? " day" : " days"],
    ["Longest streak", fmt.format(s.longestStreak), s.longestStreak === 1 ? " day" : " days"],
  ];
  rows.forEach(([label, value, unit], i) => {
    const y = 98 + i * 30;
    const xr = W - 26;
    const unitW = unit ? svg.width(unit, "reg", 15) : 0;
    const num = svg.odometer(value, { size: 15, x: xr - unitW, y, fill: t.ink, delay: 0.15 + i * 0.09, clipId: `c${i}` });
    clips.push(num.clip);
    const labelW = svg.width(label, "reg", 15) ?? label.length * 8;
    body += svg.text(label, { size: 15, x: 52, y, fill: t.soft });
    body += dotLeader(52 + labelW + 8, xr - unitW - num.width - 10, y - 1, t.dots);
    body += num.svg;
    if (unit) body += svg.text(unit, { size: 15, x: xr, y, anchor: "end", fill: t.pencil });
  });

  // last 30 days, drawn like a price chart
  const y = 330;
  body += svg.text("Last 30 days", { size: 14, x: 52, y, fill: t.soft });
  const sx0 = 158, sx1 = 352, sTop = 304, sBot = 334;
  const max = Math.max(1, ...s.last30);
  const pts = s.last30.map((n, i) => [sx0 + ((sx1 - sx0) * i) / 29, sBot - ((sBot - sTop) * n) / max]);
  let len = 0;
  for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  const line = pts.map((p, i) => `${i ? "L" : "M"}${r2(p[0])} ${r2(p[1])}`).join("");
  const dir = s.prev30Total === null || s.last30Total >= s.prev30Total ? "up" : "down";
  const color = t[dir];
  body += `<path class="spark-area" d="${line}L${sx1} ${sBot}L${sx0} ${sBot}Z" fill="${color}" fill-opacity=".12"/>`;
  body += `<path class="spark" d="${line}" fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" style="stroke-dasharray:${Math.ceil(len) + 1};stroke-dashoffset:${Math.ceil(len) + 1}"/>`;
  const [ex, ey] = pts[pts.length - 1];
  body += `<circle class="spark-pulse" cx="${r2(ex)}" cy="${r2(ey)}" r="3.5" fill="${color}"/>`;
  body += `<circle class="spark-dot" cx="${r2(ex)}" cy="${r2(ey)}" r="3.5" fill="${color}"/>`;

  const xr = W - 26;
  let deltaSvg = "";
  let deltaW = 0;
  if (s.prev30Total) {
    const pctv = Math.round(((s.last30Total - s.prev30Total) / s.prev30Total) * 100);
    const label = `${Math.abs(pctv)}%`;
    deltaW = svg.width(label, "semi", 14) + 16;
    deltaSvg += svg.text(label, { face: "semi", size: 14, x: xr, y, anchor: "end", fill: color, tab: true });
    const tx = xr - deltaW + 4;
    deltaSvg += dir === "up"
      ? `<path d="M${tx} ${y - 1}l5 -9l5 9z" fill="${color}"/>`
      : `<path d="M${tx} ${y - 10}l5 9l5 -9z" fill="${color}"/>`;
    deltaW += 10;
  }
  body += deltaSvg;
  body += svg.text(fmt.format(s.last30Total), { face: "semi", size: 14, x: xr - deltaW, y, anchor: "end", fill: t.ink, tab: true });

  const css =
    ".roll{animation:roll 1.5s cubic-bezier(.16,.84,.3,1) both}" +
    "@keyframes roll{from{transform:translateY(0)}to{transform:translateY(var(--y))}}" +
    ".spark{animation:draw 1.6s .9s cubic-bezier(.45,0,.25,1) forwards}" +
    "@keyframes draw{to{stroke-dashoffset:0}}" +
    ".spark-area,.spark-dot{opacity:0;animation:show .5s 2.3s forwards}" +
    "@keyframes show{to{opacity:1}}" +
    // the latest day keeps a slow pulse, like a live price
    ".spark-pulse{opacity:0;transform-box:fill-box;transform-origin:center;animation:pulse 2.4s 2.6s ease-out infinite}" +
    "@keyframes pulse{0%{transform:scale(1);opacity:.5}100%{transform:scale(3.4);opacity:0}}" +
    "@media (prefers-reduced-motion:reduce){.roll{animation:none;transform:translateY(var(--y))}" +
    ".spark{animation:none;stroke-dashoffset:0!important}.spark-area,.spark-dot{animation:none;opacity:1}.spark-pulse{display:none}}";

  const desc =
    `GitHub activity for ${s.login} as of ${asOf}: ${rows.map(([l, v, u]) => `${l} ${v}${u}`).join("; ")}; ` +
    `${s.last30Total} contributions in the last 30 days.`;
  return wrap("Account statement", desc, css, clips.join("") + svg.defs(), body);
}

function languagesCard(s, theme) {
  const t = THEMES[theme];
  const svg = new Svg("l");
  s = { ...s, languages: s.languages.map((l, i) => ({ ...l, color: t.shades[i % t.shades.length] })) };
  let body = paper(W, H, t);
  body += svg.text("Language allocation", { face: "semi", size: 20, x: 52, y: 46, fill: t.ink });
  body += svg.text("by code size", { size: 13, x: W - 26, y: 46, anchor: "end", fill: t.pencil });

  const langs = s.languages;
  const bx0 = 52, bx1 = W - 26, by = 82, bh = 16;
  let css =
    ".seg{transform-box:fill-box;transform-origin:0 50%;transform:scaleX(0);animation:grow .7s cubic-bezier(.2,.75,.25,1) forwards}" +
    "@keyframes grow{to{transform:scaleX(1)}}" +
    "@media (prefers-reduced-motion:reduce){.seg{animation:none;transform:none}}";

  if (!langs.length) {
    body += svg.text("No public code to measure yet.", { size: 15, x: 52, y: 128, fill: t.pencil });
    return wrap("Language allocation", "No public repositories with code yet.", css, svg.defs(), body);
  }

  let x = bx0;
  const span = bx1 - bx0;
  let segs = "";
  langs.forEach((l, i) => {
    const w = Math.max(span * l.share, 2);
    segs += `<rect class="seg" x="${r2(x)}" y="${by}" width="${r2(w)}" height="${bh}" fill="${l.color}" style="animation-delay:${r2(0.2 + i * 0.14)}s"/>`;
    x += w;
  });
  // thin paper gaps between segments, then round the ends
  let gaps = "";
  x = bx0;
  langs.slice(0, -1).forEach((l) => {
    x += Math.max(span * l.share, 2);
    gaps += `M${r2(x)} ${by - 1}v${bh + 2}`;
  });
  body += `<clipPath id="bar"><rect x="${bx0}" y="${by}" width="${span}" height="${bh}" rx="${bh / 2}"/></clipPath>`;
  body += `<rect x="${bx0}" y="${by}" width="${span}" height="${bh}" rx="${bh / 2}" fill="${t.rule}" opacity=".6"/>`;
  body += `<g clip-path="url(#bar)">${segs}<path d="${gaps}" stroke="${t.gap}" stroke-width="2"/></g>`;

  langs.forEach((l, i) => {
    const y = 128 + i * 30;
    const share = `${(l.share * 100).toFixed(1)}%`;
    const xr = W - 26;
    const shareW = svg.width(share, "semi", 15, true);
    const nameW = svg.width(l.name, "reg", 15) ?? l.name.length * 8;
    body += `<rect x="52" y="${y - 11}" width="11" height="11" rx="2" fill="${l.color}"/>`;
    body += svg.text(l.name, { size: 15, x: 72, y, fill: t.soft });
    body += dotLeader(72 + nameW + 8, xr - shareW - 10, y - 1, t.dots);
    body += svg.text(share, { face: "semi", size: 15, x: xr, y, anchor: "end", fill: t.ink, tab: true });
  });

  const desc = `Languages across ${s.login}'s public repositories by code size: ${langs
    .map((l) => `${l.name} ${(l.share * 100).toFixed(1)}%`)
    .join(", ")}.`;
  return wrap("Language allocation", desc, css, svg.defs(), body);
}


// ------------------------------------------------------------ dashboard card

function dashboardCard(s, theme, asOf) {
  const t = THEMES[theme];
  const svg = new Svg("d");
  const DW = 1200, DH = 540;
  const clips = [];
  let css =
    ".roll{animation:roll 1.5s cubic-bezier(.16,.84,.3,1) both}" +
    "@keyframes roll{from{transform:translateY(0)}to{transform:translateY(var(--y))}}" +
    ".draw{animation:draw 2s .6s cubic-bezier(.45,0,.25,1) forwards}@keyframes draw{to{stroke-dashoffset:0}}" +
    ".fade{opacity:0;animation:fade .6s 2.4s forwards}@keyframes fade{to{opacity:1}}" +
    ".bar{transform-box:fill-box;transform-origin:0 50%;transform:scaleX(0);animation:grow .9s cubic-bezier(.2,.75,.25,1) forwards}@keyframes grow{to{transform:scaleX(1)}}" +
    ".pulse{transform-box:fill-box;transform-origin:center;animation:pulse 2s ease-out infinite}@keyframes pulse{0%{transform:scale(1);opacity:.6}100%{transform:scale(3.2);opacity:0}}" +
    ".scan{animation:scan 6s linear infinite}@keyframes scan{0%{transform:translateX(0)}100%{transform:translateX(720px)}}" +
    "@media (prefers-reduced-motion:reduce){.roll{animation:none;transform:translateY(var(--y))}.draw{animation:none;stroke-dashoffset:0!important}.fade{animation:none;opacity:1}.bar{animation:none;transform:none}.pulse,.scan{animation:none;opacity:0}}";

  let grid = "";
  for (let y = 44; y < DH; y += 44) grid += `M0 ${y}.5H${DW}`;
  for (let x = 44; x < DW; x += 44) grid += `M${x}.5 0V${DH}`;
  let body =
    `<rect x=".5" y=".5" width="${DW - 1}" height="${DH - 1}" rx="14" fill="${t.paper}" stroke="${t.border}"/>` +
    `<path d="${grid}" stroke="${t.rule}"/>`;

  body += svg.text("Live dashboard", { face: "semi", size: 22, x: 40, y: 50, fill: t.ink });
  const liveLabel = `live, updated ${asOf}`;
  const lw = svg.width(liveLabel, "reg", 14);
  body += svg.text(liveLabel, { size: 14, x: DW - 40, y: 50, anchor: "end", fill: t.pencil });
  const lx = DW - 40 - lw - 14;
  body += `<circle class="pulse" cx="${r2(lx)}" cy="45" r="4" fill="${t.ink}"/><circle cx="${r2(lx)}" cy="45" r="4" fill="${t.ink}"/>`;

  const tiles = [
    [`Contributions in ${s.year}`, s.contributionsYear, ""],
    ["Commits, all time", s.commitsAll, ""],
    ["Current streak", s.currentStreak, s.currentStreak === 1 ? "day" : "days"],
    ["Stars earned", s.stars, ""],
    ["Contributions, all time", s.contributionsAll, ""],
    ["Pull requests", s.pullRequests, ""],
    ["Longest streak", s.longestStreak, s.longestStreak === 1 ? "day" : "days"],
    ["Public repos", s.publicRepos, ""],
  ];
  const tw = (DW - 80 - 3 * 16) / 4, th = 84;
  tiles.forEach(([label, value, unit], i) => {
    const col = i % 4, row = Math.floor(i / 4);
    const x = 40 + col * (tw + 16), y = 76 + row * (th + 14);
    body += `<rect x="${r2(x)}" y="${y}" width="${r2(tw)}" height="${th}" rx="10" fill="${t.paper}" stroke="${t.border}"/>`;
    body += svg.text(label, { size: 14, x: x + 18, y: y + 28, fill: t.pencil });
    const v = fmt.format(value);
    const vw = svg.width(v, "semi", 30, true);
    const num = svg.odometer(v, { size: 30, x: x + 18 + vw, y: y + 66, fill: t.ink, delay: 0.1 + i * 0.07, clipId: `dc${i}` });
    clips.push(num.clip);
    body += num.svg;
    if (unit) body += svg.text(unit, { size: 15, x: x + 26 + num.width, y: y + 66, fill: t.pencil });
  });

  // 30-day chart
  const cx0 = 40, cx1 = 760, cTop = 300, cBot = 500;
  body += `<rect x="${cx0}" y="276" width="${cx1 - cx0}" height="${DH - 276 - 24}" rx="10" fill="${t.paper}" stroke="${t.border}"/>`;
  body += svg.text("Last 30 days", { face: "semi", size: 16, x: cx0 + 18, y: 304, fill: t.ink });
  let deltaTxt = "";
  if (s.prev30Total) {
    const pv = Math.round(((s.last30Total - s.prev30Total) / s.prev30Total) * 100);
    deltaTxt = `   ${pv >= 0 ? "+" : "-"}${Math.abs(pv)}% vs previous 30`;
  }
  body += svg.text(`${fmt.format(s.last30Total)} contributions${deltaTxt}`, { size: 14, x: cx1 - 18, y: 304, anchor: "end", fill: t.pencil });
  const px0 = cx0 + 18, px1 = cx1 - 18, py0 = 330, py1 = 488;
  const max = Math.max(1, ...s.last30);
  for (let k = 0; k <= 3; k++) {
    const y = py1 - ((py1 - py0) * k) / 3;
    body += `<path d="M${px0} ${r2(y)}H${px1}" stroke="${t.rule}" stroke-width="1"/>`;
  }
  const pts = s.last30.map((n, i) => [px0 + ((px1 - px0) * i) / 29, py1 - ((py1 - py0) * n) / max]);
  let len = 0;
  for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  const line = pts.map((p, i) => `${i ? "L" : "M"}${r2(p[0])} ${r2(p[1])}`).join("");
  body += `<clipPath id="chartclip"><rect x="${px0}" y="${py0 - 10}" width="${px1 - px0}" height="${py1 - py0 + 12}"/></clipPath>`;
  body += `<g clip-path="url(#chartclip)"><rect class="scan" x="${px0 - 60}" y="${py0}" width="60" height="${py1 - py0}" fill="${t.ink}" opacity=".04"/></g>`;
  body += `<path class="fade" d="${line}L${px1} ${py1}L${px0} ${py1}Z" fill="${t.ink}" fill-opacity=".08"/>`;
  body += `<path class="draw" d="${line}" fill="none" stroke="${t.ink}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" style="stroke-dasharray:${Math.ceil(len) + 1};stroke-dashoffset:${Math.ceil(len) + 1}"/>`;
  const [ex, ey] = pts[pts.length - 1];
  body += `<g class="fade"><circle class="pulse" cx="${r2(ex)}" cy="${r2(ey)}" r="4.5" fill="${t.ink}"/><circle cx="${r2(ex)}" cy="${r2(ey)}" r="4.5" fill="${t.ink}"/></g>`;

  // languages
  const lx0 = 780, lx1 = DW - 40;
  body += `<rect x="${lx0}" y="276" width="${lx1 - lx0}" height="${DH - 276 - 24}" rx="10" fill="${t.paper}" stroke="${t.border}"/>`;
  body += svg.text("Languages", { face: "semi", size: 16, x: lx0 + 18, y: 304, fill: t.ink });
  body += svg.text("by code size", { size: 14, x: lx1 - 18, y: 304, anchor: "end", fill: t.pencil });
  const langs = s.languages.slice(0, 6);
  if (!langs.length) body += svg.text("No public code yet.", { size: 14, x: lx0 + 18, y: 340, fill: t.pencil });
  langs.forEach((l, i) => {
    const y = 340 + i * 26;
    const share = `${(l.share * 100).toFixed(1)}%`;
    body += svg.text(l.name, { size: 13, x: lx0 + 18, y, fill: t.soft });
    body += svg.text(share, { face: "semi", size: 13, x: lx1 - 18, y, anchor: "end", fill: t.ink, tab: true });
    const bx = lx0 + 150, bw = lx1 - 18 - 56 - bx;
    body += `<rect x="${bx}" y="${y - 8}" width="${r2(bw)}" height="6" rx="3" fill="${t.rule}"/>`;
    body += `<rect class="bar" x="${bx}" y="${y - 8}" width="${r2(Math.max(3, bw * l.share))}" height="6" rx="3" fill="${t.ink}" style="animation-delay:${r2(0.4 + i * 0.12)}s"/>`;
  });

  const desc = `Live GitHub dashboard for ${s.login} as of ${asOf}: ${tiles.map(([l, v, u]) => `${l} ${v}${u ? " " + u : ""}`).join("; ")}; ${s.last30Total} contributions in the last 30 days.`;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${DW}" height="${DH}" viewBox="0 0 ${DW} ${DH}" role="img" aria-labelledby="t d">` +
    `<title id="t">Live dashboard</title><desc id="d">${escapeXml(desc)}</desc>` +
    `<style>${css}</style><defs>${clips.join("")}${svg.defs()}</defs>${body}</svg>`
  );
}

// --------------------------------------------------------------------- main

const now = new Date();
const data = await fetchData(now);
const stats = summarise(data, now);
const asOf = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: TZ }).format(now);

await mkdir(OUT, { recursive: true });
for (const theme of Object.keys(THEMES)) {
  await writeFile(join(OUT, `statement-${theme}.svg`), statementCard(stats, theme, asOf));
  await writeFile(join(OUT, `languages-${theme}.svg`), languagesCard(stats, theme));
  await writeFile(join(OUT, `dashboard-${theme}.svg`), dashboardCard(stats, theme, asOf));
}
await writeFile(join(OUT, "stats.json"), JSON.stringify({ ...stats, asOf }, null, 2));
console.log(
  `Cards written to ${OUT} for ${stats.login}: ${stats.contributionsYear} contributions in ${stats.year}, ` +
    `${stats.currentStreak}-day streak, ${stats.languages.length} languages.`,
);
