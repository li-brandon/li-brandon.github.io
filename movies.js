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

  for (const button of buttons) {
    const panel = panels.get(button.dataset.view);
    const count = button.querySelector(".tab-count");
    if (panel && count) count.textContent = String(panel.querySelectorAll(".films li").length);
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
