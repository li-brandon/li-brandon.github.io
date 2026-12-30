// Fills the Monkeytype widget in hobbies/index.html and the typing record in index.html from Monkeytype's public API.
//
//   node scripts/update-monkeytype.mjs
//
// .github/workflows/monkeytype.yml runs this every day.

import { readFile, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { footerItems, summarizeProfile } from "../monkeytype.js";

const USER = "li-brandon";
const PROFILE = `https://api.monkeytype.com/users/${USER}/profile`;
const HOME = new URL("../index.html", import.meta.url);
const HOBBIES = new URL("../hobbies/index.html", import.meta.url);
const STATUS = /(<span id="status" role="status"(?: data-best="\d+")?>)I type up to \d+ words per minute\.(<\/span>)/;
const WIDGET = /(<section aria-labelledby="typing">\n *<h2 id="typing">Typing<\/h2>\n *<!--[\s\S]*?-->\n)[\s\S]*?(\n *<\/section>)/;

const escape = (text) =>
  String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function renderCard(pb) {
  const attrs = [
    `data-mode="${escape(pb.mode)}"`,
    `data-bucket="${escape(pb.bucket)}"`,
    `data-label="${escape(pb.label)}"`,
    `data-wpm="${pb.wpm.toFixed(2)}"`,
    `data-raw="${pb.raw ? pb.raw.toFixed(2) : ""}"`,
    `data-acc="${pb.acc ? pb.acc.toFixed(2) : ""}"`,
    `data-consistency="${pb.consistency ? pb.consistency.toFixed(2) : ""}"`,
    `data-rank="${pb.rank ? pb.rank.rank : ""}"`,
    `data-count="${pb.rank ? pb.rank.count : ""}"`,
    `data-top="${pb.rank ? escape(pb.rank.top) : ""}"`,
    `data-date="${escape(pb.date)}"`,
    `data-iso="${escape(pb.iso)}"`,
  ].join(" ");

  return [
    `          <li ${attrs}>`,
    `            <span class="mt-mode">${escape(pb.label)}</span>`,
    `            <strong class="mt-wpm">${pb.roundedWpm}</strong>`,
    `            <span class="mt-acc">${pb.acc ? `${Math.round(pb.acc)}% acc` : ""}</span>`,
    `            <span class="mt-bar" style="--share: ${pb.share}" aria-hidden="true"></span>`,
    pb.rank ? `            <span class="mt-rank">${escape(pb.rank.top)}</span>` : '            <span class="mt-rank" hidden></span>',
    "          </li>",
  ].join("\n");
}

function renderGroup(mode, heading, list) {
  if (!list.length) return "";
  return [
    `      <div class="mt-group" data-mode="${mode}">`,
    `        <h3 class="mt-label">${heading}</h3>`,
    '        <ul class="mt-grid">',
    ...list.map(renderCard),
    "        </ul>",
    "      </div>",
  ].join("\n");
}

/** The Monkeytype widget markup for hobbies/index.html. */
export function renderWidget(summary) {
  const groups = [renderGroup("time", "Time", summary.time), renderGroup("words", "Words", summary.words)].filter(Boolean);
  const hasBoth = summary.time.length > 0 && summary.words.length > 0;
  const totals = footerItems(summary).join(" · ");

  const lines = [
    `    <div class="monkeytype" data-user="${escape(summary.name)}" data-best="${summary.heroBest}">`,
    '      <div class="mt-head">',
    `        <a class="mt-profile" href="${escape(summary.url)}">`,
    `          <img class="mt-avatar" src="${escape(summary.avatar)}" width="36" height="36" alt="">`,
    "          <span>",
    `            <strong>${escape(summary.name)}</strong>`,
    '            <span class="quiet mt-sub"><img class="mt-badge" src="/images/monkeytype.svg" width="14" height="14" alt=""> Monkeytype</span>',
    "          </span>",
    "        </a>",
    hasBoth && '        <div class="mt-tabs" role="tablist" aria-label="Personal best mode" data-mode="time" hidden>',
    hasBoth && '          <button type="button" role="tab" data-mode="time" aria-selected="true">Time</button>',
    hasBoth && '          <button type="button" role="tab" data-mode="words" aria-selected="false" tabindex="-1">Words</button>',
    hasBoth && "        </div>",
    "      </div>",
    ...groups,
    '      <div class="mt-detail" hidden>',
    '        <p class="mt-metrics"></p>',
    '        <p class="quiet mt-meta" hidden></p>',
    '        <div class="mt-pace">',
    '          <div class="mt-pace-head">',
    `            <button type="button" class="mt-play">Feel ${summary.heroBest} wpm</button>`,
    '            <span class="quiet mt-timer" aria-live="off"></span>',
    "          </div>",
    '          <p class="mt-sample"></p>',
    "        </div>",
    "      </div>",
    (totals || summary.keyboard) && '      <div class="mt-foot quiet">',
    totals && `        <span class="mt-totals">${escape(totals)}</span>`,
    summary.keyboard
      ? `        <span class="mt-keyboard">${escape(summary.keyboard)}</span>`
      : '        <span class="mt-keyboard" hidden></span>',
    (totals || summary.keyboard) && "      </div>",
    "    </div>",
  ];
  return lines.filter(Boolean).join("\n");
}

/** The Hobbies page with the latest Monkeytype stats. */
export function update(html, payload) {
  const summary = summarizeProfile(payload);
  if (!WIDGET.test(html)) throw new Error("The page has no Typing section");
  return html.replace(WIDGET, (_, open, close) => open + renderWidget(summary) + close);
}

/** The home page with the latest best speed. */
export function updateBest(html, payload) {
  const { heroBest } = summarizeProfile(payload);
  if (!STATUS.test(html)) throw new Error("The page has no typing record");
  return html.replace(
    STATUS,
    (_, _open, close) => `<span id="status" role="status" data-best="${heroBest}">I type up to ${heroBest} words per minute.${close}`,
  );
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const response = await fetch(PROFILE);
  if (!response.ok) throw new Error(`Monkeytype returned ${response.status}`);
  const payload = await response.json();
  for (const [page, change] of [[HOBBIES, update], [HOME, updateBest]]) {
    const html = await readFile(page, "utf8");
    const next = change(html, payload);
    if (next !== html) await writeFile(page, next);
    console.log(`${next === html ? "No change to" : "Updated"} ${page.pathname.split("/").slice(-2).join("/")}.`);
  }
}
