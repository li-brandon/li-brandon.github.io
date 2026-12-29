// Enhances the Monkeytype widget on the home page with mode tabs, PB details,
// a live pace preview, and a background check for newer stats. Without this
// script, the baked-in stats from scripts/update-monkeytype.mjs still show.
import { charsAt } from "./typing.js";

export const TIME_BUCKETS = ["15", "30", "60", "120"];
export const WORD_BUCKETS = ["10", "25", "50", "100"];

const CACHE_TTL = 10 * 60 * 1000;
const PACE_LINE = "the steady rhythm of quick fingers moving across the keys without stopping";
const intFormat = new Intl.NumberFormat("en-US");
const utcDay = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" });

/** Picks the standard English personal best from a Monkeytype bucket, falling back to the fastest run. */
export function pickBest(entries) {
  if (!Array.isArray(entries)) return null;
  const valid = entries.filter((entry) => entry && Number.isFinite(entry.wpm) && entry.wpm > 0);
  if (!valid.length) return null;
  const standard = valid.filter(
    (entry) =>
      entry.language === "english" &&
      !entry.punctuation &&
      !entry.numbers &&
      (entry.difficulty ?? "normal") === "normal" &&
      !entry.lazyMode,
  );
  const pool = standard.length ? standard : valid;
  return pool.reduce((best, entry) => (entry.wpm > best.wpm ? entry : best));
}

/** Formats a global leaderboard rank as a concise top-percent label. */
export function formatTopPercent(rank, count) {
  if (!(rank > 0 && count > 0)) return "";
  const pct = (rank / count) * 100;
  if (pct < 1) return `Top ${Math.max(0.1, Number(pct.toFixed(1)))}%`;
  if (pct < 10) return `Top ${pct.toFixed(1)}%`;
  return `Top ${Math.round(pct)}%`;
}

/** Formats seconds spent typing as "5h 20m" or "42m". */
export function formatDuration(seconds) {
  if (!(Number.isFinite(seconds) && seconds > 0)) return "";
  const totalMinutes = Math.round(seconds / 60);
  if (totalMinutes < 60) return `${Math.max(1, totalMinutes)}m`;
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return minutes ? `${hours}h ${minutes}m` : `${hours}h`;
}

/** Formats a Unix timestamp in milliseconds as a UTC calendar date and ISO day. */
export function formatDate(timestamp) {
  if (!(Number.isFinite(timestamp) && timestamp > 0)) return { label: "", iso: "" };
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return { label: "", iso: "" };
  return { label: utcDay.format(date), iso: date.toISOString().slice(0, 10) };
}

/** Summarizes a Monkeytype profile payload into the fields the widget shows. */
export function summarizeProfile(payload) {
  const data = payload?.data ?? payload;
  const name = typeof data?.name === "string" ? data.name.trim() : "";
  if (!name || !/^[\w-]+$/.test(name)) throw new Error("Monkeytype profile has no usable username");

  const buildMode = (mode, buckets) => {
    const source = data.personalBests?.[mode] ?? {};
    const lbs = data.allTimeLbs?.[mode] ?? {};
    return buckets.flatMap((bucket) => {
      const entry = pickBest(source[bucket]);
      if (!entry) return [];
      const lb = lbs[bucket]?.english;
      const rank = lb && Number.isFinite(lb.rank) && lb.rank > 0 && Number.isFinite(lb.count) && lb.count > 0
        ? { rank: Math.round(lb.rank), count: Math.round(lb.count), top: formatTopPercent(lb.rank, lb.count) }
        : null;
      const { label: date, iso } = formatDate(entry.timestamp);
      return [{
        mode,
        bucket,
        label: mode === "time" ? `${bucket}s` : `${bucket}w`,
        wpm: Number(entry.wpm),
        roundedWpm: Math.round(entry.wpm),
        raw: Number.isFinite(entry.raw) && entry.raw > 0 ? Number(entry.raw) : null,
        acc: Number.isFinite(entry.acc) && entry.acc > 0 ? Number(entry.acc) : null,
        consistency: Number.isFinite(entry.consistency) && entry.consistency > 0 ? Number(entry.consistency) : null,
        keysPerSecond: Number(((entry.wpm * 5) / 60).toFixed(1)),
        rank,
        date,
        iso,
      }];
    });
  };

  const time = buildMode("time", TIME_BUCKETS);
  const words = buildMode("words", WORD_BUCKETS);
  const all = [...time, ...words];
  if (!all.length) throw new Error("Monkeytype profile has no personal bests");

  const peakWpm = Math.max(...all.map((pb) => pb.wpm));
  for (const pb of all) pb.share = Number(Math.max(0.15, Math.min(1, pb.wpm / peakWpm)).toFixed(3));

  const best15 = time.find((pb) => pb.bucket === "15");
  const stats = data.typingStats ?? {};
  const completedTests = Number.isFinite(stats.completedTests) && stats.completedTests > 0 ? Math.round(stats.completedTests) : 0;
  const timeTyping = Number.isFinite(stats.timeTyping) && stats.timeTyping > 0 ? stats.timeTyping : 0;
  const maxStreak = Number.isFinite(data.maxStreak) && data.maxStreak > 0 ? Math.round(data.maxStreak) : 0;
  const keyboard = typeof data.details?.keyboard === "string" ? data.details.keyboard.trim() : "";
  const discordId = typeof data.discordId === "string" && /^\d+$/.test(data.discordId) ? data.discordId : "";
  const discordAvatar = typeof data.discordAvatar === "string" && /^[\w-]+$/.test(data.discordAvatar) ? data.discordAvatar : "";
  const avatar = discordId && discordAvatar
    ? `https://cdn.discordapp.com/avatars/${discordId}/${discordAvatar}.png?size=128`
    : "/images/monkeytype.svg";

  return {
    name,
    url: `https://monkeytype.com/profile/${name}`,
    avatar,
    heroBest: best15 ? best15.roundedWpm : Math.round(peakWpm),
    peakWpm,
    time,
    words,
    completedTests,
    completedLabel: completedTests ? `${intFormat.format(completedTests)} tests` : "",
    durationLabel: timeTyping ? `${formatDuration(timeTyping)} typed` : "",
    streakLabel: maxStreak ? `${intFormat.format(maxStreak)}-day best streak` : "",
    keyboard,
  };
}

