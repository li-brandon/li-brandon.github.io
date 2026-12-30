// Fills the AI usage widget in hobbies/index.html from Tokscale's public API.
//
//   node scripts/update-tokscale.mjs
//
// .github/workflows/tokscale.yml runs this every day.

import { readFile, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

const USER = "li-brandon";
const API = `https://tokscale.ai/api/users/${USER}`;
const PAGE = new URL("../hobbies/index.html", import.meta.url);
const WIDGET = /(<section aria-labelledby="ai-usage">\n *<h2 id="ai-usage">AI usage<\/h2>\n *<!--[\s\S]*?-->\n)[\s\S]*?(\n *<\/section>)/;

const DAY = 86_400_000;
const WEEKS = 53;
const PHONE_WEEKS = 27; // Phones show only the newest weeks. The .ts-map width in style.css depends on both numbers.
const STEP = 11; // A 9-unit square and a 2-unit gap.
const TOP = 16; // Room for the month names.
const TOOLS = {
  "antigravity-cli": "Antigravity",
  claude: "Claude Code",
  codex: "Codex",
  copilot: "Copilot",
  cursor: "Cursor",
  gemini: "Gemini CLI",
  grok: "Grok",
  muse: "Muse",
  openclaw: "OpenClaw",
  opencode: "OpenCode",
};

const escape = (text) =>
  String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const avatarUrl = (url) => {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" ? parsed.href : "/images/tokscale.png";
  } catch {
    return "/images/tokscale.png";
  }
};
const compact = (n) => new Intl.NumberFormat("en-US", { notation: "compact", maximumSignificantDigits: 3 }).format(n);
const whole = (n) => n.toLocaleString("en-US");
const formatDate = (time, options) => new Date(time).toLocaleDateString("en-US", { timeZone: "UTC", ...options });

/** Shades from 1 to 4 that split the active days into quarters, so one huge day doesn't wash out the rest. */
export function shader(tokens) {
  const sorted = tokens.filter((n) => n > 0).sort((a, b) => a - b);
  const cuts = [0.25, 0.5, 0.75].map((share) => sorted[Math.floor(sorted.length * share)]);
  return (n) => (n > 0 ? 1 + cuts.filter((cut) => n >= cut).length : 0);
}

/** The numbers the widget shows, from Tokscale's reply. */
export function summarize({ user, stats, dateRange, updatedAt, contributions }) {
  if (user?.username !== USER) throw new Error("Tokscale returned a different user");
  if (!(stats?.totalTokens > 0) || !contributions?.length) throw new Error("Tokscale returned no usage");
  const end = Date.parse(dateRange?.end);
  const updated = Date.parse(updatedAt);
  if (Number.isNaN(end) || Number.isNaN(updated)) throw new Error("Tokscale returned a bad date");

  const byDay = new Map(contributions.map(({ date, totals }) => [date, totals.tokens]));
  const start = end - (new Date(end).getUTCDay() + (WEEKS - 1) * 7) * DAY;
  const days = [];
  for (let time = start; time <= end; time += DAY) {
    days.push({ time, tokens: byDay.get(new Date(time).toISOString().slice(0, 10)) ?? 0 });
  }

  const tools = {};
  for (const { client, models } of contributions.flatMap(({ clients }) => clients)) {
    for (const { tokens } of Object.values(models)) tools[client] = (tools[client] ?? 0) + tokens;
  }

  return {
    avatar: avatarUrl(user.avatarUrl),
    total: stats.totalTokens,
    sessions: stats.sessionCount,
    updated,
    days,
    activeDays: days.filter(({ tokens }) => tokens > 0).length,
    tools: Object.entries(tools)
      .map(([id, tokens]) => ({ name: TOOLS[id] ?? id, tokens }))
      .sort((a, b) => b.tokens - a.tokens)
      .slice(0, 4),
  };
}

function renderMap({ days, activeDays }) {
  const shade = shader(days.map(({ tokens }) => tokens));
  const months = [];
  const weeks = Array.from({ length: WEEKS }, () => []);
  days.forEach(({ time, tokens }, i) => {
    const week = Math.floor(i / 7);
    const x = week * STEP;
    // A name in the last two weeks would run off the edge.
    if (new Date(time).getUTCDate() === 1 && week < WEEKS - 2) {
      const cut = WEEKS - PHONE_WEEKS - week;
      const cls = cut === 1 || cut === 2 ? ' class="ts-cut"' : "";
      months.push(`<text${cls} x="${x}" y="9">${formatDate(time, { month: "short" })}</text>`);
    }
    const label = `${formatDate(time, { month: "short", day: "numeric", year: "numeric" })}: ${tokens ? `${compact(tokens)} tokens` : "none"}`;
    weeks[week].push(`<rect class="l${shade(tokens)}" x="${x}" y="${TOP + (i % 7) * STEP}" width="9" height="9" rx="2"><title>${label}</title></rect>`);
  });
  return [
    '      <div class="ts-map">',
    `        <svg viewBox="0 0 ${WEEKS * STEP - 2} ${TOP + 7 * STEP - 2}" role="img" aria-label="Tokens used each day. ${activeDays} active days in the past year.">`,
    `          ${months.join("")}`,
    ...weeks.map((week) => `          ${week.join("")}`),
    "        </svg>",
    "      </div>",
  ];
}

/** The AI usage widget markup for hobbies/index.html. */
export function renderWidget(summary) {
  return [
    '    <div class="tokscale">',
    '      <div class="mt-head">',
    `        <a class="mt-profile" href="https://tokscale.ai/u/${USER}">`,
    `          <img class="mt-avatar" src="${escape(summary.avatar)}" width="36" height="36" alt="">`,
    "          <span>",
    `            <strong>${USER}</strong>`,
    '            <span class="quiet mt-sub"><img class="mt-badge" src="/images/tokscale.png" width="14" height="14" alt=""> Tokscale</span>',
    "          </span>",
    "        </a>",
    `        <p class="ts-total"><strong class="mt-wpm">${compact(summary.total)}</strong> <span class="quiet">tokens</span></p>`,
    "      </div>",
    ...renderMap(summary),
    '      <ul class="ts-tools">',
    ...summary.tools.map(
      ({ name, tokens }) =>
        `        <li><span>${escape(name)}</span> <span class="mt-bar" style="--share: ${(tokens / summary.total).toFixed(3)}" aria-hidden="true"></span> <span class="quiet">${compact(tokens)}</span></li>`,
    ),
    "      </ul>",
    '      <div class="mt-foot quiet">',
    `        <span>${whole(summary.sessions)} sessions · ${whole(summary.activeDays)} active days in the past year</span>`,
    `        <span>Updated ${formatDate(summary.updated, { month: "short", day: "numeric", year: "numeric" })}</span>`,
    "      </div>",
    "    </div>",
  ].join("\n");
}

/** Updates hobbies/index.html with the latest Tokscale usage. */
export function update(html, payload) {
  if (!WIDGET.test(html)) throw new Error("The page has no AI usage section");
  const widget = renderWidget(summarize(payload));
  return html.replace(WIDGET, (_, open, close) => open + widget + close);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const response = await fetch(API);
  if (!response.ok) throw new Error(`Tokscale returned ${response.status}`);
  const html = await readFile(PAGE, "utf8");
  const next = update(html, await response.json());
  if (next !== html) await writeFile(PAGE, next);
  console.log(next === html ? "Nothing changed." : "Updated hobbies/index.html.");
}
