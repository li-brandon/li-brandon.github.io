// Switches between Watched and Watchlist on Movies. Without this script, both sections show.
const main = document.querySelector("main");
const bar = document.querySelector(".movies-bar");
const tabs = document.querySelector(".movies-tabs");

if (main && bar && tabs) {
  const buttons = [...tabs.querySelectorAll('[role="tab"]')];
  const panels = new Map([
    ["watched", document.getElementById("panel-watched")],
    ["watchlist", document.getElementById("panel-watchlist")],
  ]);
  const filter = document.getElementById("filter");
  const watchlist = document.getElementById("watchlist-list");
  const sortGroup = document.getElementById("watchlist-sort");
  const watchlistItems = [...(watchlist?.querySelectorAll("li") ?? [])].map((el, index) => ({
    el,
    index,
    title: el.querySelector("a")?.textContent.trim() ?? "",
    year: Number(el.querySelector(".year")?.textContent.trim()) || 0,
  }));

  for (const button of buttons) {
    const panel = panels.get(button.dataset.view);
    const count = button.querySelector(".tab-count");
    if (panel && count) count.textContent = String(panel.querySelectorAll(".films li").length);
  }

  function sortWatchlist(mode) {
    if (!watchlist || !watchlistItems.length) return;
    const ordered = [...watchlistItems];
    if (mode === "newest") {
      ordered.sort((a, b) => (b.year - a.year) || (a.index - b.index));
    } else if (mode === "oldest") {
      ordered.sort((a, b) => {
        if (!a.year && !b.year) return a.index - b.index;
        if (!a.year) return 1;
        if (!b.year) return -1;
        return (a.year - b.year) || (a.index - b.index);
      });
    } else if (mode === "title") {
      ordered.sort((a, b) => a.title.localeCompare(b.title, "en", { numeric: true, sensitivity: "base" }) || (a.index - b.index));
    }
    watchlist.append(...ordered.map(({ el }) => el));
    if (sortGroup) {
      for (const button of sortGroup.querySelectorAll("button")) {
        button.setAttribute("aria-pressed", String(button.dataset.sort === mode));
      }
    }
  }

  if (sortGroup) {
    for (const button of sortGroup.querySelectorAll("button")) {
      button.addEventListener("click", () => sortWatchlist(button.dataset.sort));
    }
  }

  function selectView(view, { focusTab = false, updateHash = true } = {}) {
    if (!panels.has(view)) return;
    tabs.dataset.view = view;
    for (const button of buttons) {
      const active = button.dataset.view === view;
      button.setAttribute("aria-selected", String(active));
      button.tabIndex = active ? 0 : -1;
      if (active && focusTab) button.focus();
    }
    for (const [key, panel] of panels) {
      if (panel) panel.hidden = key !== view;
    }
    if (filter) filter.hidden = view !== "watched" || !filter.children.length;
    if (sortGroup) sortGroup.hidden = view !== "watchlist" || watchlistItems.length < 2;
    if (updateHash) {
      const target = view === "watchlist" ? "#watchlist" : location.pathname + location.search;
      history.replaceState(null, "", target);
    }
  }

  for (const button of buttons) {
    button.addEventListener("click", () => selectView(button.dataset.view));
    button.addEventListener("keydown", (event) => {
      if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
      event.preventDefault();
      let next;
      if (event.key === "Home") next = buttons[0];
      else if (event.key === "End") next = buttons.at(-1);
      else {
        const index = buttons.indexOf(button);
        next = buttons[(index + (event.key === "ArrowRight" ? 1 : -1) + buttons.length) % buttons.length];
      }
      selectView(next.dataset.view, { focusTab: true });
    });
  }

  window.addEventListener("hashchange", () => {
    selectView(location.hash === "#watchlist" ? "watchlist" : "watched", { updateHash: false });
  });

  main.dataset.enhanced = "true";
  bar.hidden = false;
  selectView(location.hash === "#watchlist" ? "watchlist" : "watched", { updateHash: false });
}