/** Builds the footer summary parts from a summarized profile. */
export function footerItems(summary) {
  return [summary.completedLabel, summary.durationLabel, summary.streakLabel].filter(Boolean);
}

/** Formats the exact breakdown lines shown when a personal best is selected. */
export function formatBreakdown(pb) {
  const metrics = [`${pb.wpm.toFixed(1)} wpm`];
  if (pb.raw) metrics.push(`${pb.raw.toFixed(1)} raw`);
  if (pb.acc) metrics.push(`${pb.acc.toFixed(1)}% acc`);
  if (pb.consistency) metrics.push(`${pb.consistency.toFixed(1)}% consistency`);
  metrics.push(`${pb.keysPerSecond.toFixed(1)} keys/s`);

  const meta = [];
  if (pb.rank) meta.push(`Rank #${intFormat.format(pb.rank.rank)} of ${intFormat.format(pb.rank.count)} (${pb.rank.top})`);
  if (pb.date) meta.push(pb.date);

  return { metrics: metrics.join(" · "), meta: meta.join(" · ") };
}

function readCardData(card) {
  const { mode, bucket, label, wpm, raw, acc, consistency, rank, count, top, date, iso } = card.dataset;
  const numericWpm = Number(wpm);
  return {
    mode,
    bucket,
    label,
    wpm: numericWpm,
    roundedWpm: Math.round(numericWpm),
    raw: raw ? Number(raw) : null,
    acc: acc ? Number(acc) : null,
    consistency: consistency ? Number(consistency) : null,
    keysPerSecond: Number(((numericWpm * 5) / 60).toFixed(1)),
    rank: rank && count ? { rank: Number(rank), count: Number(count), top } : null,
    date: date || "",
    iso: iso || "",
  };
}

function writeCardData(card, pb) {
  card.dataset.mode = pb.mode;
  card.dataset.bucket = pb.bucket;
  card.dataset.label = pb.label;
  card.dataset.wpm = pb.wpm.toFixed(2);
  card.dataset.raw = pb.raw ? pb.raw.toFixed(2) : "";
  card.dataset.acc = pb.acc ? pb.acc.toFixed(2) : "";
  card.dataset.consistency = pb.consistency ? pb.consistency.toFixed(2) : "";
  card.dataset.rank = pb.rank ? String(pb.rank.rank) : "";
  card.dataset.count = pb.rank ? String(pb.rank.count) : "";
  card.dataset.top = pb.rank ? pb.rank.top : "";
  card.dataset.date = pb.date;
  card.dataset.iso = pb.iso;

  const wpmEl = card.querySelector(".mt-wpm");
  const accEl = card.querySelector(".mt-acc");
  const barEl = card.querySelector(".mt-bar");
  const rankEl = card.querySelector(".mt-rank");
  if (wpmEl) wpmEl.textContent = String(pb.roundedWpm);
  if (accEl) accEl.textContent = pb.acc ? `${Math.round(pb.acc)}% acc` : "";
  if (barEl) barEl.style.setProperty("--share", String(pb.share));
  if (rankEl) {
    rankEl.textContent = pb.rank ? pb.rank.top : "";
    rankEl.hidden = !pb.rank;
  }
}

function enhanceWidget(widget) {
  const user = widget.dataset.user;
  const tabs = widget.querySelector(".mt-tabs");
  const tabButtons = [...widget.querySelectorAll('[role="tab"]')];
  const groups = new Map([...widget.querySelectorAll(".mt-group")].map((group) => [group.dataset.mode, group]));
  const detail = widget.querySelector(".mt-detail");
  const metricsEl = detail?.querySelector(".mt-metrics");
  const metaEl = detail?.querySelector(".mt-meta");
  const paceWrap = detail?.querySelector(".mt-pace");
  const paceButton = detail?.querySelector(".mt-play");
  const paceLine = detail?.querySelector(".mt-sample");
  const paceTimer = detail?.querySelector(".mt-timer");
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

  // Upgrade each static PB list item into a native button inside the list item.
  const cards = [...widget.querySelectorAll(".mt-grid li")];
  for (const card of cards) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "mt-pick";
    button.setAttribute("aria-pressed", "false");
    while (card.firstChild) button.append(card.firstChild);
    card.append(button);
  }

  let activeMode = "time";
  let selectedCard = null;
  let paceFrame = 0;

  if (paceLine) {
    paceLine.innerHTML = '<span class="sr"></span><span aria-hidden="true"><span></span><i></i><span class="rest"></span></span>';
    paceLine.firstChild.textContent = PACE_LINE;
  }
  const [paceTyped, , paceRest] = paceLine ? paceLine.lastChild.children : [];

  function drawPace(n) {
    if (!paceTyped || !paceRest) return;
    paceTyped.textContent = PACE_LINE.slice(0, n);
    paceRest.textContent = PACE_LINE.slice(n);
  }

  function stopPace() {
    cancelAnimationFrame(paceFrame);
    paceFrame = 0;
    if (paceWrap) delete paceWrap.dataset.playing;
    drawPace(PACE_LINE.length);
    const pb = selectedCard ? readCardData(selectedCard) : null;
    if (paceButton && pb) paceButton.textContent = `Feel ${pb.roundedWpm} wpm`;
    if (paceTimer) paceTimer.textContent = "";
  }

  function startPace() {
    if (!selectedCard || reducedMotion.matches) return;
    const pb = readCardData(selectedCard);
    cancelAnimationFrame(paceFrame);
    if (paceWrap) paceWrap.dataset.playing = "true";
    if (paceButton) paceButton.textContent = "Stop";
    drawPace(0);

    let start;
    const tick = (now) => {
      start ??= now;
      const elapsed = now - start;
      const n = charsAt(elapsed, pb.wpm, PACE_LINE.length);
      drawPace(n);
      if (paceTimer) paceTimer.textContent = `${(elapsed / 1000).toFixed(1)}s`;
      if (n < PACE_LINE.length) {
        paceFrame = requestAnimationFrame(tick);
      } else {
        paceFrame = 0;
        if (paceWrap) delete paceWrap.dataset.playing;
        if (paceButton) paceButton.textContent = `Replay ${pb.roundedWpm} wpm`;
      }
    };
    paceFrame = requestAnimationFrame(tick);
  }

  function renderDetail() {
    if (!selectedCard || !detail) return;
    const pb = readCardData(selectedCard);
    const { metrics, meta } = formatBreakdown(pb);
    if (metricsEl) metricsEl.textContent = metrics;
    if (metaEl) {
      metaEl.textContent = meta;
      metaEl.hidden = !meta;
    }
    if (paceWrap) paceWrap.hidden = reducedMotion.matches;
    if (paceButton && !paceFrame) paceButton.textContent = `Feel ${pb.roundedWpm} wpm`;
  }

  function selectCard(card) {
    if (!card) return;
    stopPace();
    selectedCard = card;
    for (const item of cards) {
      const button = item.querySelector(".mt-pick");
      if (button) button.setAttribute("aria-pressed", String(item === card));
    }
    renderDetail();
  }

  function selectMode(mode, { focusTab = false } = {}) {
    if (!groups.has(mode)) return;
    activeMode = mode;
    if (tabs) tabs.dataset.mode = mode;
    for (const button of tabButtons) {
      const active = button.dataset.mode === mode;
      button.setAttribute("aria-selected", String(active));
      button.tabIndex = active ? 0 : -1;
      if (active && focusTab) button.focus();
    }
    for (const [key, group] of groups) group.hidden = key !== mode;
    const first = groups.get(mode).querySelector(".mt-grid li");
    selectCard(first);
  }

  for (const button of tabButtons) {
    button.addEventListener("click", () => selectMode(button.dataset.mode));
    button.addEventListener("keydown", (event) => {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      const next = button.dataset.mode === "time" ? "words" : "time";
      selectMode(next, { focusTab: true });
    });
  }

  for (const card of cards) {
    const button = card.querySelector(".mt-pick");
    button?.addEventListener("click", () => selectCard(card));
  }

  paceButton?.addEventListener("click", () => {
    if (paceFrame) stopPace();
    else startPace();
  });

  reducedMotion.addEventListener?.("change", () => {
    if (reducedMotion.matches) stopPace();
    renderDetail();
  });

  const avatarEl = widget.querySelector(".mt-avatar");
  avatarEl?.addEventListener("error", () => {
    if (!avatarEl.src.endsWith("/images/monkeytype.svg")) avatarEl.src = "/images/monkeytype.svg";
  });

  widget.dataset.enhanced = "true";
  if (tabs) tabs.hidden = false;
  if (detail) detail.hidden = false;
  drawPace(PACE_LINE.length);
  selectMode(activeMode);

  // Silently refresh from Monkeytype's public API so brand-new PBs show right away.
  if (user) refreshLive(widget, user, () => renderDetail());
}

function applyLiveSummary(widget, summary, onUpdated) {
  widget.dataset.best = String(summary.heroBest);
  const avatarEl = widget.querySelector(".mt-avatar");
  if (avatarEl && summary.avatar && avatarEl.getAttribute("src") !== summary.avatar) {
    avatarEl.src = summary.avatar;
  }
  const byKey = new Map([...summary.time, ...summary.words].map((pb) => [`${pb.mode}:${pb.bucket}`, pb]));
  for (const card of widget.querySelectorAll(".mt-grid li")) {
    const pb = byKey.get(`${card.dataset.mode}:${card.dataset.bucket}`);
    if (pb) writeCardData(card, pb);
  }

  const keyboardEl = widget.querySelector(".mt-keyboard");
  if (keyboardEl && summary.keyboard) {
    keyboardEl.textContent = summary.keyboard;
    keyboardEl.hidden = false;
  }

  const totalsEl = widget.querySelector(".mt-totals");
  const items = footerItems(summary);
  if (totalsEl && items.length) totalsEl.textContent = items.join(" · ");

  // Keep the home page typing race in sync when a newer 15s PB arrives.
  const status = document.getElementById("status");
  if (status && Number(status.dataset.best) !== summary.heroBest) {
    const previous = status.dataset.best;
    status.dataset.best = String(summary.heroBest);
    if (previous && status.textContent === `I type up to ${previous} words per minute.`) {
      status.textContent = `I type up to ${summary.heroBest} words per minute.`;
    }
  }
  onUpdated();
}

async function refreshLive(widget, user, onUpdated) {
  const key = `monkeytype:${user}`;
  try {
    const cached = sessionStorage.getItem(key);
    if (cached) {
      const { savedAt, summary } = JSON.parse(cached);
      if (Date.now() - savedAt < CACHE_TTL && summary?.avatar) {
        applyLiveSummary(widget, summary, onUpdated);
        return;
      }
    }
  } catch {
    // Storage is blocked, so fall through to a single live fetch.
  }

  try {
    const response = await fetch(`https://api.monkeytype.com/users/${encodeURIComponent(user)}/profile`);
    if (!response.ok) return;
    const summary = summarizeProfile(await response.json());
    applyLiveSummary(widget, summary, onUpdated);
    try {
      sessionStorage.setItem(key, JSON.stringify({ savedAt: Date.now(), summary }));
    } catch {
      // Ignore storage quota or privacy-mode errors.
    }
  } catch {
    // Stay quietly on the baked-in stats when offline or rate-limited.
  }
}

if (typeof document !== "undefined") {
  const widget = document.querySelector(".monkeytype");
  if (widget) enhanceWidget(widget);
}
